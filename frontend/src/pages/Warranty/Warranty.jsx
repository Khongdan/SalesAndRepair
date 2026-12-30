import React, { useCallback, useEffect, useState } from 'react';
import Modal from '../../components/ui/Modal.jsx';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import Toast from '../../components/ui/Toast.jsx';
import StateBanner from '../../components/ui/StateBanner.jsx';
import WarrantyBadge from '../../components/ui/WarrantyBadge.jsx';
import BulkImportModal from '../../components/ui/BulkImportModal.jsx';
import {
  listWarranties,
  searchWarranty,
  createWarranty,
  deleteWarranty,
} from '../../services/warranty.service.js';
import {
  SearchIcon,
  WarrantyIcon,
  PlusIcon,
  UploadIcon,
  TrashIcon,
} from '../../components/ui/Icons.jsx';

const TYPE_LABEL = { SALE: 'Bán hàng', REPAIR: 'Sửa chữa' };

const EMPTY_FORM = {
  type: 'REPAIR',
  customerName: '',
  customerPhone: '',
  itemName: '',
  serialOrPlate: '',
  startDate: new Date().toISOString().slice(0, 10),
  warrantyMonths: 6,
  note: '',
};

function WarrantyFormModal({ onSubmit, onClose }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const handleChange = (field) => (e) => setForm((p) => ({ ...p, [field]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSubmit({
        ...form,
        warrantyMonths: Math.max(1, Number(form.warrantyMonths) || 1),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title="Thêm thông tin bảo hành" onClose={onClose} width={560}>
      <form className="entity-form" onSubmit={handleSubmit}>
        <div className="form-row">
          <label>
            Phân loại
            <select value={form.type} onChange={handleChange('type')}>
              <option value="REPAIR">Sửa chữa</option>
              <option value="SALE">Bán hàng</option>
            </select>
          </label>
          <label>
            Ngày bắt đầu
            <input type="date" value={form.startDate} onChange={handleChange('startDate')} />
          </label>
          <label>
            Thời hạn (tháng) *
            <input type="number" inputMode="numeric" min="1" value={form.warrantyMonths} onChange={handleChange('warrantyMonths')} required />
          </label>
        </div>
        <div className="form-row">
          <label>
            Tên khách hàng *
            <input value={form.customerName} onChange={handleChange('customerName')} placeholder="VD: Nguyễn Văn A" required />
          </label>
          <label>
            Số điện thoại
            <input type="tel" inputMode="tel" value={form.customerPhone} onChange={handleChange('customerPhone')} placeholder="VD: 0912345678" />
          </label>
        </div>
        <div className="form-row">
          <label>
            Sản phẩm / Xe bảo hành *
            <input value={form.itemName} onChange={handleChange('itemName')} placeholder="VD: Ắc quy GS - Honda Wave" required />
          </label>
          <label>
            Biển số / Số khung
            <input value={form.serialOrPlate} onChange={handleChange('serialOrPlate')} placeholder="VD: 59-P1 123.45" />
          </label>
        </div>
        <label>
          Ghi chú
          <textarea rows="2" value={form.note} onChange={handleChange('note')} placeholder="Điều kiện bảo hành hoặc ghi chú thêm..." />
        </label>
        <div className="form-actions">
          <button type="button" className="btn-secondary" onClick={onClose}>Hủy</button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? 'Đang lưu...' : 'Lưu bảo hành'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function Warranty() {
  const [keyword, setKeyword] = useState('');
  const [results, setResults] = useState([]);
  const [isSearchMode, setIsSearchMode] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [deletingItem, setDeletingItem] = useState(null);
  const [toast, setToast] = useState(null);

  const loadRecent = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await listWarranties(50);
      setResults(data);
      setIsSearchMode(false);
    } catch (err) {
      setError(err?.response?.data?.message || 'Không thể tải danh sách bảo hành');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRecent();
  }, [loadRecent]);

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!keyword.trim()) {
      loadRecent();
      return;
    }
    setLoading(true);
    setError('');
    try {
      const data = await searchWarranty(keyword.trim());
      setResults(data);
      setIsSearchMode(true);
    } catch (err) {
      setError(err?.response?.data?.message || 'Không thể tra cứu bảo hành');
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async (payload) => {
    try {
      await createWarranty(payload);
      setShowCreate(false);
      setToast({ type: 'success', message: 'Đã thêm bản ghi bảo hành thành công' });
      loadRecent();
    } catch (err) {
      setToast({ type: 'error', message: err?.response?.data?.message || 'Có lỗi xảy ra' });
    }
  };

  const handleDelete = async () => {
    try {
      await deleteWarranty(deletingItem.orderId);
      setDeletingItem(null);
      setToast({ type: 'success', message: 'Đã xóa bản ghi bảo hành' });
      if (isSearchMode && keyword.trim()) {
        const data = await searchWarranty(keyword.trim());
        setResults(data);
      } else {
        loadRecent();
      }
    } catch (err) {
      setDeletingItem(null);
      setToast({ type: 'error', message: err?.response?.data?.message || 'Không thể xóa bản ghi này' });
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Quản lý &amp; Tra cứu bảo hành</h1>
          <p className="page-subtitle">Tra cứu bảo hành theo SĐT/biển số, thêm mới nhanh hoặc nhập hàng loạt từ Excel/JSON.</p>
        </div>
        <div className="page-header-actions">
          <button type="button" className="btn-secondary" onClick={() => setShowImport(true)}>
            <UploadIcon size={16} />
            <span>Nhập Excel / JSON</span>
          </button>
          <button type="button" className="btn-primary" onClick={() => setShowCreate(true)}>
            <PlusIcon size={16} />
            <span>Thêm bảo hành</span>
          </button>
        </div>
      </div>

      <section className="studio-banner warranty-hero" aria-label="Tra cứu bảo hành nhanh">
        <div className="studio-eyebrow">
          <span className="studio-eyebrow-dot" />
          <span>TRA CỨU BẢO HÀNH NHANH</span>
        </div>
        <p>
          Nhập số điện thoại khách hàng, tên khách, biển số xe / số khung, hoặc mã đơn/phiếu bảo hành
          để lọc nhanh. Để trống để xem toàn bộ danh sách bảo hành gần đây.
        </p>

        <form className="filter-bar" onSubmit={handleSearch}>
          <div className="search-input-wrap">
            <SearchIcon size={17} />
            <input
              type="search"
              placeholder="VD: 0912345678, 59-P1 123.45, BH001, SO0001..."
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
            />
          </div>
          <button className="btn-primary" type="submit" disabled={loading}>
            <WarrantyIcon size={16} />
            <span>{loading ? 'Đang tra cứu...' : 'Tra cứu'}</span>
          </button>
          {isSearchMode && (
            <button type="button" className="btn-secondary" onClick={() => { setKeyword(''); loadRecent(); }}>
              Xem tất cả
            </button>
          )}
        </form>

        <div className="studio-banner-chips">
          <span className="studio-chip">SĐT khách hàng</span>
          <span className="studio-chip">Biển số / Số khung</span>
          <span className="studio-chip">Mã SO / RO / BH</span>
        </div>
      </section>

      {loading && <StateBanner type="loading" />}
      {!loading && error && <StateBanner type="error" message={error} />}

      {!loading && !error && results.length === 0 && (
        <StateBanner
          type="empty"
          message={isSearchMode
            ? 'Không tìm thấy lần mua hàng/sửa chữa nào có bảo hành khớp với từ khóa này'
            : 'Chưa có bản ghi bảo hành nào — bấm "Thêm bảo hành" hoặc "Nhập Excel / JSON" để bắt đầu'}
        />
      )}

      {!loading && !error && results.length > 0 && (
        <div className="table-wrap">
          <table className="data-table responsive-cards">
            <thead>
              <tr>
                <th>Loại</th>
                <th>Mã đơn / BH</th>
                <th>Khách hàng</th>
                <th>Số điện thoại</th>
                <th>Sản phẩm / Xe</th>
                <th>Bảo hành</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {results.map((r) => (
                <tr key={`${r.isManual ? 'M' : r.type}-${r.orderId}-${r.orderCode}`}>
                  <td data-label="Loại">
                    <span className={`badge badge-dot ${r.type === 'REPAIR' ? 'badge-warning' : 'badge-primary'}`}>
                      {TYPE_LABEL[r.type] || r.type}
                    </span>
                  </td>
                  <td data-label="Mã đơn / BH"><span className="code-pill">{r.orderCode}</span></td>
                  <td data-label="Khách hàng" data-card-primary="true"><strong>{r.customerName || 'Khách vãng lai'}</strong></td>
                  <td data-label="Số điện thoại" className="mono">{r.customerPhone || '—'}</td>
                  <td data-label="Sản phẩm / Xe">
                    <div>{r.itemName}</div>
                    {r.serialOrPlate && <div className="order-item-code">{r.serialOrPlate}</div>}
                  </td>
                  <td data-label="Bảo hành"><WarrantyBadge warrantyMonths={r.warrantyMonths} warrantyExpiry={r.warrantyExpiry} /></td>
                  {r.isManual ? (
                    <td className="table-actions">
                      <button
                        type="button"
                        className="btn-link btn-link-danger"
                        onClick={() => setDeletingItem(r)}
                      >
                        <TrashIcon size={14} /> Xóa
                      </button>
                    </td>
                  ) : <td className="table-actions table-actions-empty" />}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showCreate && (
        <WarrantyFormModal
          onSubmit={handleCreate}
          onClose={() => setShowCreate(false)}
        />
      )}

      {showImport && (
        <BulkImportModal
          entity="warranties"
          title="Nhập hàng loạt thông tin bảo hành"
          subtitle="Tải file Excel (.xlsx), JSON, CSV hoặc dán bảng. Nếu nhập Mã đơn/phiếu (SO.../RO...) đã có sẽ cập nhật thẳng, để trống sẽ tạo phiếu bảo hành mới (BH...)."
          onImported={(res) => {
            setToast({ type: 'success', message: `Đã nhập ${res.succeeded}/${res.total} bản ghi bảo hành` });
            loadRecent();
          }}
          onClose={() => setShowImport(false)}
        />
      )}

      {deletingItem && (
        <ConfirmDialog
          message={`Bạn có chắc muốn xóa bản ghi bảo hành "${deletingItem.orderCode}" của khách "${deletingItem.customerName}"?`}
          onConfirm={handleDelete}
          onCancel={() => setDeletingItem(null)}
        />
      )}

      {toast && <Toast type={toast.type} message={toast.message} onClose={() => setToast(null)} />}
    </div>
  );
}

export default Warranty;
