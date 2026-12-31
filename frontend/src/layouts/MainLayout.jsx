import React, { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from '../components/Sidebar.jsx';
import Header from '../components/Header.jsx';
import MobileBottomNav from '../components/MobileBottomNav.jsx';

// Layout tổng thể:
// - Desktop (> 768px): Sidebar cố định bên trái + Header + nội dung chính.
// - Mobile (<= 768px): Ẩn hoàn toàn Sidebar máy tính, dùng thanh điều hướng 5 tab dưới cùng
//   (Tổng quan | Bán hàng | Sửa chữa | Sản phẩm | Thêm) cùng nút Quay lại gốc trên Header cho các trang con.
function MainLayout() {
  const { pathname } = useLocation();

  // Luôn đưa cuộn trang về đầu mỗi khi chuyển màn hình (tránh trang con mở ở vị trí cuộn cũ trên mobile).
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="app-main">
        <Header />
        <main className="app-content">
          <Outlet />
        </main>
        <MobileBottomNav />
      </div>
    </div>
  );
}

export default MainLayout;
