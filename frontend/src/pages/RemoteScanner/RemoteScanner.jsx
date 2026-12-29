import React, { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import CameraBarcodeView from '../../components/ui/CameraBarcodeView.jsx';
import StateBanner from '../../components/ui/StateBanner.jsx';
import { useTheme } from '../../contexts/ThemeContext.jsx';
import {
  getScanSession,
  pingScanSessionPhone,
  sendPhoneDisconnectBeacon,
  submitRemoteScan,
} from '../../services/scanSession.service.js';
import { playScanBeep, triggerHaptic } from '../../utils/scanFeedback.js';
import {
  WrenchBrandIcon,
  SunIcon,
  MoonIcon,
  SmartphoneIcon,
  CheckCircleIcon,
  AlertCircleIcon,
  WarrantyIcon,
} from '../../components/ui/Icons.jsx';

function getOrCreatePhoneId() {
  try {
    const existing = sessionStorage.getItem('sr_remote_phone_id');
    if (existing) return existing;
    const id = `phone-${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem('sr_remote_phone_id', id);
    return id;
  } catch {
    return `phone-${Math.random().toString(36).slice(2, 10)}`;
  }
}

const money = (n) => `${Number(n || 0).toLocaleString('vi-VN')} đ`;

/**
 * Trang chuyên dụng mở trên điện thoại sau khi quét mã QR ghép đôi từ POS máy tính.
 * Giao diện tối giản toàn màn hình, giữ camera mở liên tục để quét và bắn sản phẩm
 * sang giỏ hàng trên máy tính ở quầy theo thời gian thực.
 */
function RemoteScanner() {
  const { sessionId } = useParams();
  const { theme, toggleTheme } = useTheme();
  const phoneIdRef = useRef(getOrCreatePhoneId());

  const [sessionStatus, setSessionStatus] = useState('loading'); // loading | active | expired
  const [pcConnected, setPcConnected] = useState(true);
  const [lastResult, setLastResult] = useState(null);
  const [history, setHistory] = useState([]);

  useEffect(() => {
    let active = true;
    const phoneId = phoneIdRef.current;

    async function init() {
      try {
        const info = await getScanSession(sessionId);
        if (!active) return;
        setSessionStatus('active');
        setPcConnected(Boolean(info.pcConnected));
        const ping = await pingScanSessionPhone(sessionId, { phoneId, status: 'connected' });
        if (active && ping) setPcConnected(Boolean(ping.pcConnected));
      } catch {
        if (active) setSessionStatus('expired');
      }
    }

    init();

    const heartbeat = setInterval(async () => {
      if (!active) return;
      try {
        const ping = await pingScanSessionPhone(sessionId, { phoneId, status: 'connected' });
        if (active && ping) setPcConnected(Boolean(ping.pcConnected));
      } catch (err) {
        if (active && err?.response?.status === 404) {
          setSessionStatus('expired');
        }
      }
    }, 20000);

    const handlePageHide = () => {
      sendPhoneDisconnectBeacon(sessionId, phoneId);
    };
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      active = false;
      clearInterval(heartbeat);
      window.removeEventListener('pagehide', handlePageHide);
      sendPhoneDisconnectBeacon(sessionId, phoneId);
    };
  }, [sessionId]);

  const handleScan = async (normalizedCode, rawCode) => {
    try {
      const res = await submitRemoteScan(sessionId, {
        rawCode: rawCode || normalizedCode,
        phoneId: phoneIdRef.current,
      });

      const ok = res.status === 'OK';
      if (res.status === 'PC_DISCONNECTED') {
        setPcConnected(false);
      } else {
        setPcConnected(true);
      }

      playScanBeep(ok ? 'success' : 'error');
      triggerHaptic(ok ? 'success' : 'error');

      const entry = {
        id: res.scanId || String(Date.now()),
        ok,
        status: res.status,
        code: res.normalizedCode || normalizedCode,
        name: res.product?.ProductName || null,
        price: res.product?.SalePrice ?? null,
        warrantyMonths: Number(res.product?.DefaultWarrantyMonths) || 0,
        error: res.error || '',
        time: new Date().toLocaleTimeString('vi-VN'),
      };
      setLastResult(entry);
      setHistory((prev) => [entry, ...prev].slice(0, 10));
    } catch (err) {
      playScanBeep('error');
      triggerHaptic('error');
      if (err?.response?.status === 404) {
        setSessionStatus('expired');
        return;
      }
      const entry = {
        id: String(Date.now()),
        ok: false,
        status: 'ERROR',
        code: normalizedCode,
        name: null,
        error: err?.response?.data?.message || 'Lỗi kết nối tới máy chủ',
        time: new Date().toLocaleTimeString('vi-VN'),
      };
      setLastResult(entry);
      setHistory((prev) => [entry, ...prev].slice(0, 10));
    }
  };

  return (
    <div className="public-page remote-scanner-page">
      <div className="public-card remote-scanner-shell">
        <div className="public-brand-bar">
          <div className="public-brand-pill">
            <span className="sidebar-brand-mark" style={{ width: 28, height: 28, borderRadius: 8 }}>
              <WrenchBrandIcon size={14} />
            </span>
            <span>Máy quét POS</span>
          </div>
          <button
            type="button"
            className="theme-toggle-btn"
            style={{ width: 34, height: 34 }}
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
          >
            {theme === 'dark' ? <SunIcon size={15} /> : <MoonIcon size={15} />}
          </button>
        </div>

        {sessionStatus === 'loading' && <StateBanner type="loading" message="Đang kết nối với máy tính quầy..." />}

        {sessionStatus === 'expired' && (
          <StateBanner
            type="error"
            message="Phiên quét đã đóng hoặc hết hạn. Hãy bấm 'ĐT quét' trên máy tính ở trang Bán hàng để tạo mã QR mới."
          />
        )}

        {sessionStatus === 'active' && (
          <>
            <div className={`remote-pair-status ${pcConnected ? 'is-connected' : 'is-disconnected'}`}>
              <SmartphoneIcon size={16} />
              <span>
                {pcConnected
                  ? 'Đã kết nối với máy tính quầy — lia camera để quét'
                  : 'Máy tính ở quầy đã ngắt kết nối hoặc rời trang Bán hàng'}
              </span>
            </div>

            <CameraBarcodeView
              onScan={handleScan}
              cooldownMs={1500}
              showManualFallback
              manualPlaceholder="Gõ mã vạch / mã SP nếu tem bị mờ..."
            />

            {lastResult && (
              <div className={`scanner-feedback ${lastResult.ok ? 'is-ok' : 'is-error'}`}>
                {lastResult.ok ? <CheckCircleIcon size={19} /> : <AlertCircleIcon size={19} />}
                <div style={{ minWidth: 0 }}>
                  <div className="scanner-feedback-title">
                    {lastResult.ok
                      ? `Đã gửi sang PC: ${lastResult.name}`
                      : (lastResult.error || `Không nhận mã ${lastResult.code}`)}
                  </div>
                  {lastResult.ok && (
                    <div className="scanner-feedback-sub">
                      {money(lastResult.price)}
                      {lastResult.warrantyMonths > 0
                        ? ` · Tự BH ${lastResult.warrantyMonths} tháng`
                        : ' · Không bảo hành'}
                    </div>
                  )}
                </div>
              </div>
            )}

            {history.length > 0 && (
              <div className="remote-scan-history">
                <div className="remote-scan-history-title">
                  <span>Vừa quét ({history.length})</span>
                </div>
                <ul>
                  {history.map((h) => (
                    <li key={h.id} className={h.ok ? 'is-ok' : 'is-error'}>
                      <div style={{ minWidth: 0 }}>
                        <strong>{h.ok ? h.name : h.code}</strong>
                        <small>
                          {h.ok
                            ? (
                              <>
                                {money(h.price)}
                                {h.warrantyMonths > 0 && (
                                  <span className="remote-history-bh">
                                    {' '}· <WarrantyIcon size={11} /> BH {h.warrantyMonths} th
                                  </span>
                                )}
                              </>
                            )
                            : h.error}
                        </small>
                      </div>
                      <span className="remote-history-time mono">{h.time}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default RemoteScanner;
