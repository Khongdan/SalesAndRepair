const test = require('node:test');
const assert = require('node:assert/strict');

const { createBarcodeColumnsEnsurer } = require('../../src/services/product.service');

test('ensureProductBarcodeColumns chạy 3 batch tách biệt (không gộp ALTER TABLE và CREATE UNIQUE INDEX chung 1 batch)', async () => {
  const queries = [];
  const ensure = createBarcodeColumnsEnsurer(async (sqlText) => {
    queries.push(sqlText);
  });

  await ensure();

  assert.equal(queries.length, 3);
  assert.ok(queries[0].includes('ALTER TABLE Products ADD Barcode'));
  assert.equal(queries[0].includes('CREATE UNIQUE INDEX'), false);
  assert.ok(queries[1].includes('DefaultWarrantyMonths'));
  assert.ok(queries[2].includes('CREATE UNIQUE INDEX UX_Products_Barcode'));
});

test('ensureProductBarcodeColumns dùng chung 1 promise cho các request đồng thời và tự thử lại nếu lỗi', async () => {
  let calls = 0;
  let shouldFail = true;

  const ensure = createBarcodeColumnsEnsurer(async () => {
    calls += 1;
    await new Promise((r) => setTimeout(r, 10));
    if (shouldFail) throw new Error('DB temporarily unavailable');
  });

  await assert.rejects(() => ensure(), /DB temporarily unavailable/);
  assert.equal(calls, 1);

  shouldFail = false;
  await Promise.all([ensure(), ensure(), ensure()]);
  // Chỉ chạy đúng 3 batch cho lần thành công đầu tiên, không chạy trùng
  assert.equal(calls, 4);

  // Lần gọi tiếp theo đã cache xong, không query lại
  await ensure();
  assert.equal(calls, 4);
});
