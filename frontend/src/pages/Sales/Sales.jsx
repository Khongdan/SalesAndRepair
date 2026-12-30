import React, { useEffect, useState, useCallback, useRef } from 'react';
import Modal from '../../components/ui/Modal.jsx';
import Toast from '../../components/ui/Toast.jsx';
import StateBanner from '../../components/ui/StateBanner.jsx';
import PaymentQrCard from '../../components/ui/PaymentQrCard.jsx';
import WarrantyBadge from '../../components/ui/WarrantyBadge.jsx';
import BarcodeScannerModal from '../../components/ui/BarcodeScannerModal.jsx';
import RemoteScannerPairModal from '../../components/ui/RemoteScannerPairModal.jsx';
import SalesInvoice from '../../components/print/SalesInvoice.jsx';
import { usePrint } from '../../contexts/PrintContext.jsx';
import { getProducts, lookupProductByCode } from '../../services/product.service.js';
import { getAllCustomers, createCustomer } from '../../services/customer.service.js';
import { getStoreSettings } from '../../services/storeSettings.service.js';
import { getSalesOrders, getSalesOrder, createSalesOrder, addSalesPayment } from '../../services/salesOrder.service.js';
import {
  createScanSession,
  getScanSessionStreamUrl,
  buildRemoteScannerPageUrl,
  closeScanSession,
} from '../../services/scanSession.service.js';
import { resolvePaymentQrSrc, buildTransferContent } from '../../utils/vietqr.js';
import { extractScanCode, playScanBeep } from '../../utils/scanFeedback.js';
import {
  SearchIcon,
  PlusIcon,
  MinusIcon,
  TrashIcon,
  CashIcon,
  BankIcon,
  SplitIcon,
  PrinterIcon,
  UsersIcon,
  ProductsIcon,
  SalesIcon,
  WarrantyIcon,
  BarcodeIcon,
  CameraIcon,
  SmartphoneIcon,
  CheckIcon,
  CheckCircleIcon,
  AlertTriangleIcon,
  ChevronDownIcon,
  CloseIcon,
} from '../../components/ui/Icons.jsx';

const money = (n) => `${Number(n || 0).toLocaleString('vi-VN')} đ`;

const PAYMENT_METHODS = [
  { value: 'CASH', icon: CashIcon, label: 'Tiền mặt' },
  { value: 'TRANSFER', icon: BankIcon, label: 'Chuyển khoản' },
  { value: 'MIXED', icon: SplitIcon, label: 'Kết hợp' },
];
const paymentMethodInfo = (value) => PAYMENT_METHODS.find((m) => m.value === value) || { icon: SplitIcon, label: value };

function ScanCommandPanel({
  onAddToCart,
  onScanCode,
  onOpenCamera,
  onOpenRemote,
  remoteActive,
  remotePhoneCount,
  remoteScanCount,
  refreshKey,
  manualOpen,
  setManualOpen,
}) {
  const [search, setSearch] = useState('');
  const [results, setResults] = useState([]);
  const [totalAvailable, setTotalAvailable] = useState(0);
  const [loading, setLoading] = useState(false);
  const lookingUpRef = useRef(false);
  const searchInputRef = useRef(null);
  const debounceRef = useRef(null);

  useEffect(() => {
    // Chỉ auto-focus trên máy tính có chuột/bàn phím (súng quét USB);
    // tránh tự bật bàn phím ảo che nửa màn hình khi mở POS trên điện thoại.
    if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: fine)').matches) {
      searchInputRef.current?.focus();
    }
  }, []);

  useEffect(() => {
    const trimmed = search.trim();
    setLoading(true);
    debounceRef.current = setTimeout(() => {
      // Nếu người dùng chủ động gõ tên/mã để tìm (không phải súng USB nhấn Enter ngay <220ms),
      // tự động mở danh sách chọn thủ công để chọn nhanh.
      if (trimmed.length > 0) {
        setManualOpen(true);
      }
      getProducts({ page: 1, pageSize: 24, search: trimmed, status: 'ACTIVE' })
        .then((res) => {
          const items = Array.isArray(res?.items) ? res.items : [];
          setResults(items);
          if (!trimmed) {
            setTotalAvailable(Number(res?.total ?? items.length) || items.length);
          }
        })
        .catch(() => setResults([]))
        .finally(() => setLoading(false));
    }, trimmed ? 220 : 0);
    return () => clearTimeout(debounceRef.current);
  }, [search, refreshKey, setManualOpen]);

  const handleKeyDown = async (e) => {
    if (e.key !== 'Enter') return;
    const code = extractScanCode(search);
    if (!code || lookingUpRef.current) return;
    e.preventDefault();
    clearTimeout(debounceRef.current);
    lookingUpRef.current = true;
    try {
      await onScanCode(code);
      setSearch('');
      if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: fine)').matches) {
        searchInputRef.current?.focus();
      }
    } finally {
      lookingUpRef.current = false;
    }
  };

  const handleClearSearch = () => {
    setSearch('');
    if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: fine)').matches) {
      searchInputRef.current?.focus();
    }
  };

  return (
    <section className="studio-banner pos-scan-banner" aria-label="Quét mã và chọn sản phẩm">
      <div className="pos-scan-banner-top">
        <div className="pos-scan-banner-copy">
          <div className="studio-eyebrow">
            <span className={`studio-eyebrow-dot ${remotePhoneCount > 0 ? 'is-live' : ''}`} />
            <span>BÁN HÀNG NHANH · SCAN-FIRST</span>
            {remotePhoneCount > 0 && (
              <span className="studio-eyebrow-pill">ĐT đang kết nối ({remoteScanCount} lượt)</span>
            )}
          </div>
          <h1>Quầy bán hàng (POS)</h1>
          <p className="pos-scan-banner-sub">
            Lia camera hoặc dùng súng quét để thêm hàng tức thì — mở danh sách thủ công khi gặp hàng chưa có mã.
          </p>
        </div>

        <div className="pos-scan-cta-group">
          <button
            type="button"
            className="btn-primary pos-scan-hero-btn"
            onClick={onOpenCamera}
            title="Quét mã vạch / QR bằng camera máy này"
          >
            <CameraIcon size={17} />
            <span>Quét camera</span>
          </button>
          <button
            type="button"
            className={`btn-secondary pos-remote-btn ${remoteActive ? 'scanner-control-active' : ''}`}
            onClick={onOpenRemote}
            title="Dùng camera điện thoại làm súng quét không dây cho máy tính"
          >
            <SmartphoneIcon size={16} />
            <span>{remotePhoneCount > 0 ? `ĐT quét (${remotePhoneCount})` : 'ĐT quét'}</span>
          </button>
        </div>
      </div>

      <div className="pos-command-row">
        <div className="search-input-wrap pos-command-input-wrap">
          <BarcodeIcon size={17} />
          <input
            ref={searchInputRef}
            type="text"
            enterKeyHint="search"
            className="pos-search pos-command-input"
            placeholder="Quét mã vạch (USB/QR) rồi Enter, hoặc gõ tên tìm hàng không mã..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={handleKeyDown}
          />
          {search && (
            <button
              type="button"
              className="pos-search-clear"
              onClick={handleClearSearch}
              aria-label="Xóa từ khóa tìm kiếm"
            >
              <CloseIcon size={14} />
            </button>
          )}
        </div>

        <button
          type="button"
          className={`pos-manual-toggle ${manualOpen ? 'is-open' : ''}`}
          aria-expanded={manualOpen}
          aria-controls="pos-manual-picker-drawer"
          onClick={() => setManualOpen((v) => !v)}
        >
          <ProductsIcon size={16} />
          <span>{manualOpen ? 'Thu gọn danh sách' : 'Chọn thủ công'}</span>
          {totalAvailable > 0 && <span className="pos-manual-count">{totalAvailable}</span>}
          <ChevronDownIcon size={16} className="pos-manual-chevron" />
        </button>
      </div>

      {manualOpen && (
        <div id="pos-manual-picker-drawer" className="pos-manual-drawer">
          <div className="pos-manual-drawer-head">
            <div className="pos-manual-drawer-title">
              <strong>
                {search.trim()
                  ? `Kết quả tìm "${search.trim()}" (${results.length})`
                  : `Danh sách sản phẩm không cần quét mã (${results.length})`}
              </strong>
              <span>Chạm &quot;+ Thêm&quot; để đưa nhanh vào giỏ hàng</span>
            </div>
            <button
              type="button"
              className="btn-link pos-manual-collapse-link"
              onClick={() => setManualOpen(false)}
            >
              Thu gọn
            </button>
          </div>

          {loading && <StateBanner type="loading" />}
          {!loading && results.length === 0 && (
            <StateBanner type="empty" message="Không tìm thấy sản phẩm phù hợp" />
          )}
          {!loading && results.length > 0 && (
            <ul className="pos-product-list pos-product-grid">
              {results.map((p) => (
                <li key={p.ProductID}>
                  <div className="pos-product-info">
                    <strong>{p.ProductName}</strong>
                    <div className="pos-product-meta">
                      <span className="code-pill">{p.ProductCode}</span>
                      {p.Barcode && (
                        <span className="pos-barcode-chip mono">
                          <BarcodeIcon size={11} /> {p.Barcode}
                        </span>
                      )}
                      {Number(p.DefaultWarrantyMonths) > 0 && (
                        <span className="badge badge-primary pos-warranty-chip">
                          <WarrantyIcon size={11} /> BH {p.DefaultWarrantyMonths} th
                        </span>
                      )}
                      <span>Tồn: <strong className={p.Quantity <= p.MinStock ? 'low-stock' : ''}>{p.Quantity}</strong></span>
                      <span className="pos-price-tag">{money(p.SalePrice)}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn-secondary btn-sm pos-add-btn"
                    disabled={p.Quantity <= 0}
                    onClick={() => onAddToCart(p)}
                  >
                    {p.Quantity <= 0 ? 'Hết hàng' : <><PlusIcon size={14} /> Thêm</>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

function CartPanel({
  cart,
  setCart,
  onCheckout,
  checkingOut,
  onToast,
  onOpenCamera,
  onOpenManualPicker,
}) {
  const [customers, setCustomers] = useState([]);
  const [customerId, setCustomerId] = useState('');
  const [discount, setDiscount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [allowDebt, setAllowDebt] = useState(false);
  const [paidInput, setPaidInput] = useState('');
  const [store, setStore] = useState(null);

  const [showQuickCustomer, setShowQuickCustomer] = useState(false);
  const [quickName, setQuickName] = useState('');
  const [quickPhone, setQuickPhone] = useState('');
  const [savingCustomer, setSavingCustomer] = useState(false);

  const loadCustomers = useCallback(() => {
    getAllCustomers()
      .then((res) => setCustomers(Array.isArray(res) ? res : (res?.items || [])))
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadCustomers();
    getStoreSettings().then(setStore).catch(() => {});
  }, [loadCustomers]);

  const updateQuantity = (productId, quantity) => {
    setCart((prev) => prev.map((line) => (
      line.ProductID === productId ? { ...line, quantity: Math.max(1, Math.min(quantity, line.Quantity)) } : line
    )));
  };

  const updateWarranty = (productId, warrantyMonths) => {
    setCart((prev) => prev.map((line) => (
      line.ProductID === productId ? { ...line, warrantyMonths: Math.max(0, Number(warrantyMonths) || 0) } : line
    )));
  };

  const removeLine = (productId) => setCart((prev) => prev.filter((line) => line.ProductID !== productId));

  const warrantyItemCount = cart.filter((l) => Number(l.warrantyMonths) > 0).length;
  const showWalkInWarrantyWarning = warrantyItemCount > 0 && !customerId;

  const total = cart.reduce((sum, l) => sum + l.quantity * l.SalePrice, 0);
  const finalAmount = Math.max(0, total - Number(discount || 0));
  const paidAmount = allowDebt ? Math.min(Math.max(0, Number(paidInput) || 0), finalAmount) : finalAmount;
  const remainingAmount = finalAmount - paidAmount;

  const showTransferQr = paymentMethod === 'TRANSFER' && cart.length > 0 && paidAmount > 0;
  const transferContent = buildTransferContent('đơn hàng');
  const cartQrSrc = showTransferQr ? resolvePaymentQrSrc(store, paidAmount, 'đơn hàng') : null;

  const handleQuickAddCustomer = async (e) => {
    e.preventDefault();
    const name = quickName.trim();
    const phone = quickPhone.trim();
    if (!name || !phone) return;

    const existing = customers.find((c) => c.Phone && c.Phone.trim() === phone);
    if (existing) {
      setCustomerId(String(existing.CustomerID));
      setShowQuickCustomer(false);
      setQuickName('');
      setQuickPhone('');
      onToast?.({ type: 'success', message: `Đã chọn khách có sẵn: ${existing.FullName} (${existing.Phone})` });
      return;
    }

    setSavingCustomer(true);
    try {
      const created = await createCustomer({ fullName: name, phone });
      const refreshedRaw = await getAllCustomers();
      const refreshed = Array.isArray(refreshedRaw) ? refreshedRaw : (refreshedRaw?.items || []);
      setCustomers(refreshed);
      const newId = created?.CustomerID || refreshed.find((c) => c.Phone === phone)?.CustomerID;
      if (newId) setCustomerId(String(newId));
      setShowQuickCustomer(false);
      setQuickName('');
      setQuickPhone('');
      onToast?.({ type: 'success', message: `Đã thêm khách "${name}" và gắn vào đơn hàng` });
    } catch (err) {
      onToast?.({ type: 'error', message: err?.response?.data?.message || 'Không thể thêm nhanh khách hàng' });
    } finally {
      setSavingCustomer(false);
    }
  };

  const handleCheckout = () => {
    if (cart.length === 0) return;
    if (allowDebt && !customerId) return;
    onCheckout({
      customerId: customerId || null,
      discountAmount: Number(discount) || 0,
      paymentMethod,
      paidAmount,
      items: cart.map((l) => ({
        productId: l.ProductID,
        quantity: l.quantity,
        unitPrice: l.SalePrice,
        warrantyMonths: l.warrantyMonths || 0,
      })),
    });
    setDiscount(0);
    setAllowDebt(false);
    setPaidInput('');
    setShowQuickCustomer(false);
  };

  const totalItemsQty = cart.reduce((s, l) => s + l.quantity, 0);

  return (
    <div id="pos-cart-section" className="pos-checkout-layout">
      <div className="panel pos-cart-panel">
        <div className="panel-header">
          <h2><SalesIcon size={17} /> Giỏ hàng</h2>
          <div className="pos-panel-actions">
            {warrantyItemCount > 0 && (
              <span className="badge badge-primary" title="Sẽ tự động kích hoạt bảo hành khi thanh toán">
                <WarrantyIcon size={12} /> {warrantyItemCount} món tự kích hoạt BH
              </span>
            )}
            <span className="order-count">{totalItemsQty}</span>
          </div>
        </div>

        {cart.length === 0 ? (
          <div className="pos-cart-empty">
            <div className="pos-cart-empty-icon">
              <BarcodeIcon size={24} />
            </div>
            <h3>Sẵn sàng quét sản phẩm</h3>
            <p>
              Quét mã vạch bằng camera, súng quét USB hoặc điện thoại. Với hàng chưa có mã, mở danh sách chọn thủ công.
            </p>
            <div className="pos-cart-empty-actions">
              <button type="button" className="btn-primary btn-sm" onClick={onOpenCamera}>
                <CameraIcon size={15} />
                <span>Mở camera quét</span>
              </button>
              <button type="button" className="btn-secondary btn-sm" onClick={onOpenManualPicker}>
                <ProductsIcon size={15} />
                <span>Chọn thủ công</span>
              </button>
            </div>
          </div>
        ) : (
          <table className="data-table responsive-cards pos-cart-table">
            <thead>
              <tr>
                <th>Sản phẩm</th>
                <th>SL</th>
                <th className="num">Thành tiền</th>
                <th>BH (th)</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {cart.map((line) => (
                <tr key={line.ProductID}>
                  <td data-label="Sản phẩm" data-card-primary="true">
                    <div className="order-item-name">{line.ProductName}</div>
                    <div className="order-item-code">
                      {money(line.SalePrice)}
                      {Number(line.warrantyMonths) > 0
                        ? <span className="cart-warranty-tag is-on"> · Tự BH {line.warrantyMonths} th</span>
                        : <span className="cart-warranty-tag"> · Không BH</span>}
                    </div>
                  </td>
                  <td data-label="Số lượng">
                    <div className="qty-stepper">
                      <button
                        type="button"
                        aria-label="Giảm số lượng"
                        onClick={() => updateQuantity(line.ProductID, line.quantity - 1)}
                      >
                        <MinusIcon size={12} />
                      </button>
                      <input
                        type="number"
                        inputMode="numeric"
                        min="1"
                        max={line.Quantity}
                        value={line.quantity}
                        onChange={(e) => updateQuantity(line.ProductID, Number(e.target.value))}
                      />
                      <button
                        type="button"
                        aria-label="Tăng số lượng"
                        onClick={() => updateQuantity(line.ProductID, line.quantity + 1)}
                      >
                        <PlusIcon size={12} />
                      </button>
                    </div>
                  </td>
                  <td data-label="Thành tiền" className="num"><strong>{money(line.quantity * line.SalePrice)}</strong></td>
                  <td data-label="Bảo hành (tháng)">
                    <input
                      type="number"
                      inputMode="numeric"
                      min="0"
                      title="Số tháng bảo hành (0 = không bảo hành)"
                      value={line.warrantyMonths || 0}
                      onChange={(e) => updateWarranty(line.ProductID, e.target.value)}
                      className="pos-warranty-input"
                    />
                  </td>
                  <td className="table-actions">
                    <button
                      type="button"
                      className="btn-link btn-link-danger"
                      aria-label="Xóa khỏi giỏ"
                      onClick={() => removeLine(line.ProductID)}
                    >
                      <TrashIcon size={15} />
                      <span className="mobile-only-inline">Xóa</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {showWalkInWarrantyWarning && (
          <div className="pos-warranty-warning">
            <div className="pos-warranty-warning-row">
              <AlertTriangleIcon size={16} />
              <span>
                Giỏ có <strong>{warrantyItemCount} món bảo hành</strong> nhưng đang chọn <em>Khách vãng lai</em> — nên gắn SĐT khách để tra cứu nhanh (vẫn có thể thanh toán ngay).
              </span>
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => setShowQuickCustomer((v) => !v)}
              >
                {showQuickCustomer ? 'Ẩn' : '+ Thêm nhanh khách'}
              </button>
            </div>
            {showQuickCustomer && (
              <form className="quick-customer-form" onSubmit={handleQuickAddCustomer}>
                <input
                  placeholder="Tên khách *"
                  value={quickName}
                  onChange={(e) => setQuickName(e.target.value)}
                  required
                />
                <input
                  type="tel"
                  inputMode="tel"
                  placeholder="Số điện thoại *"
                  value={quickPhone}
                  onChange={(e) => setQuickPhone(e.target.value)}
                  required
                />
                <button type="submit" className="btn-primary btn-sm" disabled={savingCustomer}>
                  {savingCustomer ? 'Đang lưu...' : 'Gắn vào đơn'}
                </button>
              </form>
            )}
          </div>
        )}
      </div>

      <div className="panel pos-checkout-panel">
        <div className="panel-header">
          <h2><CashIcon size={17} /> Thanh toán đơn</h2>
          {cart.length > 0 && (
            <span className="pos-checkout-live-total">{money(finalAmount)}</span>
          )}
        </div>

        <div className="entity-form">
          <div className="form-row">
            <label>
              Khách hàng
              <select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                <option value="">Khách vãng lai</option>
                {customers.map((c) => <option key={c.CustomerID} value={c.CustomerID}>{c.FullName} — {c.Phone}</option>)}
              </select>
            </label>
            <label className="pos-discount-field">
              Giảm giá (đ)
              <input type="number" inputMode="numeric" min="0" value={discount} onChange={(e) => setDiscount(e.target.value)} />
            </label>
          </div>

          <div>
            <span className="image-upload-label" style={{ display: 'block', marginBottom: 8 }}>
              Phương thức thanh toán
            </span>
            <div className="pay-method-toggle" style={{ marginBottom: 0 }} role="radiogroup" aria-label="Phương thức thanh toán">
              {PAYMENT_METHODS.map((m) => {
                const Icon = m.icon;
                return (
                  <button
                    key={m.value}
                    type="button"
                    role="radio"
                    aria-checked={paymentMethod === m.value}
                    className={paymentMethod === m.value ? 'active' : ''}
                    onClick={() => setPaymentMethod(m.value)}
                  >
                    <Icon size={15} />
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <label style={{ flexDirection: 'row', alignItems: 'center', gap: 8, cursor: customerId ? 'pointer' : 'not-allowed' }}>
            <input
              type="checkbox"
              checked={allowDebt}
              disabled={!customerId}
              style={{ width: 'auto' }}
              onChange={(e) => { setAllowDebt(e.target.checked); setPaidInput(''); }}
            />
            <span>Cho nợ một phần (chỉ áp dụng khi đã chọn khách hàng)</span>
          </label>

          {allowDebt && (
            <label>
              Khách trả trước (đ)
              <input
                type="number"
                inputMode="numeric"
                min="0"
                max={finalAmount}
                value={paidInput}
                onChange={(e) => setPaidInput(e.target.value)}
                placeholder="0"
              />
            </label>
          )}
        </div>

        {showTransferQr && (
          <PaymentQrCard src={cartQrSrc} amount={paidAmount} content={transferContent} store={store} />
        )}

        <div className="pos-total">
          <div className="pos-total-row">
            <span style={{ color: 'var(--color-muted)' }}>Tổng tiền hàng ({totalItemsQty} món)</span>
            <span>{money(total)}</span>
          </div>
          {Number(discount) > 0 && (
            <div className="pos-total-row">
              <span style={{ color: 'var(--color-muted)' }}>Giảm giá</span>
              <span>− {money(discount)}</span>
            </div>
          )}
          <div className="pos-total-row pos-total-grand">
            <span>Thành tiền</span>
            <strong>{money(finalAmount)}</strong>
          </div>
          {allowDebt && remainingAmount > 0 && (
            <div className="pos-total-row" style={{ color: 'var(--color-danger)', fontWeight: 700 }}>
              <span>Còn nợ</span>
              <span>{money(remainingAmount)}</span>
            </div>
          )}
        </div>

        <button
          type="button"
          className="btn-primary pos-checkout-btn"
          disabled={cart.length === 0 || checkingOut}
          onClick={handleCheckout}
        >
          {checkingOut
            ? 'Đang xử lý...'
            : (paymentMethod === 'TRANSFER'
              ? <><CheckIcon size={17} /> Đã nhận chuyển khoản — Thanh toán</>
              : <><CheckIcon size={17} /> {warrantyItemCount > 0 ? 'Thanh toán & kích hoạt bảo hành' : 'Thanh toán đơn hàng'}</>)}
        </button>
      </div>
    </div>
  );
}

function OrderDetailModal({ orderId, onClose, onChanged }) {
  const [order, setOrder] = useState(null);
  const [store, setStore] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);
  const [paymentForm, setPaymentForm] = useState({ amount: '', paymentMethod: 'CASH' });
  const { printContent } = usePrint();

  const load = useCallback(() => {
    setLoading(true);
    getSalesOrder(orderId).then(setOrder).finally(() => setLoading(false));
  }, [orderId]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { getStoreSettings().then(setStore).catch(() => {}); }, []);

  const handlePrint = async () => {
    if (!order) return;
    let s = store;
    if (!s) {
      try { s = await getStoreSettings(); } catch { /* ignore */ }
    }
    printContent(<SalesInvoice order={order} store={s} />);
  };

  const payments = order?.payments || [];
  const paidAmount = payments.reduce((s, p) => s + Number(p.Amount), 0);
  const finalAmount = Number(order?.FinalAmount || 0);
  const remainingAmount = finalAmount - paidAmount;
  const isPaidFull = remainingAmount <= 0;
  const paidPercent = finalAmount > 0 ? Math.min(100, Math.round((paidAmount / finalAmount) * 100)) : 100;
  const totalQty = (order?.details || []).reduce((s, d) => s + Number(d.Quantity), 0);

  const qrAmount = Number(paymentForm.amount) > 0 ? Number(paymentForm.amount) : remainingAmount;
  const showQr = paymentForm.paymentMethod === 'TRANSFER' && remainingAmount > 0;
  const qrSrc = showQr && order ? resolvePaymentQrSrc(store, qrAmount, order.SalesOrderCode) : null;

  const handleAddPayment = async (e) => {
    e.preventDefault();
    const amount = Number(paymentForm.amount);
    if (!(amount > 0)) {
      setToast({ type: 'error', message: 'Số tiền thanh toán phải lớn hơn 0' });
      return;
    }
    if (amount > remainingAmount) {
      setToast({ type: 'error', message: `Số tiền vượt quá công nợ còn lại (${money(remainingAmount)})` });
      return;
    }
    setSaving(true);
    try {
      await addSalesPayment(orderId, { amount, paymentMethod: paymentForm.paymentMethod });
      setPaymentForm({ amount: '', paymentMethod: 'CASH' });
      setToast({ type: 'success', message: 'Ghi nhận thanh toán thành công' });
      load();
      onChanged?.();
    } catch (err) {
      setToast({ type: 'error', message: err?.response?.data?.message || 'Có lỗi xảy ra' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title="Chi tiết đơn bán hàng" onClose={onClose} width={780}>
      {loading && <StateBanner type="loading" />}
      {!loading && order && (
        <div className="order-detail">
          <div className="order-hero">
            <div>
              <div className="order-hero-label">Đơn bán hàng</div>
              <div className="order-hero-code">{order.SalesOrderCode}</div>
              <div className="order-hero-sub">{new Date(order.OrderDate).toLocaleString('vi-VN')}</div>
            </div>
            <div className="order-hero-side">
              <span className={`badge order-status-badge ${isPaidFull ? 'badge-success' : 'badge-danger'}`}>
                {isPaidFull
                  ? <><CheckCircleIcon size={14} /> Đã thanh toán đủ</>
                  : <><AlertTriangleIcon size={14} /> Còn nợ {money(remainingAmount)}</>}
              </span>
              <button type="button" className="btn-secondary btn-sm" onClick={handlePrint}>
                <PrinterIcon size={15} />
                <span>In hóa đơn</span>
              </button>
            </div>
          </div>

          <div className="order-info-grid">
            <div className="order-info-item">
              <span className="order-info-label"><UsersIcon size={14} /> Khách hàng</span>
              <strong>{order.CustomerName || 'Khách vãng lai'}</strong>
              {order.CustomerPhone && <small className="mono">{order.CustomerPhone}</small>}
            </div>
            <div className="order-info-item">
              <span className="order-info-label"><UsersIcon size={14} /> Nhân viên bán</span>
              <strong>{order.CreatedByName || '—'}</strong>
            </div>
            <div className="order-info-item">
              <span className="order-info-label"><ProductsIcon size={14} /> Số lượng</span>
              <strong>{order.details.length} mặt hàng</strong>
              <small>Tổng {totalQty} sản phẩm</small>
            </div>
          </div>

          <h3 className="order-section-title">Sản phẩm <span className="order-count">{order.details.length}</span></h3>
          <table className="data-table responsive-cards order-items-table">
            <thead><tr><th>Sản phẩm</th><th className="num">SL</th><th className="num">Đơn giá</th><th className="num">Thành tiền</th><th>Bảo hành</th></tr></thead>
            <tbody>
              {order.details.map((d) => (
                <tr key={d.SalesOrderDetailID}>
                  <td data-label="Sản phẩm">
                    <div className="order-item-name">{d.ProductName}</div>
                    <div className="order-item-code">{d.ProductCode}</div>
                  </td>
                  <td data-label="SL" className="num">× {d.Quantity}</td>
                  <td data-label="Đơn giá" className="num">{money(d.UnitPrice)}</td>
                  <td data-label="Thành tiền" className="num"><strong>{money(d.LineTotal)}</strong></td>
                  <td data-label="Bảo hành">
                    <WarrantyBadge warrantyMonths={d.WarrantyMonths} warrantyExpiry={d.WarrantyExpiry} />
                    {d.WarrantyMonths > 0 && <div className="order-item-code">{d.WarrantyMonths} tháng</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="order-summary">
            <div className="order-summary-row"><span>Tổng tiền hàng</span><span>{money(order.TotalAmount)}</span></div>
            <div className="order-summary-row"><span>Giảm giá</span><span>− {money(order.DiscountAmount)}</span></div>
            <div className="order-summary-row order-summary-grand"><span>Thành tiền</span><span>{money(finalAmount)}</span></div>
            <div className="order-summary-row"><span>Đã thanh toán</span><span className="order-paid">{money(paidAmount)}</span></div>
            {!isPaidFull && (
              <div className="order-summary-row order-summary-due"><span>Còn nợ</span><span>{money(remainingAmount)}</span></div>
            )}
            <div className="order-progress" title={`Đã thu ${paidPercent}%`}>
              <div className={`order-progress-bar ${isPaidFull ? 'full' : ''}`} style={{ width: `${paidPercent}%` }} />
            </div>
          </div>

          <h3 className="order-section-title">Lịch sử thanh toán <span className="order-count">{payments.length}</span></h3>
          {payments.length === 0 ? <StateBanner type="empty" message="Chưa có thanh toán" /> : (
            <ul className="order-payment-list">
              {payments.map((p) => {
                const m = paymentMethodInfo(p.PaymentMethod);
                const MIcon = m.icon;
                return (
                  <li key={p.PaymentID}>
                    <span className="order-payment-icon"><MIcon size={17} /></span>
                    <div className="order-payment-main">
                      <strong>{money(p.Amount)}</strong>
                      <small>{m.label} · {new Date(p.PaymentDate).toLocaleString('vi-VN')}</small>
                    </div>
                    {p.Note && <small className="order-payment-note">{p.Note}</small>}
                  </li>
                );
              })}
            </ul>
          )}

          {!isPaidFull && (
            <form className="payment-confirm-box" onSubmit={handleAddPayment}>
              <h3 className="order-section-title" style={{ marginTop: 0 }}>Ghi nhận thanh toán</h3>

              <div className="pay-method-toggle" role="radiogroup" aria-label="Phương thức thanh toán">
                {PAYMENT_METHODS.map((m) => {
                  const Icon = m.icon;
                  return (
                    <button
                      key={m.value}
                      type="button"
                      role="radio"
                      aria-checked={paymentForm.paymentMethod === m.value}
                      className={paymentForm.paymentMethod === m.value ? 'active' : ''}
                      onClick={() => setPaymentForm((p) => ({ ...p, paymentMethod: m.value }))}
                    >
                      <Icon size={15} />
                      <span>{m.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="entity-form">
                <label>
                  Số tiền thu
                  <input
                    type="number"
                    inputMode="numeric"
                    min="1"
                    max={remainingAmount}
                    value={paymentForm.amount}
                    placeholder={`Tối đa ${remainingAmount.toLocaleString('vi-VN')}`}
                    onChange={(e) => setPaymentForm((p) => ({ ...p, amount: e.target.value }))}
                  />
                </label>
                <div>
                  <button
                    type="button"
                    className="btn-link"
                    onClick={() => setPaymentForm((p) => ({ ...p, amount: String(remainingAmount) }))}
                  >
                    Điền đủ {money(remainingAmount)}
                  </button>
                </div>
              </div>

              {showQr && (
                <PaymentQrCard
                  src={qrSrc}
                  amount={qrAmount}
                  content={buildTransferContent(order.SalesOrderCode)}
                  store={store}
                />
              )}

              <div className="form-actions">
                <button type="submit" className="btn-primary" disabled={saving}>
                  {saving
                    ? 'Đang lưu...'
                    : (paymentForm.paymentMethod === 'TRANSFER'
                      ? <><CheckIcon size={15} /> Đã nhận chuyển khoản</>
                      : <><PlusIcon size={15} /> Ghi nhận thanh toán</>)}
                </button>
              </div>
            </form>
          )}
        </div>
      )}
      {toast && <Toast type={toast.type} message={toast.message} onClose={() => setToast(null)} />}
    </Modal>
  );
}

function Sales() {
  const [cart, setCart] = useState([]);
  const cartRef = useRef([]);
  const [toast, setToast] = useState(null);
  const [checkingOut, setCheckingOut] = useState(false);
  const [productRefreshKey, setProductRefreshKey] = useState(0);

  const [recentOrders, setRecentOrders] = useState([]);
  const [recentLoading, setRecentLoading] = useState(true);
  const [viewingOrderId, setViewingOrderId] = useState(null);

  const [showCameraScanner, setShowCameraScanner] = useState(false);
  // Danh sách chọn sản phẩm thủ công mặc định THU GỌN (chỉ mở khi bán hàng không có mã vạch)
  const [manualPickerOpen, setManualPickerOpen] = useState(false);

  // Phiên quét điện thoại không dây (SSE, gắn chặt với vòng đời trang /sales)
  const [remoteSessionId, setRemoteSessionId] = useState(null);
  const [remotePhoneCount, setRemotePhoneCount] = useState(0);
  const [remoteScanCount, setRemoteScanCount] = useState(0);
  const [showRemoteModal, setShowRemoteModal] = useState(false);
  const [remoteConnecting, setRemoteConnecting] = useState(false);
  const [remoteError, setRemoteError] = useState('');

  const eventSourceRef = useRef(null);
  const remoteSessionIdRef = useRef(null);
  const mountedRef = useRef(true);
  const sessionGenRef = useRef(0);

  useEffect(() => {
    cartRef.current = cart;
  }, [cart]);

  useEffect(() => {
    remoteSessionIdRef.current = remoteSessionId;
  }, [remoteSessionId]);

  const loadRecent = useCallback(async () => {
    setRecentLoading(true);
    try {
      const result = await getSalesOrders({ page: 1, pageSize: 10 });
      setRecentOrders(result.items);
    } finally {
      setRecentLoading(false);
    }
  }, []);

  useEffect(() => { loadRecent(); }, [loadRecent]);

  const addToCart = useCallback((product, { showToast = false } = {}) => {
    const current = cartRef.current;
    const existing = current.find((l) => l.ProductID === product.ProductID);
    const defaultMonths = Math.max(0, Number(product.DefaultWarrantyMonths) || 0);

    if (existing) {
      if (existing.quantity >= product.Quantity) {
        setToast({
          type: 'error',
          message: `"${product.ProductName}" đã đạt tối đa tồn kho (${product.Quantity})`,
        });
        return { ok: false, reason: 'MAX_STOCK', warrantyMonths: existing.warrantyMonths };
      }
      const next = current.map((l) => (
        l.ProductID === product.ProductID ? { ...l, quantity: l.quantity + 1 } : l
      ));
      cartRef.current = next;
      setCart(next);
      if (showToast) {
        setToast({ type: 'success', message: `+1 ${product.ProductName} (×${existing.quantity + 1})` });
      }
      return { ok: true, quantity: existing.quantity + 1, warrantyMonths: existing.warrantyMonths };
    }

    const next = [...current, { ...product, quantity: 1, warrantyMonths: defaultMonths }];
    cartRef.current = next;
    setCart(next);
    if (showToast) {
      const bhText = defaultMonths > 0 ? `BH ${defaultMonths} tháng` : 'Không BH';
      setToast({ type: 'success', message: `Đã thêm ${product.ProductName} (${bhText})` });
    }
    return { ok: true, quantity: 1, warrantyMonths: defaultMonths };
  }, []);

  const addToCartRef = useRef(addToCart);
  useEffect(() => {
    addToCartRef.current = addToCart;
  }, [addToCart]);

  const processLookupResult = useCallback((product, sourceLabel = '') => {
    if (!product) {
      return { ok: false, title: 'Không tìm thấy sản phẩm', subtitle: 'Kiểm tra lại mã vạch hoặc mã SP' };
    }
    if (product.Status !== 'ACTIVE') {
      const msg = `"${product.ProductName}" đã ngừng kinh doanh`;
      setToast({ type: 'error', message: msg });
      return { ok: false, title: product.ProductName, subtitle: 'Sản phẩm đã ngừng kinh doanh' };
    }
    if (Number(product.Quantity) <= 0) {
      const msg = `"${product.ProductName}" đã hết hàng`;
      setToast({ type: 'error', message: msg });
      return { ok: false, title: product.ProductName, subtitle: 'Hết hàng trong kho' };
    }

    const added = addToCartRef.current(product);
    if (!added.ok) {
      return { ok: false, title: product.ProductName, subtitle: `Đã đạt tối đa tồn kho (${product.Quantity})` };
    }

    const bhText = added.warrantyMonths > 0 ? `BH ${added.warrantyMonths} tháng` : 'Không BH';
    const prefix = sourceLabel ? `${sourceLabel}: ` : '';
    setToast({
      type: 'success',
      message: `${prefix}+1 ${product.ProductName} (${bhText})`,
    });
    return {
      ok: true,
      title: `${product.ProductName} (×${added.quantity})`,
      subtitle: `${money(product.SalePrice)} · ${bhText}`,
    };
  }, []);

  const handleScanLookup = useCallback(async (rawCode, { playAudio = true } = {}) => {
    try {
      const product = await lookupProductByCode(rawCode);
      const outcome = processLookupResult(product);
      if (playAudio) playScanBeep(outcome.ok ? 'success' : 'error');
      return outcome;
    } catch (err) {
      const msg = err?.response?.data?.message || `Không tìm thấy sản phẩm với mã "${rawCode}"`;
      setToast({ type: 'error', message: msg });
      if (playAudio) playScanBeep('error');
      return { ok: false, title: `Không tìm thấy: ${rawCode}`, subtitle: msg };
    }
  }, [processLookupResult]);

  const stopRemoteSession = useCallback((notifyServer = true) => {
    sessionGenRef.current += 1;
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
    const id = remoteSessionIdRef.current;
    remoteSessionIdRef.current = null;
    setRemoteSessionId(null);
    setRemotePhoneCount(0);
    setRemoteScanCount(0);
    setRemoteError('');
    if (notifyServer && id) {
      closeScanSession(id);
    }
  }, []);

  const startRemoteSession = useCallback(async () => {
    stopRemoteSession(true);
    const myGen = sessionGenRef.current;
    setRemoteConnecting(true);
    setRemoteError('');
    setShowRemoteModal(true);

    try {
      const session = await createScanSession();
      const { sessionId } = session;

      // Nếu người dùng đã bấm "Mã mới" lần nữa, ngắt kết nối hoặc rời trang trong lúc chờ API
      if (!mountedRef.current || sessionGenRef.current !== myGen) {
        closeScanSession(sessionId, { keepalive: true });
        return;
      }

      remoteSessionIdRef.current = sessionId;
      setRemoteSessionId(sessionId);

      const es = new EventSource(getScanSessionStreamUrl(sessionId));
      eventSourceRef.current = es;

      es.addEventListener('connected', (evt) => {
        try {
          const data = JSON.parse(evt.data);
          setRemotePhoneCount(Number(data.phoneCount) || 0);
          setRemoteError('');
        } catch { /* ignore */ }
      });

      es.addEventListener('phone-status', (evt) => {
        try {
          const data = JSON.parse(evt.data);
          setRemotePhoneCount(Number(data.phoneCount) || 0);
        } catch { /* ignore */ }
      });

      es.addEventListener('scan', (evt) => {
        try {
          const data = JSON.parse(evt.data);
          if (data.status === 'OK' && data.product) {
            const outcome = processLookupResult(data.product, 'ĐT quét');
            playScanBeep(outcome.ok ? 'success' : 'error');
            if (outcome.ok) setRemoteScanCount((c) => c + 1);
          } else {
            playScanBeep('error');
            setToast({ type: 'error', message: data.error || `Không nhận diện được mã "${data.normalizedCode || data.rawCode}"` });
          }
        } catch { /* ignore */ }
      });

      es.addEventListener('session-closed', () => {
        es.close();
        if (eventSourceRef.current === es) {
          eventSourceRef.current = null;
          remoteSessionIdRef.current = null;
          setRemoteSessionId(null);
          setRemotePhoneCount(0);
          setRemoteScanCount(0);
          setRemoteError('Phiên kết nối đã hết hạn hoặc bị đóng. Bấm "Mã mới" để tạo lại.');
        }
      });

      es.onerror = () => {
        if (eventSourceRef.current !== es) return;
        if (es.readyState === EventSource.CLOSED) {
          es.close();
          eventSourceRef.current = null;
          remoteSessionIdRef.current = null;
          setRemoteSessionId(null);
          setRemotePhoneCount(0);
          setRemoteScanCount(0);
          setRemoteError('Phiên kết nối đã hết hạn hoặc máy chủ vừa khởi động lại. Bấm "Mã mới" để kết nối lại.');
        } else {
          setRemoteError('Mất kết nối tạm thời với máy chủ — đang tự kết nối lại...');
        }
      };
    } catch (err) {
      if (mountedRef.current && sessionGenRef.current === myGen) {
        setRemoteError(err?.response?.data?.message || 'Không thể tạo phiên kết nối điện thoại');
      }
    } finally {
      if (mountedRef.current && sessionGenRef.current === myGen) {
        setRemoteConnecting(false);
      }
    }
  }, [processLookupResult, stopRemoteSession]);

  const handleOpenRemote = () => {
    if (remoteSessionId) {
      setShowRemoteModal(true);
    } else {
      startRemoteSession();
    }
  };

  // Tự đóng phiên quét điện thoại khi rời trang /sales (tránh điện thoại quét mà PC không còn nghe)
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      sessionGenRef.current += 1;
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
      const id = remoteSessionIdRef.current;
      if (id) {
        remoteSessionIdRef.current = null;
        closeScanSession(id, { keepalive: true });
      }
    };
  }, []);

  const handleCheckout = async (payload) => {
    setCheckingOut(true);
    const warrantyCount = payload.items.filter((i) => Number(i.warrantyMonths) > 0).length;
    try {
      await createSalesOrder(payload);
      setToast({
        type: 'success',
        message: warrantyCount > 0
          ? `Thanh toán thành công — đã trừ tồn kho và kích hoạt bảo hành cho ${warrantyCount} mặt hàng`
          : 'Thanh toán thành công — đã trừ tồn kho',
      });
      cartRef.current = [];
      setCart([]);
      setManualPickerOpen(false);
      setProductRefreshKey((k) => k + 1);
      loadRecent();
    } catch (err) {
      setToast({ type: 'error', message: err?.response?.data?.message || 'Có lỗi xảy ra' });
    } finally {
      setCheckingOut(false);
    }
  };

  const remotePairUrl = remoteSessionId ? buildRemoteScannerPageUrl(remoteSessionId) : '';
  const cartItemCount = cart.reduce((sum, l) => sum + l.quantity, 0);
  const cartSubTotal = cart.reduce((sum, l) => sum + l.quantity * l.SalePrice, 0);

  const scrollToCart = () => {
    setManualPickerOpen(false);
    setTimeout(() => {
      document.getElementById('pos-cart-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  };

  return (
    <div className={manualPickerOpen && cart.length > 0 ? 'pos-has-floating-bar' : ''}>
      {remoteSessionId && !showRemoteModal && (
        <div className={`remote-active-bar ${remotePhoneCount > 0 ? 'is-connected' : 'is-waiting'}`}>
          <div className="remote-active-info">
            <span className="remote-status-dot" />
            <SmartphoneIcon size={16} />
            <span>
              {remotePhoneCount > 0
                ? <><strong>Điện thoại quét đang kết nối</strong> ({remotePhoneCount} máy · {remoteScanCount} lượt quét)</>
                : <><strong>Đang chờ điện thoại</strong> quét mã ghép đôi</>}
            </span>
          </div>
          <div className="remote-active-actions">
            <button type="button" className="btn-secondary btn-sm" onClick={() => setShowRemoteModal(true)}>
              Hiện mã QR
            </button>
            <button
              type="button"
              className="btn-link btn-link-danger"
              onClick={() => stopRemoteSession(true)}
            >
              Ngắt kết nối
            </button>
          </div>
        </div>
      )}

      <ScanCommandPanel
        onAddToCart={(product) => addToCart(product, { showToast: true })}
        onScanCode={(code) => handleScanLookup(code, { playAudio: true })}
        onOpenCamera={() => setShowCameraScanner(true)}
        onOpenRemote={handleOpenRemote}
        remoteActive={Boolean(remoteSessionId)}
        remotePhoneCount={remotePhoneCount}
        remoteScanCount={remoteScanCount}
        refreshKey={productRefreshKey}
        manualOpen={manualPickerOpen}
        setManualOpen={setManualPickerOpen}
      />

      <CartPanel
        cart={cart}
        setCart={setCart}
        onCheckout={handleCheckout}
        checkingOut={checkingOut}
        onToast={setToast}
        onOpenCamera={() => setShowCameraScanner(true)}
        onOpenManualPicker={() => setManualPickerOpen(true)}
      />

      {manualPickerOpen && cart.length > 0 && (
        <div className="pos-mobile-cart-bar">
          <div className="pos-mobile-cart-bar-info">
            <span className="pos-mobile-cart-bar-count">{cartItemCount} món trong giỏ</span>
            <strong className="pos-mobile-cart-bar-total">{money(cartSubTotal)}</strong>
          </div>
          <button
            type="button"
            className="btn-primary btn-sm"
            onClick={scrollToCart}
          >
            <SalesIcon size={15} />
            <span>Tới giỏ hàng</span>
          </button>
        </div>
      )}

      <div className="panel" style={{ marginTop: 22 }}>
        <div className="panel-header">
          <h2>Đơn hàng gần đây</h2>
          <span className="order-count">{recentOrders.length}</span>
        </div>
        {recentLoading && <StateBanner type="loading" />}
        {!recentLoading && recentOrders.length === 0 && <StateBanner type="empty" />}
        {!recentLoading && recentOrders.length > 0 && (
          <table className="data-table responsive-cards">
            <thead>
              <tr>
                <th>Mã đơn</th>
                <th>Khách hàng</th>
                <th>Ngày bán</th>
                <th className="num">Thành tiền</th>
                <th>Thanh toán</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {recentOrders.map((o) => {
                const remaining = Number(o.FinalAmount) - Number(o.PaidAmount || 0);
                return (
                  <tr key={o.SalesOrderID}>
                    <td data-label="Mã đơn"><span className="code-pill">{o.SalesOrderCode}</span></td>
                    <td data-label="Khách hàng" data-card-primary="true"><strong>{o.CustomerName || 'Khách vãng lai'}</strong></td>
                    <td data-label="Ngày bán">{new Date(o.OrderDate).toLocaleString('vi-VN')}</td>
                    <td data-label="Thành tiền" className="num"><strong>{money(o.FinalAmount)}</strong></td>
                    <td data-label="Thanh toán">
                      {remaining > 0
                        ? <span className="badge badge-dot badge-danger">Nợ {money(remaining)}</span>
                        : <span className="badge badge-dot badge-success">Đã trả đủ</span>}
                    </td>
                    <td className="table-actions">
                      <button type="button" className="btn-link" onClick={() => setViewingOrderId(o.SalesOrderID)}>
                        Chi tiết
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {showCameraScanner && (
        <BarcodeScannerModal
          mode="continuous"
          title="Quét mã vạch thêm vào giỏ"
          subtitle="Mỗi mã chỉ tính 1 lần — đưa mã ra ngoài khung rồi quét lại nếu cần thêm số lượng."
          onDetected={(code) => handleScanLookup(code, { playAudio: false })}
          onClose={() => setShowCameraScanner(false)}
        />
      )}

      {showRemoteModal && (
        <RemoteScannerPairModal
          pairUrl={remotePairUrl}
          phoneCount={remotePhoneCount}
          remoteScanCount={remoteScanCount}
          connecting={remoteConnecting}
          error={remoteError}
          onRefreshSession={startRemoteSession}
          onDisconnect={() => {
            stopRemoteSession(true);
            setShowRemoteModal(false);
          }}
          onMinimize={() => setShowRemoteModal(false)}
        />
      )}

      {viewingOrderId && <OrderDetailModal orderId={viewingOrderId} onClose={() => setViewingOrderId(null)} onChanged={loadRecent} />}
      {toast && <Toast type={toast.type} message={toast.message} onClose={() => setToast(null)} />}
    </div>
  );
}

export default Sales;
