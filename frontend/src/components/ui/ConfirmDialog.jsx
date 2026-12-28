import React, { useEffect } from 'react';
import { AlertTriangleIcon } from './Icons.jsx';

function ConfirmDialog({ message, onConfirm, onCancel }) {
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onCancel?.();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onCancel]);

  return (
    <div className="modal-overlay" onClick={onCancel} role="alertdialog" aria-modal="true">
      <div className="modal-box confirm-dialog-box" style={{ width: 400 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-body">
          <div className="confirm-dialog-content">
            <div className="confirm-dialog-icon">
              <AlertTriangleIcon size={22} />
            </div>
            <div>
              <h3 className="confirm-dialog-title">Xác nhận thao tác</h3>
              <p className="confirm-dialog-message">{message}</p>
            </div>
          </div>
          <div className="confirm-actions">
            <button type="button" className="btn-secondary" onClick={onCancel}>Hủy</button>
            <button type="button" className="btn-danger" onClick={onConfirm}>Xác nhận</button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default ConfirmDialog;
