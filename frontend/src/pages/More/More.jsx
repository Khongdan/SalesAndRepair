import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../../contexts/ThemeContext.jsx';
import { getStoreSettings } from '../../services/storeSettings.service.js';
import { getDashboard } from '../../services/report.service.js';
import {
  WrenchBrandIcon,
  InventoryIcon,
  WarrantyIcon,
  CustomersIcon,
  ReportsIcon,
  SettingsIcon,
  SalesIcon,
  RepairsIcon,
  ProductsIcon,
  AlertTriangleIcon,
  ChevronRightIcon,
  SunIcon,
  MoonIcon,
  StoreIcon,
  SmartphoneIcon,
} from '../../components/ui/Icons.jsx';

const ANDROID_APK_RELEASE_URL = 'https://github.com/Khongdan/SalesAndRepair/releases/latest';

function formatCompactMoney(n) {
  const num = Number(n || 0);
  if (num >= 1_000_000) {
    const m = num / 1_000_000;
    return `${Number.isInteger(m) ? m : m.toFixed(1)} tr`;
  }
  return `${num.toLocaleString('vi-VN')} đ`;
}

/**
 * Trang "Thêm" dạng màn hình gốc cho điện thoại (thay thế ngăn kéo Sidebar kiểu máy tính).
 * Gom toàn bộ tính năng mở rộng (Kho hàng, Bảo hành, Khách hàng, Báo cáo, Cài đặt, Giao diện)
 * thành trung tâm điều hướng trực quan, chạm bằng 1 tay thuận tiện.
 */
function More() {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const isInsideAndroidApp = typeof window !== 'undefined' && Boolean(window.AndroidHost);
  const [store, setStore] = useState(null);
  const [summary, setSummary] = useState(null);

  useEffect(() => {
    let active = true;
    getStoreSettings()
      .then((res) => { if (active && res) setStore(res); })
      .catch(() => {});
    getDashboard()
      .then((res) => { if (active && res) setSummary(res); })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  const lowStockCount = summary?.lowStockProducts?.length || 0;
  const activeRepairs = Number(summary?.activeRepairs || 0);
  const todayRevenue = Number(summary?.todayRevenue || 0);
  const storeName = store?.StoreName?.trim() || 'Cửa hàng gia đình';
  const storeSub = [store?.Phone, store?.Address].filter(Boolean).join(' · ')
    || 'Workshop Studio · Bán hàng & Sửa chữa';

  const operationItems = [
    {
      path: '/inventory',
      label: 'Kho hàng',
      desc: 'Nhập xuất tồn & ảnh hóa đơn',
      icon: InventoryIcon,
      tone: 'amber',
      badge: lowStockCount > 0 ? `${lowStockCount} sắp hết` : '',
      badgeTone: 'danger',
    },
    {
      path: '/warranty',
      label: 'Tra cứu Bảo hành',
      desc: 'Kiểm tra theo SĐT, biển số, mã đơn',
      icon: WarrantyIcon,
      tone: 'primary',
    },
    {
      path: '/customers',
      label: 'Khách hàng',
      desc: 'Danh bạ, công nợ & lịch sử mua sửa',
      icon: CustomersIcon,
      tone: 'info',
    },
  ];

  const systemItems = [
    {
      path: '/reports',
      label: 'Báo cáo & Phân tích',
      desc: 'Doanh thu, lợi nhuận & xuất Excel',
      icon: ReportsIcon,
      tone: 'success',
    },
    {
      path: '/settings',
      label: 'Cài đặt cửa hàng',
      desc: 'Hóa đơn A6, QR ngân hàng & bảng giá',
      icon: SettingsIcon,
      tone: 'neutral',
    },
  ];

  const primaryQuickShortcuts = [
    { path: '/sales', label: 'Bán hàng (POS)', icon: SalesIcon, tone: 'primary' },
    { path: '/repairs', label: 'Sửa chữa', icon: RepairsIcon, tone: 'amber' },
    { path: '/products', label: 'Sản phẩm', icon: ProductsIcon, tone: 'info' },
  ];

  return (
    <div className="more-page">
      {/* Banner thông tin cửa hàng & nhịp vận hành */}
      <section className="studio-banner more-hero-banner" aria-label="Thông tin cửa hàng">
        <div className="more-hero-head">
          <div className="more-hero-identity">
            <div className="more-hero-emblem" aria-hidden="true">
              <WrenchBrandIcon size={21} />
            </div>
            <div className="more-hero-text">
              <div className="studio-eyebrow" style={{ marginBottom: 4 }}>
                <span className="studio-eyebrow-dot is-live" />
                <span>TRUNG TÂM TIỆN ÍCH</span>
              </div>
              <h1>{storeName}</h1>
              <p className="more-hero-sub">{storeSub}</p>
            </div>
          </div>

          <button
            type="button"
            className="btn-secondary btn-sm more-hero-settings-btn"
            onClick={() => navigate('/settings')}
            aria-label="Sửa thông tin cửa hàng"
          >
            <StoreIcon size={14} />
            <span className="more-hero-settings-full">Sửa cửa hàng</span>
            <span className="more-hero-settings-short">Sửa</span>
          </button>
        </div>

        {summary && (
          <div className="more-hero-metrics" aria-label="Tóm tắt nhanh hôm nay">
            <button
              type="button"
              className="more-metric-pill"
              onClick={() => navigate('/reports')}
            >
              <span className="more-metric-label">Hôm nay</span>
              <strong className="more-metric-value num-tabular">{formatCompactMoney(todayRevenue)}</strong>
            </button>
            <button
              type="button"
              className="more-metric-pill is-amber"
              onClick={() => navigate('/repairs')}
            >
              <span className="more-metric-label">Đang sửa</span>
              <strong className="more-metric-value num-tabular">{activeRepairs} xe</strong>
            </button>
            <button
              type="button"
              className={`more-metric-pill ${lowStockCount > 0 ? 'is-danger' : 'is-success'}`}
              onClick={() => navigate('/inventory')}
            >
              <span className="more-metric-label">Tồn kho</span>
              <strong className="more-metric-value num-tabular">
                {lowStockCount > 0 ? `${lowStockCount} sắp hết` : 'Đủ hàng'}
              </strong>
            </button>
          </div>
        )}
      </section>

      {/* Lối tắt nổi bật dạng Bento 2 cột */}
      <section className="more-bento-grid" aria-label="Truy cập nhanh">
        <button
          type="button"
          className="more-bento-card more-bento-primary"
          onClick={() => navigate('/warranty')}
        >
          <div className="more-bento-top">
            <span className="more-icon-tile tone-primary">
              <WarrantyIcon size={20} />
            </span>
            <ChevronRightIcon size={16} className="more-bento-arrow" />
          </div>
          <div className="more-bento-body">
            <strong>Tra cứu bảo hành</strong>
            <span>SĐT, biển số, mã đơn</span>
          </div>
        </button>

        <button
          type="button"
          className="more-bento-card more-bento-amber"
          onClick={() => navigate('/inventory')}
        >
          <div className="more-bento-top">
            <span className="more-icon-tile tone-amber">
              <InventoryIcon size={20} />
            </span>
            {lowStockCount > 0 ? (
              <span className="badge badge-danger more-bento-badge">
                <AlertTriangleIcon size={11} /> {lowStockCount}
              </span>
            ) : (
              <ChevronRightIcon size={16} className="more-bento-arrow" />
            )}
          </div>
          <div className="more-bento-body">
            <strong>Kho &amp; Nhập hàng</strong>
            <span>Tồn kho, ảnh hóa đơn</span>
          </div>
        </button>
      </section>

      <div className="more-groups-grid">
        {/* Nhóm 1: Vận hành & Khách hàng */}
        <section className="more-section" aria-labelledby="more-group-ops">
          <div className="more-section-label" id="more-group-ops">Vận hành &amp; Khách hàng</div>
          <div className="more-menu-card">
            {operationItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.path}
                  type="button"
                  className="more-menu-row"
                  onClick={() => navigate(item.path)}
                >
                  <span className={`more-icon-tile tone-${item.tone}`}>
                    <Icon size={19} />
                  </span>
                  <span className="more-menu-copy">
                    <strong>{item.label}</strong>
                    <span>{item.desc}</span>
                  </span>
                  {item.badge && (
                    <span className={`badge badge-${item.badgeTone || 'primary'} more-row-badge`}>
                      {item.badge}
                    </span>
                  )}
                  <ChevronRightIcon size={17} className="more-row-chevron" />
                </button>
              );
            })}
          </div>
        </section>

        {/* Nhóm 2: Báo cáo & Hệ thống */}
        <section className="more-section" aria-labelledby="more-group-sys">
          <div className="more-section-label" id="more-group-sys">Báo cáo &amp; Hệ thống</div>
          <div className="more-menu-card">
            {systemItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.path}
                  type="button"
                  className="more-menu-row"
                  onClick={() => navigate(item.path)}
                >
                  <span className={`more-icon-tile tone-${item.tone}`}>
                    <Icon size={19} />
                  </span>
                  <span className="more-menu-copy">
                    <strong>{item.label}</strong>
                    <span>{item.desc}</span>
                  </span>
                  <ChevronRightIcon size={17} className="more-row-chevron" />
                </button>
              );
            })}

            {/* Công tắc đổi giao diện Tối / Sáng dạng native switch */}
            <button
              type="button"
              role="switch"
              aria-checked={theme === 'dark'}
              className="more-menu-row more-theme-row"
              onClick={toggleTheme}
            >
              <span className={`more-icon-tile ${theme === 'dark' ? 'tone-primary' : 'tone-amber'}`}>
                {theme === 'dark' ? <MoonIcon size={19} /> : <SunIcon size={19} />}
              </span>
              <span className="more-menu-copy">
                <strong>Giao diện hiển thị</strong>
                <span>{theme === 'dark' ? 'Đang dùng chế độ Tối (Obsidian)' : 'Đang dùng chế độ Sáng (Porcelain)'}</span>
              </span>
              <span className={`more-switch ${theme === 'dark' ? 'is-on' : ''}`} aria-hidden="true">
                <span className="more-switch-thumb" />
              </span>
            </button>

            {/* Nơi tải app Android APK từ GitHub Releases (tự ẩn khi đang mở trong app Android) */}
            {!isInsideAndroidApp && (
              <a
                href={ANDROID_APK_RELEASE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="more-menu-row"
                style={{ textDecoration: 'none', color: 'inherit' }}
              >
                <span className="more-icon-tile tone-primary">
                  <SmartphoneIcon size={19} />
                </span>
                <span className="more-menu-copy">
                  <strong>Ứng dụng Android (APK)</strong>
                  <span>Tải bản mới nhất trên GitHub Releases · cần bật Tailscale VPN</span>
                </span>
                <ChevronRightIcon size={17} className="more-row-chevron" />
              </a>
            )}
          </div>
        </section>
      </div>

      {/* Lối tắt quay nhanh nghiệp vụ chính (hữu ích khi mở /more trên màn hình lớn) */}
      <section className="more-section more-desktop-shortcuts" aria-labelledby="more-group-quick">
        <div className="more-section-label" id="more-group-quick">Nghiệp vụ thường dùng</div>
        <div className="more-pill-shortcuts">
          {primaryQuickShortcuts.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.path}
                type="button"
                className="more-pill-shortcut"
                onClick={() => navigate(item.path)}
              >
                <span className={`more-icon-tile tone-${item.tone} is-sm`}>
                  <Icon size={15} />
                </span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}

export default More;
