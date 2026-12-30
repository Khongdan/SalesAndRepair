import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  DashboardIcon,
  SalesIcon,
  RepairsIcon,
  ProductsIcon,
  MoreHorizontalIcon,
} from './ui/Icons.jsx';

const PRIMARY_TABS = [
  { label: 'Tổng quan', path: '/', icon: DashboardIcon, end: true },
  { label: 'Bán hàng', path: '/sales', icon: SalesIcon },
  { label: 'Sửa chữa', path: '/repairs', icon: RepairsIcon },
  { label: 'Sản phẩm', path: '/products', icon: ProductsIcon },
];

const SECONDARY_PATHS = new Set(['/inventory', '/warranty', '/customers', '/reports', '/settings']);

/**
 * Thanh điều hướng dưới cùng dành riêng cho điện thoại (<= 768px).
 * Giới hạn đúng 5 mục chính trong vùng ngón cái (theo chuẩn ui-ux-pro-max):
 * 4 nghiệp vụ dùng thường xuyên nhất + nút "Thêm" mở ngăn kéo cho Kho, Bảo hành, Khách hàng, Báo cáo, Cài đặt.
 */
function MobileBottomNav({ menuOpen, onOpenMore }) {
  const location = useLocation();
  const isMoreActive = menuOpen || SECONDARY_PATHS.has(location.pathname);

  return (
    <nav className="mobile-bottom-nav" aria-label="Điều hướng nhanh điện thoại">
      {PRIMARY_TABS.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.end}
            className={({ isActive }) => `mobile-bottom-nav-item ${isActive && !menuOpen ? 'is-active' : ''}`}
          >
            <span className="mobile-bottom-nav-icon">
              <Icon size={20} />
            </span>
            <span className="mobile-bottom-nav-label">{item.label}</span>
          </NavLink>
        );
      })}

      <button
        type="button"
        className={`mobile-bottom-nav-item ${isMoreActive ? 'is-active' : ''}`}
        onClick={onOpenMore}
        aria-expanded={menuOpen}
        aria-label="Mở thêm danh mục điều hướng"
      >
        <span className="mobile-bottom-nav-icon">
          <MoreHorizontalIcon size={20} />
        </span>
        <span className="mobile-bottom-nav-label">Thêm</span>
      </button>
    </nav>
  );
}

export default MobileBottomNav;
