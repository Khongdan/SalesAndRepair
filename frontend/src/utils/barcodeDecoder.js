/**
 * Bộ giải mã lai (Hybrid Barcode Decoder) hiệu năng cao, KHÔNG hạ độ phân giải xuống CSS pixels:
 *  - Tầng 1 (Android Chrome / Edge / macOS / ChromeOS): dùng trực tiếp Native `BarcodeDetector`
 *    (Google ML Kit / Apple Vision) đọc thẳng từ phần tử `<video>` ở độ phân giải gốc Full HD.
 *  - Tầng 2 (iOS Safari / Firefox / Windows): dùng `zxing-wasm` (C++ zxing-cpp WebAssembly
 *    đóng gói cục bộ qua Vite, không phụ thuộc CDN), quét toàn khung ở độ phân giải cao với
 *    `tryHarder`, `tryRotate`, `tryInvert`, `tryDownscale`.
 */

export const SUPPORTED_NATIVE_FORMATS = [
  'ean_13',
  'ean_8',
  'upc_a',
  'upc_e',
  'code_128',
  'code_39',
  'itf',
  'qr_code',
];

const REQUIRED_NATIVE_CORE_FORMATS = ['qr_code', 'ean_13', 'code_128'];

export const SUPPORTED_ZXING_FORMATS = [
  'EAN13',
  'EAN8',
  'UPCA',
  'UPCE',
  'Code128',
  'Code39',
  'ITF',
  'QRCode',
];

const ZXING_TO_NATIVE_FORMAT = {
  EAN13: 'ean_13',
  'EAN-13': 'ean_13',
  EAN8: 'ean_8',
  'EAN-8': 'ean_8',
  UPCA: 'upc_a',
  'UPC-A': 'upc_a',
  UPCE: 'upc_e',
  'UPC-E': 'upc_e',
  Code128: 'code_128',
  'Code 128': 'code_128',
  Code39: 'code_39',
  'Code 39': 'code_39',
  Code39Std: 'code_39',
  Code39Ext: 'code_39',
  ITF: 'itf',
  ITF14: 'itf',
  'ITF-14': 'itf',
  QRCode: 'qr_code',
  'QR Code': 'qr_code',
  QRCodeModel1: 'qr_code',
  QRCodeModel2: 'qr_code',
};

function normalizeFormatName(fmt) {
  if (!fmt) return '';
  if (ZXING_TO_NATIVE_FORMAT[fmt]) return ZXING_TO_NATIVE_FORMAT[fmt];
  return String(fmt).toLowerCase().replace(/-/g, '_');
}

function pickBestDetection(detections) {
  if (!Array.isArray(detections) || detections.length === 0) return null;
  if (detections.length === 1) return detections[0];

  let best = detections[0];
  let maxArea = 0;
  for (const item of detections) {
    const box = item?.boundingBox;
    const area = box ? Math.abs((box.width || 0) * (box.height || 0)) : 0;
    if (area > maxArea) {
      maxArea = area;
      best = item;
    }
  }
  return best;
}

function createCanvasFrameGrabber({ initialMaxEdge = 1440 } = {}) {
  let canvas = null;
  let ctx = null;
  let maxEdge = initialMaxEdge;

  return {
    grab(videoEl) {
      const vw = videoEl?.videoWidth || 0;
      const vh = videoEl?.videoHeight || 0;
      if (vw <= 0 || vh <= 0) return null;

      const longEdge = Math.max(vw, vh);
      const scale = longEdge > maxEdge ? maxEdge / longEdge : 1;
      const tw = Math.max(1, Math.round(vw * scale));
      const th = Math.max(1, Math.round(vh * scale));

      if (!canvas) {
        canvas = document.createElement('canvas');
        ctx = canvas.getContext('2d', { willReadFrequently: true });
      }
      if (!ctx) return null;

      if (canvas.width !== tw || canvas.height !== th) {
        canvas.width = tw;
        canvas.height = th;
      }
      ctx.drawImage(videoEl, 0, 0, vw, vh, 0, 0, tw, th);
      return ctx.getImageData(0, 0, tw, th);
    },
    stepDownResolution() {
      if (maxEdge > 1080) {
        maxEdge = 1080;
      }
    },
    dispose() {
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
      }
      canvas = null;
      ctx = null;
    },
  };
}

async function defaultZxingLoader() {
  const mod = await import('./zxingWasmLoader.js');
  return mod.loadLocalZxingReader();
}

export async function createBarcodeDecoder({
  preferNative = true,
  nativeDetectorClass = typeof window !== 'undefined' ? window.BarcodeDetector : undefined,
  zxingLoader = defaultZxingLoader,
  frameGrabber = null,
} = {}) {
  let nativeDetector = null;

  if (preferNative && typeof nativeDetectorClass === 'function') {
    try {
      const supported = typeof nativeDetectorClass.getSupportedFormats === 'function'
        ? await nativeDetectorClass.getSupportedFormats()
        : SUPPORTED_NATIVE_FORMATS;
      const supportedSet = new Set(Array.isArray(supported) ? supported : []);
      const hasCoreFormats = REQUIRED_NATIVE_CORE_FORMATS.every((f) => supportedSet.has(f));
      if (hasCoreFormats) {
        const usableFormats = SUPPORTED_NATIVE_FORMATS.filter((f) => supportedSet.has(f));
        nativeDetector = new nativeDetectorClass({ formats: usableFormats });
      }
    } catch {
      nativeDetector = null;
    }
  }

  let zxingModule = null;
  let zxingLoadingPromise = null;
  const grabber = frameGrabber
    ? { grab: frameGrabber, stepDownResolution: () => {}, dispose: () => {} }
    : createCanvasFrameGrabber();

  const ensureZxing = async () => {
    if (zxingModule) return zxingModule;
    if (!zxingLoadingPromise) {
      zxingLoadingPromise = zxingLoader()
        .then((mod) => {
          zxingModule = mod;
          return mod;
        })
        .catch((err) => {
          zxingLoadingPromise = null;
          throw err;
        });
    }
    return zxingLoadingPromise;
  };

  if (!nativeDetector) {
    await ensureZxing();
  }

  const state = {
    engine: nativeDetector ? 'native' : 'zxing-wasm',
    slowFrames: 0,
  };

  const detectWithZxing = async (videoEl) => {
    const mod = await ensureZxing();
    const imageData = grabber.grab(videoEl);
    if (!imageData) return null;

    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const results = await mod.readBarcodes(imageData, {
      formats: SUPPORTED_ZXING_FORMATS,
      tryHarder: true,
      tryRotate: true,
      tryInvert: true,
      tryDownscale: true,
      maxNumberOfSymbols: 1,
    });
    const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
    if (elapsed > 140) {
      state.slowFrames += 1;
      if (state.slowFrames >= 3) {
        grabber.stepDownResolution();
      }
    }

    if (!Array.isArray(results) || results.length === 0) return null;
    const hit = results.find((r) => r && r.isValid !== false && r.text);
    if (!hit) return null;

    return {
      rawValue: hit.text,
      format: normalizeFormatName(hit.format),
      position: hit.position || null,
    };
  };

  return {
    get engine() {
      return state.engine;
    },
    async detect(videoEl) {
      if (!videoEl || !videoEl.videoWidth || !videoEl.videoHeight) return null;
      if (typeof videoEl.readyState === 'number' && videoEl.readyState < 2) return null;

      if (nativeDetector && state.engine === 'native') {
        try {
          const hits = await nativeDetector.detect(videoEl);
          const best = pickBestDetection(hits);
          if (!best?.rawValue) return null;
          return {
            rawValue: best.rawValue,
            format: normalizeFormatName(best.format),
            cornerPoints: best.cornerPoints || null,
          };
        } catch {
          // Nếu native BarcodeDetector gặp lỗi driver/GPU -> tự chuyển sang zxing-wasm
          nativeDetector = null;
          state.engine = 'zxing-wasm';
        }
      }

      return detectWithZxing(videoEl);
    },
    dispose() {
      grabber.dispose();
    },
  };
}
