import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import MainLayout from './layouts/MainLayout.jsx';
import Dashboard from './pages/Dashboard/Dashboard.jsx';
import Products from './pages/Products/Products.jsx';
import Inventory from './pages/Inventory/Inventory.jsx';
import Customers from './pages/Customers/Customers.jsx';
import Sales from './pages/Sales/Sales.jsx';
import Repairs from './pages/Repairs/Repairs.jsx';
import Warranty from './pages/Warranty/Warranty.jsx';
import Reports from './pages/Reports/Reports.jsx';
import Settings from './pages/Settings/Settings.jsx';
import More from './pages/More/More.jsx';
import PublicProduct from './pages/Public/PublicProduct.jsx';
import RemoteScanner from './pages/RemoteScanner/RemoteScanner.jsx';

// Chế độ gia đình — đã bỏ hoàn toàn màn hình đăng nhập và phân quyền tài khoản.
// Mọi đường dẫn mở trực tiếp vào giao diện quản lý; /login tự chuyển về trang chủ.
function App() {
  return (
    <Routes>
      <Route path="/login" element={<Navigate to="/" replace />} />
      <Route path="/users" element={<Navigate to="/" replace />} />
      {/* Trang công khai xem khi quét mã QR & trang điện thoại quét từ xa */}
      <Route path="/scan/products/:code" element={<PublicProduct />} />
      <Route path="/scan/components/:code" element={<PublicProduct />} />
      <Route path="/remote-scanner/:sessionId" element={<RemoteScanner />} />
      <Route path="/" element={<MainLayout />}>
        <Route index element={<Dashboard />} />
        <Route path="products" element={<Products />} />
        <Route path="inventory" element={<Inventory />} />
        <Route path="customers" element={<Customers />} />
        <Route path="sales" element={<Sales />} />
        <Route path="repairs" element={<Repairs />} />
        <Route path="warranty" element={<Warranty />} />
        <Route path="reports" element={<Reports />} />
        <Route path="settings" element={<Settings />} />
        <Route path="more" element={<More />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;
