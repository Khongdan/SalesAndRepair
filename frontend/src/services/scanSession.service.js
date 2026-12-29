import api from './api.js';

function getApiBase() {
  const base = api.defaults.baseURL || '/api';
  return base.replace(/\/+$/, '');
}

export function buildRemoteScannerPageUrl(sessionId) {
  const basePath = (import.meta.env.BASE_URL || '/').replace(/\/$/, '');
  return `${window.location.origin}${basePath}/remote-scanner/${encodeURIComponent(sessionId)}`;
}

export function getScanSessionStreamUrl(sessionId) {
  return `${getApiBase()}/scan-sessions/${encodeURIComponent(sessionId)}/stream`;
}

export const createScanSession = () =>
  api.post('/scan-sessions').then((res) => res.data.data);

export const getScanSession = (sessionId) =>
  api.get(`/scan-sessions/${encodeURIComponent(sessionId)}`).then((res) => res.data.data);

export const pingScanSessionPhone = (sessionId, payload) =>
  api.post(`/scan-sessions/${encodeURIComponent(sessionId)}/phone-ping`, payload).then((res) => res.data.data);

export const submitRemoteScan = (sessionId, payload) =>
  api.post(`/scan-sessions/${encodeURIComponent(sessionId)}/scan`, payload).then((res) => res.data.data);

export function sendPhoneDisconnectBeacon(sessionId, phoneId) {
  const url = `${getApiBase()}/scan-sessions/${encodeURIComponent(sessionId)}/phone-ping`;
  const body = JSON.stringify({ phoneId, status: 'disconnected' });
  try {
    if (navigator.sendBeacon) {
      const blob = new Blob([body], { type: 'application/json' });
      navigator.sendBeacon(url, blob);
      return;
    }
  } catch {
    // fallback below
  }
  fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
    keepalive: true,
  }).catch(() => {});
}

export function closeScanSession(sessionId, { keepalive = false } = {}) {
  if (!sessionId) return Promise.resolve();
  if (keepalive) {
    const url = `${getApiBase()}/scan-sessions/${encodeURIComponent(sessionId)}`;
    return fetch(url, { method: 'DELETE', keepalive: true }).catch(() => {});
  }
  return api.delete(`/scan-sessions/${encodeURIComponent(sessionId)}`).catch(() => {});
}
