import React, { useEffect, useState, useCallback } from 'react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import StateBanner from '../../components/ui/StateBanner.jsx';
import Toast from '../../components/ui/Toast.jsx';
import WarrantyBadge from '../../components/ui/WarrantyBadge.jsx';
import { useTheme } from '../../contexts/ThemeContext.jsx';
import {
  getRevenueReport,
  getProfitReport,
  getTopProducts,
  getTopComponents,
  getInventoryReport,
  getRevenueSummary,
  getDebtReport,
  downloadDebtCsv,
  downloadRevenueCsv,
  downloadReportsXlsx,
} from '../../services/report.service.js';
import { getExpiringWarranties, downloadExpiringWarrantiesCsv } from '../../services/warranty.service.js';
import { getActivityLogs } from '../../services/activityLog.service.js';
import {
  FileSpreadsheetIcon,
  DownloadIcon,
  TrendUpIcon,
  CashIcon,
  ProductsIcon,
  AlertTriangleIcon,
  WarrantyIcon,
  HistoryIcon,
} from '../../components/ui/Icons.jsx';

function money(n) { return Number(n || 0).toLocaleString('vi-VN') + ' đ'; }

function RevenueSection({ dateRange }) {
  const [revenue, setRevenue] = useState(null);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);
  const { theme } = useTheme();

  useEffect(() => {
    setLoading(true);
    Promise.all([
      getRevenueReport({ ...dateRange, groupBy: 'day' }),
      getRevenueSummary(dateRange),
    ]).then(([r, s]) => { setRevenue(r); setSummary(s); }).finally(() => setLoading(false));
  }, [dateRange]);

  const chartData = revenue?.sales.map((d) => ({ period: d.Period, revenue: Number(d.Revenue) })) || [];
  const isLight = theme === 'light';
  const gridColor = isLight ? '#E2E8F0' : '#1E293B';
  const axisColor = isLight ? '#64748B' : '#94A3B8';
  const primaryColor = isLight ? '#0D9488' : '#14B8A6';
  const tooltipStyle = {
    background: isLight ? '#FFFFFF' : '#111722',
    border: `1px solid ${isLight ? '#CBD5E1' : '#2B3B50'}`,
    borderRadius: 12,
    boxShadow: isLight ? '0 10px 30px rgba(15, 23, 42, 0.12)' : '0 12px 32px rgba(0, 0, 0, 0.48)',
    color: isLight ? '#0F172A' : '#F1F5F9',
    fontSize: 13,
  };

  const handleExport = async () => {
    try {
      await downloadRevenueCsv(dateRange);
    } catch {
      setToast({ type: 'error', message: 'Không thể xuất CSV' });
    }
  };

  return (
    <div className="panel">
      <div className="panel-header">
        <h2><TrendUpIcon size={17} /> Doanh thu</h2>
        <button type="button" className="btn-secondary btn-sm" onClick={handleExport}>
          <DownloadIcon size={14} /> Xuất CSV
        </button>
      </div>
      {loading && <StateBanner type="loading" />}
      {!loading && summary && (
        <div className="stat-grid" style={{ marginBottom: 18 }}>
          <div className="stat-card">
            <div className="stat-card-label">Doanh thu bán hàng</div>
            <div className="stat-card-value">{money(summary.salesRevenue)}</div>
          </div>
          <div className="stat-card stat-card-warning">
            <div className="stat-card-label">Doanh thu sửa chữa</div>
            <div className="stat-card-value">{money(summary.repairRevenue)}</div>
          </div>
          <div className="stat-card stat-card-info">
            <div className="stat-card-label">Số đơn bán hàng</div>
            <div className="stat-card-value">{summary.salesOrderCount}</div>
          </div>
        </div>
      )}
      {!loading && chartData.length > 0 && (
        <ResponsiveContainer width="100%" height={250}>
          <AreaChart data={chartData} margin={{ top: 6, right: 12, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="reportRevGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={primaryColor} stopOpacity={0.3} />
                <stop offset="95%" stopColor={primaryColor} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
            <XAxis dataKey="period" stroke={axisColor} fontSize={12} tickLine={false} axisLine={false} />
            <YAxis width={46} stroke={axisColor} fontSize={11.5} tickLine={false} axisLine={false} tickFormatter={(v) => `${(v / 1000000).toFixed(1)}tr`} />
            <Tooltip formatter={(v) => [money(v), 'Doanh thu']} contentStyle={tooltipStyle} />
            <Area type="monotone" dataKey="revenue" stroke={primaryColor} strokeWidth={2.4} fill="url(#reportRevGrad)" dot={false} />
          </AreaChart>
        </ResponsiveContainer>
      )}
      {toast && <Toast type={toast.type} message={toast.message} onClose={() => setToast(null)} />}
    </div>
  );
}

function ProfitSection({ dateRange }) {
  const [profit, setProfit] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    getProfitReport(dateRange).then(setProfit).finally(() => setLoading(false));
  }, [dateRange]);

  return (
    <div className="panel">
      <h2><CashIcon size={17} /> Lợi nhuận (ước tính)</h2>
      <p style={{ fontSize: 12.5, color: 'var(--color-muted)', marginTop: -8, marginBottom: 16 }}>
        Tính theo giá nhập hiện tại của sản phẩm — mang tính tham khảo cho kỳ báo cáo.
      </p>
      {loading && <StateBanner type="loading" />}
      {!loading && profit && (
        <div className="stat-grid" style={{ marginBottom: 0 }}>
          <div className="stat-card">
            <div className="stat-card-label">Doanh thu</div>
            <div className="stat-card-value">{money(profit.revenue)}</div>
          </div>
          <div className="stat-card stat-card-warning">
            <div className="stat-card-label">Giá vốn ước tính</div>
            <div className="stat-card-value">{money(profit.estimatedCost)}</div>
          </div>
          <div className="stat-card stat-card-profit">
            <div className="stat-card-label">Lợi nhuận ước tính</div>
            <div className="stat-card-value">{money(profit.estimatedProfit)}</div>
          </div>
        </div>
      )}
    </div>
  );
}

function TopItemsSection({ dateRange }) {
  const [topProducts, setTopProducts] = useState([]);
  const [topComponents, setTopComponents] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([getTopProducts(dateRange), getTopComponents(dateRange)])
      .then(([p, c]) => { setTopProducts(p); setTopComponents(c); })
      .finally(() => setLoading(false));
  }, [dateRange]);

  return (
    <div className="dashboard-grid">
      <div className="panel">
        <h2><ProductsIcon size={17} /> Sản phẩm bán chạy</h2>
        {loading && <StateBanner type="loading" />}
        {!loading && topProducts.length === 0 && <StateBanner type="empty" />}
        {!loading && topProducts.length > 0 && (
          <table className="data-table responsive-cards">
            <thead><tr><th>Sản phẩm</th><th className="num">SL bán</th><th className="num">Doanh thu</th></tr></thead>
            <tbody>
              {topProducts.map((p, idx) => (
                <tr key={p.ProductID}>
                  <td data-label="Sản phẩm" data-card-primary="true">
                    <span className={`rank-badge ${idx === 0 ? 'top-1' : idx === 1 ? 'top-2' : ''}`}>{idx + 1}</span>
                    <strong>{p.ProductName}</strong>
                  </td>
                  <td data-label="SL bán" className="num">{p.TotalQuantitySold}</td>
                  <td data-label="Doanh thu" className="num"><strong>{money(p.TotalRevenue)}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <div className="panel">
        <h2><ProductsIcon size={17} /> Linh kiện sử dụng nhiều</h2>
        {loading && <StateBanner type="loading" />}
        {!loading && topComponents.length === 0 && <StateBanner type="empty" />}
        {!loading && topComponents.length > 0 && (
          <table className="data-table responsive-cards">
            <thead><tr><th>Linh kiện</th><th className="num">SL dùng</th><th className="num">Doanh thu</th></tr></thead>
            <tbody>
              {topComponents.map((c, idx) => (
                <tr key={c.ComponentID}>
                  <td data-label="Linh kiện" data-card-primary="true">
                    <span className={`rank-badge ${idx === 0 ? 'top-1' : idx === 1 ? 'top-2' : ''}`}>{idx + 1}</span>
                    <strong>{c.ComponentName}</strong>
                  </td>
                  <td data-label="SL dùng" className="num">{c.TotalQuantityUsed}</td>
                  <td data-label="Doanh thu" className="num"><strong>{money(c.TotalRevenue)}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function InventoryReportSection() {
  const [inventory, setInventory] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getInventoryReport().then(setInventory).finally(() => setLoading(false));
  }, []);

  return (
    <div className="panel">
      <h2><ProductsIcon size={17} /> Tổng quan tồn kho</h2>
      {loading && <StateBanner type="loading" />}
      {!loading && inventory && (
        <div className="stat-grid" style={{ marginBottom: 0 }}>
          <div className="stat-card stat-card-info">
            <div className="stat-card-label">Tổng số lượng sản phẩm tồn</div>
            <div className="stat-card-value">{Number(inventory.products.TotalUnits || 0).toLocaleString('vi-VN')}</div>
          </div>
          <div className="stat-card">
            <div className="stat-card-label">Giá trị tồn sản phẩm</div>
            <div className="stat-card-value">{money(inventory.products.TotalValue)}</div>
          </div>
        </div>
      )}
    </div>
  );
}

const TYPE_LABEL = { SALE: 'Bán hàng', REPAIR: 'Sửa chữa' };

function DebtSection() {
  const [data, setData] = useState({ rows: [], totalDebt: 0, count: 0 });
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    getDebtReport().then(setData).finally(() => setLoading(false));
  }, []);

  const handleExport = async () => {
    try {
      await downloadDebtCsv();
    } catch {
      setToast({ type: 'error', message: 'Không thể xuất CSV' });
    }
  };

  return (
    <div className="panel">
      <div className="panel-header">
        <h2><AlertTriangleIcon size={17} /> Công nợ khách hàng</h2>
        <button type="button" className="btn-secondary btn-sm" onClick={handleExport}>
          <DownloadIcon size={14} /> Xuất CSV
        </button>
      </div>
      {loading && <StateBanner type="loading" />}
      {!loading && (
        <div className="stat-grid" style={{ marginBottom: 16 }}>
          <div className="stat-card stat-card-danger">
            <div className="stat-card-label">Tổng công nợ phải thu</div>
            <div className="stat-card-value">{money(data.totalDebt)}</div>
          </div>
          <div className="stat-card stat-card-warning">
            <div className="stat-card-label">Số đơn / phiếu còn nợ</div>
            <div className="stat-card-value">{data.count}</div>
          </div>
        </div>
      )}
      {!loading && data.rows.length === 0 && <StateBanner type="empty" message="Không có công nợ nào — mọi đơn/phiếu đã thanh toán đủ" />}
      {!loading && data.rows.length > 0 && (
        <table className="data-table responsive-cards">
          <thead>
            <tr>
              <th>Loại</th>
              <th>Mã đơn / phiếu</th>
              <th>Khách hàng</th>
              <th>SĐT</th>
              <th className="num">Tổng tiền</th>
              <th className="num">Đã trả</th>
              <th className="num">Còn nợ</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((r, idx) => (
              <tr key={`${r.type}-${r.orderCode}-${idx}`}>
                <td data-label="Loại">
                  <span className={`badge badge-dot ${r.type === 'REPAIR' ? 'badge-warning' : 'badge-primary'}`}>
                    {TYPE_LABEL[r.type] || r.type}
                  </span>
                </td>
                <td data-label="Mã đơn / phiếu"><span className="code-pill">{r.orderCode}</span></td>
                <td data-label="Khách hàng" data-card-primary="true"><strong>{r.customerName}</strong></td>
                <td data-label="SĐT" className="mono">{r.customerPhone || '—'}</td>
                <td data-label="Tổng tiền" className="num">{money(r.totalAmount)}</td>
                <td data-label="Đã trả" className="num">{money(r.paidAmount)}</td>
                <td data-label="Còn nợ" className="num"><strong style={{ color: 'var(--color-danger)' }}>{money(r.remainingAmount)}</strong></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {toast && <Toast type={toast.type} message={toast.message} onClose={() => setToast(null)} />}
    </div>
  );
}

function WarrantyExpiringSection() {
  const [days, setDays] = useState(30);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    setLoading(true);
    getExpiringWarranties({ days }).then(setRows).finally(() => setLoading(false));
  }, [days]);

  const handleExport = async () => {
    try {
      await downloadExpiringWarrantiesCsv({ days });
    } catch {
      setToast({ type: 'error', message: 'Không thể xuất CSV' });
    }
  };

  return (
    <div className="panel">
      <div className="panel-header">
        <h2><WarrantyIcon size={17} /> Bảo hành sắp hết hạn</h2>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            style={{
              background: 'var(--color-bg)',
              border: '1px solid var(--color-border)',
              borderRadius: 8,
              padding: '6px 10px',
              color: 'var(--color-text)',
              fontSize: 13,
            }}
          >
            <option value={7}>Trong 7 ngày</option>
            <option value={15}>Trong 15 ngày</option>
            <option value={30}>Trong 30 ngày</option>
            <option value={60}>Trong 60 ngày</option>
          </select>
          <button type="button" className="btn-secondary btn-sm" onClick={handleExport}>
            <DownloadIcon size={14} /> Xuất CSV
          </button>
        </div>
      </div>

      {loading && <StateBanner type="loading" />}
      {!loading && rows.length === 0 && <StateBanner type="empty" message="Không có bảo hành nào sắp hết hạn trong khoảng đã chọn" />}
      {!loading && rows.length > 0 && (
        <table className="data-table responsive-cards">
          <thead>
            <tr><th>Loại</th><th>Mã đơn / phiếu</th><th>Khách hàng</th><th>SĐT</th><th>Sản phẩm / Xe</th><th>Hạn bảo hành</th></tr>
          </thead>
          <tbody>
            {rows.map((r, idx) => (
              <tr key={`${r.type}-${r.orderCode}-${idx}`}>
                <td data-label="Loại">
                  <span className={`badge badge-dot ${r.type === 'REPAIR' ? 'badge-warning' : 'badge-primary'}`}>
                    {TYPE_LABEL[r.type] || r.type}
                  </span>
                </td>
                <td data-label="Mã đơn / phiếu"><span className="code-pill">{r.orderCode}</span></td>
                <td data-label="Khách hàng" data-card-primary="true"><strong>{r.customerName}</strong></td>
                <td data-label="SĐT" className="mono">{r.customerPhone || '—'}</td>
                <td data-label="Sản phẩm / Xe">{r.itemName}</td>
                <td data-label="Hạn bảo hành"><WarrantyBadge warrantyMonths={1} warrantyExpiry={r.warrantyExpiry} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {toast && <Toast type={toast.type} message={toast.message} onClose={() => setToast(null)} />}
    </div>
  );
}

function ActivityLogSection() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    getActivityLogs({ page: 1, pageSize: 30 }).then((res) => setLogs(res.items)).finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="panel">
      <div className="panel-header">
        <h2><HistoryIcon size={17} /> Nhật ký hệ thống (30 gần nhất)</h2>
        <span className="order-count">{logs.length}</span>
      </div>
      {loading && <StateBanner type="loading" />}
      {!loading && logs.length === 0 && <StateBanner type="empty" />}
      {!loading && logs.length > 0 && (
        <table className="data-table responsive-cards">
          <thead><tr><th>Thời gian</th><th>Người dùng</th><th>Hành động</th><th>Mô tả</th></tr></thead>
          <tbody>
            {logs.map((log) => (
              <tr key={log.ActivityLogID}>
                <td data-label="Thời gian" className="mono">{new Date(log.CreatedAt).toLocaleString('vi-VN')}</td>
                <td data-label="Người dùng"><strong>{log.UserName || '—'}</strong></td>
                <td data-label="Hành động"><span className="code-pill">{log.Action}</span></td>
                <td data-label="Mô tả">{log.Description || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function Reports() {
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [section, setSection] = useState('all');
  const [exportingXlsx, setExportingXlsx] = useState(false);
  const [exportToast, setExportToast] = useState(null);
  const dateRange = { startDate: startDate || undefined, endDate: endDate || undefined };

  const handleExportXlsx = async () => {
    setExportingXlsx(true);
    try {
      await downloadReportsXlsx(dateRange);
    } catch {
      setExportToast({ type: 'error', message: 'Không thể xuất file Excel' });
    } finally {
      setExportingXlsx(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Báo cáo &amp; Phân tích</h1>
          <p className="page-subtitle">Thống kê doanh thu, lợi nhuận, hàng bán chạy, công nợ và lịch sử hệ thống.</p>
        </div>
        <button type="button" className="btn-primary" onClick={handleExportXlsx} disabled={exportingXlsx}>
          <FileSpreadsheetIcon size={16} />
          <span>{exportingXlsx ? 'Đang xuất Excel...' : 'Xuất Excel tổng hợp'}</span>
        </button>
      </div>

      <div className="filter-bar" style={{ alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <div className="tabs" style={{ marginBottom: 0 }}>
          <button type="button" className={section === 'all' ? 'tab-active' : ''} onClick={() => setSection('all')}>Tất cả</button>
          <button type="button" className={section === 'finance' ? 'tab-active' : ''} onClick={() => setSection('finance')}>Tài chính</button>
          <button type="button" className={section === 'items' ? 'tab-active' : ''} onClick={() => setSection('items')}>Sản phẩm &amp; Kho</button>
          <button type="button" className={section === 'risk' ? 'tab-active' : ''} onClick={() => setSection('risk')}>Công nợ &amp; Bảo hành</button>
          <button type="button" className={section === 'logs' ? 'tab-active' : ''} onClick={() => setSection('logs')}>Nhật ký</button>
        </div>

        <div className="reports-date-row">
          <label>
            Từ ngày
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </label>
          <label>
            Đến ngày
            <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </label>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
        {(section === 'all' || section === 'finance') && (
          <>
            <RevenueSection dateRange={dateRange} />
            <ProfitSection dateRange={dateRange} />
          </>
        )}
        {(section === 'all' || section === 'items') && (
          <>
            <TopItemsSection dateRange={dateRange} />
            <InventoryReportSection />
          </>
        )}
        {(section === 'all' || section === 'risk') && (
          <>
            <DebtSection />
            <WarrantyExpiringSection />
          </>
        )}
        {(section === 'all' || section === 'logs') && <ActivityLogSection />}
      </div>

      {exportToast && <Toast type={exportToast.type} message={exportToast.message} onClose={() => setExportToast(null)} />}
    </div>
  );
}

export default Reports;
