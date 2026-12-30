import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AreaChart, Area, BarChart, Bar, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts';
import StateBanner from '../../components/ui/StateBanner.jsx';
import { useTheme } from '../../contexts/ThemeContext.jsx';
import { getDashboard } from '../../services/report.service.js';
import {
  CashIcon,
  SalesIcon,
  TrendUpIcon,
  RepairsIcon,
  ClockIcon,
  ProductsIcon,
  AlertTriangleIcon,
  PlusIcon,
} from '../../components/ui/Icons.jsx';

function money(n) { return Number(n || 0).toLocaleString('vi-VN') + ' đ'; }

function repairStatusBadgeClass(status) {
  if (status === 'Đã giao khách') return 'badge-success';
  if (status === 'Đã sửa xong') return 'badge-primary';
  if (status === 'Đang sửa') return 'badge-warning';
  return 'badge-info';
}

function StatCard({ label, value, tone, icon: Icon, sub }) {
  return (
    <div className={`stat-card ${tone ? `stat-card-${tone}` : ''}`}>
      <div className="stat-card-top">
        <div className="stat-card-label">{label}</div>
        {Icon && (
          <div className="stat-card-icon">
            <Icon size={17} />
          </div>
        )}
      </div>
      <div className="stat-card-value">{value}</div>
      {sub && <div className="stat-card-sub">{sub}</div>}
    </div>
  );
}

function Dashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const { theme } = useTheme();
  const navigate = useNavigate();

  useEffect(() => {
    getDashboard()
      .then(setData)
      .catch((err) => setError(err?.response?.data?.message || 'Không thể tải dữ liệu dashboard'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <StateBanner type="loading" />;
  if (error) return <StateBanner type="error" message={error} />;
  if (!data) return null;

  const isLight = theme === 'light';
  const gridColor = isLight ? '#E2E8F0' : '#1E293B';
  const axisColor = isLight ? '#64748B' : '#94A3B8';
  const primaryColor = isLight ? '#0D9488' : '#14B8A6';
  const accentColor = isLight ? '#D97706' : '#F59E0B';
  const tooltipStyle = {
    background: isLight ? '#FFFFFF' : '#111722',
    border: `1px solid ${isLight ? '#CBD5E1' : '#2B3B50'}`,
    borderRadius: 12,
    boxShadow: isLight ? '0 10px 30px rgba(15, 23, 42, 0.12)' : '0 12px 32px rgba(0, 0, 0, 0.48)',
    color: isLight ? '#0F172A' : '#F1F5F9',
    fontSize: 13,
  };

  const revenueChartData = data.revenueByDay.map((d) => ({ day: d.Day.slice(5), revenue: Number(d.Revenue) }));
  const salesVsRepairData = [
    { name: 'Bán hàng', value: Number(data.salesVsRepairThisMonth.SalesRevenue), color: primaryColor },
    { name: 'Sửa chữa', value: Number(data.salesVsRepairThisMonth.RepairRevenue), color: accentColor },
  ];
  const lowStockAll = data.lowStockProducts;
  const todayLabel = new Date().toLocaleDateString('vi-VN', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  return (
    <div>
      <section className="studio-banner dashboard-welcome" aria-label="Tổng quan nhanh hôm nay">
        <div className="dashboard-welcome-copy">
          <div className="studio-eyebrow">
            <span className="studio-eyebrow-dot is-live" />
            <span>TỔNG QUAN VẬN HÀNH</span>
            <span className="studio-eyebrow-date">{todayLabel}</span>
          </div>
          <h1>Chào mừng trở lại</h1>
          <p>
            Theo dõi nhanh doanh thu, xưởng sửa chữa và tồn kho theo thời gian thực.
          </p>
          <div className="studio-banner-chips">
            <span className="studio-chip">
              <SalesIcon size={13} />
              <strong>{data.todayOrderCount}</strong> đơn hôm nay
            </span>
            <span className="studio-chip studio-chip-amber">
              <RepairsIcon size={13} />
              <strong>{data.activeRepairs}</strong> xe đang sửa
            </span>
            {lowStockAll.length > 0 && (
              <button
                type="button"
                className="studio-chip studio-chip-danger"
                onClick={() => navigate('/inventory')}
              >
                <AlertTriangleIcon size={13} />
                <strong>{lowStockAll.length}</strong> sắp hết hàng
              </button>
            )}
          </div>
        </div>
        <div className="page-header-actions dashboard-welcome-actions">
          <button type="button" className="btn-primary" onClick={() => navigate('/sales')}>
            <PlusIcon size={16} />
            <span>Tạo đơn bán hàng</span>
          </button>
          <button type="button" className="btn-amber" onClick={() => navigate('/repairs')}>
            <RepairsIcon size={16} />
            <span>Tiếp nhận sửa xe</span>
          </button>
        </div>
      </section>

      <div className="stat-grid">
        <StatCard label="Doanh thu hôm nay" value={money(data.todayRevenue)} icon={CashIcon} sub={`${data.todayOrderCount} đơn bán hàng hôm nay`} />
        <StatCard label="Doanh thu tháng này" value={money(data.monthRevenue)} icon={SalesIcon} tone="info" />
        <StatCard label="Lợi nhuận ước tính" value={money(data.estimatedProfitThisMonth)} icon={TrendUpIcon} tone="profit" sub="Trong tháng hiện tại" />
        <StatCard label="Đang sửa chữa" value={data.activeRepairs} icon={RepairsIcon} tone="warning" sub="Phiếu đang xử lý tại xưởng" />
        <StatCard label="Đã sửa xong (chờ giao)" value={data.unfinishedRepairs} icon={ClockIcon} tone="warning" sub="Cần liên hệ bàn giao khách" />
        <StatCard label="Sản phẩm kinh doanh" value={data.productCount} icon={ProductsIcon} sub={`${lowStockAll.length} mặt hàng sắp hết`} />
      </div>

      <div className="dashboard-grid">
        <div className="panel">
          <div className="panel-header">
            <h2><TrendUpIcon size={17} /> Doanh thu bán hàng 14 ngày gần đây</h2>
          </div>
          {revenueChartData.length === 0 ? <StateBanner type="empty" message="Chưa có dữ liệu doanh thu" /> : (
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={revenueChartData} margin={{ top: 6, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="revGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={primaryColor} stopOpacity={0.32} />
                    <stop offset="95%" stopColor={primaryColor} stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="day" stroke={axisColor} fontSize={12} tickLine={false} axisLine={false} />
                <YAxis width={46} stroke={axisColor} fontSize={11.5} tickLine={false} axisLine={false} tickFormatter={(v) => `${(v / 1000000).toFixed(1)}tr`} />
                <Tooltip formatter={(v) => [money(v), 'Doanh thu']} contentStyle={tooltipStyle} />
                <Area type="monotone" dataKey="revenue" stroke={primaryColor} strokeWidth={2.4} fill="url(#revGradient)" dot={false} activeDot={{ r: 5 }} />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="panel">
          <div className="panel-header">
            <h2><SalesIcon size={17} /> Bán hàng vs Sửa chữa (tháng này)</h2>
          </div>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={salesVsRepairData} margin={{ top: 6, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
              <XAxis dataKey="name" stroke={axisColor} fontSize={12.5} tickLine={false} axisLine={false} />
              <YAxis width={46} stroke={axisColor} fontSize={11.5} tickLine={false} axisLine={false} tickFormatter={(v) => `${(v / 1000000).toFixed(1)}tr`} />
              <Tooltip formatter={(v) => [money(v), 'Doanh thu']} contentStyle={tooltipStyle} cursor={{ fill: isLight ? 'rgba(15,23,42,0.04)' : 'rgba(255,255,255,0.04)' }} />
              <Bar dataKey="value" radius={[10, 10, 0, 0]} maxBarSize={76}>
                {salesVsRepairData.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="dashboard-grid" style={{ marginTop: 20 }}>
        <div className="panel">
          <div className="panel-header">
            <h2><SalesIcon size={17} /> Đơn hàng gần đây</h2>
            <button type="button" className="btn-link" onClick={() => navigate('/sales')}>Xem tất cả</button>
          </div>
          {data.recentSales.length === 0 ? <StateBanner type="empty" /> : (
            <table className="data-table responsive-cards">
              <thead><tr><th>Mã đơn</th><th>Khách hàng</th><th>Ngày</th><th className="num">Thành tiền</th></tr></thead>
              <tbody>
                {data.recentSales.map((o) => (
                  <tr key={o.SalesOrderCode}>
                    <td data-label="Mã đơn"><span className="code-pill">{o.SalesOrderCode}</span></td>
                    <td data-label="Khách hàng" data-card-primary="true">{o.CustomerName || 'Khách vãng lai'}</td>
                    <td data-label="Ngày">{new Date(o.OrderDate).toLocaleDateString('vi-VN')}</td>
                    <td data-label="Thành tiền" className="num"><strong>{money(o.FinalAmount)}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="panel">
          <div className="panel-header">
            <h2><RepairsIcon size={17} /> Phiếu sửa chữa gần đây</h2>
            <button type="button" className="btn-link" onClick={() => navigate('/repairs')}>Xem tất cả</button>
          </div>
          {data.recentRepairs.length === 0 ? <StateBanner type="empty" /> : (
            <table className="data-table responsive-cards">
              <thead><tr><th>Mã phiếu</th><th>Khách hàng</th><th>Trạng thái</th><th>Ngày nhận</th></tr></thead>
              <tbody>
                {data.recentRepairs.map((r) => (
                  <tr key={r.RepairOrderCode}>
                    <td data-label="Mã phiếu"><span className="code-pill">{r.RepairOrderCode}</span></td>
                    <td data-label="Khách hàng" data-card-primary="true">{r.CustomerName}</td>
                    <td data-label="Trạng thái">
                      <span className={`badge badge-dot ${repairStatusBadgeClass(r.Status)}`}>
                        {r.Status}
                      </span>
                    </td>
                    <td data-label="Ngày nhận">{new Date(r.ReceivedDate).toLocaleDateString('vi-VN')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <div className="panel" style={{ marginTop: 20 }}>
        <div className="panel-header">
          <h2><AlertTriangleIcon size={17} /> Sản phẩm sắp hết hàng</h2>
          <button type="button" className="btn-link" onClick={() => navigate('/inventory')}>Nhập kho ngay</button>
        </div>
        {lowStockAll.length === 0 ? <StateBanner type="empty" message="Tất cả sản phẩm đều đủ tồn kho an toàn" /> : (
          <ul className="low-stock-list">
            {data.lowStockProducts.map((p) => {
              const ratio = p.MinStock > 0 ? Math.min(100, Math.round((p.Quantity / p.MinStock) * 100)) : 0;
              return (
                <li key={`p-${p.ProductID}`}>
                  <div className="low-stock-item-top">
                    <span className="code-pill">{p.ProductCode}</span>
                    <span>{p.ProductName}</span>
                    <strong>{p.Quantity} / {p.MinStock}</strong>
                  </div>
                  <div className="stock-meter">
                    <div className={`stock-meter-fill ${p.Quantity === 0 ? 'critical' : ''}`} style={{ width: `${Math.max(4, ratio)}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

export default Dashboard;
