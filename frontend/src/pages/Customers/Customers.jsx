import React, { useEffect, useState, useCallback } from 'react';
import Modal from '../../components/ui/Modal.jsx';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import Toast from '../../components/ui/Toast.jsx';
import StateBanner from '../../components/ui/StateBanner.jsx';
import WarrantyBadge from '../../components/ui/WarrantyBadge.jsx';
import {
  getCustomers,
  getCustomerHistory,
  createCustomer,
  updateCustomer,
  deleteCustomer,
} from '../../services/customer.service.js';
import {
  PlusIcon,
  SearchIcon,
  HistoryIcon,
  EditIcon,
  TrashIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from '../../components/ui/Icons.jsx';

const EMPTY_FORM = { fullName: '', phone: '', email: '', address: '', note: '' };

function getInitials(name) {
  if (!name) return 'KH';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function CustomerForm({ initial, onSubmit, onCancel }) {
  const [form, setForm] = useState(initial);
  const handleChange = (field) => (e) => setForm((prev) => ({ ...prev, [field]: e.target.value }));

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit(form);
  };

  return (
    <form className="entity-form" onSubmit={handleSubmit}>
      <label>
        Họ tên *
        <input value={form.fullName} onChange={handleChange('fullName')} required />
      </label>
      <div className="form-row">
        <label>
          Số điện thoại
          <input type="tel" inputMode="tel" value={form.phone} onChange={handleChange('phone')} />
        </label>
        <label>
          Email
          <input type="email" value={form.email} onChange={handleChange('email')} />
        </label>
      </div>
      <label>
        Địa chỉ
        <input value={form.address} onChange={handleChange('address')} />
      </label>
      <label>
        Ghi chú
        <textarea rows="2" value={form.note} onChange={handleChange('note')} />
      </label>
      <div className="form-actions">
        <button type="button" className="btn-secondary" onClick={onCancel}>Hủy</button>
        <button type="submit" className="btn-primary">Lưu thông tin</button>
      </div>
    </form>
  );
}

function CustomerHistory({ customer, onClose }) {
  const [history, setHistory] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getCustomerHistory(customer.CustomerID).then(setHistory).finally(() => setLoading(false));
  }, [customer.CustomerID]);

  return (
    <Modal title={`Lịch sử khách hàng — ${customer.FullName}`} onClose={onClose} width={720}>
      {loading && <StateBanner type="loading" />}
      {!loading && history && (
        <>
          <div className="customer-total-banner">
            <div>
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted)' }}>Tổng chi tiêu tích lũy</div>
              <div style={{ fontSize: 13, color: 'var(--color-text-secondary)', marginTop: 2 }}>
                {history.purchases.length} đơn mua hàng · {history.repairs.length} phiếu sửa chữa
              </div>
            </div>
            <strong>{Number(history.totalSpent).toLocaleString('vi-VN')} đ</strong>
          </div>

          <h3 className="order-section-title" style={{ marginTop: 0 }}>
            Lịch sử mua hàng <span className="order-count">{history.purchases.length}</span>
          </h3>
          {history.purchases.length === 0 ? (
            <StateBanner type="empty" message="Chưa có đơn mua hàng" />
          ) : (
            <table className="data-table responsive-cards">
              <thead><tr><th>Mã đơn</th><th>Ngày</th><th className="num">Thành tiền</th><th>Thanh toán</th><th>Bảo hành</th></tr></thead>
              <tbody>
                {history.purchases.map((p) => {
                  const remaining = Number(p.FinalAmount) - Number(p.PaidAmount || 0);
                  return (
                    <tr key={p.SalesOrderID}>
                      <td data-label="Mã đơn"><span className="code-pill">{p.SalesOrderCode}</span></td>
                      <td data-label="Ngày">{new Date(p.OrderDate).toLocaleDateString('vi-VN')}</td>
                      <td data-label="Thành tiền" className="num"><strong>{Number(p.FinalAmount).toLocaleString('vi-VN')} đ</strong></td>
                      <td data-label="Thanh toán">
                        {remaining > 0
                          ? <span className="badge badge-dot badge-danger">Nợ {remaining.toLocaleString('vi-VN')} đ</span>
                          : <span className="badge badge-dot badge-success">Đã trả đủ</span>}
                      </td>
                      <td data-label="Bảo hành">
                        {p.WarrantyExpiry
                          ? <WarrantyBadge warrantyMonths={1} warrantyExpiry={p.WarrantyExpiry} />
                          : <span className="badge badge-dot badge-warranty-NONE">Không bảo hành</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          <h3 className="order-section-title">
            Lịch sử sửa chữa <span className="order-count">{history.repairs.length}</span>
          </h3>
          {history.repairs.length === 0 ? (
            <StateBanner type="empty" message="Chưa có phiếu sửa chữa" />
          ) : (
            <table className="data-table responsive-cards">
              <thead><tr><th>Mã phiếu</th><th>Xe</th><th>Ngày nhận</th><th>Trạng thái</th><th>Thanh toán</th><th>Bảo hành</th></tr></thead>
              <tbody>
                {history.repairs.map((r) => {
                  const remaining = Number(r.TotalCost || 0) - Number(r.PaidAmount || 0);
                  return (
                    <tr key={r.RepairOrderID}>
                      <td data-label="Mã phiếu"><span className="code-pill">{r.RepairOrderCode}</span></td>
                      <td data-label="Xe">{[r.Brand, r.Model].filter(Boolean).join(' ') || '—'}</td>
                      <td data-label="Ngày nhận">{new Date(r.ReceivedDate).toLocaleDateString('vi-VN')}</td>
                      <td data-label="Trạng thái"><span className="badge badge-dot badge-info">{r.Status}</span></td>
                      <td data-label="Thanh toán">
                        {remaining > 0
                          ? <span className="badge badge-dot badge-danger">Nợ {remaining.toLocaleString('vi-VN')} đ</span>
                          : <span className="badge badge-dot badge-success">Đã trả đủ</span>}
                      </td>
                      <td data-label="Bảo hành"><WarrantyBadge warrantyMonths={r.WarrantyMonths} warrantyExpiry={r.WarrantyExpiry} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </>
      )}
    </Modal>
  );
}

function Customers() {
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const pageSize = 10;

  const [showForm, setShowForm] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [deletingCustomer, setDeletingCustomer] = useState(null);
  const [historyCustomer, setHistoryCustomer] = useState(null);
  const [toast, setToast] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await getCustomers({ page, pageSize, search });
      setCustomers(result.items);
      setTotal(result.total);
    } catch (err) {
      setError(err?.response?.data?.message || 'Không thể tải danh sách khách hàng');
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => { loadData(); }, [loadData]);

  const openCreate = () => { setEditingCustomer(null); setShowForm(true); };
  const openEdit = (c) => { setEditingCustomer(c); setShowForm(true); };

  const handleSubmit = async (form) => {
    try {
      if (editingCustomer) {
        await updateCustomer(editingCustomer.CustomerID, form);
        setToast({ type: 'success', message: 'Cập nhật khách hàng thành công' });
      } else {
        await createCustomer(form);
        setToast({ type: 'success', message: 'Thêm khách hàng thành công' });
      }
      setShowForm(false);
      loadData();
    } catch (err) {
      setToast({ type: 'error', message: err?.response?.data?.message || 'Có lỗi xảy ra' });
    }
  };

  const handleDelete = async () => {
    try {
      await deleteCustomer(deletingCustomer.CustomerID);
      setToast({ type: 'success', message: 'Đã xóa khách hàng' });
      setDeletingCustomer(null);
      loadData();
    } catch (err) {
      setToast({ type: 'error', message: err?.response?.data?.message || 'Có lỗi xảy ra' });
      setDeletingCustomer(null);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Khách hàng</h1>
          <p className="page-subtitle">Quản lý danh bạ khách hàng, công nợ và tra cứu lịch sử mua/sửa ({total} khách hàng).</p>
        </div>
        <button type="button" className="btn-primary" onClick={openCreate}>
          <PlusIcon size={16} />
          <span>Thêm khách hàng</span>
        </button>
      </div>

      <div className="filter-bar">
        <div className="search-input-wrap">
          <SearchIcon size={16} />
          <input
            type="search"
            placeholder="Tìm tên, SĐT hoặc mã khách..."
            value={search}
            onChange={(e) => { setPage(1); setSearch(e.target.value); }}
          />
        </div>
      </div>

      {loading && <StateBanner type="loading" />}
      {!loading && error && <StateBanner type="error" message={error} />}
      {!loading && !error && customers.length === 0 && <StateBanner type="empty" />}

      {!loading && !error && customers.length > 0 && (
        <>
          <div className="table-wrap">
            <table className="data-table responsive-cards">
              <thead>
                <tr><th>Mã KH</th><th>Khách hàng</th><th>Số điện thoại</th><th>Email</th><th></th></tr>
              </thead>
              <tbody>
                {customers.map((c) => (
                  <tr key={c.CustomerID}>
                    <td data-label="Mã KH"><span className="code-pill">{c.CustomerCode}</span></td>
                    <td data-label="Khách hàng" data-card-primary="true">
                      <div className="customer-cell">
                        <span className="user-avatar user-avatar-sm">{getInitials(c.FullName)}</span>
                        <strong>{c.FullName}</strong>
                      </div>
                    </td>
                    <td data-label="Số điện thoại" className="mono">{c.Phone || '—'}</td>
                    <td data-label="Email">{c.Email || '—'}</td>
                    <td className="table-actions">
                      <button type="button" className="btn-link" onClick={() => setHistoryCustomer(c)}>
                        <HistoryIcon size={14} /> Lịch sử
                      </button>
                      <button type="button" className="btn-link" onClick={() => openEdit(c)}>
                        <EditIcon size={14} /> Sửa
                      </button>
                      <button type="button" className="btn-link btn-link-danger" onClick={() => setDeletingCustomer(c)}>
                        <TrashIcon size={14} /> Xóa
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="pagination">
            <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              <ChevronLeftIcon size={15} /> Trước
            </button>
            <span>Trang {page} / {totalPages}</span>
            <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
              Sau <ChevronRightIcon size={15} />
            </button>
          </div>
        </>
      )}

      {showForm && (
        <Modal title={editingCustomer ? 'Sửa khách hàng' : 'Thêm khách hàng'} onClose={() => setShowForm(false)}>
          <CustomerForm
            initial={editingCustomer ? {
              fullName: editingCustomer.FullName,
              phone: editingCustomer.Phone || '',
              email: editingCustomer.Email || '',
              address: editingCustomer.Address || '',
              note: editingCustomer.Note || '',
            } : EMPTY_FORM}
            onSubmit={handleSubmit}
            onCancel={() => setShowForm(false)}
          />
        </Modal>
      )}

      {deletingCustomer && (
        <ConfirmDialog
          message={`Bạn có chắc muốn xóa khách hàng "${deletingCustomer.FullName}"?`}
          onConfirm={handleDelete}
          onCancel={() => setDeletingCustomer(null)}
        />
      )}

      {historyCustomer && (
        <CustomerHistory customer={historyCustomer} onClose={() => setHistoryCustomer(null)} />
      )}

      {toast && <Toast type={toast.type} message={toast.message} onClose={() => setToast(null)} />}
    </div>
  );
}

export default Customers;
