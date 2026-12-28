import React from 'react';
import { AlertCircleIcon, InboxIcon } from './Icons.jsx';

const DEFAULT_MESSAGES = {
  loading: 'Đang tải dữ liệu...',
  empty: 'Chưa có dữ liệu phù hợp',
  error: 'Đã xảy ra lỗi khi tải dữ liệu',
};

function StateBanner({ type = 'empty', message }) {
  return (
    <div className={`state-banner state-${type}`} role={type === 'error' ? 'alert' : 'status'}>
      {type === 'loading' && <span className="ui-spinner" aria-hidden="true" />}
      {type === 'empty' && (
        <span className="state-banner-icon">
          <InboxIcon size={22} />
        </span>
      )}
      {type === 'error' && (
        <span className="state-banner-icon state-banner-icon-error">
          <AlertCircleIcon size={22} />
        </span>
      )}
      <span className="state-banner-text">{message || DEFAULT_MESSAGES[type]}</span>
    </div>
  );
}

export default StateBanner;
