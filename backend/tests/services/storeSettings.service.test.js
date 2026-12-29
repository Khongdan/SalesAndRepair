const test = require('node:test');
const assert = require('node:assert/strict');

const { createStoreSettingsService } = require('../../src/services/storeSettings.service');

function createFakeStorePool(initialRow = null) {
  let row = initialRow ? { ...initialRow } : null;
  const queries = [];

  return {
    queries,
    getRow: () => row,
    request() {
      const inputs = {};
      return {
        input(name, _type, val) {
          inputs[name] = val;
          return this;
        },
        async query(sqlText) {
          queries.push({ sqlText, inputs: { ...inputs } });

          if (/SELECT\s+StoreSettingsID/i.test(sqlText)) {
            return { recordset: row ? [{ ...row }] : [] };
          }

          if (/IF\s+EXISTS\s*\(\s*SELECT\s+1\s+FROM\s+StoreSettings/i.test(sqlText)) {
            if (row) {
              row = {
                ...row,
                StoreName: inputs.storeName,
                Address: inputs.address,
                Phone: inputs.phone,
                Email: inputs.email,
                TaxCode: inputs.taxCode,
                LogoURL: inputs.logoUrl,
                PaymentQrBankBin: inputs.paymentQrBankBin,
                PaymentQrAccountNumber: inputs.paymentQrAccountNumber,
                PaymentQrAccountName: inputs.paymentQrAccountName,
                PaymentQrImageURL: inputs.paymentQrImageUrl,
              };
            } else {
              row = {
                StoreSettingsID: 1,
                StoreName: inputs.storeName,
                Address: inputs.address,
                Phone: inputs.phone,
                Email: inputs.email,
                TaxCode: inputs.taxCode,
                LogoURL: inputs.logoUrl,
                PaymentQrBankBin: inputs.paymentQrBankBin,
                PaymentQrAccountNumber: inputs.paymentQrAccountNumber,
                PaymentQrAccountName: inputs.paymentQrAccountName,
                PaymentQrImageURL: inputs.paymentQrImageUrl,
              };
            }
            return { recordset: [] };
          }

          if (/IF\s+NOT\s+EXISTS\s*\(\s*SELECT\s+1\s+FROM\s+StoreSettings/i.test(sqlText)) {
            if (!row) {
              row = {
                StoreSettingsID: 1,
                StoreName: 'Cửa hàng của tôi',
                Address: null,
                Phone: null,
                Email: null,
                TaxCode: null,
                LogoURL: null,
                PaymentQrBankBin: null,
                PaymentQrAccountNumber: null,
                PaymentQrAccountName: null,
                PaymentQrImageURL: null,
              };
            }
            return { recordset: [] };
          }

          return { recordset: [] };
        },
      };
    },
  };
}

test('getStoreSettings tự khởi tạo dòng StoreSettingsID = 1 trắng khi bảng StoreSettings đang rỗng', async () => {
  const fakePool = createFakeStorePool(null);
  const service = createStoreSettingsService(async () => fakePool);

  const settings = await service.getStoreSettings();
  assert.ok(settings, 'Không được trả null khi DB trắng');
  assert.equal(settings.StoreSettingsID, 1);
  assert.equal(settings.StoreName, 'Cửa hàng của tôi');
});

test('updateStoreSettings tự chèn dòng StoreSettingsID = 1 nếu bảng đang rỗng (upsert)', async () => {
  const fakePool = createFakeStorePool(null);
  const service = createStoreSettingsService(async () => fakePool);

  await service.updateStoreSettings({
    storeName: 'Cửa hàng mới',
    address: 'Số 1 Đường A',
    phone: '0909123456',
    updatedBy: 1,
  });
  const saved = fakePool.getRow();
  assert.ok(saved, 'Phải lưu được bản ghi mới khi bảng đang rỗng');
  assert.equal(saved.StoreName, 'Cửa hàng mới');
  assert.equal(saved.Address, 'Số 1 Đường A');
});

test('updateStoreSettings cập nhật bình thường khi dòng StoreSettingsID = 1 đã tồn tại', async () => {
  const fakePool = createFakeStorePool({
    StoreSettingsID: 1,
    StoreName: 'Cửa hàng cũ',
    Address: null,
  });
  const service = createStoreSettingsService(async () => fakePool);

  await service.updateStoreSettings({
    storeName: 'Cửa hàng đã cập nhật',
    address: '99 Đường B',
    phone: '0988888888',
    updatedBy: 1,
  });
  const saved = fakePool.getRow();
  assert.equal(saved.StoreName, 'Cửa hàng đã cập nhật');
  assert.equal(saved.Address, '99 Đường B');
  assert.equal(saved.Phone, '0988888888');
});
