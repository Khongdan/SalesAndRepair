/**
 * Tiện ích chọn camera sau chính, tối ưu lấy nét/zoom cho WebRTC MediaStreamTrack
 * và lọc chống quét trùng / chống nhiễu cho máy quét mã vạch & mã QR.
 */

const PREFERRED_CAMERA_STORAGE_KEY = 'srm-barcode-preferred-camera';

const FRONT_LABEL_RE = /\b(front|user|selfie|facetime)\b|trước|truoc|facing\s+front/i;
const REAR_LABEL_RE = /\b(back|rear|environment)\b|sau|facing\s+back/i;
const AUXILIARY_LENS_RE = /ultra[\s-]?wide|ultrawide|\b0\.5x?\b|macro|telephoto|\btele\b|depth|bokeh|mono|monochrome|\btof\b|\bir\b|infrared|desk\s*view|virtual/i;
const APPLE_MULTICAM_RE = /back\s+(triple|dual\s+wide|dual)\s+camera/i;
const MAIN_REAR_RE = /^(back|rear)\s+camera$|\b(main|primary)\b|camera\s+sau(?:\s+chính)?|\bback\s+wide\b/i;
const CAMERA2_INDEX_RE = /\bcamera2?\s*(\d+)\b/i;

const WEAK_CHECKSUM_FORMATS = new Set(['code_39', 'itf', 'code39']);

export function classifyCamera(device) {
  const label = String(device?.label || '').trim();
  const isFront = FRONT_LABEL_RE.test(label);
  const isRear = !isFront && REAR_LABEL_RE.test(label);
  const isAuxiliary = AUXILIARY_LENS_RE.test(label);

  let score = 0;
  if (isFront) {
    score = -100;
  } else if (isRear) {
    if (isAuxiliary) {
      score = 20;
    } else if (APPLE_MULTICAM_RE.test(label)) {
      score = 145;
    } else if (MAIN_REAR_RE.test(label)) {
      score = 135;
    } else {
      const idxMatch = label.match(CAMERA2_INDEX_RE);
      if (idxMatch) {
        const idx = Number(idxMatch[1]);
        score = idx === 0 ? 125 : 100 - Math.min(idx, 10);
      } else {
        score = 105;
      }
    }
  } else if (isAuxiliary) {
    score = -50;
  }

  return { isFront, isRear, isAuxiliary, score };
}

function buildDisplayName(item, rearRank, totalRear, frontRank, totalFront, index) {
  const label = item.label || '';
  if (item.isRear) {
    if (item.isAuxiliary) {
      if (/ultra[\s-]?wide|ultrawide|\b0\.5/i.test(label)) return 'Cam sau góc rộng';
      if (/macro/i.test(label)) return 'Cam sau macro';
      if (/tele/i.test(label)) return 'Cam sau tele';
      return 'Cam sau phụ';
    }
    if (totalRear === 1) return 'Cam sau';
    if (rearRank === 0) return 'Cam sau chính';
    return `Cam sau ${rearRank + 1}`;
  }
  if (item.isFront) {
    return totalFront > 1 ? `Cam trước ${frontRank + 1}` : 'Cam trước';
  }
  return label || `Camera ${index + 1}`;
}

/**
 * Lọc videoinput, loại trùng theo deviceId và sắp xếp:
 * camera sau chính -> các camera sau khác -> camera trước.
 */
export function rankCameras(devices) {
  if (!Array.isArray(devices)) return [];
  const seen = new Set();
  const raw = [];

  for (let i = 0; i < devices.length; i += 1) {
    const d = devices[i];
    if (!d) continue;
    if (d.kind && d.kind !== 'videoinput') continue;
    const deviceId = String(d.deviceId || d.id || '');
    if (deviceId && seen.has(deviceId)) continue;
    if (deviceId) seen.add(deviceId);
    const label = String(d.label || '').trim();
    const meta = classifyCamera({ deviceId, label });
    raw.push({
      id: deviceId,
      deviceId,
      label,
      ...meta,
      originalIndex: i,
    });
  }

  raw.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.originalIndex - b.originalIndex;
  });

  const totalRear = raw.filter((c) => c.isRear).length;
  const totalFront = raw.filter((c) => c.isFront).length;
  let rearRank = 0;
  let frontRank = 0;

  return raw.map((item, idx) => {
    const rRank = item.isRear && !item.isAuxiliary ? rearRank++ : -1;
    const fRank = item.isFront ? frontRank++ : -1;
    const displayName = buildDisplayName(item, rRank, totalRear, fRank, totalFront, idx);
    const { originalIndex: _ignored, ...rest } = item;
    return { ...rest, displayName };
  });
}

/**
 * Chọn camera ưu tiên để mở ngay từ đầu:
 * - Nếu có camera đã lưu (khớp deviceId hoặc khớp label khi iOS xoay vòng ID) VÀ không phải cam trước trên điện thoại có cam sau -> dùng lại.
 * - Ngược lại luôn chọn rankedCameras[0] (camera sau chính tốt nhất).
 */
export function pickPreferredCamera(rankedCameras, savedPreference = null) {
  if (!Array.isArray(rankedCameras) || rankedCameras.length === 0) return null;
  const hasRear = rankedCameras.some((c) => c.isRear);

  if (savedPreference && (savedPreference.deviceId || savedPreference.label)) {
    const byId = savedPreference.deviceId
      ? rankedCameras.find((c) => c.deviceId && c.deviceId === savedPreference.deviceId)
      : null;
    const byLabel = !byId && savedPreference.label
      ? rankedCameras.find((c) => c.label && c.label === savedPreference.label)
      : null;
    const matched = byId || byLabel;
    if (matched && (!hasRear || !matched.isFront)) {
      return matched;
    }
  }

  return rankedCameras[0];
}

/**
 * Sau lần mở camera đầu tiên bằng facingMode (khi chưa có label thiết bị),
 * kiểm tra xem trình duyệt có mở nhầm cam trước / ống kính phụ / ống kính không lấy nét liên tục không.
 * Nếu có camera sau chính tốt hơn rõ rệt -> trả về camera cần chuyển sang, ngược lại trả về null.
 */
export function shouldSwitchToBetterRearCamera({
  activeSettings = {},
  activeCapabilities = {},
  activeLabel = '',
  rankedCameras = [],
  savedPreference = null,
} = {}) {
  if (!Array.isArray(rankedCameras) || rankedCameras.length < 2) return null;
  const hasRear = rankedCameras.some((c) => c.isRear);
  if (!hasRear) return null;

  const preferred = pickPreferredCamera(rankedCameras, savedPreference);
  if (!preferred || !preferred.deviceId) return null;

  const activeId = activeSettings?.deviceId || '';
  if (activeId && preferred.deviceId === activeId) return null;

  const activeMeta = classifyCamera({ deviceId: activeId, label: activeLabel });
  const activeIsFront = activeSettings?.facingMode === 'user' || activeMeta.isFront;
  if (activeIsFront && preferred.isRear) {
    return preferred;
  }

  // Nếu người dùng đã từng chọn một camera sau ưu tiên trước đó
  if (savedPreference) {
    const matchesSaved = (savedPreference.deviceId && preferred.deviceId === savedPreference.deviceId)
      || (savedPreference.label && preferred.label === savedPreference.label);
    if (matchesSaved && preferred.isRear) {
      return preferred;
    }
  }

  // Mở nhầm ống kính phụ (Ultra Wide / Macro / Telephoto / Depth) trong khi có cam sau chính
  if (activeMeta.isAuxiliary && preferred.isRear && !preferred.isAuxiliary) {
    return preferred;
  }

  // Ống kính đang mở không có continuous autofocus trong khi có cam sau điểm cao hơn
  const focusModes = Array.isArray(activeCapabilities?.focusMode) ? activeCapabilities.focusMode : [];
  if (focusModes.length > 0 && !focusModes.includes('continuous') && preferred.score > activeMeta.score) {
    return preferred;
  }

  // Android mở ống kính phụ camera2 2/3/4 trong khi có camera2 0 chính (chênh >= 20 điểm)
  if (preferred.isRear && !preferred.isAuxiliary && preferred.score >= activeMeta.score + 20) {
    return preferred;
  }

  return null;
}

export function getNextCameraIndex(rankedCameras, currentDeviceId) {
  if (!Array.isArray(rankedCameras) || rankedCameras.length === 0) return -1;
  if (rankedCameras.length === 1) return 0;
  const idx = currentDeviceId
    ? rankedCameras.findIndex((c) => c.deviceId === currentDeviceId)
    : -1;
  if (idx >= 0) return (idx + 1) % rankedCameras.length;
  return 1;
}

/**
 * Chuỗi constraints video thử tuần tự (chỉ fallback khi Overconstrained/NotFound, không retry khi bị từ chối quyền).
 * Luôn xin Full HD (1920x1080) để các vạch mảnh của mã vạch 1D sắc nét ở khoảng cách 20-35cm.
 */
export function buildVideoConstraintAttempts({ deviceId = '', preferRear = true } = {}) {
  if (deviceId) {
    return [
      {
        deviceId: { exact: deviceId },
        width: { ideal: 1920 },
        height: { ideal: 1080 },
        frameRate: { ideal: 30 },
      },
      {
        deviceId: { exact: deviceId },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
      {
        deviceId: { exact: deviceId },
      },
    ];
  }

  if (preferRear) {
    return [
      {
        facingMode: { exact: 'environment' },
        width: { ideal: 1920 },
        height: { ideal: 1080 },
        frameRate: { ideal: 30 },
      },
      {
        facingMode: { exact: 'environment' },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
      {
        facingMode: { exact: 'environment' },
      },
      {
        facingMode: { ideal: 'environment' },
        width: { ideal: 1920 },
        height: { ideal: 1080 },
      },
      true,
    ];
  }

  return [
    { width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } },
    true,
  ];
}

function clampZoom(value, zoomCap) {
  let next = Math.min(zoomCap.max, Math.max(zoomCap.min, value));
  if (typeof zoomCap.step === 'number' && zoomCap.step > 0) {
    const steps = Math.round((next - zoomCap.min) / zoomCap.step);
    next = Number((zoomCap.min + steps * zoomCap.step).toFixed(2));
    next = Math.min(zoomCap.max, Math.max(zoomCap.min, next));
  }
  return next;
}

/**
 * Tối ưu phần cứng cho track camera đang chạy:
 * - Bật lấy nét liên tục (focusMode: continuous), phơi sáng & cân bằng trắng tự động.
 * - Đặt zoom phần cứng nhẹ 1.5x (khi hỗ trợ) để quét mã vạch 1D từ xa thoải mái không bị cận điểm lấy nét.
 * Mỗi tùy chọn được áp dụng độc lập trong try/catch riêng để 1 thuộc tính lỗi không cản trở focusMode.
 */
export async function optimizeVideoTrack(track, { isRear = true } = {}) {
  const result = {
    torchSupported: false,
    zoomRange: null,
    currentZoom: 1,
    zoomPresets: [],
    focusModes: [],
    supportsTapFocus: false,
  };

  if (!track || typeof track.getCapabilities !== 'function') {
    return result;
  }

  let caps = {};
  let settings = {};
  try {
    caps = track.getCapabilities() || {};
  } catch {
    caps = {};
  }
  try {
    settings = typeof track.getSettings === 'function' ? (track.getSettings() || {}) : {};
  } catch {
    settings = {};
  }

  result.torchSupported = Boolean(caps.torch);
  result.focusModes = Array.isArray(caps.focusMode) ? caps.focusMode : [];
  result.supportsTapFocus = Boolean(
    'pointsOfInterest' in caps
    || result.focusModes.includes('single-shot')
    || result.focusModes.includes('continuous'),
  );

  const safeApply = async (constraint) => {
    if (typeof track.applyConstraints !== 'function') return false;
    try {
      await track.applyConstraints({ advanced: [constraint] });
      return true;
    } catch {
      return false;
    }
  };

  if (result.focusModes.includes('continuous')) {
    await safeApply({ focusMode: 'continuous' });
  }
  if (Array.isArray(caps.exposureMode) && caps.exposureMode.includes('continuous')) {
    await safeApply({ exposureMode: 'continuous' });
  }
  if (Array.isArray(caps.whiteBalanceMode) && caps.whiteBalanceMode.includes('continuous')) {
    await safeApply({ whiteBalanceMode: 'continuous' });
  }

  const zoomCap = caps.zoom;
  if (
    zoomCap
    && typeof zoomCap.min === 'number'
    && typeof zoomCap.max === 'number'
    && zoomCap.max > zoomCap.min
  ) {
    result.zoomRange = {
      min: zoomCap.min,
      max: zoomCap.max,
      step: typeof zoomCap.step === 'number' && zoomCap.step > 0 ? zoomCap.step : 0.1,
    };

    const rawPresets = [1, 1.5, 2]
      .filter((z) => z >= zoomCap.min - 0.01 && z <= zoomCap.max + 0.01)
      .map((z) => Number(clampZoom(z, result.zoomRange).toFixed(1)));
    const uniquePresets = [...new Set(rawPresets)];
    result.zoomPresets = uniquePresets.length >= 2 ? uniquePresets : [];

    const initialZoom = typeof settings.zoom === 'number' ? settings.zoom : clampZoom(1, result.zoomRange);
    let targetZoom = initialZoom;
    if (isRear) {
      if (zoomCap.min <= 1 && zoomCap.max >= 2) {
        targetZoom = clampZoom(1.5, result.zoomRange);
      } else if (initialZoom < 1 && zoomCap.max >= 1) {
        targetZoom = clampZoom(1, result.zoomRange);
      }
    }

    if (Math.abs(targetZoom - initialZoom) >= 0.05) {
      const ok = await safeApply({ zoom: targetZoom });
      result.currentZoom = ok ? targetZoom : initialZoom;
    } else {
      result.currentZoom = initialZoom;
    }
  }

  return result;
}

export async function applyTrackZoom(track, targetZoom) {
  if (!track || typeof track.applyConstraints !== 'function') return null;
  try {
    const caps = typeof track.getCapabilities === 'function' ? (track.getCapabilities() || {}) : {};
    const zoomCap = caps.zoom;
    const clamped = zoomCap && typeof zoomCap.min === 'number' && typeof zoomCap.max === 'number'
      ? clampZoom(targetZoom, zoomCap)
      : targetZoom;
    await track.applyConstraints({ advanced: [{ zoom: clamped }] });
    return clamped;
  } catch {
    return null;
  }
}

export async function applyTrackTorch(track, enabled) {
  if (!track || typeof track.applyConstraints !== 'function') return false;
  try {
    await track.applyConstraints({ advanced: [{ torch: Boolean(enabled) }] });
    return true;
  } catch {
    return false;
  }
}

export async function triggerTapFocus(track, normX, normY) {
  if (!track || typeof track.applyConstraints !== 'function') return false;
  let caps = {};
  try {
    caps = typeof track.getCapabilities === 'function' ? (track.getCapabilities() || {}) : {};
  } catch {
    caps = {};
  }

  let triggered = false;
  if ('pointsOfInterest' in caps) {
    try {
      await track.applyConstraints({
        advanced: [{ pointsOfInterest: [{ x: normX, y: normY }] }],
      });
      triggered = true;
    } catch {
      // ignore
    }
  }

  const focusModes = Array.isArray(caps.focusMode) ? caps.focusMode : [];
  if (focusModes.includes('single-shot')) {
    try {
      await track.applyConstraints({ advanced: [{ focusMode: 'single-shot' }] });
      triggered = true;
      if (focusModes.includes('continuous')) {
        setTimeout(() => {
          if (track.readyState === 'live') {
            track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
          }
        }, 650);
      }
    } catch {
      // ignore
    }
  } else if (focusModes.includes('continuous')) {
    try {
      await track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] });
      triggered = true;
    } catch {
      // ignore
    }
  }

  return triggered;
}

export function loadSavedCameraPreference() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(PREFERRED_CAMERA_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && (parsed.deviceId || parsed.label)) {
      return {
        deviceId: String(parsed.deviceId || ''),
        label: String(parsed.label || ''),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveCameraPreference(camera) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (!camera || (!camera.deviceId && !camera.label)) return;
    window.localStorage.setItem(
      PREFERRED_CAMERA_STORAGE_KEY,
      JSON.stringify({
        deviceId: String(camera.deviceId || ''),
        label: String(camera.label || ''),
      }),
    );
  } catch {
    // ignore storage quota/private mode errors
  }
}

/**
 * Bộ lọc ổn định mã quét & chống quét x2 khi giữ mã trước camera (Presence-Release Gate):
 * - Mã có checksum chuẩn (QR, EAN-13, EAN-8, UPC-A, UPC-E, Code 128): nhận NGAY ở frame đầu tiên.
 * - Mã không bắt buộc checksum (Code 39, ITF): yêu cầu >= 4 ký tự và 2 frame khớp liên tiếp trong 700ms.
 * - Khi requireAbsence = true (mặc định): một khi đã nhận mã A, hệ thống KHÓA mã A vô thời hạn
 *   chừng nào mã A còn ở trong khung camera (chống run tay / mờ ảnh thoáng qua). Chỉ mở khóa khi
 *   đưa mã ra khỏi vùng quét đủ >= minAbsentFrames frame trống LIÊN TIẾP VÀ >= releaseAbsentMs ms.
 * - Nếu đưa một mã KHÁC (mã B) vào khung -> nhận NGAY lập tức và chuyển khóa sang mã B.
 */
export function createScanStabilityFilter({
  cooldownMs = 1500,
  weakFormatWindowMs = 700,
  requireAbsence = true,
  releaseAbsentMs = 700,
  minAbsentFrames = 5,
  now = () => Date.now(),
} = {}) {
  const lastAccepted = new Map();
  let pendingWeak = { code: '', at: 0 };
  let lockedCode = '';
  let absentFrames = 0;
  let absentSince = null;

  const prune = (ts) => {
    if (lastAccepted.size <= 32) return;
    for (const [k, v] of lastAccepted.entries()) {
      if (ts - v > cooldownMs * 2) lastAccepted.delete(k);
    }
  };

  return {
    accept(normalizedCode, format = '') {
      const code = String(normalizedCode || '').trim();
      if (!code) return false;

      const ts = now();

      // Mã đang được giữ trong khung -> reset bộ đếm vắng mặt (chống run tay mờ ảnh) và chặn nhận x2
      if (requireAbsence && lockedCode && code === lockedCode) {
        absentFrames = 0;
        absentSince = null;
        pendingWeak = { code: '', at: 0 };
        return false;
      }

      const fmt = String(format || '').toLowerCase().replace(/[^a-z0-9_]/g, '');

      if (WEAK_CHECKSUM_FORMATS.has(fmt)) {
        if (code.length < 4) return false;
        if (pendingWeak.code !== code || ts - pendingWeak.at > weakFormatWindowMs) {
          pendingWeak = { code, at: ts };
          return false;
        }
        pendingWeak = { code: '', at: 0 };
      } else {
        pendingWeak = { code: '', at: 0 };
      }

      if (!requireAbsence) {
        const prevAt = lastAccepted.get(code);
        if (prevAt !== undefined && ts - prevAt < cooldownMs) {
          return false;
        }
      }

      lastAccepted.set(code, ts);
      prune(ts);

      if (requireAbsence) {
        lockedCode = code;
        absentFrames = 0;
        absentSince = null;
      }

      return true;
    },

    observeEmptyFrame() {
      if (!requireAbsence || !lockedCode) return false;
      const ts = now();
      if (absentSince === null) {
        absentSince = ts;
      }
      absentFrames += 1;
      if (absentFrames >= minAbsentFrames && (ts - absentSince) >= releaseAbsentMs) {
        lockedCode = '';
        absentFrames = 0;
        absentSince = null;
        return true;
      }
      return false;
    },

    isLocked() {
      return Boolean(requireAbsence && lockedCode);
    },

    getLockedCode() {
      return requireAbsence ? lockedCode : '';
    },

    reset() {
      lastAccepted.clear();
      pendingWeak = { code: '', at: 0 };
      lockedCode = '';
      absentFrames = 0;
      absentSince = null;
    },
  };
}
