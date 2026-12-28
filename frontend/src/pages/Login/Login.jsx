import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { login } from '../../services/auth.service.js';
import { useTheme } from '../../contexts/ThemeContext.jsx';
import {
  WrenchBrandIcon,
  SunIcon,
  MoonIcon,
  SalesIcon,
  RepairsIcon,
  WarrantyIcon,
  UsersIcon,
  LockIcon,
  EyeIcon,
  EyeOffIcon,
  AlertCircleIcon,
} from '../../components/ui/Icons.jsx';

function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(username, password);
      navigate('/');
    } catch (err) {
      setError(err?.response?.data?.message || 'Đăng nhập thất bại');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <button
        type="button"
        className="theme-toggle-btn theme-toggle-floating"
        onClick={toggleTheme}
        aria-label={theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
        title={theme === 'dark' ? 'Giao diện sáng' : 'Giao diện tối'}
      >
        {theme === 'dark' ? <SunIcon size={17} /> : <MoonIcon size={17} />}
      </button>

      <section className="login-showcase" aria-hidden="true">
        <div className="login-brand">
          <div className="sidebar-brand-mark">
            <WrenchBrandIcon size={18} />
          </div>
          <span className="login-brand-name">Sales &amp; Repair</span>
        </div>

        <div className="login-hero-copy">
          <div className="login-hero-eyebrow">
            <span>Workshop Studio</span>
          </div>
          <h1>Vận hành cửa hàng bán lẻ &amp; sửa chữa gọn gàng trên một màn hình</h1>
          <p>
            Theo dõi đơn bán hàng, tiến độ tiếp nhận xe, tồn kho linh kiện, công nợ và bảo hành
            mạch lạc trong thời gian thực.
          </p>

          <div className="login-features">
            <div className="login-feature-item">
              <div className="login-feature-icon">
                <SalesIcon size={17} />
              </div>
              <div>
                <strong>Bán hàng POS &amp; QR chuyển khoản</strong>
                <span>Tạo đơn nhanh, trừ kho tự động, in hóa đơn A6 và theo dõi công nợ.</span>
              </div>
            </div>
            <div className="login-feature-item">
              <div className="login-feature-icon amber">
                <RepairsIcon size={17} />
              </div>
              <div>
                <strong>Tiếp nhận &amp; sửa chữa chuẩn quy trình</strong>
                <span>Quản lý công thợ, phụ tùng thay thế, ảnh nhận dạng xe và trạng thái giao trả.</span>
              </div>
            </div>
            <div className="login-feature-item">
              <div className="login-feature-icon">
                <WarrantyIcon size={17} />
              </div>
              <div>
                <strong>Tra cứu bảo hành &amp; tem QR sản phẩm</strong>
                <span>Khách quét mã QR xem thông tin sản phẩm tức thì, nhân viên tra bảo hành trong 1 giây.</span>
              </div>
            </div>
          </div>
        </div>

        <div className="login-showcase-footer">
          Sales &amp; Repair Management System
        </div>
      </section>

      <section className="login-form-pane">
        <form className="login-card" onSubmit={handleSubmit}>
          <div className="login-card-header">
            <h2>Đăng nhập</h2>
            <p>Nhập tài khoản nhân viên để vào hệ thống quản lý.</p>
          </div>

          <label>
            Tên đăng nhập
            <div className="input-with-icon">
              <UsersIcon size={16} className="input-leading-icon" />
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Nhập username..."
                autoComplete="username"
                autoFocus
                required
              />
            </div>
          </label>

          <label>
            Mật khẩu
            <div className="input-with-icon">
              <LockIcon size={16} className="input-leading-icon" />
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Nhập mật khẩu..."
                autoComplete="current-password"
                style={{ paddingRight: 40 }}
                required
              />
              <button
                type="button"
                className="input-password-toggle"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              >
                {showPassword ? <EyeOffIcon size={16} /> : <EyeIcon size={16} />}
              </button>
            </div>
          </label>

          {error && (
            <p className="login-error" role="alert">
              <AlertCircleIcon size={16} />
              <span>{error}</span>
            </p>
          )}

          <button type="submit" className="btn-primary login-submit-btn" disabled={loading}>
            {loading ? 'Đang đăng nhập...' : 'Đăng nhập hệ thống'}
          </button>
        </form>
      </section>
    </div>
  );
}

export default Login;
