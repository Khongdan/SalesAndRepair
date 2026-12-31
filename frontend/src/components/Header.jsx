import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTheme } from '../contexts/ThemeContext.jsx';
import {
  ChevronLeftIcon,
  WrenchBrandIcon,
  SunIcon,
  MoonIcon,
  SalesIcon,
  RepairsIcon,
} from './ui/Icons.jsx';

const ROUTE_META = {
  '/': { title: 'Tổng quan', subtitle: 'Theo dõi hoạt động bán hàng và sửa chữa' },
  '/sales': { title: 'Bán hàng (POS)', subtitle: 'Tạo đơn nhanh, thanh toán và in hóa đơn' },
  '/products': { title: 'Sản phẩm & Linh kiện', subtitle: 'Danh mục hàng hóa, giá bán và mã QR' },
  '/inventory': { title: 'Kho hàng', subtitle: 'Nhập xuất tồn và đối chiếu hóa đơn nhập', isSubPage: true },
  '/repairs': { title: 'Quản lý Sửa chữa', subtitle: 'Tiếp nhận xe, tiến độ và giao trả khách' },
  '/warranty': { title: 'Tra cứu Bảo hành', subtitle: 'Kiểm tra thời hạn bảo hành theo SĐT hoặc biển số', isSubPage: true },
  '/customers': { title: 'Khách hàng', subtitle: 'Hồ sơ khách hàng, công nợ và lịch sử giao dịch', isSubPage: true },
  '/reports': { title: 'Báo cáo & Phân tích', subtitle: 'Doanh thu, lợi nhuận, công nợ và nhật ký', isSubPage: true },
  '/settings': { title: 'Cài đặt hệ thống', subtitle: 'Thông tin cửa hàng, QR thanh toán và bảng giá', isSubPage: true },
  '/more': { title: 'Thêm & Tiện ích', subtitle: 'Kho hàng, bảo hành, khách hàng, báo cáo và cài đặt' },
};

function Header() {
  const navigate = useNavigate();
  const location = useLocation();
  const { theme, toggleTheme } = useTheme();

  const meta = ROUTE_META[location.pathname] || { title: 'Sales & Repair', subtitle: '' };

  const handleMobileBack = () => {
    if (typeof window !== 'undefined' && window.history.state?.idx > 0) {
      navigate(-1);
    } else {
      navigate('/more');
    }
  };

  return (
    <header className="header">
      <div className="header-left">
        {meta.isSubPage ? (
          <button
            type="button"
            className="mobile-back-btn"
            onClick={handleMobileBack}
            aria-label="Quay lại"
          >
            <ChevronLeftIcon size={21} />
          </button>
        ) : (
          <span className="mobile-header-brand" aria-hidden="true">
            <WrenchBrandIcon size={16} />
          </span>
        )}
        <div className="header-heading">
          <div className="header-title">{meta.title}</div>
          {meta.subtitle && <div className="header-subtitle">{meta.subtitle}</div>}
        </div>
      </div>

      <div className="header-right">
        <div className="header-quick-actions">
          {location.pathname !== '/sales' && (
            <button
              type="button"
              className="btn-ghost-sm"
              onClick={() => navigate('/sales')}
              title="Mở bán hàng nhanh"
            >
              <SalesIcon size={15} />
              <span>Bán hàng</span>
            </button>
          )}
          {location.pathname !== '/repairs' && (
            <button
              type="button"
              className="btn-ghost-sm btn-ghost-amber"
              onClick={() => navigate('/repairs')}
              title="Mở phiếu sửa chữa"
            >
              <RepairsIcon size={15} />
              <span>Sửa chữa</span>
            </button>
          )}
        </div>

        <button
          type="button"
          className="theme-toggle-btn"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
          title={theme === 'dark' ? 'Giao diện sáng' : 'Giao diện tối'}
        >
          {theme === 'dark' ? <SunIcon size={17} /> : <MoonIcon size={17} />}
        </button>
      </div>
    </header>
  );
}

export default Header;
