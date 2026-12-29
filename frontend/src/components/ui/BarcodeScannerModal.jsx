import React, { useState } from 'react';
import Modal from './Modal.jsx';
import CameraBarcodeView from './CameraBarcodeView.jsx';
import { playScanBeep, triggerHaptic } from '../../utils/scanFeedback.js';
import { CheckCircleIcon, AlertCircleIcon } from './Icons.jsx';

/**
 * Modal quét mã vạch/QR trực tiếp bằng camera của thiết bị đang mở web.
 *
 * Props:
 *  - mode: 'single' (quét 1 lần rồi tự đóng — dùng cho Form sản phẩm)
 *        | 'continuous' (quét liên tục nhiều món — dùng cho POS)
 *  - title: tiêu đề modal
 *  - subtitle: hướng dẫn ngắn
 *  - onDetected(code):
 *      - Trong chế độ 'single': gọi với mã đã chuẩn hóa rồi tự đóng modal.
 *      - Trong chế độ 'continuous': có thể async và trả về { ok, title, subtitle }.
 *  - onClose(): đóng modal
 */
function BarcodeScannerModal({
  mode = 'single',
  title = 'Quét mã vạch / mã QR',
  subtitle,
  onDetected,
  onClose,
}) {
  const [feedback, setFeedback] = useState(null);
  const [scanCount, setScanCount] = useState(0);

  const handleScan = async (code) => {
    if (mode === 'single') {
      playScanBeep('success');
      triggerHaptic('success');
      onDetected?.(code);
      onClose?.();
      return;
    }

    const res = await onDetected?.(code);
    const ok = res?.ok !== false;
    playScanBeep(ok ? 'success' : 'error');
    triggerHaptic(ok ? 'success' : 'error');
    if (ok) setScanCount((c) => c + 1);
    setFeedback({
      ok,
      title: res?.title || code,
      subtitle: res?.subtitle || '',
      code,
    });
  };

  return (
    <Modal title={title} onClose={onClose} width={520}>
      <div className="barcode-scanner-modal">
        {subtitle && <p className="scanner-hint">{subtitle}</p>}

        <CameraBarcodeView
          onScan={handleScan}
          cooldownMs={mode === 'single' ? 1200 : 1500}
          showManualFallback={mode === 'continuous'}
        />

        {mode === 'continuous' && feedback && (
          <div className={`scanner-feedback ${feedback.ok ? 'is-ok' : 'is-error'}`}>
            {feedback.ok ? <CheckCircleIcon size={18} /> : <AlertCircleIcon size={18} />}
            <div style={{ minWidth: 0 }}>
              <div className="scanner-feedback-title">{feedback.title}</div>
              {feedback.subtitle && <div className="scanner-feedback-sub">{feedback.subtitle}</div>}
            </div>
          </div>
        )}

        <div className="form-actions" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="scanner-counter">
            {mode === 'continuous'
              ? (scanCount > 0 ? `Đã thêm ${scanCount} lượt quét vào giỏ` : 'Đưa mã vạch hoặc mã QR vào khung ngắm')
              : 'Hỗ trợ mã vạch 1D trên hộp và mã QR cửa hàng'}
          </span>
          <button type="button" className="btn-primary btn-sm" onClick={onClose}>
            {mode === 'continuous' ? 'Xong' : 'Đóng'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

export default BarcodeScannerModal;
