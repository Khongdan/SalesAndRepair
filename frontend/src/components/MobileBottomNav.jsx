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

const MORE_SUBPATHS = new Set(['/more', '/inventory', '/warranty', '/customers', '/reports', '/settings']);

/**
 * Thanh điều hướng dưới cùng dạng app gốc cho điện thoại (<= 768px).
 * Gồm đúng 5 tab chính trong vùng ngón cái:
 * Tổng quan | Bán hàng | Sửa chữa | Sản phẩm | Thêm (mở trang trung tâm /more, không bật sidebar PC).
 */
function MobileBottomNav() {
  const location = useLocation();
  const isMoreActive = MORE_SUBPATHS.has(location.pathname);

  return (
    <nav className="mobile-bottom-nav" aria-label="Điều hướng nhanh điện thoại">
      {PRIMARY_TABS.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.end}
            className={({ isActive }) => `mobile-bottom-nav-item ${isActive ? 'is-active' : ''}`}
          >
            <span className="mobile-bottom-nav-icon">
              <Icon size={20} />
            </span>
            <span className="mobile-bottom-nav-label">{item.label}</span>
          </NavLink>
        );
      })}

      <NavLink
        to="/more"
        className={`mobile-bottom-nav-item ${isMoreActive ? 'is-active' : ''}`}
        aria-label="Mở trang Thêm và tiện ích"
      >
        <span className="mobile-bottom-nav-icon">
          <MoreHorizontalIcon size={20} />
        </span>
        <span className="mobile-bottom-nav-label">Thêm</span>
      </NavLink>
    </nav>
  );
}

export default MobileBottomNav;
