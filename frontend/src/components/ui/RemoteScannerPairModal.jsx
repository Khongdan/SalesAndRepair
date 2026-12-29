import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import Modal from './Modal.jsx';
import { CopyIcon, CheckIcon, SmartphoneIcon, SwitchCameraIcon } from './Icons.jsx';

/**
 * Modal hiển thị mã QR ghép đôi để biến điện thoại thành máy quét không dây
 * bắn sản phẩm thẳng vào giỏ hàng đang mở trên máy tính.
 */
function RemoteScannerPairModal({
  pairUrl,
  phoneCount = 0,
  remoteScanCount = 0,
  connecting = false,
  error = '',
  onRefreshSession,
  onDisconnect,
  onMinimize,
}) {
  const canvasRef = useRef(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!pairUrl || !canvasRef.current) return;
    QRCode.toCanvas(canvasRef.current, pairUrl, { width: 220, margin: 2 }, () => {});
  }, [pairUrl]);

  const handleCopy = async () => {
    if (!pairUrl) return;
    try {
      await navigator.clipboard.writeText(pairUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <Modal title="Kết nối điện thoại làm máy quét" onClose={onMinimize} width={450}>
      <div className="remote-pair-box">
        <div className={`remote-pair-status ${phoneCount > 0 ? 'is-connected' : 'is-waiting'}`}>
          <SmartphoneIcon size={16} />
          <span>
            {connecting
              ? 'Đang tạo phiên kết nối...'
              : (phoneCount > 0
                ? `Đã kết nối ${phoneCount} điện thoại${remoteScanCount > 0 ? ` · ${remoteScanCount} lượt quét` : ''}`
                : 'Đang chờ điện thoại quét mã ghép đôi...')}
          </span>
        </div>

        {error && <p className="remote-pair-error">{error}</p>}

        {pairUrl && (
          <>
            <div className="qr-canvas-frame">
              <canvas ref={canvasRef} />
            </div>

            <div className="remote-pair-url-row">
              <span className="qr-code-meta mono" style={{ flex: 1, margin: 0 }}>{pairUrl}</span>
              <button type="button" className="btn-secondary btn-sm" onClick={handleCopy}>
                {copied ? <><CheckIcon size={14} /> Đã chép</> : <><CopyIcon size={14} /> Chép</>}
              </button>
            </div>
          </>
        )}

        <ol className="remote-pair-steps">
          <li>Mở camera điện thoại (cùng mạng Tailscale / HTTPS cửa hàng) và quét mã QR trên.</li>
          <li>Bấm <strong>Thu gọn (giữ kết nối)</strong> để tiếp tục thao tác giỏ hàng trên máy tính.</li>
          <li>Lia điện thoại qua mã vạch / mã QR sản phẩm — món sẽ tự nhảy thẳng vào giỏ.</li>
        </ol>

        <div className="form-actions" style={{ width: '100%', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn-secondary btn-sm" onClick={onRefreshSession} disabled={connecting}>
              <SwitchCameraIcon size={14} />
              <span>Mã mới</span>
            </button>
            <button type="button" className="btn-link btn-link-danger" onClick={onDisconnect}>
              Ngắt kết nối
            </button>
          </div>
          <button type="button" className="btn-primary btn-sm" onClick={onMinimize}>
            Thu gọn (giữ kết nối)
          </button>
        </div>
      </div>
    </Modal>
  );
}

export default RemoteScannerPairModal;
