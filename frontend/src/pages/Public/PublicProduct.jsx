import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import StateBanner from '../../components/ui/StateBanner.jsx';
import ClickableImage from '../../components/ui/ClickableImage.jsx';
import { useTheme } from '../../contexts/ThemeContext.jsx';
import { getPublicProduct } from '../../services/public.service.js';
import { resolveImageUrl } from '../../utils/imageUrl.js';
import {
  WrenchBrandIcon,
  SunIcon,
  MoonIcon,
  ImageIcon,
  QrIcon,
} from '../../components/ui/Icons.jsx';

function PublicProduct() {
  const { code } = useParams();
  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const { theme, toggleTheme } = useTheme();

  useEffect(() => {
    setLoading(true);
    setError('');
    getPublicProduct(code)
      .then(setProduct)
      .catch((err) => {
        setError(err?.response?.status === 404
          ? 'Không tìm thấy sản phẩm này (có thể đã ngừng kinh doanh hoặc mã QR không đúng)'
          : 'Không thể tải thông tin sản phẩm, vui lòng thử lại');
      })
      .finally(() => setLoading(false));
  }, [code]);

  return (
    <div className="public-page">
      <div className="public-card">
        <div className="public-brand-bar">
          <div className="public-brand-pill">
            <span className="sidebar-brand-mark" style={{ width: 28, height: 28, borderRadius: 8 }}>
              <WrenchBrandIcon size={14} />
            </span>
            <span>Sales &amp; Repair</span>
          </div>
          <button
            type="button"
            className="theme-toggle-btn"
            style={{ width: 34, height: 34 }}
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
          >
            {theme === 'dark' ? <SunIcon size={15} /> : <MoonIcon size={15} />}
          </button>
        </div>

        {loading && <StateBanner type="loading" />}
        {!loading && error && <StateBanner type="error" message={error} />}

        {!loading && !error && product && (
          <>
            {product.ImageURL ? (
              <ClickableImage
                src={resolveImageUrl(product.ImageURL)}
                alt={product.ProductName}
                className="public-card-image"
              />
            ) : (
              <div className="public-card-placeholder">
                <ImageIcon size={30} />
                <span>Chưa có hình ảnh sản phẩm</span>
              </div>
            )}

            <div className="public-card-meta-row">
              <div className="public-card-code">
                <span className="code-pill">{product.ProductCode}</span>
                {product.CategoryName && <span style={{ marginLeft: 8 }}>{product.CategoryName}</span>}
              </div>
              <span className={`badge badge-dot ${product.InStock ? 'badge-success' : 'badge-danger'}`}>
                {product.InStock ? 'Còn hàng' : 'Tạm hết hàng'}
              </span>
            </div>

            <h1 className="public-card-title">{product.ProductName}</h1>

            <div className="public-price-box">
              <span className="public-price-label">Giá bán niêm yết</span>
              <span className="public-card-price">{Number(product.SalePrice).toLocaleString('vi-VN')} đ</span>
            </div>

            {(product.Brand || product.Model || product.Unit || Number(product.DefaultWarrantyMonths) > 0) && (
              <div className="public-specs">
                {product.Brand && (
                  <div className="public-card-row"><span>Thương hiệu</span><strong>{product.Brand}</strong></div>
                )}
                {product.Model && (
                  <div className="public-card-row"><span>Dòng xe / Model</span><strong>{product.Model}</strong></div>
                )}
                {product.Unit && (
                  <div className="public-card-row"><span>Đơn vị tính</span><strong>{product.Unit}</strong></div>
                )}
                {Number(product.DefaultWarrantyMonths) > 0 && (
                  <div className="public-card-row"><span>Bảo hành mặc định</span><strong>{product.DefaultWarrantyMonths} tháng</strong></div>
                )}
              </div>
            )}

            {product.Description && (
              <p className="public-card-description">{product.Description}</p>
            )}

            <div className="public-card-footer">
              <QrIcon size={14} />
              <span>Thông tin sản phẩm chính thức qua mã QR cửa hàng</span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default PublicProduct;
