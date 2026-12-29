import zxingWasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';

let readyPromise = null;

/**
 * Tải module zxing-wasm (C++ WebAssembly) sử dụng file .wasm được Vite đóng gói cục bộ,
 * tuyệt đối không phụ thuộc CDN bên ngoài (hoạt động ổn định qua LAN / Tailscale / DuckDNS).
 */
export function loadLocalZxingReader() {
  if (!readyPromise) {
    readyPromise = (async () => {
      const mod = await import('zxing-wasm/reader');
      await mod.prepareZXingModule({
        overrides: {
          locateFile: (path, prefix) => (path.endsWith('.wasm') ? zxingWasmUrl : prefix + path),
        },
        fireImmediately: true,
      });
      return mod;
    })().catch((err) => {
      readyPromise = null;
      throw err;
    });
  }
  return readyPromise;
}
