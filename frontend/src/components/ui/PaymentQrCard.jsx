import React, { useEffect, useState } from 'react';
import ClickableImage from './ClickableImage.jsx';
import { BankIcon, CopyIcon, CheckIcon, AlertTriangleIcon } from './Icons.jsx';

function money(n) {
  return `${Number(n || 0).toLocaleString('vi-VN')} đ`;
}

function PaymentQrCard({ src, amount, content, store }) {
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => { setFailed(false); }, [src]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard blocked on non-HTTPS origins
    }
  };

  if (!src || failed) {
    return (
      <div className="pay-qr-empty">
        <AlertTriangleIcon size={18} />
        <span>
          {failed
            ? 'Không tải được ảnh QR — kiểm tra lại ảnh QR hoặc thông tin ngân hàng trong Cài đặt > Thông tin cửa hàng.'
            : 'Cửa hàng chưa cấu hình QR nhận thanh toán — vào Cài đặt > Thông tin cửa hàng để thêm ảnh QR.'}
        </span>
      </div>
    );
  }

  return (
    <div className="pay-qr-card">
      <div className="pay-qr-frame">
        <ClickableImage
          src={src}
          alt="QR chuyển khoản"
          className="pay-qr-img"
        />
        <img src={src} alt="" style={{ display: 'none' }} onError={() => setFailed(true)} />
      </div>

      <div className="pay-qr-info">
        <div className="pay-qr-title">
          <BankIcon size={15} />
          <span>Quét mã để chuyển khoản</span>
        </div>
        <div className="pay-qr-amount num-tabular">{money(amount)}</div>

        {(store?.PaymentQrAccountName || store?.PaymentQrAccountNumber) && (
          <div className="pay-qr-account">
            {store.PaymentQrAccountName && <span>{store.PaymentQrAccountName}</span>}
            {store.PaymentQrAccountNumber && (
              <span className="pay-qr-account-number mono">{store.PaymentQrAccountNumber}</span>
            )}
          </div>
        )}

        <div className="pay-qr-row">
          <span>Nội dung CK: <strong className="mono">{content}</strong></span>
          <button type="button" className="pay-qr-copy" onClick={handleCopy}>
            {copied ? <><CheckIcon size={13} /> Đã chép</> : <><CopyIcon size={13} /> Sao chép</>}
          </button>
        </div>
        <p className="pay-qr-hint">Bấm vào mã QR để phóng to. Chỉ xác nhận khi đã thấy tiền về tài khoản.</p>
      </div>
    </div>
  );
}

export default PaymentQrCard;
