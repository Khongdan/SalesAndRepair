const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');

const { createScanSessionManager } = require('../../src/services/scanSession.service');

function createMockRes() {
  const ee = new EventEmitter();
  const chunks = [];
  let ended = false;
  return {
    headers: {},
    statusCode: 200,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    flushHeaders() {},
    write(chunk) { chunks.push(chunk); return true; },
    end() { ended = true; ee.emit('close'); },
    on: ee.on.bind(ee),
    emit: ee.emit.bind(ee),
    getChunks: () => chunks,
    isEnded: () => ended,
  };
}

test('createSession sinh sessionId hex 32 ký tự và giới hạn số phiên tối đa', () => {
  const mgr = createScanSessionManager({ maxSessions: 2, autoCleanup: false });
  const s1 = mgr.createSession();
  const s2 = mgr.createSession();
  assert.match(s1.sessionId, /^[0-9a-f]{32}$/);
  assert.notEqual(s1.sessionId, s2.sessionId);

  const s3 = mgr.createSession();
  assert.equal(mgr.getSessionInfo(s1.sessionId), null);
  assert.ok(mgr.getSessionInfo(s2.sessionId));
  assert.ok(mgr.getSessionInfo(s3.sessionId));
});

test('submitScan trả về PC_DISCONNECTED khi chưa có máy tính SSE nào kết nối (không kêu bíp giả)', async () => {
  const mgr = createScanSessionManager({
    autoCleanup: false,
    lookupProduct: async () => ({
      ProductID: 7, ProductCode: 'SP007', ProductName: 'Ắc quy GS', Status: 'ACTIVE', Quantity: 5, DefaultWarrantyMonths: 12,
    }),
  });
  const { sessionId } = mgr.createSession();

  const res = await mgr.submitScan(sessionId, { rawCode: '8936000001076', phoneId: 'p1' });
  assert.equal(res.status, 'PC_DISCONNECTED');
  assert.equal(res.found, false);
  assert.equal(res.product, null);
  assert.ok(res.error.includes('Máy tính'));
});

test('attachSseClient gửi sự kiện connected và nhận sự kiện scan + phân loại trạng thái sản phẩm', async () => {
  const catalog = {
    '8936000001076': { ProductID: 7, ProductCode: 'SP007', ProductName: 'Ắc quy GS', Status: 'ACTIVE', Quantity: 5, DefaultWarrantyMonths: 12 },
    SP001: { ProductID: 1, ProductCode: 'SP001', ProductName: 'Lốp IRC', Status: 'ACTIVE', Quantity: 0, DefaultWarrantyMonths: 6 },
    SP002: { ProductID: 2, ProductCode: 'SP002', ProductName: 'Nhớt cũ', Status: 'DISCONTINUED', Quantity: 3, DefaultWarrantyMonths: 0 },
  };
  const mgr = createScanSessionManager({
    autoCleanup: false,
    lookupProduct: async (code) => catalog[code] || null,
  });
  const { sessionId } = mgr.createSession();
  const pcRes = createMockRes();
  mgr.attachSseClient(sessionId, pcRes);

  assert.ok(pcRes.getChunks()[0].includes('event: connected'));

  // Quét thành công qua barcode
  const okScan = await mgr.submitScan(sessionId, { rawCode: '8936000001076', phoneId: 'phone-1' });
  assert.equal(okScan.status, 'OK');
  assert.equal(okScan.found, true);
  assert.equal(okScan.product.ProductCode, 'SP007');
  assert.equal(okScan.product.DefaultWarrantyMonths, 12);

  // Quét QR URL của sản phẩm hết hàng
  const oosScan = await mgr.submitScan(sessionId, { rawCode: 'https://shop-khongdan.duckdns.org/scan/products/SP001', phoneId: 'phone-1' });
  assert.equal(oosScan.normalizedCode, 'SP001');
  assert.equal(oosScan.status, 'OUT_OF_STOCK');

  // Quét sản phẩm ngừng kinh doanh
  const inactiveScan = await mgr.submitScan(sessionId, { rawCode: 'SP002', phoneId: 'phone-1' });
  assert.equal(inactiveScan.status, 'INACTIVE');

  // Quét mã không tồn tại
  const missingScan = await mgr.submitScan(sessionId, { rawCode: '9999999999', phoneId: 'phone-1' });
  assert.equal(missingScan.status, 'NOT_FOUND');
  assert.equal(missingScan.found, false);

  const sseOutput = pcRes.getChunks().join('');
  assert.ok(sseOutput.includes('event: scan'));
  assert.ok(sseOutput.includes('SP007'));
});

test('reconnect SSE KHÔNG đẩy lại recentScans vào sự kiện scan (tránh lặp giỏ hàng sau khi thanh toán)', async () => {
  const mgr = createScanSessionManager({
    autoCleanup: false,
    lookupProduct: async () => ({
      ProductID: 7, ProductCode: 'SP007', ProductName: 'Ắc quy GS', Status: 'ACTIVE', Quantity: 5, DefaultWarrantyMonths: 12,
    }),
  });
  const { sessionId } = mgr.createSession();
  const pc1 = createMockRes();
  mgr.attachSseClient(sessionId, pc1);

  await mgr.submitScan(sessionId, { rawCode: 'SP007', phoneId: 'phone-1' });
  pc1.emit('close');

  const pc2 = createMockRes();
  mgr.attachSseClient(sessionId, pc2);
  const reconnectChunks = pc2.getChunks().join('');
  assert.ok(reconnectChunks.includes('event: connected'));
  assert.equal(reconnectChunks.includes('event: scan'), false);
  assert.equal(mgr.getSessionInfo(sessionId).recentScans.length, 1);
});

test('phonePing cập nhật phoneCount và broadcast phone-status; closeSession gửi session-closed và xóa phiên', () => {
  const mgr = createScanSessionManager({ autoCleanup: false });
  const { sessionId } = mgr.createSession();
  const pc = createMockRes();
  mgr.attachSseClient(sessionId, pc);

  const ping1 = mgr.recordPhonePing(sessionId, { phoneId: 'p1', status: 'connected' });
  assert.equal(ping1.phoneCount, 1);
  assert.equal(ping1.pcConnected, true);
  assert.ok(pc.getChunks().join('').includes('event: phone-status'));

  const ping2 = mgr.recordPhonePing(sessionId, { phoneId: 'p1', status: 'disconnected' });
  assert.equal(ping2.phoneCount, 0);

  mgr.closeSession(sessionId, 'user_closed');
  assert.ok(pc.getChunks().join('').includes('event: session-closed'));
  assert.equal(pc.isEnded(), true);
  assert.equal(mgr.getSessionInfo(sessionId), null);
});

test('dọn phiên hết hạn TTL tự đóng kết nối và xóa phiên quá hạn', () => {
  let fakeNow = 1_000_000;
  const mgr = createScanSessionManager({
    autoCleanup: false,
    ttlMs: 5_000,
    now: () => fakeNow,
  });
  const { sessionId } = mgr.createSession();
  const pc = createMockRes();
  mgr.attachSseClient(sessionId, pc);

  fakeNow += 6_000;
  mgr.pruneExpired();

  assert.equal(mgr.getSessionInfo(sessionId), null);
  assert.equal(pc.isEnded(), true);
});

test('submitScan kiểm tra lại trạng thái PC SAU khi lookupProduct hoàn tất để chặn bíp xanh giả', async () => {
  let pcRef = null;
  const mgr = createScanSessionManager({
    autoCleanup: false,
    lookupProduct: async () => {
      // Giả lập PC ngắt kết nối đúng lúc đang truy vấn DB
      pcRef.emit('close');
      return {
        ProductID: 7, ProductCode: 'SP007', ProductName: 'Ắc quy GS', Status: 'ACTIVE', Quantity: 5, DefaultWarrantyMonths: 12,
      };
    },
  });
  const { sessionId } = mgr.createSession();
  pcRef = createMockRes();
  mgr.attachSseClient(sessionId, pcRef);

  const res = await mgr.submitScan(sessionId, { rawCode: 'SP007', phoneId: 'p1' });
  assert.equal(res.status, 'PC_DISCONNECTED');
  assert.equal(res.found, false);
  assert.equal(res.product, null);
  assert.equal(mgr.getSessionInfo(sessionId).recentScans.length, 0);
});

test('submitScan trả về null nếu phiên bị đóng trong lúc đang lookupProduct', async () => {
  let mgr;
  let sid;
  mgr = createScanSessionManager({
    autoCleanup: false,
    lookupProduct: async () => {
      mgr.closeSession(sid, 'user_closed');
      return { ProductID: 7, ProductCode: 'SP007', ProductName: 'Ắc quy GS', Status: 'ACTIVE', Quantity: 5 };
    },
  });
  sid = mgr.createSession().sessionId;
  const pc = createMockRes();
  mgr.attachSseClient(sid, pc);

  const res = await mgr.submitScan(sid, { rawCode: 'SP007', phoneId: 'p1' });
  assert.equal(res, null);
});

test('phonePing khi không có PC SSE KHÔNG gia hạn TTL của phiên mồ côi', () => {
  let fakeNow = 1_000_000;
  const mgr = createScanSessionManager({
    autoCleanup: false,
    ttlMs: 5_000,
    now: () => fakeNow,
  });
  const { sessionId } = mgr.createSession();

  fakeNow += 3_000;
  mgr.recordPhonePing(sessionId, { phoneId: 'p1', status: 'connected' });

  fakeNow += 3_000; // tổng 6s > 5s TTL kể từ lúc tạo, không có PC nào kết nối
  mgr.pruneExpired();

  assert.equal(mgr.getSessionInfo(sessionId), null);
});

test('submitScan cắt ngắn rawCode quá dài và giới hạn số điện thoại trong 1 phiên', async () => {
  const mgr = createScanSessionManager({
    autoCleanup: false,
    maxPhonesPerSession: 2,
    lookupProduct: async () => null,
  });
  const { sessionId } = mgr.createSession();
  const pc = createMockRes();
  mgr.attachSseClient(sessionId, pc);

  mgr.recordPhonePing(sessionId, { phoneId: 'p1', status: 'connected' });
  mgr.recordPhonePing(sessionId, { phoneId: 'p2', status: 'connected' });
  const ping3 = mgr.recordPhonePing(sessionId, { phoneId: 'p3', status: 'connected' });
  assert.equal(ping3.phoneCount, 2);

  const hugeCode = 'X'.repeat(2000);
  const res = await mgr.submitScan(sessionId, { rawCode: hugeCode, phoneId: 'p3' });
  assert.ok(res.rawCode.length <= 500);
  assert.ok(res.normalizedCode.length <= 500);
});
