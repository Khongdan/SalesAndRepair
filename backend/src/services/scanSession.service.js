/**
 * Quản lý phiên quét mã vạch từ xa (Điện thoại -> Máy tính ở quầy POS) qua SSE.
 *
 * Thiết kế gọn cho triển khai 1 instance Express:
 * - Mỗi phiên có sessionId ngẫu nhiên 32 ký tự hex (khó đoán), tự hết hạn sau 2 giờ không hoạt động.
 * - Kiểm tra `sseClients.size > 0` cả TRƯỚC và SAU khi truy vấn DB để không bao giờ trả bíp xanh giả
 *   nếu máy tính vừa ngắt kết nối hoặc rời trang Bán hàng.
 * - Chỉ gia hạn TTL khi có máy tính SSE đang kết nối (tránh điện thoại mồ côi giữ phiên sống mãi).
 * - recentScans chỉ để hiển thị lịch sử, KHÔNG tự phát lại (replay) khi PC reconnect.
 */
const crypto = require('crypto');
const { normalizeScanCode } = require('../utils/barcode');

const DEFAULT_TTL_MS = 2 * 60 * 60 * 1000; // 2 giờ
const DEFAULT_MAX_SESSIONS = 50;
const DEFAULT_MAX_PHONES_PER_SESSION = 10;
const PHONE_STALE_MS = 45 * 1000;
const HEARTBEAT_INTERVAL_MS = 25 * 1000;
const CLEANUP_INTERVAL_MS = 10 * 60 * 1000;
const MAX_RECENT_SCANS = 20;
const MAX_RAW_CODE_LEN = 500;

function formatSseEvent(eventName, payload) {
  return `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
}

function sanitizeRawCode(rawCode) {
  if (rawCode === null || rawCode === undefined) return '';
  return String(rawCode).slice(0, MAX_RAW_CODE_LEN);
}

function createScanSessionManager({
  lookupProduct,
  ttlMs = DEFAULT_TTL_MS,
  maxSessions = DEFAULT_MAX_SESSIONS,
  maxPhonesPerSession = DEFAULT_MAX_PHONES_PER_SESSION,
  phoneStaleMs = PHONE_STALE_MS,
  heartbeatMs = HEARTBEAT_INTERVAL_MS,
  autoCleanup = true,
  now = () => Date.now(),
} = {}) {
  const sessions = new Map();

  function getActivePhoneCount(session) {
    const cutoff = now() - phoneStaleMs;
    for (const [phoneId, lastSeen] of session.phoneClients.entries()) {
      if (lastSeen < cutoff) {
        session.phoneClients.delete(phoneId);
      }
    }
    return session.phoneClients.size;
  }

  function upsertPhoneClient(session, phoneId, ts) {
    const key = String(phoneId || 'default').slice(0, 64);
    session.phoneClients.delete(key);
    getActivePhoneCount(session);
    while (session.phoneClients.size >= maxPhonesPerSession) {
      const oldestKey = session.phoneClients.keys().next().value;
      if (oldestKey === undefined) break;
      session.phoneClients.delete(oldestKey);
    }
    session.phoneClients.set(key, ts);
  }

  function broadcast(session, eventName, payload) {
    const frame = formatSseEvent(eventName, payload);
    for (const res of session.sseClients) {
      if (res.writableEnded || res.destroyed) {
        session.sseClients.delete(res);
        continue;
      }
      try {
        res.write(frame);
      } catch {
        session.sseClients.delete(res);
      }
    }
  }

  function getSession(sessionId) {
    if (!sessionId) return null;
    const session = sessions.get(sessionId);
    if (!session) return null;
    if (now() - session.lastActivityAt > ttlMs) {
      closeSession(sessionId, 'expired');
      return null;
    }
    return session;
  }

  function evictOldestIfNeeded() {
    while (sessions.size >= maxSessions) {
      let oldestId = null;
      let oldestAt = Infinity;
      for (const [id, s] of sessions.entries()) {
        if (s.lastActivityAt < oldestAt) {
          oldestAt = s.lastActivityAt;
          oldestId = id;
        }
      }
      if (!oldestId) break;
      closeSession(oldestId, 'evicted');
    }
  }

  function createSession() {
    evictOldestIfNeeded();
    const sessionId = crypto.randomBytes(16).toString('hex');
    const ts = now();
    sessions.set(sessionId, {
      sessionId,
      createdAt: ts,
      lastActivityAt: ts,
      sseClients: new Set(),
      phoneClients: new Map(),
      recentScans: [],
    });
    return {
      sessionId,
      expiresInSeconds: Math.floor(ttlMs / 1000),
    };
  }

  function getSessionInfo(sessionId) {
    const session = getSession(sessionId);
    if (!session) return null;
    return {
      sessionId: session.sessionId,
      pcConnected: session.sseClients.size > 0,
      phoneCount: getActivePhoneCount(session),
      recentScans: session.recentScans,
    };
  }

  function attachSseClient(sessionId, res) {
    const session = getSession(sessionId);
    if (!session) return false;

    session.lastActivityAt = now();
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') res.flushHeaders();

    session.sseClients.add(res);
    res.write(formatSseEvent('connected', {
      sessionId: session.sessionId,
      phoneCount: getActivePhoneCount(session),
    }));

    const heartbeatTimer = setInterval(() => {
      if (!session.sseClients.has(res)) {
        clearInterval(heartbeatTimer);
        return;
      }
      const prevCount = session.phoneClients.size;
      const curCount = getActivePhoneCount(session);
      if (curCount !== prevCount) {
        broadcast(session, 'phone-status', { phoneCount: curCount });
      }
      try {
        res.write(': ping\n\n');
      } catch {
        session.sseClients.delete(res);
        clearInterval(heartbeatTimer);
      }
    }, heartbeatMs);
    if (typeof heartbeatTimer.unref === 'function') heartbeatTimer.unref();

    res.on('close', () => {
      clearInterval(heartbeatTimer);
      session.sseClients.delete(res);
    });

    return true;
  }

  function recordPhonePing(sessionId, { phoneId = 'default', status = 'connected' } = {}) {
    const session = getSession(sessionId);
    if (!session) return null;

    const ts = now();
    // Chỉ gia hạn TTL khi máy tính vẫn đang kết nối SSE — tránh phiên mồ côi sống vô hạn.
    if (session.sseClients.size > 0) {
      session.lastActivityAt = ts;
    }

    const key = String(phoneId || 'default').slice(0, 64);
    if (status === 'disconnected') {
      session.phoneClients.delete(key);
    } else {
      upsertPhoneClient(session, key, ts);
    }

    const phoneCount = getActivePhoneCount(session);
    broadcast(session, 'phone-status', { phoneCount });
    return {
      sessionId: session.sessionId,
      pcConnected: session.sseClients.size > 0,
      phoneCount,
    };
  }

  async function submitScan(sessionId, { rawCode, phoneId = 'default' } = {}) {
    const session = getSession(sessionId);
    if (!session) return null;

    const ts = now();
    const safeRawCode = sanitizeRawCode(rawCode);
    const normalizedCode = normalizeScanCode(safeRawCode).slice(0, MAX_RAW_CODE_LEN);
    const scanId = crypto.randomBytes(6).toString('hex');
    const scannedAt = new Date(ts).toISOString();

    if (session.sseClients.size === 0) {
      upsertPhoneClient(session, phoneId, ts);
      return {
        scanId,
        rawCode: safeRawCode,
        normalizedCode,
        found: false,
        status: 'PC_DISCONNECTED',
        product: null,
        error: 'Máy tính ở quầy đã ngắt kết nối hoặc đã rời trang Bán hàng',
        scannedAt,
      };
    }

    session.lastActivityAt = ts;
    upsertPhoneClient(session, phoneId, ts);

    if (!normalizedCode) {
      return {
        scanId,
        rawCode: safeRawCode,
        normalizedCode: '',
        found: false,
        status: 'INVALID_CODE',
        product: null,
        error: 'Mã quét trống hoặc không hợp lệ',
        scannedAt,
      };
    }

    const product = lookupProduct ? await lookupProduct(normalizedCode) : null;

    // Kiểm tra lại SAU khi await DB: phiên có thể đã bị đóng hoặc PC vừa rời trang Bán hàng.
    if (sessions.get(sessionId) !== session) {
      return null;
    }
    if (session.sseClients.size === 0) {
      return {
        scanId,
        rawCode: safeRawCode,
        normalizedCode,
        found: false,
        status: 'PC_DISCONNECTED',
        product: null,
        error: 'Máy tính ở quầy đã ngắt kết nối hoặc đã rời trang Bán hàng',
        scannedAt,
      };
    }

    let status = 'OK';
    let error = null;
    if (!product) {
      status = 'NOT_FOUND';
      error = `Không tìm thấy sản phẩm với mã "${normalizedCode}"`;
    } else if (product.Status !== 'ACTIVE') {
      status = 'INACTIVE';
      error = `Sản phẩm "${product.ProductName}" đã ngừng kinh doanh`;
    } else if (Number(product.Quantity) <= 0) {
      status = 'OUT_OF_STOCK';
      error = `Sản phẩm "${product.ProductName}" đã hết hàng`;
    }

    const result = {
      scanId,
      rawCode: safeRawCode,
      normalizedCode,
      found: Boolean(product),
      status,
      product: product || null,
      error,
      scannedAt,
    };

    session.lastActivityAt = now();
    session.recentScans.unshift(result);
    if (session.recentScans.length > MAX_RECENT_SCANS) {
      session.recentScans.length = MAX_RECENT_SCANS;
    }

    broadcast(session, 'phone-status', { phoneCount: getActivePhoneCount(session) });
    broadcast(session, 'scan', result);
    return result;
  }

  function closeSession(sessionId, reason = 'closed') {
    const session = sessions.get(sessionId);
    if (!session) return false;
    broadcast(session, 'session-closed', { reason });
    for (const res of session.sseClients) {
      try {
        res.end();
      } catch {
        // ignore close errors
      }
    }
    session.sseClients.clear();
    session.phoneClients.clear();
    sessions.delete(sessionId);
    return true;
  }

  function pruneExpired() {
    const ts = now();
    for (const [id, session] of sessions.entries()) {
      if (ts - session.lastActivityAt > ttlMs) {
        closeSession(id, 'expired');
      } else {
        const before = session.phoneClients.size;
        const after = getActivePhoneCount(session);
        if (after !== before) {
          broadcast(session, 'phone-status', { phoneCount: after });
        }
      }
    }
  }

  let cleanupTimer = null;
  if (autoCleanup) {
    cleanupTimer = setInterval(pruneExpired, CLEANUP_INTERVAL_MS);
    if (typeof cleanupTimer.unref === 'function') cleanupTimer.unref();
  }

  function destroy() {
    if (cleanupTimer) clearInterval(cleanupTimer);
    for (const id of Array.from(sessions.keys())) {
      closeSession(id, 'shutdown');
    }
  }

  return {
    createSession,
    getSessionInfo,
    attachSseClient,
    recordPhonePing,
    submitScan,
    closeSession,
    pruneExpired,
    destroy,
  };
}

// Singleton dùng chung cho app runtime — lazy-require productService để
// unit test createScanSessionManager() không phụ thuộc DB/mssql.
let defaultManager = null;
function getDefaultManager() {
  if (!defaultManager) {
    const productService = require('./product.service');
    defaultManager = createScanSessionManager({
      lookupProduct: (code) => productService.findByScanCode(code),
    });
  }
  return defaultManager;
}

module.exports = {
  createScanSessionManager,
  getDefaultManager,
};
