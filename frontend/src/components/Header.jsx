import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { getCurrentUser, logout } from '../services/auth.service.js';
import { useTheme } from '../contexts/ThemeContext.jsx';
import {
  MenuIcon,
  SunIcon,
  MoonIcon,
  LogoutIcon,
  SalesIcon,
  RepairsIcon,
} from './ui/Icons.jsx';

const ROUTE_META = {
  '/': { title: 'Tổng quan', subtitle: 'Theo dõi hoạt động bán hàng và sửa chữa' },
  '/sales': { title: 'Bán hàng (POS)', subtitle: 'Tạo đơn nhanh, thanh toán và in hóa đơn' },
  '/products': { title: 'Sản phẩm & Linh kiện', subtitle: 'Danh mục hàng hóa, giá bán và mã QR' },
  '/inventory': { title: 'Kho hàng', subtitle: 'Nhập xuất tồn và đối chiếu hóa đơn nhập' },
  '/repairs': { title: 'Quản lý Sửa chữa', subtitle: 'Tiếp nhận xe, tiến độ và giao trả khách' },
  '/warranty': { title: 'Tra cứu Bảo hành', subtitle: 'Kiểm tra thời hạn bảo hành theo SĐT hoặc biển số' },
  '/customers': { title: 'Khách hàng', subtitle: 'Hồ sơ khách hàng, công nợ và lịch sử giao dịch' },
  '/reports': { title: 'Báo cáo & Phân tích', subtitle: 'Doanh thu, lợi nhuận, công nợ và nhật ký' },
  '/users': { title: 'Người dùng', subtitle: 'Quản lý tài khoản nhân viên và phân quyền' },
  '/settings': { title: 'Cài đặt hệ thống', subtitle: 'Thông tin cửa hàng, QR thanh toán và bảng giá' },
};

function getInitials(name) {
  if (!name) return 'SR';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function Header({ onToggleMenu }) {
  const navigate = useNavigate();
  const location = useLocation();
  const user = getCurrentUser();
  const { theme, toggleTheme } = useTheme();

  const meta = ROUTE_META[location.pathname] || { title: 'Sales & Repair', subtitle: '' };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <header className="header">
      <div className="header-left">
        <button
          type="button"
          className="hamburger-btn"
          onClick={onToggleMenu}
          aria-label="Mở menu điều hướng"
        >
          <MenuIcon size={20} />
        </button>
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

        {user && (
          <div className="header-user">
            <div className="header-user-pill">
              <span className="user-avatar user-avatar-sm">{getInitials(user.fullName)}</span>
              <span className="header-user-info">
                <strong>{user.fullName}</strong>
                <em>{user.roleName}</em>
              </span>
            </div>
            <button
              type="button"
              className="logout-btn"
              onClick={handleLogout}
              title="Đăng xuất"
              aria-label="Đăng xuất"
            >
              <LogoutIcon size={16} />
              <span className="logout-text">Đăng xuất</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
}

export default Header;
