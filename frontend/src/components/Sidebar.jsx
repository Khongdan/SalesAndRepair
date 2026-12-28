import React from 'react';
import { NavLink } from 'react-router-dom';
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
  SettingsIcon,
  CloseIcon,
  StoreIcon,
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
    title: 'Hệ thống',
    items: [
      { label: 'Báo cáo', path: '/reports', icon: ReportsIcon },
      { label: 'Cài đặt', path: '/settings', icon: SettingsIcon },
    ],
  },
];

function Sidebar({ isOpen, onClose }) {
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
          {MENU_GROUPS.map((group) => (
            <div className="sidebar-group" key={group.title}>
              <div className="sidebar-group-label">{group.title}</div>
              <ul>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <li key={item.label}>
                      <NavLink
                        to={item.path}
                        end={item.path === '/'}
                        className={({ isActive }) => (isActive ? 'active' : '')}
                      >
                        <Icon size={17} />
                        <span>{item.label}</span>
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="user-avatar">
            <StoreIcon size={16} />
          </div>
          <div className="sidebar-user-meta">
            <div className="sidebar-user-name">Cửa hàng gia đình</div>
            <div className="sidebar-user-role">Truy cập trực tiếp</div>
          </div>
        </div>
      </aside>
    </>
  );
}

export default Sidebar;
