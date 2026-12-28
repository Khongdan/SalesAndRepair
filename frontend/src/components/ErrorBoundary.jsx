import React from 'react';
import { AlertTriangleIcon } from './ui/Icons.jsx';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    console.error('Lỗi giao diện không mong muốn:', error, info);
  }

  handleReload = () => {
    this.setState({ hasError: false });
    window.location.href = import.meta.env.BASE_URL || '/';
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="error-boundary">
          <div className="error-boundary-card">
            <div className="error-boundary-icon">
              <AlertTriangleIcon size={28} />
            </div>
            <h1>Đã có lỗi xảy ra</h1>
            <p>Ứng dụng gặp sự cố không mong muốn. Vui lòng thử tải lại trang.</p>
            <button type="button" className="btn-primary" onClick={this.handleReload}>
              Về trang chủ
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default ErrorBoundary;
