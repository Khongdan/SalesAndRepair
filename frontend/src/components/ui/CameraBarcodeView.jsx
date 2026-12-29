import React, { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { extractScanCode } from '../../utils/scanFeedback.js';
import { FlashIcon, SwitchCameraIcon, BarcodeIcon } from './Icons.jsx';

const SUPPORTED_FORMATS = [
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.ITF,
  Html5QrcodeSupportedFormats.QR_CODE,
];

/**
 * Khung camera quét mã vạch 1D + mã QR dùng chung cho:
 *  - BarcodeScannerModal (POS quét trực tiếp & Form sản phẩm)
 *  - RemoteScanner (Trang điện thoại làm súng quét không dây cho máy tính)
 *
 * Hỗ trợ chống quét trùng cùng mã trong cooldownMs (mặc định 1.5 giây),
 * nút bật đèn flash (khi thiết bị hỗ trợ), đổi camera và nhập tay dự phòng.
 */
function CameraBarcodeView({
  onScan,
  cooldownMs = 1500,
  paused = false,
  showManualFallback = true,
  manualPlaceholder = 'Mã bị mờ? Gõ mã vạch hoặc mã SP rồi nhấn Enter...',
}) {
  const reactId = useId();
  const containerId = `barcode-reader-${reactId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const scannerRef = useRef(null);
  const startedRef = useRef(false);
  const lastScanRef = useRef({ code: '', at: 0 });
  const processingRef = useRef(false);
  const onScanRef = useRef(onScan);
  const pausedRef = useRef(paused);

  const [status, setStatus] = useState('starting'); // starting | active | error
  const [errorMsg, setErrorMsg] = useState('');
  const [cameras, setCameras] = useState([]);
  const [cameraIdx, setCameraIdx] = useState(-1); // -1 = dùng facingMode: environment
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [manualCode, setManualCode] = useState('');

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    let cancelled = false;
    const scanner = new Html5Qrcode(containerId, {
      formatsToSupport: SUPPORTED_FORMATS,
      verbose: false,
    });
    scannerRef.current = scanner;
    startedRef.current = false;
    setTorchSupported(false);
    setTorchOn(false);

    async function stopSafe() {
      if (!startedRef.current) return;
      startedRef.current = false;
      try {
        await scanner.stop();
      } catch {
        // ignore if already stopped
      }
      try {
        scanner.clear();
      } catch {
        // ignore
      }
    }

    async function start() {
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

      const cameraConfig = cameraIdx >= 0 && cameras[cameraIdx]
        ? cameras[cameraIdx].id
        : { facingMode: 'environment' };

      try {
        await scanner.start(
          cameraConfig,
          {
            fps: 12,
            qrbox: (viewfinderWidth, viewfinderHeight) => ({
              width: Math.min(Math.floor(viewfinderWidth * 0.84), 340),
              height: Math.min(Math.floor(viewfinderHeight * 0.56), 210),
            }),
            aspectRatio: 1.5,
          },
          async (decodedText) => {
            if (cancelled || pausedRef.current || processingRef.current) return;
            const normalized = extractScanCode(decodedText);
            if (!normalized) return;

            const now = Date.now();
            if (
              lastScanRef.current.code === normalized
              && now - lastScanRef.current.at < cooldownMs
            ) {
              return;
            }
            lastScanRef.current = { code: normalized, at: now };
            processingRef.current = true;
            try {
              await onScanRef.current?.(normalized, decodedText);
            } finally {
              processingRef.current = false;
            }
          },
          () => {
            // Bỏ qua lỗi frame chưa đọc được mã
          },
        );

        if (cancelled) {
          startedRef.current = true;
          await stopSafe();
          return;
        }

        startedRef.current = true;
        setStatus('active');

        // Kiểm tra hỗ trợ đèn flash (torch)
        try {
          const caps = scanner.getRunningTrackCameraCapabilities?.();
          const torch = caps?.torchFeature?.();
          if (torch && torch.isSupported()) {
            setTorchSupported(true);
          }
        } catch {
          // Thiết bị không hỗ trợ torch API
        }

        // Liệt kê danh sách camera (nếu chưa có) để cho phép chuyển đổi
        if (cameras.length === 0) {
          Html5Qrcode.getCameras()
            .then((list) => {
              if (!cancelled && Array.isArray(list) && list.length > 1) {
                setCameras(list);
              }
            })
            .catch(() => {});
        }
      } catch (err) {
        if (cancelled) return;
        setStatus('error');
        const msg = String(err?.message || err || '');
        if (msg.includes('NotAllowedError') || msg.includes('Permission')) {
          setErrorMsg('Bạn đã từ chối quyền mở camera. Hãy bật quyền camera cho trang này trong cài đặt trình duyệt rồi thử lại.');
        } else if (msg.includes('NotFoundError') || msg.includes('Requested device not found')) {
          setErrorMsg('Không tìm thấy camera trên thiết bị này. Bạn có thể dùng ô nhập mã thủ công hoặc kết nối điện thoại quét.');
        } else {
          setErrorMsg('Không thể khởi động camera. Kiểm tra xem có ứng dụng khác đang dùng camera không, hoặc nhập mã thủ công bên dưới.');
        }
      }
    }

    start();

    return () => {
      cancelled = true;
      stopSafe();
    };
  }, [containerId, cameraIdx, cooldownMs]);

  const handleToggleTorch = async () => {
    const scanner = scannerRef.current;
    if (!scanner || !startedRef.current) return;
    try {
      const torch = scanner.getRunningTrackCameraCapabilities?.()?.torchFeature?.();
      if (!torch || !torch.isSupported()) return;
      const next = !torchOn;
      await torch.apply(next);
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  const handleSwitchCamera = () => {
    if (cameras.length <= 1) return;
    setCameraIdx((prev) => (prev < 0 ? 0 : (prev + 1) % cameras.length));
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
      <div className={`scanner-stage ${status === 'active' ? 'is-active' : ''}`}>
        <div id={containerId} className="scanner-reader-el" />
        {status === 'starting' && (
          <div className="scanner-overlay-msg">
            <span className="ui-spinner" />
            <span>Đang khởi động camera...</span>
          </div>
        )}
        {status === 'error' && (
          <div className="scanner-overlay-msg scanner-overlay-error">
            <p>{errorMsg}</p>
          </div>
        )}
      </div>

      {status === 'active' && (torchSupported || cameras.length > 1) && (
        <div className="scanner-controls">
          {torchSupported && (
            <button
              type="button"
              className={`btn-secondary btn-sm ${torchOn ? 'scanner-control-active' : ''}`}
              onClick={handleToggleTorch}
            >
              <FlashIcon size={15} />
              <span>{torchOn ? 'Tắt đèn flash' : 'Bật đèn flash'}</span>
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
