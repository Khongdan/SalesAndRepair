import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import Modal from './Modal.jsx';
import { PrinterIcon, DownloadIcon } from './Icons.jsx';

function QRCodeModal({ itemType, code, name, onClose }) {
  const canvasRef = useRef(null);
  const [publicUrl, setPublicUrl] = useState('');

  useEffect(() => {
    const basePath = (import.meta.env.BASE_URL || '/').replace(/\/$/, '');
    const url = `${window.location.origin}${basePath}/scan/${itemType}/${encodeURIComponent(code)}`;
    setPublicUrl(url);
    if (canvasRef.current) {
      QRCode.toCanvas(canvasRef.current, url, { width: 240, margin: 2 }, () => {});
    }
  }, [itemType, code]);

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `qr-${code}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  const handlePrint = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const printWindow = window.open('', '_blank', 'width=420,height=520');
    if (!printWindow) return;
    printWindow.document.write(`
      <html>
        <head><title>In mã QR — ${code}</title></head>
        <body style="text-align:center; font-family: 'Times New Roman', Times, serif; padding: 24px;">
          <img src="${dataUrl}" style="width:240px;height:240px;" />
          <p style="font-size:16px; font-weight:700; margin-top:8px;">${name || ''}</p>
          <p style="font-size:13px; color:#555;">${code}</p>
          <script>window.onload = () => { window.print(); };</script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  return (
    <Modal title={`Mã QR — ${name || code}`} onClose={onClose} width={400}>
      <div className="qr-code-box">
        <div className="qr-canvas-frame">
          <canvas ref={canvasRef} />
        </div>
        <div className="qr-code-meta mono">{publicUrl}</div>
        <p className="qr-code-hint">
          Dán mã này lên sản phẩm/xe — khách chỉ cần mở camera điện thoại quét là xem
          được thông tin sản phẩm, không cần cài thêm ứng dụng nào.
        </p>
        <div className="form-actions" style={{ width: '100%', justifyContent: 'center' }}>
          <button type="button" className="btn-secondary" onClick={handlePrint}>
            <PrinterIcon size={15} />
            <span>In mã QR</span>
          </button>
          <button type="button" className="btn-primary" onClick={handleDownload}>
            <DownloadIcon size={15} />
            <span>Tải ảnh QR</span>
          </button>
        </div>
      </div>
    </Modal>
  );
}

export default QRCodeModal;
