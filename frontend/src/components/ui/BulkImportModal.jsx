import React, { useRef, useState } from 'react';
import Modal from './Modal.jsx';
import {
  downloadImportTemplate,
  previewImportData,
  executeImportData,
} from '../../services/import.service.js';
import {
  UploadIcon,
  DownloadIcon,
  FileSpreadsheetIcon,
  CodeIcon,
  TableIcon,
  CheckCircleIcon,
  AlertTriangleIcon,
  AlertCircleIcon,
} from './Icons.jsx';

const SAMPLE_JSON_BY_ENTITY = {
  products: [
    {
      productName: 'Nhớt Motul Silver 4T 10W40',
      categoryName: 'Xe máy',
      brand: 'Motul',
      model: 'Xe số phổ thông',
      importPrice: 85000,
      salePrice: 125000,
      quantity: 20,
      minStock: 5,
      unit: 'Chai',
      location: 'Kệ A1',
    },
  ],
  inventory: [
    { productCode: 'SP001', type: 'IMPORT', quantity: 10, reason: 'Nhập hàng đợt mới' },
    { productCode: 'SP002', type: 'ADJUST', quantity: 25, reason: 'Kiểm kê thực tế' },
  ],
  repairs: [
    {
      customerName: 'Nguyễn Văn Minh',
      customerPhone: '0912345678',
      deviceType: 'Xe máy',
      brand: 'Honda',
      model: 'Wave Alpha',
      imei: '59-P1 234.56',
      reportedIssue: 'Thay bố thắng trước và thay nhớt',
      status: 'Tiếp nhận',
      warrantyMonths: 3,
    },
  ],
  warranties: [
    {
      type: 'REPAIR',
      customerName: 'Lê Minh Tuấn',
      customerPhone: '0909111222',
      itemName: 'Thay ắc quy khô GS - Honda Air Blade',
      serialOrPlate: '59-X2 888.99',
      startDate: new Date().toISOString().slice(0, 10),
      warrantyMonths: 12,
      note: 'Bảo hành đổi mới',
    },
  ],
};

const INVENTORY_MODES = [
  { value: 'import', label: 'Nhập kho (mặc định)' },
  { value: 'export', label: 'Xuất kho' },
  { value: 'adjust', label: 'Kiểm kê / Điều chỉnh tồn' },
];

/**
 * Modal nhập hàng loạt dùng chung cho Sản phẩm, Kho hàng, Sửa chữa (nhập xe) và Bảo hành.
 * Hỗ trợ 3 cách nhập tiện lợi:
 *  1. Kéo thả / chọn file Excel (.xlsx), JSON (.json), CSV (.csv)
 *  2. Dán bảng copy trực tiếp từ Excel / Google Sheets / CSV
 *  3. Dán trực tiếp JSON
 * Luôn hiển thị bảng xem trước trước khi ghi vào CSDL + báo cáo kết quả chi tiết từng dòng.
 */
function BulkImportModal({ entity, title, subtitle, defaultMode = 'import', onImported, onClose }) {
  const [inputMode, setInputMode] = useState('file'); // 'file' | 'table' | 'json'
  const [inventoryMode, setInventoryMode] = useState(defaultMode);
  const [selectedFile, setSelectedFile] = useState(null);
  const [pasteText, setPasteText] = useState('');
  const [dragging, setDragging] = useState(false);

  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);
  const fileInputRef = useRef(null);

  const runPreview = async ({ file, text, format }) => {
    setError('');
    setResult(null);
    setParsing(true);
    try {
      const data = await previewImportData(entity, { file, text, format });
      if (!data.rows || data.rows.length === 0) {
        setError('Không tìm thấy dòng dữ liệu nào trong file/nội dung đã chọn');
        setPreview(null);
      } else {
        setPreview(data);
      }
    } catch (err) {
      setError(err?.response?.data?.message || 'Không thể đọc dữ liệu — kiểm tra lại định dạng file');
      setPreview(null);
    } finally {
      setParsing(false);
    }
  };

  const handleFileChosen = (file) => {
    if (!file) return;
    setSelectedFile(file);
    runPreview({ file });
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) handleFileChosen(file);
  };

  const handlePreviewText = () => {
    if (!pasteText.trim()) {
      setError('Vui lòng dán dữ liệu vào ô bên trên trước');
      return;
    }
    runPreview({ text: pasteText, format: inputMode === 'json' ? 'json' : 'table' });
  };

  const handleFillSampleJson = () => {
    const sample = SAMPLE_JSON_BY_ENTITY[entity] || [];
    const formatted = JSON.stringify(sample, null, 2);
    setPasteText(formatted);
    setError('');
  };

  const handleConfirmImport = async () => {
    if (!preview?.rows?.length) return;
    setError('');
    setImporting(true);
    try {
      const res = await executeImportData(entity, {
        rows: preview.rows,
        mode: entity === 'inventory' ? inventoryMode : undefined,
      });
      setResult(res);
      if (res.succeeded > 0) {
        onImported?.(res);
      }
    } catch (err) {
      setError(err?.response?.data?.message || 'Có lỗi xảy ra khi nhập dữ liệu');
    } finally {
      setImporting(false);
    }
  };

  const handleTemplateDownload = async (format) => {
    setError('');
    try {
      await downloadImportTemplate(entity, format);
    } catch {
      setError('Không thể tải file mẫu, vui lòng thử lại');
    }
  };

  const visibleCols = (preview?.columns || []).slice(0, 7);
  const previewRows = (preview?.rows || []).slice(0, 12);

  return (
    <Modal title={title || 'Nhập dữ liệu hàng loạt'} onClose={onClose} width={860}>
      <div className="bulk-import">
        {subtitle && <p className="bulk-import-subtitle">{subtitle}</p>}

        {/* Thanh tải file mẫu nhanh */}
        <div className="bulk-template-bar">
          <span className="bulk-template-label">File mẫu chuẩn:</span>
          <div className="bulk-template-actions">
            <button type="button" className="btn-secondary btn-sm" onClick={() => handleTemplateDownload('xlsx')}>
              <FileSpreadsheetIcon size={14} /> Tải mẫu Excel (.xlsx)
            </button>
            <button type="button" className="btn-secondary btn-sm" onClick={() => handleTemplateDownload('json')}>
              <CodeIcon size={14} /> Tải mẫu JSON (.json)
            </button>
            <button type="button" className="btn-secondary btn-sm" onClick={() => handleTemplateDownload('csv')}>
              <DownloadIcon size={14} /> Tải mẫu CSV
            </button>
          </div>
        </div>

        {/* Chế độ mặc định riêng cho Kho hàng */}
        {entity === 'inventory' && (
          <div className="bulk-mode-row">
            <span className="bulk-template-label">Chế độ mặc định (khi file không ghi cột Loại):</span>
            <div className="pill-filter-bar" style={{ marginBottom: 0 }}>
              {INVENTORY_MODES.map((m) => (
                <button
                  key={m.value}
                  type="button"
                  className={`pill-filter-btn ${inventoryMode === m.value ? 'active' : ''}`}
                  onClick={() => setInventoryMode(m.value)}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 3 cách nhập dữ liệu */}
        <div className="tabs" style={{ marginBottom: 14 }}>
          <button
            type="button"
            className={inputMode === 'file' ? 'tab-active' : ''}
            onClick={() => { setInputMode('file'); setError(''); }}
          >
            <UploadIcon size={15} /> Tải file (Excel / JSON / CSV)
          </button>
          <button
            type="button"
            className={inputMode === 'table' ? 'tab-active' : ''}
            onClick={() => { setInputMode('table'); setError(''); setPreview(null); setResult(null); }}
          >
            <TableIcon size={15} /> Dán từ Excel / Bảng tính
          </button>
          <button
            type="button"
            className={inputMode === 'json' ? 'tab-active' : ''}
            onClick={() => { setInputMode('json'); setError(''); setPreview(null); setResult(null); }}
          >
            <CodeIcon size={15} /> Dán JSON trực tiếp
          </button>
        </div>

        {inputMode === 'file' && (
          <div
            className={`bulk-dropzone ${dragging ? 'dragging' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click(); }}
          >
            <div className="bulk-dropzone-icon">
              <UploadIcon size={24} />
            </div>
            <div className="bulk-dropzone-title">
              {selectedFile ? selectedFile.name : 'Kéo thả file vào đây hoặc bấm để chọn file'}
            </div>
            <div className="bulk-dropzone-hint">
              Hỗ trợ Excel (.xlsx), JSON (.json), CSV (.csv) — tối đa 10MB. Tự nhận diện cột tiếng Việt &amp; tiếng Anh.
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xlsm,.json,.csv,.tsv,.txt"
              style={{ display: 'none' }}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) handleFileChosen(file);
              }}
            />
          </div>
        )}

        {(inputMode === 'table' || inputMode === 'json') && (
          <div className="entity-form">
            <label>
              {inputMode === 'json'
                ? 'Dán mảng JSON ([{ ... }, { ... }])'
                : 'Copy trực tiếp các dòng (gồm cả dòng tiêu đề) từ Excel / Google Sheets rồi dán vào đây'}
              <textarea
                rows={7}
                className="mono"
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder={inputMode === 'json'
                  ? '[\n  { ... }\n]'
                  : 'Tên cột 1\tTên cột 2\t...\nGiá trị 1\tGiá trị 2\t...'}
              />
            </label>
            <div className="form-actions" style={{ justifyContent: 'space-between', marginTop: 0 }}>
              {inputMode === 'json' ? (
                <button type="button" className="btn-link" onClick={handleFillSampleJson}>
                  Điền sẵn JSON mẫu
                </button>
              ) : <span />}
              <button type="button" className="btn-secondary btn-sm" disabled={parsing} onClick={handlePreviewText}>
                {parsing ? 'Đang đọc dữ liệu...' : 'Đọc & Xem trước dữ liệu'}
              </button>
            </div>
          </div>
        )}

        {parsing && (
          <div className="bulk-status-line">
            <span className="ui-spinner" style={{ width: 16, height: 16 }} />
            <span>Đang phân tích dữ liệu...</span>
          </div>
        )}

        {error && (
          <div className="login-error" style={{ marginTop: 12 }} role="alert">
            <AlertCircleIcon size={16} />
            <span>{error}</span>
          </div>
        )}

        {/* Bảng xem trước dữ liệu */}
        {preview && !result && (
          <div className="bulk-preview-section">
            <div className="bulk-preview-header">
              <strong>Xem trước dữ liệu ({preview.total} dòng)</strong>
              {preview.total > previewRows.length && (
                <span>Đang hiển thị {previewRows.length} dòng đầu tiên</span>
              )}
            </div>
            <div className="bulk-preview-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>#</th>
                    {visibleCols.map((c) => <th key={c.key}>{c.header}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {previewRows.map((row, idx) => (
                    <tr key={idx}>
                      <td className="mono">{idx + 1}</td>
                      {visibleCols.map((c) => (
                        <td key={c.key}>{row[c.key] !== '' && row[c.key] !== undefined ? String(row[c.key]) : '—'}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Kết quả sau khi nhập */}
        {result && (
          <div className={`bulk-result-box ${result.failed > 0 ? 'has-errors' : 'all-ok'}`}>
            <div className="bulk-result-title">
              {result.failed === 0
                ? <><CheckCircleIcon size={18} /> Nhập thành công toàn bộ {result.succeeded}/{result.total} dòng!</>
                : <><AlertTriangleIcon size={18} /> Đã nhập {result.succeeded}/{result.total} dòng ({result.failed} dòng bị bỏ qua do lỗi)</>}
            </div>
            <div className="bulk-result-meta">
              {result.created > 0 && <span className="badge badge-success">Thêm mới: {result.created}</span>}
              {result.updated > 0 && <span className="badge badge-info">Cập nhật: {result.updated}</span>}
              {result.failed > 0 && <span className="badge badge-danger">Lỗi: {result.failed}</span>}
            </div>
            {result.errors?.length > 0 && (
              <ul className="bulk-error-list">
                {result.errors.map((e, i) => (
                  <li key={i}><strong>Dòng {e.row}:</strong> {e.message}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="form-actions" style={{ marginTop: 18 }}>
          <button type="button" className="btn-secondary" onClick={onClose}>
            {result ? 'Đóng' : 'Hủy'}
          </button>
          {!result && (
            <button
              type="button"
              className="btn-primary"
              disabled={!preview?.rows?.length || importing || parsing}
              onClick={handleConfirmImport}
            >
              <UploadIcon size={15} />
              <span>{importing ? 'Đang nhập vào hệ thống...' : `Xác nhận nhập ${preview?.total || 0} dòng`}</span>
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}

export default BulkImportModal;
