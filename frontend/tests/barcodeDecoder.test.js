import test from 'node:test';
import assert from 'node:assert/strict';

import { createBarcodeDecoder } from '../src/utils/barcodeDecoder.js';

test('createBarcodeDecoder dùng native BarcodeDetector khi trình duyệt hỗ trợ đủ QR + EAN-13 + Code128', async () => {
  const detectedInputs = [];
  class FakeNativeDetector {
    static async getSupportedFormats() {
      return ['qr_code', 'ean_13', 'ean_8', 'upc_a', 'code_128', 'code_39', 'itf'];
    }
    constructor(opts) {
      this.formats = opts.formats;
    }
    async detect(source) {
      detectedInputs.push(source);
      return [
        { rawValue: '8936000001076', format: 'ean_13', boundingBox: { width: 200, height: 80 } },
      ];
    }
  }

  let wasmLoaded = false;
  const decoder = await createBarcodeDecoder({
    nativeDetectorClass: FakeNativeDetector,
    zxingLoader: async () => {
      wasmLoaded = true;
      return { readBarcodes: async () => [] };
    },
  });

  assert.equal(decoder.engine, 'native');
  assert.equal(wasmLoaded, false);

  const fakeVideo = { videoWidth: 1920, videoHeight: 1080, readyState: 4 };
  const result = await decoder.detect(fakeVideo);
  assert.equal(result?.rawValue, '8936000001076');
  assert.equal(result?.format, 'ean_13');
  // Native BarcodeDetector phải nhận trực tiếp <video> (không hạ độ phân giải xuống canvas nhỏ)
  assert.equal(detectedInputs[0], fakeVideo);
});

test('createBarcodeDecoder tự chuyển sang zxing-wasm khi native BarcodeDetector chỉ hỗ trợ QR mà thiếu mã vạch 1D', async () => {
  class QrOnlyNativeDetector {
    static async getSupportedFormats() {
      return ['qr_code'];
    }
    async detect() {
      return [];
    }
  }

  let receivedOptions = null;
  const decoder = await createBarcodeDecoder({
    nativeDetectorClass: QrOnlyNativeDetector,
    zxingLoader: async () => ({
      readBarcodes: async (_imageData, opts) => {
        receivedOptions = opts;
        return [{ text: 'SP00123', format: 'Code128' }];
      },
    }),
    frameGrabber: () => ({ width: 1280, height: 720, data: new Uint8ClampedArray(1280 * 720 * 4) }),
  });

  assert.equal(decoder.engine, 'zxing-wasm');
  const result = await decoder.detect({ videoWidth: 1920, videoHeight: 1080, readyState: 4 });
  assert.equal(result?.rawValue, 'SP00123');
  assert.equal(result?.format, 'code_128');
  assert.equal(receivedOptions.tryHarder, true);
  assert.equal(receivedOptions.tryRotate, true);
  assert.equal(receivedOptions.tryDownscale, true);
});

test('createBarcodeDecoder tự fallback sang zxing-wasm nếu native detect gặp lỗi runtime', async () => {
  class CrashingNativeDetector {
    static async getSupportedFormats() {
      return ['qr_code', 'ean_13', 'code_128'];
    }
    async detect() {
      throw new Error('GPU context lost');
    }
  }

  const decoder = await createBarcodeDecoder({
    nativeDetectorClass: CrashingNativeDetector,
    zxingLoader: async () => ({
      readBarcodes: async () => [{ text: '8934563138165', format: 'EAN-13' }],
    }),
    frameGrabber: () => ({ width: 1280, height: 720, data: new Uint8ClampedArray(4) }),
  });

  assert.equal(decoder.engine, 'native');
  const result = await decoder.detect({ videoWidth: 1280, videoHeight: 720, readyState: 4 });
  assert.equal(decoder.engine, 'zxing-wasm');
  assert.equal(result?.rawValue, '8934563138165');
  assert.equal(result?.format, 'ean_13');
});

test('createBarcodeDecoder giải mã thật bằng zxing-wasm C++ WASM từ ảnh QR sinh ra bởi thư viện qrcode', async () => {
  const fs = await import('node:fs/promises');
  const { fileURLToPath } = await import('node:url');
  const QRCode = (await import('qrcode')).default;
  const zxingReader = await import('zxing-wasm/reader');

  // Nạp file zxing_reader.wasm cục bộ trong node_modules cho môi trường Node test
  const wasmPath = fileURLToPath(new URL('../node_modules/zxing-wasm/dist/reader/zxing_reader.wasm', import.meta.url));
  const wasmBinary = await fs.readFile(wasmPath);
  await zxingReader.prepareZXingModule({
    overrides: { wasmBinary },
    fireImmediately: true,
  });

  // Vẽ ma trận QR thật (https://shop-khongdan.duckdns.org/scan/products/SP007) thành mảng RGBA
  const payload = 'https://shop-khongdan.duckdns.org/scan/products/SP007';
  const qr = QRCode.create(payload, { errorCorrectionLevel: 'M' });
  const modules = qr.modules.size;
  const scale = 6;
  const margin = 4;
  const size = (modules + margin * 2) * scale;
  const data = new Uint8ClampedArray(size * size * 4);
  data.fill(255);

  for (let row = 0; row < modules; row += 1) {
    for (let col = 0; col < modules; col += 1) {
      if (!qr.modules.get(row, col)) continue;
      for (let dy = 0; dy < scale; dy += 1) {
        for (let dx = 0; dx < scale; dx += 1) {
          const x = (col + margin) * scale + dx;
          const y = (row + margin) * scale + dy;
          const idx = (y * size + x) * 4;
          data[idx] = 0;
          data[idx + 1] = 0;
          data[idx + 2] = 0;
          data[idx + 3] = 255;
        }
      }
    }
  }

  const decoder = await createBarcodeDecoder({
    preferNative: false,
    zxingLoader: async () => zxingReader,
    frameGrabber: () => ({ width: size, height: size, data }),
  });

  const hit = await decoder.detect({ videoWidth: size, videoHeight: size, readyState: 4 });
  assert.equal(decoder.engine, 'zxing-wasm');
  assert.equal(hit?.rawValue, payload);
  assert.equal(hit?.format, 'qr_code');
});

