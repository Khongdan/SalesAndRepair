const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  normalizeKey,
  parseIncomingData,
  mapRowByAliases,
  parseNumber,
  buildExcelTemplate,
} = require('../../src/utils/importParser');
const { ENTITY_SPECS } = require('../../src/services/bulkImport.service');

test('normalizeKey chuẩn hóa tiêu đề tiếng Việt có dấu và khoảng trắng', () => {
  assert.equal(normalizeKey('Tên sản phẩm *'), 'tensanpham');
  assert.equal(normalizeKey('Đơn vị tính'), 'donvitinh');
  assert.equal(normalizeKey('Biển số / Số khung'), 'biensosokhung');
});

test('parseNumber đọc được số có dấu chấm/phẩy và đơn vị tiền tệ', () => {
  assert.equal(parseNumber('750.000 đ'), 750000);
  assert.equal(parseNumber('1,250,000'), 1250000);
  assert.equal(parseNumber(42), 42);
  assert.equal(parseNumber('', 5), 5);
});

test('parseIncomingData đọc đúng file JSON và mảng dữ liệu', async () => {
  const rows = await parseIncomingData({
    text: JSON.stringify([{ 'Tên sản phẩm': 'Nhớt Motul', 'Giá bán': 120000 }]),
    format: 'json',
  });
  assert.equal(rows.length, 1);
  const mapped = mapRowByAliases(rows[0], ENTITY_SPECS.products.aliases);
  assert.equal(mapped.productName, 'Nhớt Motul');
  assert.equal(mapped.salePrice, 120000);
});

test('parseIncomingData đọc đúng dữ liệu bảng TSV dán từ Excel', async () => {
  const tsv = 'Khách hàng\tSĐT\tLoại xe\tBiển số\nNguyễn Văn A\t0912345678\tXe máy\t59-P1 123.45';
  const rows = await parseIncomingData({ text: tsv, format: 'table' });
  assert.equal(rows.length, 1);
  const mapped = mapRowByAliases(rows[0], ENTITY_SPECS.repairs.aliases);
  assert.equal(mapped.customerName, 'Nguyễn Văn A');
  assert.equal(mapped.customerPhone, '0912345678');
  assert.equal(mapped.imei, '59-P1 123.45');
});

test('buildExcelTemplate sinh buffer Excel .xlsx và parse ngược lại khớp 100%', async () => {
  const spec = ENTITY_SPECS.warranties;
  const buf = await buildExcelTemplate(spec.sheetName, spec.columns, spec.sampleRows);
  const parsed = await parseIncomingData({
    file: { originalname: 'mau-nhap-bao-hanh.xlsx', buffer: buf },
  });
  assert.equal(parsed.length, spec.sampleRows.length);
  const mapped = mapRowByAliases(parsed[0], spec.aliases);
  assert.equal(mapped.customerName, spec.sampleRows[0].customerName);
  assert.equal(Number(mapped.warrantyMonths), spec.sampleRows[0].warrantyMonths);
});
