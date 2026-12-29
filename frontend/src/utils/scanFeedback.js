/**
 * Chuẩn hóa mã quét phía trình duyệt + phản hồi âm thanh ("bíp") & rung
 * bằng Web Audio API (không cần file mp3 bên ngoài).
 */

const QR_PRODUCT_PATH_RE = /\/scan\/(?:products|components)\/([^/?#]+)/i;

export function extractScanCode(raw) {
  if (raw === null || raw === undefined) return '';
  const cleaned = String(raw).replace(/[\r\n\t]+/g, '').trim();
  if (!cleaned) return '';

  const match = cleaned.match(QR_PRODUCT_PATH_RE);
  if (match && match[1]) {
    try {
      return decodeURIComponent(match[1]).trim();
    } catch {
      return match[1].trim();
    }
  }
  return cleaned;
}

let sharedAudioCtx = null;

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function playTone(ctx, freq, startOffset, duration, gainLevel = 0.14) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset);
  gain.gain.setValueAtTime(gainLevel, ctx.currentTime + startOffset);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + startOffset + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(ctx.currentTime + startOffset);
  osc.stop(ctx.currentTime + startOffset + duration);
}

export function playScanBeep(type = 'success') {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (type === 'error') {
      playTone(ctx, 260, 0, 0.11, 0.16);
      playTone(ctx, 220, 0.14, 0.13, 0.16);
    } else {
      playTone(ctx, 1320, 0, 0.085, 0.14);
    }
  } catch {
    // Bỏ qua nếu trình duyệt chặn autoplay âm thanh
  }
}

export function triggerHaptic(type = 'success') {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(type === 'error' ? [90, 60, 90] : 65);
    }
  } catch {
    // ignore
  }
}
