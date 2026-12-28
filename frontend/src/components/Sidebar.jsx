import React from 'react';
import { NavLink } from 'react-router-dom';
import { getCurrentUser } from '../services/auth.service.js';
import {
  WrenchBrandIcon,
  DashboardIcon,
  SalesIcon,
  ProductsIcon,
  InventoryIcon,
  RepairsIcon,
  WarrantyIcon,
  CustomersIcon,
  ReportsIcon,
  UsersIcon,
  SettingsIcon,
  CloseIcon,
} from './ui/Icons.jsx';

const MENU_GROUPS = [
  {
    title: 'Tổng quan',
    items: [
      { label: 'Dashboard', path: '/', icon: DashboardIcon },
    ],
  },
  {
    title: 'Vận hành cửa hàng',
    items: [
      { label: 'Bán hàng (POS)', path: '/sales', icon: SalesIcon },
      { label: 'Sửa chữa', path: '/repairs', icon: RepairsIcon },
      { label: 'Bảo hành', path: '/warranty', icon: WarrantyIcon },
      { label: 'Khách hàng', path: '/customers', icon: CustomersIcon },
    ],
  },
  {
    title: 'Kho & Danh mục',
    items: [
      { label: 'Sản phẩm', path: '/products', icon: ProductsIcon },
      { label: 'Kho hàng', path: '/inventory', icon: InventoryIcon },
    ],
  },
  {
    title: 'Quản trị & Hệ thống',
    items: [
      { label: 'Báo cáo', path: '/reports', icon: ReportsIcon },
      { label: 'Người dùng', path: '/users', icon: UsersIcon, adminOnly: true },
      { label: 'Cài đặt', path: '/settings', icon: SettingsIcon },
    ],
  },
];

function getInitials(name) {
  if (!name) return 'SR';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function Sidebar({ isOpen, onClose }) {
  const currentUser = getCurrentUser();
  const isAdmin = currentUser?.roleName === 'ADMIN';

  return (
    <>
      {isOpen && <div className="sidebar-overlay" onClick={onClose} />}
      <aside className={`sidebar ${isOpen ? 'sidebar-open' : ''}`} aria-label="Điều hướng chính">
        <div className="sidebar-brand">
          <div className="sidebar-brand-mark">
            <WrenchBrandIcon size={18} />
          </div>
          <div className="sidebar-brand-text">
            <span className="sidebar-brand-name">Sales &amp; Repair</span>
            <span className="sidebar-brand-sub">Workshop Studio</span>
          </div>
          <button
            type="button"
            className="sidebar-close-btn"
            onClick={onClose}
            aria-label="Đóng menu"
          >
            <CloseIcon size={18} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {MENU_GROUPS.map((group) => {
            const visibleItems = group.items.filter((item) => !item.adminOnly || isAdmin);
            if (visibleItems.length === 0) return null;
            return (
              <div className="sidebar-group" key={group.title}>
                <div className="sidebar-group-label">{group.title}</div>
                <ul>
                  {visibleItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <li key={item.label}>
                        {item.path ? (
                          <NavLink
                            to={item.path}
                            end={item.path === '/'}
                            className={({ isActive }) => (isActive ? 'active' : '')}
                          >
                            <Icon size={17} />
                            <span>{item.label}</span>
                          </NavLink>
                        ) : (
                          <span className="menu-disabled" title="Chưa triển khai">
                            <Icon size={17} />
                            <span>{item.label}</span>
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </nav>

        {currentUser && (
          <div className="sidebar-footer">
            <div className="user-avatar">{getInitials(currentUser.fullName)}</div>
            <div className="sidebar-user-meta">
              <div className="sidebar-user-name">{currentUser.fullName}</div>
              <div className="sidebar-user-role">{currentUser.roleName}</div>
            </div>
          </div>
        )}
      </aside>
    </>
  );
}

export default Sidebar;
