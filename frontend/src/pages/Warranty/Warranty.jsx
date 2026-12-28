import React, { useState } from 'react';
import StateBanner from '../../components/ui/StateBanner.jsx';
import WarrantyBadge from '../../components/ui/WarrantyBadge.jsx';
import { searchWarranty } from '../../services/warranty.service.js';
import { SearchIcon, WarrantyIcon } from '../../components/ui/Icons.jsx';

const TYPE_LABEL = { SALE: 'Bán hàng', REPAIR: 'Sửa chữa' };

function Warranty() {
  const [keyword, setKeyword] = useState('');
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!keyword.trim()) return;
    setLoading(true);
    setError('');
    try {
      const data = await searchWarranty(keyword.trim());
      setResults(data);
    } catch (err) {
      setError(err?.response?.data?.message || 'Không thể tra cứu bảo hành');
      setResults(null);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Tra cứu bảo hành</h1>
          <p className="page-subtitle">Kiểm tra nhanh trạng thái bảo hành cho đơn bán lẻ và phiếu sửa chữa.</p>
        </div>
      </div>

      <div className="warranty-hero">
        <p>
          Nhập số điện thoại khách hàng, biển số xe / số khung, hoặc mã đơn hàng / phiếu sửa chữa
          để xem toàn bộ lịch sử còn hạn hoặc hết hạn bảo hành.
        </p>

        <form className="filter-bar" onSubmit={handleSearch}>
          <div className="search-input-wrap">
            <SearchIcon size={17} />
            <input
              placeholder="VD: 0912345678, 59-P1 123.45, SO-0001..."
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              autoFocus
            />
          </div>
          <button className="btn-primary" type="submit" disabled={loading}>
            <WarrantyIcon size={16} />
            <span>{loading ? 'Đang tra cứu...' : 'Tra cứu bảo hành'}</span>
          </button>
        </form>
      </div>

      {loading && <StateBanner type="loading" />}
      {!loading && error && <StateBanner type="error" message={error} />}

      {!loading && !error && results !== null && results.length === 0 && (
        <StateBanner type="empty" message="Không tìm thấy lần mua hàng hoặc sửa chữa nào có bảo hành khớp với từ khóa này" />
      )}

      {!loading && !error && results && results.length > 0 && (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Loại</th>
                <th>Mã đơn / phiếu</th>
                <th>Khách hàng</th>
                <th>Số điện thoại</th>
                <th>Sản phẩm / Xe</th>
                <th>Trạng thái bảo hành</th>
              </tr>
            </thead>
            <tbody>
              {results.map((r) => (
                <tr key={`${r.type}-${r.orderId}`}>
                  <td>
                    <span className={`badge badge-dot ${r.type === 'REPAIR' ? 'badge-warning' : 'badge-primary'}`}>
                      {TYPE_LABEL[r.type] || r.type}
                    </span>
                  </td>
                  <td><span className="code-pill">{r.orderCode}</span></td>
                  <td><strong>{r.customerName}</strong></td>
                  <td className="mono">{r.customerPhone || '—'}</td>
                  <td>{r.itemName}</td>
                  <td><WarrantyBadge warrantyMonths={r.warrantyMonths} warrantyExpiry={r.warrantyExpiry} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default Warranty;
