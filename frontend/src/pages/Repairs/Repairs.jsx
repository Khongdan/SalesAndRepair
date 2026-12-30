import React, { useEffect, useState, useCallback, useRef } from 'react';
import Modal from '../../components/ui/Modal.jsx';
import Toast from '../../components/ui/Toast.jsx';
import StateBanner from '../../components/ui/StateBanner.jsx';
import WarrantyBadge from '../../components/ui/WarrantyBadge.jsx';
import ImageUploadField from '../../components/ui/ImageUploadField.jsx';
import BulkImportModal from '../../components/ui/BulkImportModal.jsx';
import RepairDetailModal from './RepairDetailModal.jsx';
import { getAllCustomers } from '../../services/customer.service.js';
import { getDevicesByCustomer } from '../../services/device.service.js';
import { getRepairOrders, createRepairOrder, updateRepairStatus } from '../../services/repairOrder.service.js';
import {
  PlusIcon,
  CameraIcon,
  CheckIcon,
  UploadIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from '../../components/ui/Icons.jsx';

const STATUS_OPTIONS = ['Tiếp nhận', 'Đang sửa', 'Đã sửa xong', 'Đã giao khách'];
const DEVICE_TYPE_OPTIONS = ['Xe máy', 'Xe đạp', 'Xe đạp điện', 'Khác'];

function statusSelectClass(status) {
  if (status === 'Tiếp nhận') return 'status-select-received';
  if (status === 'Đang sửa') return 'status-select-repairing';
  if (status === 'Đã sửa xong') return 'status-select-done';
  if (status === 'Đã giao khách') return 'status-select-delivered';
  return '';
}

const EMPTY_ORDER_FORM = {
  isWalkIn: false, customerId: '', customerName: '', customerPhone: '',
  deviceId: '', useNewDevice: true,
  device: { deviceType: 'Xe máy', imei: '', note: '' },
  imageUrl: '',
  initialCondition: '', reportedIssue: '', accessories: '', note: '',
};

function CreateRepairForm({ onSubmit, onCancel }) {
  const [form, setForm] = useState(EMPTY_ORDER_FORM);
  const [customers, setCustomers] = useState([]);
  const [devices, setDevices] = useState([]);
  const [isCustomDeviceType, setIsCustomDeviceType] = useState(false);
  const [photoChoice, setPhotoChoice] = useState('ask');
  const photoRef = useRef(null);

  useEffect(() => {
    getAllCustomers().then(setCustomers).catch(() => {});
  }, []);

  useEffect(() => {
    if (form.customerId) {
      getDevicesByCustomer(Number(form.customerId)).then(setDevices).catch(() => setDevices([]));
    } else {
      setDevices([]);
    }
  }, [form.customerId]);

  const handleChange = (field) => (e) => setForm((prev) => ({ ...prev, [field]: e.target.value }));
  const handleDeviceChange = (field) => (e) => setForm((prev) => ({ ...prev, device: { ...prev.device, [field]: e.target.value } }));

  const handleDeviceTypeSelect = (e) => {
    const val = e.target.value;
    if (val === 'Khác') {
      setIsCustomDeviceType(true);
      setForm((prev) => ({ ...prev, device: { ...prev.device, deviceType: '' } }));
    } else {
      setIsCustomDeviceType(false);
      setForm((prev) => ({ ...prev, device: { ...prev.device, deviceType: val } }));
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const payload = {
      initialCondition: form.initialCondition,
      reportedIssue: form.reportedIssue,
      accessories: form.accessories,
      imageUrl: form.imageUrl || undefined,
      note: form.note,
    };
    if (form.isWalkIn) {
      payload.customerName = form.customerName;
      payload.customerPhone = form.customerPhone || undefined;
    } else {
      payload.customerId = Number(form.customerId);
    }
    if (form.useNewDevice || !form.deviceId) {
      payload.device = form.device;
    } else {
      payload.deviceId = Number(form.deviceId);
    }
    onSubmit(payload);
  };

  return (
    <form className="entity-form" onSubmit={handleSubmit}>
      <button
        type="button"
        className={form.isWalkIn ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'}
        style={{ alignSelf: 'flex-start' }}
        onClick={() => setForm((prev) => ({ ...prev, isWalkIn: !prev.isWalkIn, customerId: '' }))}
      >
        {form.isWalkIn && <CheckIcon size={14} />}
        <span>Khách mới / vãng lai (chưa có trong danh sách)</span>
      </button>

      {form.isWalkIn ? (
        <div className="form-row">
          <label>
            Tên khách hàng *
            <input value={form.customerName} onChange={handleChange('customerName')} required placeholder="Tên khách hàng" />
          </label>
          <label>
            Số điện thoại
            <input type="tel" inputMode="tel" value={form.customerPhone} onChange={handleChange('customerPhone')} placeholder="Không bắt buộc" />
          </label>
        </div>
      ) : (
        <label>
          Khách hàng *
          <select value={form.customerId} onChange={handleChange('customerId')} required>
            <option value="">-- Chọn khách hàng --</option>
            {customers.map((c) => <option key={c.CustomerID} value={c.CustomerID}>{c.FullName} — {c.Phone}</option>)}
          </select>
        </label>
      )}

      {devices.length > 0 && (
        <label style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <input
            type="checkbox"
            checked={form.useNewDevice}
            onChange={(e) => setForm((prev) => ({ ...prev, useNewDevice: e.target.checked }))}
            style={{ width: 'auto' }}
          />
          <span>Thêm xe mới (bỏ chọn để dùng xe đã có)</span>
        </label>
      )}

      {!form.useNewDevice && devices.length > 0 ? (
        <label>
          Xe đã có
          <select value={form.deviceId} onChange={handleChange('deviceId')}>
            <option value="">-- Chọn xe --</option>
            {devices.map((d) => <option key={d.DeviceID} value={d.DeviceID}>{d.DeviceType} {d.Brand} {d.Model} {d.IMEI ? `— ${d.IMEI}` : ''}</option>)}
          </select>
        </label>
      ) : (
        <>
          <div className="form-row">
            <label>
              Loại xe *
              <select
                value={isCustomDeviceType ? 'Khác' : form.device.deviceType}
                onChange={handleDeviceTypeSelect}
              >
                {DEVICE_TYPE_OPTIONS.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
              </select>
              {isCustomDeviceType && (
                <input
                  style={{ marginTop: 6 }}
                  placeholder="Nhập loại xe cụ thể"
                  value={form.device.deviceType}
                  onChange={handleDeviceChange('deviceType')}
                  required
                />
              )}
            </label>
            <label>
              Biển số xe / Số khung
              <input
                placeholder="VD: 59-P1 123.45"
                value={form.device.imei}
                onChange={handleDeviceChange('imei')}
              />
            </label>
          </div>

          {photoChoice !== 'yes' && !form.imageUrl && (
            <div className="photo-prompt">
              {photoChoice === 'ask' ? (
                <>
                  <p>
                    <CameraIcon size={16} />
                    <span>Bạn có muốn chụp ảnh nhận dạng xe không? <small>(nên chụp nếu xe chưa có biển số)</small></span>
                  </p>
                  <div className="photo-prompt-actions">
                    <button
                      type="button"
                      className="btn-primary btn-sm"
                      onClick={() => { setPhotoChoice('yes'); photoRef.current?.openCamera(); }}
                    >
                      <CameraIcon size={14} /> Có, mở máy ảnh
                    </button>
                    <button type="button" className="btn-secondary btn-sm" onClick={() => setPhotoChoice('no')}>
                      Không cần ảnh
                    </button>
                  </div>
                </>
              ) : (
                <button type="button" className="btn-link" onClick={() => setPhotoChoice('ask')}>
                  <PlusIcon size={14} /> Thêm ảnh nhận dạng xe
                </button>
              )}
            </div>
          )}

          <div style={{ display: photoChoice === 'yes' || form.imageUrl ? 'block' : 'none' }}>
            <ImageUploadField
              ref={photoRef}
              label="Ảnh nhận dạng xe"
              value={form.imageUrl}
              onChange={(url) => setForm((prev) => ({ ...prev, imageUrl: url }))}
              target="repairs"
            />
          </div>
        </>
      )}

      <label>
        Lỗi khách hàng mô tả
        <textarea rows="2" value={form.reportedIssue} onChange={handleChange('reportedIssue')} placeholder="VD: Xe khó nổ, kêu ở nồi..." />
      </label>
      <label>
        Tình trạng xe khi nhận
        <textarea rows="2" value={form.initialCondition} onChange={handleChange('initialCondition')} placeholder="Trầy xước, tình trạng bình điện..." />
      </label>
      <div className="form-row">
        <label>
          Phụ kiện đi kèm
          <input value={form.accessories} onChange={handleChange('accessories')} placeholder="Chìa khóa, mũ bảo hiểm..." />
        </label>
        <label>
          Ghi chú
          <input value={form.note} onChange={handleChange('note')} />
        </label>
      </div>

      <div className="form-actions">
        <button type="button" className="btn-secondary" onClick={onCancel}>Hủy</button>
        <button type="submit" className="btn-primary">Tiếp nhận phiếu</button>
      </div>
    </form>
  );
}

function DeliveryWarrantyModal({ onCancel, onConfirm }) {
  const [months, setMonths] = useState(0);
  return (
    <Modal title="Xác nhận giao xe cho khách" onClose={onCancel} width={420}>
      <div className="entity-form">
        <label>
          Bảo hành cho lần sửa này (tháng) — nhập 0 nếu không bảo hành
          <input type="number" inputMode="numeric" min="0" autoFocus value={months} onChange={(e) => setMonths(e.target.value)} />
        </label>
        <div className="form-actions">
          <button type="button" className="btn-secondary" onClick={onCancel}>Hủy</button>
          <button type="button" className="btn-primary" onClick={() => onConfirm(Number(months) || 0)}>
            <CheckIcon size={15} /> Xác nhận giao xe
          </button>
        </div>
      </div>
    </Modal>
  );
}

function Repairs() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const pageSize = 10;

  const [showCreate, setShowCreate] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [viewingOrderId, setViewingOrderId] = useState(null);
  const [toast, setToast] = useState(null);
  const [pendingDeliveryOrderId, setPendingDeliveryOrderId] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await getRepairOrders({ page, pageSize, status: statusFilter || undefined });
      setOrders(result.items);
      setTotal(result.total);
    } catch (err) {
      setError(err?.response?.data?.message || 'Không thể tải danh sách phiếu sửa chữa');
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => { loadData(); }, [loadData]);

  const handleCreate = async (payload) => {
    try {
      await createRepairOrder(payload);
      setToast({ type: 'success', message: 'Tiếp nhận phiếu sửa chữa thành công' });
      setShowCreate(false);
      loadData();
    } catch (err) {
      setToast({ type: 'error', message: err?.response?.data?.message || 'Có lỗi xảy ra' });
    }
  };

  const handleStatusChange = async (orderId, newStatus) => {
    if (newStatus === 'Đã giao khách') {
      setPendingDeliveryOrderId(orderId);
      return;
    }
    try {
      await updateRepairStatus(orderId, newStatus);
      setToast({ type: 'success', message: 'Cập nhật trạng thái thành công' });
      loadData();
    } catch (err) {
      setToast({ type: 'error', message: err?.response?.data?.message || 'Có lỗi xảy ra' });
    }
  };

  const confirmDelivery = async (warrantyMonths) => {
    try {
      await updateRepairStatus(pendingDeliveryOrderId, 'Đã giao khách', warrantyMonths);
      setPendingDeliveryOrderId(null);
      setToast({ type: 'success', message: 'Đã giao xe cho khách' + (warrantyMonths > 0 ? ` — bảo hành ${warrantyMonths} tháng` : '') });
      loadData();
    } catch (err) {
      setToast({ type: 'error', message: err?.response?.data?.message || 'Có lỗi xảy ra' });
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Quản lý Sửa chữa</h1>
          <p className="page-subtitle">Tiếp nhận xe, cập nhật tiến độ ngay trên bảng và ghi nhận thanh toán.</p>
        </div>
        <div className="page-header-actions">
          <button type="button" className="btn-secondary" onClick={() => setShowImport(true)}>
            <UploadIcon size={16} />
            <span>Nhập Excel / JSON</span>
          </button>
          <button type="button" className="btn-amber" onClick={() => setShowCreate(true)}>
            <PlusIcon size={16} />
            <span>Tiếp nhận xe</span>
          </button>
        </div>
      </div>

      <div className="pill-filter-bar" role="tablist" aria-label="Lọc trạng thái sửa chữa">
        <button
          type="button"
          className={`pill-filter-btn ${statusFilter === '' ? 'active' : ''}`}
          onClick={() => { setPage(1); setStatusFilter(''); }}
        >
          Tất cả ({total})
        </button>
        {STATUS_OPTIONS.map((s) => (
          <button
            key={s}
            type="button"
            className={`pill-filter-btn ${statusFilter === s ? 'active' : ''}`}
            onClick={() => { setPage(1); setStatusFilter(s); }}
          >
            {s}
          </button>
        ))}
      </div>

      {loading && <StateBanner type="loading" />}
      {!loading && error && <StateBanner type="error" message={error} />}
      {!loading && !error && orders.length === 0 && <StateBanner type="empty" message="Không có phiếu sửa chữa nào ở trạng thái này" />}

      {!loading && !error && orders.length > 0 && (
        <>
          <div className="table-wrap">
            <table className="data-table responsive-cards">
              <thead>
                <tr>
                  <th>Mã phiếu</th>
                  <th>Khách hàng</th>
                  <th>Xe</th>
                  <th>Ngày nhận</th>
                  <th>Trạng thái</th>
                  <th>Bảo hành</th>
                  <th>Thanh toán</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => {
                  const remaining = Number(o.TotalCost || 0) - Number(o.PaidAmount || 0);
                  return (
                    <tr key={o.RepairOrderID}>
                      <td data-label="Mã phiếu"><span className="code-pill">{o.RepairOrderCode}</span></td>
                      <td data-label="Khách hàng" data-card-primary="true"><strong>{o.CustomerName}</strong></td>
                      <td data-label="Xe">{[o.DeviceType, o.Brand, o.Model].filter(Boolean).join(' ')}</td>
                      <td data-label="Ngày nhận">{new Date(o.ReceivedDate).toLocaleDateString('vi-VN')}</td>
                      <td data-label="Trạng thái">
                        <select
                          className={statusSelectClass(o.Status)}
                          value={o.Status}
                          onChange={(e) => handleStatusChange(o.RepairOrderID, e.target.value)}
                        >
                          {!STATUS_OPTIONS.includes(o.Status) && <option value={o.Status}>{o.Status}</option>}
                          {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </td>
                      <td data-label="Bảo hành">
                        <WarrantyBadge warrantyMonths={o.WarrantyMonths} warrantyExpiry={o.WarrantyExpiry} />
                      </td>
                      <td data-label="Thanh toán">
                        {remaining > 0
                          ? <span className="badge badge-dot badge-danger">Nợ {remaining.toLocaleString('vi-VN')} đ</span>
                          : <span className="badge badge-dot badge-success">Đã trả đủ</span>}
                      </td>
                      <td className="table-actions">
                        <button type="button" className="btn-link" onClick={() => setViewingOrderId(o.RepairOrderID)}>
                          Chi tiết
                        </button>
                      </td>
                    </tr>
                  );
                })}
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

      {showCreate && (
        <Modal title="Tiếp nhận xe sửa chữa" onClose={() => setShowCreate(false)} width={640}>
          <CreateRepairForm onSubmit={handleCreate} onCancel={() => setShowCreate(false)} />
        </Modal>
      )}

      {viewingOrderId && (
        <RepairDetailModal
          repairOrderId={viewingOrderId}
          onClose={() => setViewingOrderId(null)}
          onChanged={loadData}
        />
      )}

      {pendingDeliveryOrderId && (
        <DeliveryWarrantyModal
          onCancel={() => setPendingDeliveryOrderId(null)}
          onConfirm={confirmDelivery}
        />
      )}

      {showImport && (
        <BulkImportModal
          entity="repairs"
          title="Nhập danh sách xe sửa chữa từ Excel / JSON"
          subtitle="Nhập nhanh nhiều phiếu tiếp nhận xe cùng lúc (tự tạo/khớp khách hàng theo SĐT, tạo xe mới và ghi nhận trạng thái + bảo hành nếu có)."
          onImported={(res) => {
            setToast({ type: 'success', message: `Đã tiếp nhận ${res.succeeded}/${res.total} phiếu sửa chữa` });
            loadData();
          }}
          onClose={() => setShowImport(false)}
        />
      )}

      {toast && <Toast type={toast.type} message={toast.message} onClose={() => setToast(null)} />}
    </div>
  );
}

export default Repairs;
