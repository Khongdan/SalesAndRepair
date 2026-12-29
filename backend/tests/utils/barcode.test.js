const test = require('node:test');
const assert = require('node:assert/strict');

const {
  normalizeScanCode,
  normalizeBarcodeInput,
  parseWarrantyMonths,
  parseHasWarrantyFlag,
} = require('../../src/utils/barcode');

test('normalizeScanCode cắt khoảng trắng và ký tự điều khiển từ máy quét USB', () => {
  assert.equal(normalizeScanCode('  8936000001076\r\n '), '8936000001076');
  assert.equal(normalizeScanCode('\tSP007\n'), 'SP007');
});

test('normalizeScanCode bóc mã sản phẩm từ URL mã QR sẵn có của cửa hàng', () => {
  assert.equal(
    normalizeScanCode('https://shop-khongdan.duckdns.org/scan/products/SP007'),
    'SP007',
  );
  assert.equal(
    normalizeScanCode('http://localhost:5173/shop/scan/components/SP009?ref=qr#top'),
    'SP009',
  );
  assert.equal(
    normalizeScanCode('/scan/products/SP%20010/'),
    'SP 010',
  );
});

test('normalizeScanCode trả về chuỗi rỗng với giá trị null/undefined/trống', () => {
  assert.equal(normalizeScanCode(null), '');
  assert.equal(normalizeScanCode(undefined), '');
  assert.equal(normalizeScanCode('   \r\n '), '');
});

test('normalizeBarcodeInput chuyển chuỗi rỗng thành null để không trùng unique index', () => {
  assert.equal(normalizeBarcodeInput(''), null);
  assert.equal(normalizeBarcodeInput('   '), null);
  assert.equal(normalizeBarcodeInput(null), null);
  assert.equal(normalizeBarcodeInput(undefined), null);
  assert.equal(normalizeBarcodeInput(' 8936000001014 '), '8936000001014');
});

test('parseWarrantyMonths xử lý đúng số tháng nguyên không âm và cờ hasWarranty', () => {
  assert.equal(parseWarrantyMonths(6), 6);
  assert.equal(parseWarrantyMonths('12'), 12);
  assert.equal(parseWarrantyMonths(0), 0);
  assert.equal(parseWarrantyMonths(-3), 0);
  assert.equal(parseWarrantyMonths('abc'), 0);
  assert.equal(parseWarrantyMonths(12, false), 0);
  assert.equal(parseWarrantyMonths(0, true), 0);
});

test('parseHasWarrantyFlag nhận diện đúng các giá trị tiếng Việt và tiếng Anh', () => {
  assert.equal(parseHasWarrantyFlag(true), true);
  assert.equal(parseHasWarrantyFlag('Có'), true);
  assert.equal(parseHasWarrantyFlag('yes'), true);
  assert.equal(parseHasWarrantyFlag('1'), true);
  assert.equal(parseHasWarrantyFlag(false), false);
  assert.equal(parseHasWarrantyFlag('Không'), false);
  assert.equal(parseHasWarrantyFlag('no'), false);
  assert.equal(parseHasWarrantyFlag('0'), false);
  assert.equal(parseHasWarrantyFlag(''), null);
  assert.equal(parseHasWarrantyFlag(undefined), null);
});
