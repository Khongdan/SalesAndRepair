import React, { useEffect, useState, useCallback } from 'react';
import Toast from '../../components/ui/Toast.jsx';
import StateBanner from '../../components/ui/StateBanner.jsx';
import BulkImportModal from '../../components/ui/BulkImportModal.jsx';
import InvoicePhotoPanel from './InvoicePhotoPanel.jsx';
import { getProducts } from '../../services/product.service.js';
import {
  importStock,
  exportStock,
  adjustStock,
  getTransactions,
  getLowStockSummary,
} from '../../services/inventory.service.js';
import {
  AlertTriangleIcon,
  ArrowUpDownIcon,
  CameraIcon,
  HistoryIcon,
  UploadIcon,
} from '../../components/ui/Icons.jsx';

const TX_TYPE_LABELS = {
  IMPORT: 'Nhập kho',
  EXPORT: 'Xuất kho',
  ADJUST: 'Điều chỉnh',
  SALE: 'Bán hàng',
  REPAIR_USE: 'Dùng sửa chữa',
  REPAIR_RETURN: 'Hoàn kho sửa chữa',
};

const TX_TYPE_TONES = {
  IMPORT: 'badge-success',
  REPAIR_RETURN: 'badge-success',
  EXPORT: 'badge-warning',
  REPAIR_USE: 'badge-warning',
  ADJUST: 'badge-info',
  SALE: 'badge-primary',
};

function StockActionForm({ mode, onSubmit }) {
  const itemType = 'PRODUCT';
  const [items, setItems] = useState([]);
  const [itemId, setItemId] = useState('');
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [loadingItems, setLoadingItems] = useState(false);

  useEffect(() => {
    setLoadingItems(true);
    getProducts({ page: 1, pageSize: 200 })
      .then((res) => setItems(res.items))
      .finally(() => setLoadingItems(false));
  }, []);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!itemId || !quantity) return;
    onSubmit({
      itemType,
      itemId: Number(itemId),
      ...(mode === 'adjust' ? { newQuantity: Number(quantity) } : { quantity: Number(quantity) }),
      reason,
      note,
    });
    setQuantity('');
    setReason('');
    setNote('');
  };

  return (
    <form className="entity-form" onSubmit={handleSubmit}>
      <div className="form-row">
        <label>
          Sản phẩm *
          <select value={itemId} onChange={(e) => setItemId(e.target.value)} required disabled={loadingItems}>
            <option value="">{loadingItems ? 'Đang tải...' : '-- Chọn sản phẩm --'}</option>
            {items.map((it) => (
              <option key={it.ProductID} value={it.ProductID}>{it.ProductCode} — {it.ProductName} (tồn: {it.Quantity})</option>
            ))}
          </select>
        </label>
      </div>
      <div className="form-row">
        <label>
          {mode === 'adjust' ? 'Số lượng thực tế sau kiểm kê *' : 'Số lượng *'}
          <input type="number" inputMode="numeric" min="0" value={quantity} onChange={(e) => setQuantity(e.target.value)} required />
        </label>
        <label>
          Lý do
          <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="VD: Nhập đợt mới / Kiểm kê..." />
        </label>
      </div>
      <label>
        Ghi chú
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ghi chú thêm nếu có..." />
      </label>
      <div className="form-actions">
        <button type="submit" className="btn-primary">
          {mode === 'import' ? 'Xác nhận nhập kho' : mode === 'export' ? 'Xác nhận xuất kho' : 'Xác nhận điều chỉnh'}
        </button>
      </div>
    </form>
  );
}

function Inventory() {
  const [activeTab, setActiveTab] = useState('import');
  const [showImport, setShowImport] = useState(false);
  const [toast, setToast] = useState(null);

  const [transactions, setTransactions] = useState([]);
  const [txLoading, setTxLoading] = useState(true);
  const [txError, setTxError] = useState('');

  const [lowStock, setLowStock] = useState([]);
  const [lowStockLoading, setLowStockLoading] = useState(true);

  const loadTransactions = useCallback(async () => {
    setTxLoading(true);
    setTxError('');
    try {
      const result = await getTransactions({ page: 1, pageSize: 15 });
      setTransactions(result.items);
    } catch (err) {
      setTxError(err?.response?.data?.message || 'Không thể tải lịch sử giao dịch kho');
    } finally {
      setTxLoading(false);
    }
  }, []);

  const loadLowStock = useCallback(async () => {
    setLowStockLoading(true);
    try {
      const items = await getLowStockSummary();
      setLowStock(items);
    } finally {
      setLowStockLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTransactions();
    loadLowStock();
  }, [loadTransactions, loadLowStock]);

  const handleAction = async (payload) => {
    try {
      if (activeTab === 'import') await importStock(payload);
      else if (activeTab === 'export') await exportStock(payload);
      else await adjustStock(payload);

      setToast({ type: 'success', message: 'Thao tác kho thành công' });
      loadTransactions();
      loadLowStock();
    } catch (err) {
      setToast({ type: 'error', message: err?.response?.data?.message || 'Có lỗi xảy ra' });
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Kho hàng</h1>
          <p className="page-subtitle">Cập nhật nhập/xuất tồn kho, đối chiếu ảnh hóa đơn nhập và theo dõi cảnh báo hết hàng.</p>
        </div>
        <button type="button" className="btn-primary" onClick={() => setShowImport(true)}>
          <UploadIcon size={16} />
          <span>Nhập kho từ Excel / JSON</span>
        </button>
      </div>

      <div className="inventory-grid">
        <div className="panel">
          <div className="tabs" role="tablist">
            <button type="button" className={activeTab === 'import' ? 'tab-active' : ''} onClick={() => setActiveTab('import')}>
              <ArrowUpDownIcon size={15} /> Nhập kho
            </button>
            <button type="button" className={activeTab === 'export' ? 'tab-active' : ''} onClick={() => setActiveTab('export')}>
              Xuất kho
            </button>
            <button type="button" className={activeTab === 'adjust' ? 'tab-active' : ''} onClick={() => setActiveTab('adjust')}>
              Kiểm kê / Điều chỉnh
            </button>
            <button type="button" className={activeTab === 'invoice-photos' ? 'tab-active' : ''} onClick={() => setActiveTab('invoice-photos')}>
              <CameraIcon size={15} /> Đối chiếu hóa đơn
            </button>
          </div>
          {activeTab === 'invoice-photos'
            ? <InvoicePhotoPanel onToast={setToast} />
            : <StockActionForm mode={activeTab} onSubmit={handleAction} />}
        </div>

        <div className="panel">
          <div className="panel-header">
            <h2><AlertTriangleIcon size={17} /> Cảnh báo tồn kho thấp</h2>
            <span className="order-count">{lowStock.length}</span>
          </div>
          {lowStockLoading && <StateBanner type="loading" />}
          {!lowStockLoading && lowStock.length === 0 && <StateBanner type="empty" message="Tất cả sản phẩm đều đủ tồn kho an toàn" />}
          {!lowStockLoading && lowStock.length > 0 && (
            <ul className="low-stock-list">
              {lowStock.map((item) => {
                const ratio = item.MinStock > 0 ? Math.min(100, Math.round((item.Quantity / item.MinStock) * 100)) : 0;
                return (
                  <li key={`${item.ItemType}-${item.ItemID}`}>
                    <div className="low-stock-item-top">
                      <span className="code-pill">{item.Code}</span>
                      <span>{item.Name}</span>
                      <strong>{item.Quantity} / {item.MinStock}</strong>
                    </div>
                    <div className="stock-meter">
                      <div className={`stock-meter-fill ${item.Quantity === 0 ? 'critical' : ''}`} style={{ width: `${Math.max(4, ratio)}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      <div className="panel" style={{ marginTop: 22 }}>
        <div className="panel-header">
          <h2><HistoryIcon size={17} /> Lịch sử giao dịch kho gần đây</h2>
          <span className="order-count">{transactions.length}</span>
        </div>
        {txLoading && <StateBanner type="loading" />}
        {!txLoading && txError && <StateBanner type="error" message={txError} />}
        {!txLoading && !txError && transactions.length === 0 && <StateBanner type="empty" />}
        {!txLoading && !txError && transactions.length > 0 && (
          <table className="data-table responsive-cards">
            <thead>
              <tr>
                <th>Mã GD</th>
                <th>Loại GD</th>
                <th>Đối tượng</th>
                <th className="num">Số lượng</th>
                <th>Người thực hiện</th>
                <th>Thời gian</th>
                <th>Lý do</th>
              </tr>
            </thead>
            <tbody>
              {transactions.map((tx) => (
                <tr key={tx.TransactionID}>
                  <td data-label="Mã GD"><span className="code-pill">{tx.TransactionCode}</span></td>
                  <td data-label="Loại GD">
                    <span className={`badge badge-dot ${TX_TYPE_TONES[tx.TransactionType] || 'badge-neutral'}`}>
                      {TX_TYPE_LABELS[tx.TransactionType] || tx.TransactionType}
                    </span>
                  </td>
                  <td data-label="Đối tượng">Sản phẩm <span className="mono">#{tx.ItemID}</span></td>
                  <td data-label="Số lượng" className="num"><strong>{tx.Quantity}</strong></td>
                  <td data-label="Người thực hiện">{tx.PerformedByName}</td>
                  <td data-label="Thời gian">{new Date(tx.TransactionDate).toLocaleString('vi-VN')}</td>
                  <td data-label="Lý do">{tx.Reason || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {showImport && (
        <BulkImportModal
          entity="inventory"
          title="Nhập / Xuất / Kiểm kê kho hàng loạt"
          subtitle="Tải file Excel (.xlsx), JSON, CSV hoặc dán bảng gồm Mã SP (hoặc Tên SP) và Số lượng để cập nhật tồn kho nhanh."
          defaultMode={activeTab === 'export' || activeTab === 'adjust' ? activeTab : 'import'}
          onImported={(res) => {
            setToast({ type: 'success', message: `Đã cập nhật kho cho ${res.succeeded}/${res.total} dòng` });
            loadTransactions();
            loadLowStock();
          }}
          onClose={() => setShowImport(false)}
        />
      )}

      {toast && <Toast type={toast.type} message={toast.message} onClose={() => setToast(null)} />}
    </div>
  );
}

export default Inventory;
