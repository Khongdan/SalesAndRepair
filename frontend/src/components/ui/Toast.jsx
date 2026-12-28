import React, { useEffect } from 'react';
import { CheckCircleIcon, AlertCircleIcon, CloseIcon } from './Icons.jsx';

function Toast({ message, type = 'success', onClose }) {
  useEffect(() => {
    const timer = setTimeout(onClose, 3200);
    return () => clearTimeout(timer);
  }, [onClose]);

  if (!message) return null;
  return (
    <div className={`toast toast-${type}`} role="status" aria-live="polite">
      <span className="toast-icon">
        {type === 'error' ? <AlertCircleIcon size={18} /> : <CheckCircleIcon size={18} />}
      </span>
      <span className="toast-message">{message}</span>
      <button type="button" className="toast-close" onClick={onClose} aria-label="Đóng thông báo">
        <CloseIcon size={14} />
      </button>
    </div>
  );
}

export default Toast;
