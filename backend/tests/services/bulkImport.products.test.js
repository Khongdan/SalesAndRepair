const test = require('node:test');
const assert = require('node:assert/strict');

const { normalizeRows, getEntitySpec } = require('../../src/services/bulkImport.service');

test('bulkImport products spec bao gồm cột Mã vạch và Bảo hành mặc định', () => {
  const spec = getEntitySpec('products');
  const keys = spec.columns.map((c) => c.key);
  assert.ok(keys.includes('barcode'));
  assert.ok(keys.includes('defaultWarrantyMonths'));
});

test('bulkImport products normalizeRows ánh xạ alias tiếng Việt cho Mã vạch, Có bảo hành và Bảo hành mặc định', () => {
  const rows = normalizeRows('products', [
    {
      'Tên sản phẩm': 'Ắc quy khô GS',
      'Mã vạch': '8936000001076',
      'Có bảo hành': 'Có',
      'Bảo hành mặc định (tháng)': 12,
    },
    {
      'Tên sản phẩm': 'Nhớt Motul',
      Barcode: '8936000001021',
      'Có bảo hành': 'Không',
      'Bảo hành (tháng)': 6,
    },
  ]);

  assert.equal(rows[0].barcode, '8936000001076');
  assert.equal(rows[0].hasWarranty, 'Có');
  assert.equal(rows[0].defaultWarrantyMonths, 12);

  assert.equal(rows[1].barcode, '8936000001021');
  assert.equal(rows[1].hasWarranty, 'Không');
  assert.equal(rows[1].defaultWarrantyMonths, 6);
});
