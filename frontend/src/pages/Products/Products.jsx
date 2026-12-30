import React, { useEffect, useState, useCallback } from 'react';
import Modal from '../../components/ui/Modal.jsx';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import Toast from '../../components/ui/Toast.jsx';
import StateBanner from '../../components/ui/StateBanner.jsx';
import ImageUploadField from '../../components/ui/ImageUploadField.jsx';
import QRCodeModal from '../../components/ui/QRCodeModal.jsx';
import BarcodeScannerModal from '../../components/ui/BarcodeScannerModal.jsx';
import ClickableImage from '../../components/ui/ClickableImage.jsx';
import BulkImportModal from '../../components/ui/BulkImportModal.jsx';
import { resolveImageUrl } from '../../utils/imageUrl.js';
import { getCategories } from '../../services/category.service.js';
import {
  getProducts,
  createProduct,
  updateProduct,
  deleteProduct,
} from '../../services/product.service.js';
import {
  PlusIcon,
  SearchIcon,
  QrIcon,
  BarcodeIcon,
  CameraIcon,
  WarrantyIcon,
  EditIcon,
  TrashIcon,
  ImageIcon,
  UploadIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from '../../components/ui/Icons.jsx';

const STATUS_LABELS = {
  ACTIVE: 'Đang bán',
  INACTIVE: 'Tạm ẩn',
  DISCONTINUED: 'Ngừng bán',
};

const WARRANTY_PRESETS = [3, 6, 12];

const EMPTY_FORM = {
  barcode: '',
  productName: '',
  categoryId: '',
  brand: '',
  model: '',
  importPrice: 0,
  salePrice: 0,
  quantity: 0,
  minStock: 0,
  hasWarranty: false,
  defaultWarrantyMonths: 6,
  unit: 'Cái',
  description: '',
  imageUrl: '',
  location: '',
};

function ProductForm({ initial, categories, onSubmit, onCancel, isEdit }) {
  const [form, setForm] = useState(initial);
  const [showScanner, setShowScanner] = useState(false);

  const handleChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const handleToggleWarranty = (e) => {
    const checked = e.target.checked;
    setForm((prev) => ({
      ...prev,
      hasWarranty: checked,
      defaultWarrantyMonths: checked ? Math.max(1, Number(prev.defaultWarrantyMonths) || 6) : 0,
    }));
  };

  const handleBarcodeKeyDown = (e) => {
    // Máy quét USB/Bluetooth luôn gửi phím Enter ở cuối chuỗi mã vạch —
    // chặn hành vi submit form sớm khi đang đứng ở ô Mã vạch.
    if (e.key === 'Enter') {
      e.preventDefault();
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const warrantyMonths = form.hasWarranty
      ? Math.max(1, Math.floor(Number(form.defaultWarrantyMonths) || 1))
      : 0;
    onSubmit({
      ...form,
      barcode: String(form.barcode || '').trim(),
      hasWarranty: Boolean(form.hasWarranty),
      defaultWarrantyMonths: warrantyMonths,
    });
  };

  return (
    <>
      <form className="entity-form" onSubmit={handleSubmit}>
        <div className="form-row">
          {isEdit && (
            <label className="form-field-sm">
              Mã sản phẩm
              <input className="mono" value={form.productCode} disabled />
            </label>
          )}
          <label>
            Mã vạch (tùy chọn)
            <div className="barcode-input-row">
              <input
                className="mono"
                value={form.barcode}
                onChange={handleChange('barcode')}
                onKeyDown={handleBarcodeKeyDown}
                placeholder="Quét hoặc nhập mã vạch..."
                maxLength={100}
              />
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => setShowScanner(true)}
                title="Quét mã vạch bằng camera"
              >
                <CameraIcon size={15} />
                <span>Quét</span>
              </button>
            </div>
          </label>
        </div>

        <label>
          Tên sản phẩm *
          <input value={form.productName} onChange={handleChange('productName')} required />
        </label>

        <div className={`warranty-toggle-box ${form.hasWarranty ? 'is-enabled' : ''}`}>
          <label className="warranty-checkbox-label">
            <input
              type="checkbox"
              checked={Boolean(form.hasWarranty)}
              onChange={handleToggleWarranty}
            />
            <span>
              <WarrantyIcon size={15} />
              <strong>Sản phẩm có bảo hành</strong>
            </span>
          </label>
          {form.hasWarranty ? (
            <div className="warranty-months-row">
              <label className="form-field-sm">
                Thời hạn mặc định (tháng) *
                <input
                  type="number"
                  inputMode="numeric"
                  min="1"
                  max="120"
                  value={form.defaultWarrantyMonths}
                  onChange={handleChange('defaultWarrantyMonths')}
                  required
                />
              </label>
              <div className="warranty-presets">
                <span className="warranty-presets-label">Chọn nhanh:</span>
                <div className="warranty-preset-pills">
                  {WARRANTY_PRESETS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      className={`preset-pill ${Number(form.defaultWarrantyMonths) === m ? 'active' : ''}`}
                      onClick={() => setForm((prev) => ({ ...prev, defaultWarrantyMonths: m }))}
                    >
                      {m} tháng
                    </button>
                  ))}
                </div>
              </div>
              <p className="warranty-toggle-hint">
                Khi quét mã ở trang Bán hàng, hệ thống tự điền {Math.max(1, Number(form.defaultWarrantyMonths) || 1)} tháng và kích hoạt bảo hành ngay lúc thanh toán.
              </p>
            </div>
          ) : (
            <p className="warranty-toggle-hint">
              Không tích = hàng bán nhanh không bảo hành (quét là vào giỏ thanh toán ngay).
            </p>
          )}
        </div>

        <ImageUploadField
          target="products"
          label="Hình ảnh sản phẩm"
          value={form.imageUrl}
          onChange={(url) => setForm((prev) => ({ ...prev, imageUrl: url }))}
        />

        <div className="form-row">
          <label>
            Danh mục
            <select value={form.categoryId || ''} onChange={handleChange('categoryId')}>
              <option value="">-- Chọn danh mục --</option>
              {categories.map((c) => (
                <option key={c.CategoryID} value={c.CategoryID}>{c.CategoryName}</option>
              ))}
            </select>
          </label>
          <label>
            Đơn vị tính
            <input value={form.unit} onChange={handleChange('unit')} />
          </label>
        </div>
        <div className="form-row">
          <label>
            Thương hiệu
            <input value={form.brand} onChange={handleChange('brand')} />
          </label>
          <label>
            Model / Dòng xe phù hợp
            <input placeholder="VD: Wave, Air Blade, Universal..." value={form.model} onChange={handleChange('model')} />
          </label>
        </div>
        <div className="form-row">
          <label>
            Giá nhập (đ)
            <input type="number" inputMode="numeric" min="0" value={form.importPrice} onChange={handleChange('importPrice')} />
          </label>
          <label>
            Giá bán (đ)
            <input type="number" inputMode="numeric" min="0" value={form.salePrice} onChange={handleChange('salePrice')} />
          </label>
        </div>
        <div className="form-row">
          {!isEdit && (
            <label>
              Số lượng tồn ban đầu
              <input type="number" inputMode="numeric" min="0" value={form.quantity} onChange={handleChange('quantity')} />
            </label>
          )}
          <label>
            Mức tồn tối thiểu
            <input type="number" inputMode="numeric" min="0" value={form.minStock} onChange={handleChange('minStock')} />
          </label>
        </div>
        <div className="form-row">
          <label>
            Vị trí trong kho
            <input placeholder="VD: Kệ A1 (không bắt buộc)" value={form.location} onChange={handleChange('location')} />
          </label>
        </div>
        <label>
          Mô tả
          <textarea rows="2" value={form.description} onChange={handleChange('description')} />
        </label>
        <div className="form-actions">
          <button type="button" className="btn-secondary" onClick={onCancel}>Hủy</button>
          <button type="submit" className="btn-primary">{isEdit ? 'Cập nhật' : 'Thêm mới'}</button>
        </div>
      </form>

      {showScanner && (
        <BarcodeScannerModal
          mode="single"
          title="Quét mã vạch sản phẩm"
          subtitle="Đưa mã vạch in trên vỏ hộp vào khung ngắm để tự điền vào ô Mã vạch."
          onDetected={(code) => setForm((prev) => ({ ...prev, barcode: code }))}
          onClose={() => setShowScanner(false)}
        />
      )}
    </>
  );
}

function Products() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const pageSize = 10;

  const [showForm, setShowForm] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [deletingProduct, setDeletingProduct] = useState(null);
  const [qrProduct, setQrProduct] = useState(null);
  const [showImport, setShowImport] = useState(false);
  const [toast, setToast] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await getProducts({
        page,
        pageSize,
        search,
        categoryId: categoryFilter || undefined,
      });
      setProducts(result.items);
      setTotal(result.total);
    } catch (err) {
      setError(err?.response?.data?.message || 'Không thể tải danh sách sản phẩm');
    } finally {
      setLoading(false);
    }
  }, [page, search, categoryFilter]);

  useEffect(() => {
    getCategories().then(setCategories).catch(() => {});
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditingProduct(null);
    setShowForm(true);
  };

  const openEdit = (product) => {
    setEditingProduct(product);
    setShowForm(true);
  };

  const handleSubmit = async (form) => {
    try {
      if (editingProduct) {
        await updateProduct(editingProduct.ProductID, form);
        setToast({ type: 'success', message: 'Cập nhật sản phẩm thành công' });
      } else {
        await createProduct(form);
        setToast({ type: 'success', message: 'Thêm sản phẩm thành công' });
      }
      setShowForm(false);
      loadData();
    } catch (err) {
      setToast({ type: 'error', message: err?.response?.data?.message || 'Có lỗi xảy ra' });
    }
  };

  const handleDelete = async () => {
    try {
      await deleteProduct(deletingProduct.ProductID);
      setToast({ type: 'success', message: 'Đã ngừng kinh doanh sản phẩm' });
      setDeletingProduct(null);
      loadData();
    } catch (err) {
      setToast({ type: 'error', message: err?.response?.data?.message || 'Có lỗi xảy ra' });
      setDeletingProduct(null);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Sản phẩm &amp; Linh kiện</h1>
          <p className="page-subtitle">
            Danh mục dùng chung cho cả bán lẻ và thay thế sửa chữa ({total} mặt hàng).
          </p>
        </div>
        <div className="page-header-actions">
          <button type="button" className="btn-secondary" onClick={() => setShowImport(true)}>
            <UploadIcon size={16} />
            <span>Nhập Excel / JSON</span>
          </button>
          <button type="button" className="btn-primary" onClick={openCreate}>
            <PlusIcon size={16} />
            <span>Thêm sản phẩm</span>
          </button>
        </div>
      </div>

      <div className="filter-bar">
        <div className="search-input-wrap">
          <SearchIcon size={16} />
          <input
            type="search"
            placeholder="Tìm theo tên, mã SP hoặc mã vạch..."
            value={search}
            onChange={(e) => { setPage(1); setSearch(e.target.value); }}
          />
        </div>
        <select value={categoryFilter} onChange={(e) => { setPage(1); setCategoryFilter(e.target.value); }}>
          <option value="">Tất cả danh mục</option>
          {categories.map((c) => (
            <option key={c.CategoryID} value={c.CategoryID}>{c.CategoryName}</option>
          ))}
        </select>
      </div>

      {loading && <StateBanner type="loading" />}
      {!loading && error && <StateBanner type="error" message={error} />}
      {!loading && !error && products.length === 0 && <StateBanner type="empty" />}

      {!loading && !error && products.length > 0 && (
        <>
          <div className="table-wrap">
            <table className="data-table responsive-cards">
              <thead>
                <tr>
                  <th style={{ width: 56 }}>Ảnh</th>
                  <th>Mã SP / Mã vạch</th>
                  <th>Tên sản phẩm</th>
                  <th>Danh mục</th>
                  <th className="num">Giá bán</th>
                  <th className="num">Tồn kho</th>
                  <th>Bảo hành</th>
                  <th>Trạng thái</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {products.map((p) => (
                  <tr key={p.ProductID}>
                    <td data-label="Ảnh" className="card-thumb-cell">
                      {p.ImageURL
                        ? <ClickableImage src={resolveImageUrl(p.ImageURL)} alt={p.ProductName} className="product-thumb" />
                        : <span className="product-thumb-empty"><ImageIcon size={16} /></span>}
                    </td>
                    <td data-label="Mã SP">
                      <span className="code-pill">{p.ProductCode}</span>
                      {p.Barcode && (
                        <div className="barcode-sub-pill mono" title="Mã vạch sản phẩm">
                          <BarcodeIcon size={12} />
                          <span>{p.Barcode}</span>
                        </div>
                      )}
                    </td>
                    <td data-label="Sản phẩm" data-card-primary="true">
                      <strong>{p.ProductName}</strong>
                      {(p.Brand || p.Model) && (
                        <div className="order-item-code" style={{ fontFamily: 'var(--font-sans)' }}>
                          {[p.Brand, p.Model].filter(Boolean).join(' · ')}
                        </div>
                      )}
                    </td>
                    <td data-label="Danh mục">{p.CategoryName || '—'}</td>
                    <td data-label="Giá bán" className="num"><strong>{Number(p.SalePrice).toLocaleString('vi-VN')} đ</strong></td>
                    <td data-label="Tồn kho" className={`num ${p.Quantity <= p.MinStock ? 'low-stock' : ''}`}>
                      {p.Quantity} <span style={{ color: 'var(--color-muted)', fontWeight: 400 }}>{p.Unit}</span>
                    </td>
                    <td data-label="Bảo hành">
                      {Number(p.DefaultWarrantyMonths) > 0 ? (
                        <span className="badge badge-primary">
                          <WarrantyIcon size={12} /> BH {p.DefaultWarrantyMonths} tháng
                        </span>
                      ) : (
                        <span className="badge badge-neutral">Không BH</span>
                      )}
                    </td>
                    <td data-label="Trạng thái">
                      <span className={`badge badge-dot badge-${p.Status}`}>
                        {STATUS_LABELS[p.Status] || p.Status}
                      </span>
                    </td>
                    <td className="table-actions">
                      <button type="button" className="btn-link" onClick={() => setQrProduct(p)}>
                        <QrIcon size={14} /> Tem mã
                      </button>
                      <button type="button" className="btn-link" onClick={() => openEdit(p)}>
                        <EditIcon size={14} /> Sửa
                      </button>
                      <button type="button" className="btn-link btn-link-danger" onClick={() => setDeletingProduct(p)}>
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
        <Modal title={editingProduct ? 'Sửa sản phẩm' : 'Thêm sản phẩm'} onClose={() => setShowForm(false)} width={600}>
          <ProductForm
            initial={editingProduct ? {
              productCode: editingProduct.ProductCode,
              barcode: editingProduct.Barcode || '',
              productName: editingProduct.ProductName,
              categoryId: editingProduct.CategoryID || '',
              brand: editingProduct.Brand || '',
              model: editingProduct.Model || '',
              importPrice: editingProduct.ImportPrice,
              salePrice: editingProduct.SalePrice,
              quantity: editingProduct.Quantity,
              minStock: editingProduct.MinStock,
              hasWarranty: Number(editingProduct.DefaultWarrantyMonths) > 0,
              defaultWarrantyMonths: Number(editingProduct.DefaultWarrantyMonths) > 0
                ? Number(editingProduct.DefaultWarrantyMonths)
                : 6,
              unit: editingProduct.Unit,
              description: editingProduct.Description || '',
              imageUrl: editingProduct.ImageURL || '',
              location: editingProduct.Location || '',
            } : EMPTY_FORM}
            categories={categories}
            isEdit={!!editingProduct}
            onSubmit={handleSubmit}
            onCancel={() => setShowForm(false)}
          />
        </Modal>
      )}

      {deletingProduct && (
        <ConfirmDialog
          message={`Bạn có chắc muốn ngừng kinh doanh sản phẩm "${deletingProduct.ProductName}"?`}
          onConfirm={handleDelete}
          onCancel={() => setDeletingProduct(null)}
        />
      )}

      {qrProduct && (
        <QRCodeModal
          itemType="products"
          code={qrProduct.ProductCode}
          barcode={qrProduct.Barcode}
          name={qrProduct.ProductName}
          salePrice={qrProduct.SalePrice}
          defaultWarrantyMonths={qrProduct.DefaultWarrantyMonths}
          onClose={() => setQrProduct(null)}
        />
      )}

      {showImport && (
        <BulkImportModal
          entity="products"
          title="Nhập hàng loạt sản phẩm"
          subtitle="Tải file Excel (.xlsx), JSON, CSV hoặc dán bảng hàng hóa (hỗ trợ cả cột Mã vạch và Bảo hành mặc định). Nếu có Mã SP trùng sẽ tự cập nhật, để trống sẽ tự sinh mới."
          onImported={(res) => {
            setToast({ type: 'success', message: `Đã nhập ${res.succeeded}/${res.total} sản phẩm thành công` });
            loadData();
            getCategories().then(setCategories).catch(() => {});
          }}
          onClose={() => setShowImport(false)}
        />
      )}

      {toast && <Toast type={toast.type} message={toast.message} onClose={() => setToast(null)} />}
    </div>
  );
}

export default Products;
