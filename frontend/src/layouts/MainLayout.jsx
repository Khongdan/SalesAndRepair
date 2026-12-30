import React, { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from '../components/Sidebar.jsx';
import Header from '../components/Header.jsx';
import MobileBottomNav from '../components/MobileBottomNav.jsx';

// Layout tổng thể: Sidebar bên trái + Header phía trên + nội dung chính ở giữa.
// Responsive: trên điện thoại có thêm MobileBottomNav cố định ở đáy màn hình,
// Sidebar chuyển thành ngăn kéo mở từ nút hamburger hoặc tab "Thêm".
function MainLayout() {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const location = useLocation();

  // Tự đóng menu mobile mỗi khi chuyển trang.
  useEffect(() => {
    setMobileNavOpen(false);
  }, [location.pathname]);

  // Khóa cuộn nền khi ngăn kéo menu mobile đang mở.
  useEffect(() => {
    if (!mobileNavOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [mobileNavOpen]);

  return (
    <div className="app-shell">
      <Sidebar isOpen={mobileNavOpen} onClose={() => setMobileNavOpen(false)} />
      <div className="app-main">
        <Header onToggleMenu={() => setMobileNavOpen((v) => !v)} />
        <main className="app-content">
          <Outlet />
        </main>
        <MobileBottomNav
          menuOpen={mobileNavOpen}
          onOpenMore={() => setMobileNavOpen((v) => !v)}
        />
      </div>
    </div>
  );
}

export default MainLayout;
