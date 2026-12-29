import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import JsBarcode from 'jsbarcode';
import Modal from './Modal.jsx';
import { PrinterIcon, DownloadIcon, QrIcon, BarcodeIcon } from './Icons.jsx';

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function QRCodeModal({
  itemType,
  code,
  barcode,
  name,
  salePrice,
  defaultWarrantyMonths = 0,
  onClose,
}) {
  const qrCanvasRef = useRef(null);
  const barcodeCanvasRef = useRef(null);
  const [activeTab, setActiveTab] = useState('qr'); // 'qr' | 'barcode'
  const [publicUrl, setPublicUrl] = useState('');
  const [renderedBarcode, setRenderedBarcode] = useState('');
  const [barcodeFallbackNote, setBarcodeFallbackNote] = useState('');

  const barcodeValue = (barcode && String(barcode).trim()) || code;

  useEffect(() => {
    const basePath = (import.meta.env.BASE_URL || '/').replace(/\/$/, '');
    const url = `${window.location.origin}${basePath}/scan/${itemType}/${encodeURIComponent(code)}`;
    setPublicUrl(url);
    if (activeTab === 'qr' && qrCanvasRef.current) {
      QRCode.toCanvas(qrCanvasRef.current, url, { width: 240, margin: 2 }, () => {});
    }
  }, [itemType, code, activeTab]);

  useEffect(() => {
    if (activeTab !== 'barcode' || !barcodeCanvasRef.current || !barcodeValue) return;
    const opts = {
      format: 'CODE128',
      width: 2.1,
      height: 76,
      displayValue: true,
      fontSize: 15,
      margin: 12,
      background: '#ffffff',
      lineColor: '#111111',
    };
    try {
      JsBarcode(barcodeCanvasRef.current, barcodeValue, opts);
      setRenderedBarcode(barcodeValue);
      setBarcodeFallbackNote('');
    } catch {
      try {
        JsBarcode(barcodeCanvasRef.current, code, opts);
        setRenderedBarcode(code);
        setBarcodeFallbackNote(`Mã vạch chứa ký tự ngoài chuẩn Code-128, đã chuyển sang mã SP "${code}".`);
      } catch {
        setRenderedBarcode('');
        setBarcodeFallbackNote('Không thể tạo mã vạch 1D từ chuỗi ký tự này — vui lòng dùng tab Mã QR.');
      }
    }
  }, [activeTab, barcodeValue, code]);

  const activeCanvas = () => (activeTab === 'qr' ? qrCanvasRef.current : barcodeCanvasRef.current);
  const effectiveBarcode = renderedBarcode || code;

  const handleDownload = () => {
    if (activeTab === 'barcode' && !renderedBarcode) return;
    const canvas = activeCanvas();
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = activeTab === 'qr' ? `qr-${code}.png` : `barcode-${effectiveBarcode}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  const handlePrint = () => {
    if (activeTab === 'barcode' && !renderedBarcode) return;
    const canvas = activeCanvas();
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const printWindow = window.open('', '_blank', 'width=440,height=520');
    if (!printWindow) return;

    const safeName = escapeHtml(name || '');
    const safeCode = escapeHtml(activeTab === 'qr' ? code : effectiveBarcode);
    const priceText = salePrice !== undefined && salePrice !== null
      ? `${Number(salePrice).toLocaleString('vi-VN')} đ`
      : '';
    const warrantyText = Number(defaultWarrantyMonths) > 0
      ? `Bảo hành: ${defaultWarrantyMonths} tháng`
      : '';

    printWindow.document.write(`
      <html>
        <head><title>In tem — ${safeCode}</title></head>
        <body style="text-align:center; font-family: 'Times New Roman', Times, serif; padding: 20px;">
          <p style="font-size:15px; font-weight:700; margin:0 0 8px;">${safeName}</p>
          <img src="${dataUrl}" style="${activeTab === 'qr' ? 'width:220px;height:220px;' : 'max-width:300px;height:auto;'}" />
          ${activeTab === 'qr' ? `<p style="font-size:13px; color:#555; margin:6px 0 0;">${safeCode}</p>` : ''}
          ${priceText ? `<p style="font-size:16px; font-weight:700; margin:8px 0 0;">${escapeHtml(priceText)}</p>` : ''}
          ${warrantyText ? `<p style="font-size:12px; color:#333; margin:4px 0 0;">${escapeHtml(warrantyText)}</p>` : ''}
          <script>window.onload = () => { window.print(); };</script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  const canExport = activeTab === 'qr' || Boolean(renderedBarcode);

  return (
    <Modal title={`Tem mã — ${name || code}`} onClose={onClose} width={440}>
      <div className="qr-code-box">
        <div className="tabs" role="tablist" style={{ marginBottom: 4 }}>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'qr'}
            className={activeTab === 'qr' ? 'tab-active' : ''}
            onClick={() => setActiveTab('qr')}
          >
            <QrIcon size={14} /> Mã QR
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'barcode'}
            className={activeTab === 'barcode' ? 'tab-active' : ''}
            onClick={() => setActiveTab('barcode')}
          >
            <BarcodeIcon size={14} /> Mã vạch 1D
          </button>
        </div>

        {activeTab === 'qr' ? (
          <>
            <div className="qr-canvas-frame">
              <canvas ref={qrCanvasRef} />
            </div>
            <div className="qr-code-meta mono">{publicUrl}</div>
            <p className="qr-code-hint">
              Dán lên sản phẩm/kệ — khách quét xem giá &amp; thông tin, nhân viên quét bán hàng ở POS cũng tự nhận mã này.
            </p>
          </>
        ) : (
          <>
            <div className="qr-canvas-frame barcode-canvas-frame">
              <canvas ref={barcodeCanvasRef} />
            </div>
            <div className="qr-code-meta mono">
              {renderedBarcode
                ? (barcode && renderedBarcode === String(barcode).trim()
                  ? `Mã vạch sản phẩm: ${renderedBarcode}`
                  : `Mã vạch nội bộ từ mã SP: ${renderedBarcode}`)
                : 'Không thể mã hóa 1D'}
            </div>
            {barcodeFallbackNote && <p className="remote-pair-error">{barcodeFallbackNote}</p>}
            <p className="qr-code-hint">
              Dùng dán cho phụ tùng rời không có mã vạch hãng — quét nhanh bằng súng quét USB hoặc camera điện thoại tại POS.
            </p>
          </>
        )}

        <div className="form-actions" style={{ width: '100%', justifyContent: 'center' }}>
          <button type="button" className="btn-secondary" onClick={handlePrint} disabled={!canExport}>
            <PrinterIcon size={15} />
            <span>{activeTab === 'qr' ? 'In mã QR' : 'In tem mã vạch'}</span>
          </button>
          <button type="button" className="btn-primary" onClick={handleDownload} disabled={!canExport}>
            <DownloadIcon size={15} />
            <span>Tải ảnh PNG</span>
          </button>
        </div>
      </div>
    </Modal>
  );
}

export default QRCodeModal;
