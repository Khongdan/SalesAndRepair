import React, { useEffect, useRef, useState } from 'react';
import { extractScanCode } from '../../utils/scanFeedback.js';
import {
  rankCameras,
  pickPreferredCamera,
  shouldSwitchToBetterRearCamera,
  getNextCameraIndex,
  buildVideoConstraintAttempts,
  optimizeVideoTrack,
  applyTrackZoom,
  applyTrackTorch,
  triggerTapFocus,
  loadSavedCameraPreference,
  saveCameraPreference,
  createScanStabilityFilter,
} from '../../utils/cameraScanner.js';
import { createBarcodeDecoder } from '../../utils/barcodeDecoder.js';
import { FlashIcon, SwitchCameraIcon, BarcodeIcon } from './Icons.jsx';

function isPermissionError(err) {
  const name = String(err?.name || '');
  const msg = String(err?.message || err || '');
  return (
    name === 'NotAllowedError'
    || name === 'PermissionDeniedError'
    || name === 'SecurityError'
    || msg.includes('NotAllowedError')
    || msg.includes('Permission')
  );
}

function stopMediaStream(stream) {
  if (!stream) return;
  try {
    stream.getTracks().forEach((track) => {
      try {
        track.stop();
      } catch {
        // ignore
      }
    });
  } catch {
    // ignore
  }
}

async function openStreamWithAttempts(attempts) {
  let lastError = null;
  for (const videoConstraint of attempts) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: videoConstraint,
      });
      return stream;
    } catch (err) {
      lastError = err;
      if (isPermissionError(err)) {
        throw err;
      }
    }
  }
  throw lastError || new Error('Không thể mở camera');
}

async function openCameraStream(deviceId) {
  if (deviceId) {
    try {
      return await openStreamWithAttempts(buildVideoConstraintAttempts({ deviceId }));
    } catch (err) {
      if (isPermissionError(err)) throw err;
      // Thiết bị đã lưu không còn khả dụng -> tự fallback về camera sau mặc định
    }
  }
  return openStreamWithAttempts(buildVideoConstraintAttempts({ preferRear: true }));
}

function waitForVideoReady(videoEl, isCancelled) {
  return new Promise((resolve, reject) => {
    if (!videoEl || isCancelled()) {
      resolve(false);
      return;
    }

    let settled = false;
    const finish = (ok, err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      videoEl.removeEventListener('loadedmetadata', onReady);
      videoEl.removeEventListener('playing', onReady);
      videoEl.removeEventListener('error', onError);
      if (err) reject(err);
      else resolve(ok);
    };

    const onReady = () => {
      if (isCancelled()) {
        finish(false);
        return;
      }
      if (videoEl.videoWidth > 0 && videoEl.videoHeight > 0) {
        finish(true);
      }
    };

    const onError = () => finish(false, new Error('Lỗi phát luồng video từ camera'));

    const timeoutId = setTimeout(() => {
      finish(videoEl.videoWidth > 0 && videoEl.videoHeight > 0);
    }, 4000);

    videoEl.addEventListener('loadedmetadata', onReady);
    videoEl.addEventListener('playing', onReady);
    videoEl.addEventListener('error', onError);

    const playPromise = videoEl.play?.();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          if (videoEl.videoWidth > 0 && videoEl.videoHeight > 0) {
            finish(true);
          }
        })
        .catch(() => {
          // Một số trình duyệt mobile vẫn phát sau loadedmetadata dù play() reject nhẹ
        });
    }
  });
}

/**
 * Khung camera quét mã vạch 1D + mã QR tốc độ cao dùng chung cho:
 *  - BarcodeScannerModal (POS quét trực tiếp & Form sản phẩm)
 *  - RemoteScanner (Trang điện thoại làm súng quét không dây cho máy tính)
 *
 * Kiến trúc tối ưu cho điện thoại:
 *  - Tự khóa đúng camera sau chính (không mở luồng getUserMedia trùng gây nhảy cam trước).
 *  - Quét toàn khung ở độ phân giải gốc Full HD qua Native BarcodeDetector (Android/macOS)
 *    hoặc zxing-wasm C++ cục bộ (iOS Safari/Firefox/PC), không hạ độ phân giải xuống CSS px.
 *  - Bật lấy nét liên tục (focusMode: continuous), chạm màn hình để lấy nét lại, và zoom
 *    cảm biến 1x / 1.5x / 2x giúp lia mã từ xa nhận ngay như quét QR.
 */
function CameraBarcodeView({
  onScan,
  cooldownMs = 1500,
  requireAbsence = true,
  paused = false,
  showManualFallback = true,
  manualPlaceholder = 'Mã bị mờ? Gõ mã vạch hoặc mã SP rồi nhấn Enter...',
}) {
  const videoRef = useRef(null);
  const activeStreamRef = useRef(null);
  const activeTrackRef = useRef(null);
  const lifecycleChainRef = useRef(Promise.resolve());
  const processingRef = useRef(false);
  const onScanRef = useRef(onScan);
  const pausedRef = useRef(paused);
  const camerasRef = useRef([]);
  const stabilityFilterRef = useRef(createScanStabilityFilter({ cooldownMs, requireAbsence }));
  const flashTimerRef = useRef(null);
  const focusRingTimerRef = useRef(null);

  const [status, setStatus] = useState('starting'); // starting | active | error
  const [errorMsg, setErrorMsg] = useState('');
  const [cameras, setCameras] = useState([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState(''); // '' = tự chọn camera sau chính
  const [activeCamera, setActiveCamera] = useState(null);
  const [restartTick, setRestartTick] = useState(0);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [zoomPresets, setZoomPresets] = useState([]);
  const [currentZoom, setCurrentZoom] = useState(1);
  const [scanFlash, setScanFlash] = useState(false);
  const [lockedCode, setLockedCode] = useState('');
  const [focusRing, setFocusRing] = useState(null); // { x, y, key }
  const [manualCode, setManualCode] = useState('');

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    camerasRef.current = cameras;
  }, [cameras]);

  useEffect(() => {
    stabilityFilterRef.current = createScanStabilityFilter({ cooldownMs, requireAbsence });
    setLockedCode('');
  }, [cooldownMs, requireAbsence]);

  useEffect(() => () => {
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    if (focusRingTimerRef.current) clearTimeout(focusRingTimerRef.current);
  }, []);

  useEffect(() => {
    let cancelled = false;
    let localStream = null;
    let localDecoder = null;
    let scanTimerId = null;
    let rafId = null;

    setTorchSupported(false);
    setTorchOn(false);
    setZoomPresets([]);
    setCurrentZoom(1);
    setLockedCode('');
    stabilityFilterRef.current.reset();

    function stopScanLoop() {
      if (scanTimerId !== null) {
        clearTimeout(scanTimerId);
        scanTimerId = null;
      }
      if (rafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    }

    function teardownLocalResources() {
      stopScanLoop();
      if (localDecoder) {
        try {
          localDecoder.dispose?.();
        } catch {
          // ignore
        }
        localDecoder = null;
      }
      if (localStream) {
        stopMediaStream(localStream);
        if (activeStreamRef.current === localStream) {
          activeStreamRef.current = null;
          activeTrackRef.current = null;
        }
        localStream = null;
      }
      const videoEl = videoRef.current;
      if (videoEl && videoEl.srcObject) {
        try {
          videoEl.pause();
        } catch {
          // ignore
        }
        videoEl.srcObject = null;
      }
    }

    const startTask = lifecycleChainRef.current.then(async () => {
      if (cancelled) return;

      setStatus('starting');
      setErrorMsg('');

      const isLocalhost = ['localhost', '127.0.0.1'].includes(window.location.hostname);
      if (!window.isSecureContext && !isLocalhost) {
        setStatus('error');
        setErrorMsg(
          'Trình duyệt yêu cầu kết nối HTTPS để mở camera. Hãy truy cập qua tên miền HTTPS của cửa hàng (vd: https://shop-khongdan.duckdns.org) hoặc nhập mã thủ công bên dưới.',
        );
        return;
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus('error');
        setErrorMsg('Trình duyệt hiện tại không hỗ trợ truy cập camera. Bạn có thể nhập mã vạch thủ công bên dưới.');
        return;
      }

      // Khởi tạo bộ giải mã (Native BarcodeDetector hoặc zxing-wasm cục bộ) song song với lúc mở camera
      const decoderPromise = createBarcodeDecoder().catch(() => null);

      try {
        const savedPref = loadSavedCameraPreference();
        let initialDeviceId = selectedDeviceId;

        // Nếu trình duyệt đã có quyền camera từ lần trước, enumerateDevices() đã có sẵn label ->
        // chọn thẳng camera sau chính ngay từ lần getUserMedia đầu tiên (không nháy cam trước).
        if (!initialDeviceId && navigator.mediaDevices.enumerateDevices) {
          try {
            const preDevices = await navigator.mediaDevices.enumerateDevices();
            const preRanked = rankCameras(preDevices);
            const hasLabels = preRanked.some((c) => c.label);
            if (hasLabels && preRanked.length > 0) {
              const preferred = pickPreferredCamera(preRanked, savedPref);
              if (preferred?.deviceId) {
                initialDeviceId = preferred.deviceId;
              }
            }
          } catch {
            // Bỏ qua, dùng facingMode: environment làm mặc định
          }
        }

        if (cancelled) return;

        let stream = await openCameraStream(initialDeviceId);
        if (cancelled) {
          stopMediaStream(stream);
          return;
        }

        // Liệt kê danh sách camera bằng enumerateDevices() (TUYỆT ĐỐI KHÔNG gọi getUserMedia({ video: true }) thứ 2!)
        let ranked = [];
        if (navigator.mediaDevices.enumerateDevices) {
          try {
            const allDevices = await navigator.mediaDevices.enumerateDevices();
            ranked = rankCameras(allDevices);
          } catch {
            ranked = [];
          }
        }

        if (cancelled) {
          stopMediaStream(stream);
          return;
        }

        let track = stream.getVideoTracks()[0] || null;

        // Nếu là lần đầu mở theo facingMode (chưa có label trước khi cấp quyền), kiểm tra xem
        // trình duyệt có lỡ mở cam trước / ống kính góc siêu rộng / ống kính không lấy nét liên tục không.
        if (!selectedDeviceId && track && ranked.length > 1) {
          const settings = track.getSettings?.() || {};
          const caps = track.getCapabilities?.() || {};
          const better = shouldSwitchToBetterRearCamera({
            activeSettings: settings,
            activeCapabilities: caps,
            activeLabel: track.label || '',
            rankedCameras: ranked,
            savedPreference: savedPref,
          });

          if (better && better.deviceId && better.deviceId !== settings.deviceId) {
            stopMediaStream(stream);
            try {
              const upgradedStream = await openCameraStream(better.deviceId);
              if (cancelled) {
                stopMediaStream(upgradedStream);
                return;
              }
              stream = upgradedStream;
              track = stream.getVideoTracks()[0] || null;
            } catch (upgradeErr) {
              if (isPermissionError(upgradeErr)) throw upgradeErr;
              stream = await openCameraStream('');
              if (cancelled) {
                stopMediaStream(stream);
                return;
              }
              track = stream.getVideoTracks()[0] || null;
            }
          }
        }

        localStream = stream;
        activeStreamRef.current = stream;
        activeTrackRef.current = track;

        const trackSettings = track?.getSettings?.() || {};
        const matchedCam = ranked.find((c) => c.deviceId && c.deviceId === trackSettings.deviceId)
          || ranked.find((c) => c.label && track?.label && c.label === track.label)
          || null;

        if (!cancelled) {
          if (ranked.length > 0) {
            camerasRef.current = ranked;
            setCameras(ranked);
          }
          setActiveCamera(matchedCam);
        }

        const videoEl = videoRef.current;
        if (!videoEl || cancelled) {
          teardownLocalResources();
          return;
        }

        videoEl.muted = true;
        videoEl.playsInline = true;
        videoEl.setAttribute('muted', '');
        videoEl.setAttribute('playsinline', '');
        videoEl.srcObject = stream;
        await waitForVideoReady(videoEl, () => cancelled);
        if (cancelled) {
          teardownLocalResources();
          return;
        }

        // Tối ưu phần cứng: bật lấy nét liên tục + zoom 1.5x cho camera sau
        const isRear = matchedCam ? matchedCam.isRear : trackSettings.facingMode !== 'user';
        const trackInfo = await optimizeVideoTrack(track, { isRear });
        if (cancelled) {
          teardownLocalResources();
          return;
        }

        setTorchSupported(trackInfo.torchSupported);
        setZoomPresets(trackInfo.zoomPresets);
        setCurrentZoom(trackInfo.currentZoom);

        const decoder = await decoderPromise;
        if (cancelled) {
          decoder?.dispose?.();
          teardownLocalResources();
          return;
        }

        if (!decoder) {
          setStatus('error');
          setErrorMsg('Không thể khởi tạo bộ đọc mã vạch trên trình duyệt này. Vui lòng thử tải lại trang hoặc nhập mã thủ công.');
          teardownLocalResources();
          return;
        }

        localDecoder = decoder;
        setStatus('active');

        const scanIntervalMs = decoder.engine === 'native' ? 65 : 55;

        const scheduleNext = (delayMs) => {
          if (cancelled) return;
          scanTimerId = setTimeout(() => {
            scanTimerId = null;
            if (cancelled) return;
            if (typeof requestAnimationFrame === 'function') {
              rafId = requestAnimationFrame(() => {
                rafId = null;
                runScanTick();
              });
            } else {
              runScanTick();
            }
          }, delayMs);
        };

        const runScanTick = async () => {
          if (cancelled) return;

          const v = videoRef.current;
          if (
            !v
            || pausedRef.current
            || processingRef.current
            || document.visibilityState !== 'visible'
            || v.readyState < 2
            || v.videoWidth === 0
          ) {
            scheduleNext(120);
            return;
          }

          try {
            const hit = await localDecoder?.detect(v);
            if (cancelled) return;

            if (hit?.rawValue) {
              const normalized = extractScanCode(hit.rawValue);
              if (normalized) {
                if (stabilityFilterRef.current.accept(normalized, hit.format)) {
                  setLockedCode(stabilityFilterRef.current.getLockedCode());
                  setScanFlash(true);
                  if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
                  flashTimerRef.current = setTimeout(() => {
                    setScanFlash(false);
                  }, 380);

                  processingRef.current = true;
                  try {
                    await onScanRef.current?.(normalized, hit.rawValue);
                  } finally {
                    processingRef.current = false;
                  }
                }
              } else if (stabilityFilterRef.current.observeEmptyFrame()) {
                setLockedCode('');
              }
            } else if (stabilityFilterRef.current.observeEmptyFrame()) {
              setLockedCode('');
            }
          } catch {
            // Bỏ qua lỗi frame đơn lẻ để vòng quét không bị dừng
          }

          scheduleNext(scanIntervalMs);
        };

        // Bắt đầu quét ngay lập tức
        runScanTick();
      } catch (err) {
        teardownLocalResources();
        if (cancelled) return;
        setStatus('error');
        const msg = String(err?.message || err || '');
        if (isPermissionError(err)) {
          setErrorMsg('Bạn đã từ chối quyền mở camera. Hãy bật quyền camera cho trang này trong cài đặt trình duyệt rồi thử lại.');
        } else if (err?.name === 'NotFoundError' || msg.includes('NotFoundError') || msg.includes('Requested device not found')) {
          setErrorMsg('Không tìm thấy camera trên thiết bị này. Bạn có thể dùng ô nhập mã thủ công hoặc kết nối điện thoại quét.');
        } else {
          setErrorMsg('Không thể khởi động camera. Kiểm tra xem có ứng dụng khác đang dùng camera không, hoặc bấm thử lại.');
        }
      }
    });

    lifecycleChainRef.current = startTask.catch(() => {});

    // Tự phục hồi camera nếu người dùng khóa màn hình / chuyển app rồi quay lại tab trên điện thoại
    const handleVisibilityChange = () => {
      if (cancelled || document.visibilityState !== 'visible') return;
      const track = activeTrackRef.current;
      const videoEl = videoRef.current;
      if (!track || track.readyState === 'ended') {
        setRestartTick((t) => t + 1);
        return;
      }
      if (videoEl && videoEl.paused) {
        videoEl.play?.().catch(() => {});
      }
      triggerTapFocus(track, 0.5, 0.5).catch(() => {});
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      lifecycleChainRef.current = lifecycleChainRef.current
        .then(() => teardownLocalResources())
        .catch(() => {});
    };
  }, [selectedDeviceId, restartTick]);

  const handleToggleTorch = async () => {
    const track = activeTrackRef.current;
    if (!track || !torchSupported) return;
    const next = !torchOn;
    const ok = await applyTrackTorch(track, next);
    if (ok) {
      setTorchOn(next);
    } else {
      setTorchSupported(false);
    }
  };

  const handleSelectZoom = async (preset) => {
    const track = activeTrackRef.current;
    if (!track) return;
    const applied = await applyTrackZoom(track, preset);
    if (applied !== null) {
      setCurrentZoom(applied);
    }
  };

  const handleSwitchCamera = () => {
    const list = camerasRef.current;
    if (list.length <= 1) return;
    const currentId = activeCamera?.deviceId || activeTrackRef.current?.getSettings?.()?.deviceId || selectedDeviceId;
    const nextIdx = getNextCameraIndex(list, currentId);
    const nextCam = list[nextIdx];
    if (!nextCam?.deviceId) return;

    const hasRear = list.some((c) => c.isRear);
    if (!hasRear || nextCam.isRear) {
      saveCameraPreference(nextCam);
    }
    stabilityFilterRef.current.reset();
    setLockedCode('');
    setSelectedDeviceId(nextCam.deviceId);
  };

  const handleStageTap = (e) => {
    if (status !== 'active') return;
    const track = activeTrackRef.current;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const normX = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const normY = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));

    setFocusRing({ x: normX * 100, y: normY * 100, key: Date.now() });
    if (focusRingTimerRef.current) clearTimeout(focusRingTimerRef.current);
    focusRingTimerRef.current = setTimeout(() => {
      setFocusRing(null);
    }, 750);

    if (track) {
      triggerTapFocus(track, normX, normY).catch(() => {});
    }
  };

  const handleRetryCamera = () => {
    setSelectedDeviceId('');
    setRestartTick((t) => t + 1);
  };

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    const normalized = extractScanCode(manualCode);
    if (!normalized) return;
    setManualCode('');
    await onScanRef.current?.(normalized, normalized);
  };

  return (
    <div className="scanner-view">
      <div
        className={`scanner-stage ${status === 'active' ? 'is-active' : ''} ${scanFlash ? 'is-hit' : ''} ${lockedCode ? 'is-locked' : ''}`}
        onClick={handleStageTap}
      >
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`scanner-video ${activeCamera?.isFront ? 'is-mirrored' : ''}`}
        />

        {status === 'active' && (
          <div className="scanner-reticle" aria-hidden="true">
            <div className={`scanner-reticle-box ${scanFlash ? 'is-hit' : ''} ${lockedCode ? 'is-locked' : ''}`}>
              <span className="scanner-corner tl" />
              <span className="scanner-corner tr" />
              <span className="scanner-corner bl" />
              <span className="scanner-corner br" />
              <span className="scanner-laser" />
            </div>
            {activeCamera?.displayName && cameras.length > 1 && (
              <span className="scanner-lens-badge">{activeCamera.displayName}</span>
            )}
            <span className={`scanner-tap-tip ${lockedCode ? 'is-locked' : ''}`}>
              {lockedCode
                ? 'Đã nhận 1× · Đưa mã ra ngoài khung để quét thêm'
                : 'Lia thẳng vào mã · chạm để lấy nét'}
            </span>
          </div>
        )}

        {focusRing && (
          <span
            key={focusRing.key}
            className="scanner-focus-ring"
            style={{ left: `${focusRing.x}%`, top: `${focusRing.y}%` }}
            aria-hidden="true"
          />
        )}

        {status === 'starting' && (
          <div className="scanner-overlay-msg">
            <span className="ui-spinner" />
            <span>Đang khởi động camera sau...</span>
          </div>
        )}

        {status === 'error' && (
          <div className="scanner-overlay-msg scanner-overlay-error">
            <p>{errorMsg}</p>
            <button
              type="button"
              className="btn-secondary btn-sm"
              onClick={(e) => {
                e.stopPropagation();
                handleRetryCamera();
              }}
            >
              Thử mở lại camera
            </button>
          </div>
        )}
      </div>

      {status === 'active' && (torchSupported || cameras.length > 1 || zoomPresets.length >= 2) && (
        <div className="scanner-controls">
          {zoomPresets.length >= 2 && (
            <div className="scanner-zoom-group" role="group" aria-label="Thu phóng camera">
              {zoomPresets.map((preset) => {
                const isActive = Math.abs(currentZoom - preset) < 0.2;
                return (
                  <button
                    key={preset}
                    type="button"
                    className={`btn-secondary btn-sm scanner-zoom-btn ${isActive ? 'scanner-control-active' : ''}`}
                    onClick={() => handleSelectZoom(preset)}
                  >
                    {preset}x
                  </button>
                );
              })}
            </div>
          )}

          {torchSupported && (
            <button
              type="button"
              className={`btn-secondary btn-sm ${torchOn ? 'scanner-control-active' : ''}`}
              onClick={handleToggleTorch}
            >
              <FlashIcon size={15} />
              <span>{torchOn ? 'Tắt flash' : 'Đèn flash'}</span>
            </button>
          )}

          {cameras.length > 1 && (
            <button type="button" className="btn-secondary btn-sm" onClick={handleSwitchCamera}>
              <SwitchCameraIcon size={15} />
              <span>Đổi camera</span>
            </button>
          )}
        </div>
      )}

      {showManualFallback && (
        <form className="scanner-manual-form" onSubmit={handleManualSubmit}>
          <div className="search-input-wrap" style={{ flex: 1 }}>
            <BarcodeIcon size={16} />
            <input
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder={manualPlaceholder}
            />
          </div>
          <button type="submit" className="btn-secondary btn-sm">Gửi mã</button>
        </form>
      )}
    </div>
  );
}

export default CameraBarcodeView;
