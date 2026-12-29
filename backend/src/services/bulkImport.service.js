/**
 * Service nhập hàng loạt (Bulk Import) từ Excel (.xlsx), JSON, CSV hoặc dán bảng
 * cho 4 phân hệ: Sản phẩm, Kho hàng, Sửa chữa (tiếp nhận xe), Bảo hành.
 *
 * Nguyên tắc an toàn:
 * - Xử lý từng dòng độc lập: dòng nào lỗi ghi rõ số dòng + nguyên nhân,
 *   các dòng hợp lệ vẫn được lưu thành công thay vì thất bại toàn bộ.
 * - Tái sử dụng đúng các service nghiệp vụ hiện có (inventoryService,
 *   repairOrderService, productService, warrantyService) nên giữ nguyên
 *   toàn bộ ràng buộc kho, transaction và nhật ký hệ thống.
 */
const { sql, getPool } = require('../config/db');
const ApiError = require('../utils/apiError');
const { mapRowByAliases, parseNumber, buildExcelTemplate } = require('../utils/importParser');
const { normalizeBarcodeInput, parseHasWarrantyFlag, parseWarrantyMonths } = require('../utils/barcode');
const productService = require('./product.service');
const categoryService = require('./category.service');
const inventoryService = require('./inventory.service');
const repairOrderService = require('./repairOrder.service');
const warrantyService = require('./warranty.service');
const { logActivity } = require('./activityLog.service');

const VALID_REPAIR_STATUSES = ['Tiếp nhận', 'Đang sửa', 'Đã sửa xong', 'Đã giao khách'];

/* =====================================================================
   ĐỊNH NGHĨA ALIAS CỘT & TEMPLATE MẪU CHO TỪNG PHÂN HỆ
   ===================================================================== */
const ENTITY_SPECS = {
  products: {
    sheetName: 'SanPham',
    filename: 'mau-nhap-san-pham',
    aliases: {
      productCode: ['productCode', 'code', 'sku', 'Mã SP', 'Mã sản phẩm', 'Ma SP', 'Ma san pham'],
      barcode: ['barcode', 'Barcode', 'Mã vạch', 'Ma vach', 'EAN', 'UPC'],
      productName: ['productName', 'name', 'Tên sản phẩm', 'Ten san pham', 'Tên hàng', 'San pham'],
      categoryName: ['categoryName', 'category', 'Danh mục', 'Danh muc', 'Loại', 'Nhom hang'],
      brand: ['brand', 'Thương hiệu', 'Thuong hieu', 'Hãng', 'Hang'],
      model: ['model', 'Model', 'Dòng xe', 'Dong xe', 'Dòng xe phù hợp'],
      importPrice: ['importPrice', 'costPrice', 'Giá nhập', 'Gia nhap', 'Giá vốn'],
      salePrice: ['salePrice', 'price', 'Giá bán', 'Gia ban', 'Đơn giá'],
      quantity: ['quantity', 'qty', 'stock', 'Số lượng', 'So luong', 'Tồn kho', 'Ton kho'],
      minStock: ['minStock', 'Tồn tối thiểu', 'Ton toi thieu', 'Mức tồn tối thiểu'],
      hasWarranty: ['hasWarranty', 'Có bảo hành', 'Co bao hanh', 'Bảo hành?'],
      defaultWarrantyMonths: ['defaultWarrantyMonths', 'warrantyMonths', 'Bảo hành (tháng)', 'Bao hanh (thang)', 'Bảo hành mặc định', 'Bảo hành mặc định (tháng)', 'Bao hanh'],
      unit: ['unit', 'Đơn vị', 'Don vi', 'Đơn vị tính', 'DVT'],
      location: ['location', 'Vị trí', 'Vi tri', 'Vị trí kho', 'Ke'],
      description: ['description', 'note', 'Mô tả', 'Mo ta', 'Ghi chú'],
    },
    columns: [
      { key: 'productCode', header: 'Mã SP (để trống tự sinh)', width: 22 },
      { key: 'barcode', header: 'Mã vạch (tùy chọn)', width: 18 },
      { key: 'productName', header: 'Tên sản phẩm', width: 32 },
      { key: 'categoryName', header: 'Danh mục', width: 18 },
      { key: 'brand', header: 'Thương hiệu', width: 16 },
      { key: 'model', header: 'Dòng xe phù hợp', width: 22 },
      { key: 'importPrice', header: 'Giá nhập', width: 14 },
      { key: 'salePrice', header: 'Giá bán', width: 14 },
      { key: 'quantity', header: 'Số lượng', width: 12 },
      { key: 'minStock', header: 'Tồn tối thiểu', width: 14 },
      { key: 'defaultWarrantyMonths', header: 'Bảo hành mặc định (tháng)', width: 22 },
      { key: 'unit', header: 'Đơn vị', width: 12 },
      { key: 'location', header: 'Vị trí kho', width: 14 },
      { key: 'description', header: 'Mô tả', width: 28 },
    ],
    sampleRows: [
      {
        productCode: '',
        barcode: '8936000001021',
        productName: 'Nhớt Motul Silver 4T 10W40 0.8L',
        categoryName: 'Xe máy',
        brand: 'Motul',
        model: 'Xe số phổ thông',
        importPrice: 85000,
        salePrice: 125000,
        quantity: 20,
        minStock: 5,
        defaultWarrantyMonths: 0,
        unit: 'Chai',
        location: 'Kệ A1',
        description: 'Nhớt tổng hợp cho xe số',
      },
      {
        productCode: '',
        barcode: '8936000001076',
        productName: 'Ắc quy khô GS 12V-5Ah',
        categoryName: 'Xe máy',
        brand: 'GS',
        model: 'Wave, Future, Sirius',
        importPrice: 250000,
        salePrice: 380000,
        quantity: 12,
        minStock: 4,
        defaultWarrantyMonths: 12,
        unit: 'Cái',
        location: 'Kệ A2',
        description: 'Bảo hành chính hãng 12 tháng',
      },
    ],
  },

  inventory: {
    sheetName: 'KhoHang',
    filename: 'mau-nhap-kho-hang',
    aliases: {
      productCode: ['productCode', 'code', 'sku', 'Mã SP', 'Mã sản phẩm', 'Ma SP'],
      productName: ['productName', 'name', 'Tên sản phẩm', 'Ten san pham', 'Sản phẩm'],
      type: ['type', 'mode', 'transactionType', 'Loại giao dịch', 'Loai giao dich', 'Loại', 'Hành động'],
      quantity: ['quantity', 'qty', 'newQuantity', 'Số lượng', 'So luong', 'Số lượng thực tế'],
      reason: ['reason', 'Lý do', 'Ly do'],
      note: ['note', 'Ghi chú', 'Ghi chu'],
    },
    columns: [
      { key: 'productCode', header: 'Mã SP', width: 18 },
      { key: 'productName', header: 'Tên sản phẩm (tùy chọn nếu có Mã SP)', width: 32 },
      { key: 'type', header: 'Loại (IMPORT / EXPORT / ADJUST)', width: 28 },
      { key: 'quantity', header: 'Số lượng', width: 14 },
      { key: 'reason', header: 'Lý do', width: 24 },
      { key: 'note', header: 'Ghi chú', width: 24 },
    ],
    sampleRows: [
      {
        productCode: 'SP001',
        productName: '',
        type: 'IMPORT',
        quantity: 10,
        reason: 'Nhập hàng đợt tháng mới',
        note: 'Hóa đơn nhà cung cấp A',
      },
      {
        productCode: 'SP002',
        productName: '',
        type: 'ADJUST',
        quantity: 25,
        reason: 'Kiểm kê cuối tuần',
        note: 'Khớp số đếm thực tế',
      },
    ],
  },

  repairs: {
    sheetName: 'NhapXeSuaChua',
    filename: 'mau-nhap-xe-sua-chua',
    aliases: {
      customerName: ['customerName', 'customer', 'fullName', 'Tên khách hàng', 'Khách hàng', 'Khach hang', 'Họ tên'],
      customerPhone: ['customerPhone', 'phone', 'SĐT', 'SDT', 'Số điện thoại', 'So dien thoai'],
      deviceType: ['deviceType', 'vehicleType', 'Loại xe', 'Loai xe'],
      brand: ['brand', 'Hãng xe', 'Hang xe', 'Thương hiệu'],
      model: ['model', 'Dòng xe', 'Dong xe', 'Model'],
      imei: ['imei', 'licensePlate', 'plate', 'Biển số', 'Bien so', 'Biển số xe', 'Số khung', 'Biển số / Số khung'],
      reportedIssue: ['reportedIssue', 'issue', 'Lỗi khách báo', 'Loi khach bao', 'Mô tả lỗi', 'Lỗi'],
      initialCondition: ['initialCondition', 'condition', 'Tình trạng khi nhận', 'Tinh trang khi nhan', 'Tình trạng xe'],
      accessories: ['accessories', 'Phụ kiện', 'Phu kien', 'Phụ kiện đi kèm'],
      status: ['status', 'Trạng thái', 'Trang thai'],
      warrantyMonths: ['warrantyMonths', 'warranty', 'Bảo hành (tháng)', 'Bao hanh', 'Số tháng bảo hành'],
      note: ['note', 'Ghi chú', 'Ghi chu'],
    },
    columns: [
      { key: 'customerName', header: 'Khách hàng', width: 22 },
      { key: 'customerPhone', header: 'SĐT', width: 16 },
      { key: 'deviceType', header: 'Loại xe', width: 15 },
      { key: 'brand', header: 'Hãng xe', width: 14 },
      { key: 'model', header: 'Dòng xe', width: 16 },
      { key: 'imei', header: 'Biển số / Số khung', width: 20 },
      { key: 'reportedIssue', header: 'Lỗi khách báo', width: 28 },
      { key: 'initialCondition', header: 'Tình trạng khi nhận', width: 24 },
      { key: 'accessories', header: 'Phụ kiện đi kèm', width: 20 },
      { key: 'status', header: 'Trạng thái', width: 16 },
      { key: 'warrantyMonths', header: 'Bảo hành (tháng)', width: 16 },
      { key: 'note', header: 'Ghi chú', width: 22 },
    ],
    sampleRows: [
      {
        customerName: 'Nguyễn Văn Minh',
        customerPhone: '0912345678',
        deviceType: 'Xe máy',
        brand: 'Honda',
        model: 'Wave Alpha',
        imei: '59-P1 234.56',
        reportedIssue: 'Thay bố thắng trước và thay nhớt',
        initialCondition: 'Xe hoạt động bình thường, xước nhẹ yếm trái',
        accessories: '1 chìa khóa',
        status: 'Tiếp nhận',
        warrantyMonths: 3,
        note: 'Khách hẹn lấy chiều nay',
      },
      {
        customerName: 'Trần Thị Hoa',
        customerPhone: '0987654321',
        deviceType: 'Xe đạp điện',
        brand: 'Pega',
        model: 'Cap A',
        imei: '',
        reportedIssue: 'Sạc không vào điện, kiểm tra bình',
        initialCondition: 'Kèm bộ sạc',
        accessories: 'Cục sạc',
        status: 'Đang sửa',
        warrantyMonths: 6,
        note: '',
      },
    ],
  },

  warranties: {
    sheetName: 'BaoHanh',
    filename: 'mau-nhap-bao-hanh',
    aliases: {
      orderCode: ['orderCode', 'warrantyCode', 'code', 'Mã đơn', 'Mã phiếu', 'Mã bảo hành', 'Ma don'],
      type: ['type', 'warrantyType', 'Loại', 'Loai', 'Phân loại'],
      customerName: ['customerName', 'customer', 'Khách hàng', 'Khach hang', 'Họ tên'],
      customerPhone: ['customerPhone', 'phone', 'SĐT', 'SDT', 'Số điện thoại'],
      itemName: ['itemName', 'productName', 'vehicle', 'Sản phẩm / Xe', 'San pham / Xe', 'Sản phẩm', 'Tên xe'],
      serialOrPlate: ['serialOrPlate', 'imei', 'plate', 'Biển số / Số khung', 'Biển số', 'Bien so', 'Serial'],
      startDate: ['startDate', 'date', 'Ngày bắt đầu', 'Ngay bat dau', 'Ngày mua / sửa'],
      warrantyMonths: ['warrantyMonths', 'months', 'Số tháng bảo hành', 'So thang bao hanh', 'Bảo hành (tháng)'],
      warrantyExpiry: ['warrantyExpiry', 'expiryDate', 'Ngày hết hạn', 'Ngay het han', 'Hạn bảo hành'],
      note: ['note', 'Ghi chú', 'Ghi chu'],
    },
    columns: [
      { key: 'orderCode', header: 'Mã đơn/phiếu (để trống tự sinh)', width: 26 },
      { key: 'type', header: 'Loại (SALE / REPAIR)', width: 18 },
      { key: 'customerName', header: 'Khách hàng', width: 22 },
      { key: 'customerPhone', header: 'SĐT', width: 16 },
      { key: 'itemName', header: 'Sản phẩm / Xe', width: 28 },
      { key: 'serialOrPlate', header: 'Biển số / Số khung', width: 20 },
      { key: 'startDate', header: 'Ngày bắt đầu (YYYY-MM-DD)', width: 22 },
      { key: 'warrantyMonths', header: 'Số tháng bảo hành', width: 18 },
      { key: 'warrantyExpiry', header: 'Ngày hết hạn (tùy chọn)', width: 22 },
      { key: 'note', header: 'Ghi chú', width: 24 },
    ],
    sampleRows: [
      {
        orderCode: '',
        type: 'REPAIR',
        customerName: 'Lê Minh Tuấn',
        customerPhone: '0909111222',
        itemName: 'Thay ắc quy khô GS - Honda Air Blade',
        serialOrPlate: '59-X2 888.99',
        startDate: new Date().toISOString().slice(0, 10),
        warrantyMonths: 12,
        warrantyExpiry: '',
        note: 'Bảo hành đổi mới nếu lỗi nhà sản xuất',
      },
      {
        orderCode: '',
        type: 'SALE',
        customerName: 'Phạm Quỳnh Anh',
        customerPhone: '0933444555',
        itemName: 'Xe đạp thể thao QCOOL 26 inch',
        serialOrPlate: 'KHUNG-QC2601',
        startDate: new Date().toISOString().slice(0, 10),
        warrantyMonths: 6,
        warrantyExpiry: '',
        note: 'Bảo hành khung sườn & bộ đề',
      },
    ],
  },
};

function getEntitySpec(entity) {
  const spec = ENTITY_SPECS[entity];
  if (!spec) {
    throw new ApiError(400, `Không hỗ trợ nhập hàng loạt cho phân hệ: ${entity}`);
  }
  return spec;
}

function normalizeRows(entity, rawRows) {
  const spec = getEntitySpec(entity);
  return (rawRows || []).map((row) => mapRowByAliases(row, spec.aliases));
}

async function generateTemplate(entity, format = 'xlsx') {
  const spec = getEntitySpec(entity);
  if (format === 'json') {
    return {
      contentType: 'application/json; charset=utf-8',
      filename: `${spec.filename}.json`,
      body: Buffer.from(JSON.stringify(spec.sampleRows, null, 2), 'utf-8'),
    };
  }
  if (format === 'csv') {
    const headers = spec.columns.map((c) => c.header);
    const lines = [headers.join(',')];
    for (const row of spec.sampleRows) {
      lines.push(spec.columns.map((c) => {
        const s = String(row[c.key] ?? '');
        return /[,"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      }).join(','));
    }
    return {
      contentType: 'text/csv; charset=utf-8',
      filename: `${spec.filename}.csv`,
      body: Buffer.from('\uFEFF' + lines.join('\n'), 'utf-8'),
    };
  }
  const buf = await buildExcelTemplate(spec.sheetName, spec.columns, spec.sampleRows);
  return {
    contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    filename: `${spec.filename}.xlsx`,
    body: buf,
  };
}

/* =====================================================================
   1. NHẬP HÀNG LOẠT SẢN PHẨM
   ===================================================================== */
async function importProducts(rawRows, performedBy) {
  const rows = normalizeRows('products', rawRows);
  const categories = await categoryService.listCategories();
  const catByName = new Map(categories.map((c) => [c.CategoryName.trim().toLowerCase(), c.CategoryID]));
  const pool = await getPool();

  let created = 0;
  let updated = 0;
  const errors = [];

  for (let idx = 0; idx < rows.length; idx += 1) {
    const r = rows[idx];
    const rowNum = idx + 2;
    try {
      const productName = String(r.productName || '').trim();
      if (!productName) {
        throw new Error('Thiếu tên sản phẩm');
      }

      let categoryId = null;
      const catName = String(r.categoryName || '').trim();
      if (catName) {
        const key = catName.toLowerCase();
        if (catByName.has(key)) {
          categoryId = catByName.get(key);
        } else {
          categoryId = await categoryService.createCategory({ categoryName: catName, description: '' });
          catByName.set(key, categoryId);
        }
      }

      const hasWarrantyFlag = parseHasWarrantyFlag(r.hasWarranty);
      const barcode = normalizeBarcodeInput(r.barcode);
      const defaultWarrantyMonths = parseWarrantyMonths(
        parseNumber(r.defaultWarrantyMonths, 0),
        hasWarrantyFlag,
      );

      const payload = {
        barcode,
        productName,
        categoryId,
        brand: String(r.brand || '').trim() || undefined,
        model: String(r.model || '').trim() || undefined,
        importPrice: Math.max(0, parseNumber(r.importPrice, 0)),
        salePrice: Math.max(0, parseNumber(r.salePrice, 0)),
        quantity: Math.max(0, parseNumber(r.quantity, 0)),
        minStock: Math.max(0, parseNumber(r.minStock, 0)),
        defaultWarrantyMonths,
        unit: String(r.unit || '').trim() || 'Cái',
        location: String(r.location || '').trim() || undefined,
        description: String(r.description || '').trim() || undefined,
      };

      const explicitCode = String(r.productCode || '').trim();
      if (explicitCode) {
        const existing = await productService.findByCode(explicitCode);
        if (existing) {
          await productService.updateProduct(existing.ProductID, payload);
          updated += 1;
          continue;
        }
        await productService.ensureProductBarcodeColumns();
        if (payload.barcode) {
          const dupBarcode = await productService.findByBarcode(payload.barcode);
          if (dupBarcode) {
            throw new Error(`Mã vạch "${payload.barcode}" đã tồn tại ở sản phẩm ${dupBarcode.ProductCode}`);
          }
        }
        // Chèn mới với đúng mã SP người dùng cung cấp
        await pool
          .request()
          .input('productCode', sql.NVarChar(30), explicitCode)
          .input('barcode', sql.NVarChar(100), payload.barcode)
          .input('productName', sql.NVarChar(150), payload.productName)
          .input('categoryId', sql.Int, payload.categoryId || null)
          .input('brand', sql.NVarChar(100), payload.brand || null)
          .input('model', sql.NVarChar(100), payload.model || null)
          .input('importPrice', sql.Decimal(18, 2), payload.importPrice)
          .input('salePrice', sql.Decimal(18, 2), payload.salePrice)
          .input('quantity', sql.Int, payload.quantity)
          .input('minStock', sql.Int, payload.minStock)
          .input('defaultWarrantyMonths', sql.Int, payload.defaultWarrantyMonths)
          .input('unit', sql.NVarChar(20), payload.unit)
          .input('description', sql.NVarChar(1000), payload.description || null)
          .input('location', sql.NVarChar(100), payload.location || null)
          .query(`
            INSERT INTO Products
              (ProductCode, Barcode, ProductName, CategoryID, Brand, Model, ImportPrice, SalePrice,
               Quantity, MinStock, DefaultWarrantyMonths, Unit, Description, Location)
            VALUES
              (@productCode, @barcode, @productName, @categoryId, @brand, @model, @importPrice, @salePrice,
               @quantity, @minStock, @defaultWarrantyMonths, @unit, @description, @location)
          `);
        created += 1;
      } else {
        await productService.createProduct(payload);
        created += 1;
      }
    } catch (err) {
      errors.push({ row: rowNum, message: err.message || 'Lỗi không xác định' });
    }
  }

  logActivity({
    userId: performedBy,
    action: 'BULK_IMPORT_PRODUCTS',
    targetTable: 'Products',
    description: `Nhập hàng loạt sản phẩm: thêm ${created}, cập nhật ${updated}, lỗi ${errors.length}`,
  });

  return { total: rows.length, created, updated, succeeded: created + updated, failed: errors.length, errors };
}

/* =====================================================================
   2. NHẬP HÀNG LOẠT KHO HÀNG (IMPORT / EXPORT / ADJUST)
   ===================================================================== */
function resolveInventoryMode(rawType, defaultMode = 'import') {
  const s = String(rawType || '').trim().toLowerCase();
  if (!s) return defaultMode;
  if (s.includes('export') || s.includes('xuat') || s.includes('xuất')) return 'export';
  if (s.includes('adjust') || s.includes('kiem') || s.includes('kiểm') || s.includes('dieu') || s.includes('điều')) return 'adjust';
  return 'import';
}

async function importInventory(rawRows, defaultMode = 'import', performedBy) {
  const rows = normalizeRows('inventory', rawRows);
  const pool = await getPool();
  const allProductsRes = await pool.request().query('SELECT ProductID, ProductCode, ProductName FROM Products');
  const byCode = new Map();
  const byName = new Map();
  for (const p of allProductsRes.recordset) {
    if (p.ProductCode) byCode.set(p.ProductCode.trim().toLowerCase(), p.ProductID);
    if (p.ProductName) byName.set(p.ProductName.trim().toLowerCase(), p.ProductID);
  }

  let succeeded = 0;
  const errors = [];

  for (let idx = 0; idx < rows.length; idx += 1) {
    const r = rows[idx];
    const rowNum = idx + 2;
    try {
      const codeKey = String(r.productCode || '').trim().toLowerCase();
      const nameKey = String(r.productName || '').trim().toLowerCase();
      const itemId = (codeKey && byCode.get(codeKey)) || (nameKey && byName.get(nameKey));

      if (!itemId) {
        throw new Error(`Không tìm thấy sản phẩm "${r.productCode || r.productName || '(trống)'}" trong kho`);
      }

      const mode = resolveInventoryMode(r.type, defaultMode);
      const qty = parseNumber(r.quantity, -1);
      const reason = String(r.reason || '').trim() || 'Nhập hàng loạt từ file';
      const note = String(r.note || '').trim() || undefined;

      if (mode === 'adjust') {
        if (qty < 0) throw new Error('Số lượng kiểm kê không được âm');
        await inventoryService.adjustStock({
          itemType: 'PRODUCT',
          itemId,
          newQuantity: qty,
          performedBy,
          reason,
          note,
        });
      } else if (mode === 'export') {
        if (qty <= 0) throw new Error('Số lượng xuất kho phải lớn hơn 0');
        await inventoryService.decreaseStock({
          itemType: 'PRODUCT',
          itemId,
          quantity: qty,
          performedBy,
          transactionType: 'EXPORT',
          reason,
          note,
        });
      } else {
        if (qty <= 0) throw new Error('Số lượng nhập kho phải lớn hơn 0');
        await inventoryService.increaseStock({
          itemType: 'PRODUCT',
          itemId,
          quantity: qty,
          performedBy,
          transactionType: 'IMPORT',
          reason,
          note,
        });
      }

      succeeded += 1;
    } catch (err) {
      errors.push({ row: rowNum, message: err.message || 'Lỗi không xác định' });
    }
  }

  logActivity({
    userId: performedBy,
    action: 'BULK_IMPORT_INVENTORY',
    targetTable: 'InventoryTransactions',
    description: `Nhập hàng loạt kho (${defaultMode}): thành công ${succeeded}/${rows.length}, lỗi ${errors.length}`,
  });

  return { total: rows.length, created: succeeded, updated: 0, succeeded, failed: errors.length, errors };
}

/* =====================================================================
   3. NHẬP HÀNG LOẠT XE SỬA CHỮA (REPAIRS)
   ===================================================================== */
async function importRepairs(rawRows, performedBy) {
  const rows = normalizeRows('repairs', rawRows);
  let created = 0;
  const errors = [];

  for (let idx = 0; idx < rows.length; idx += 1) {
    const r = rows[idx];
    const rowNum = idx + 2;
    try {
      const customerName = String(r.customerName || '').trim();
      if (!customerName) {
        throw new Error('Thiếu tên khách hàng');
      }

      const deviceType = String(r.deviceType || '').trim() || 'Xe máy';
      const result = await repairOrderService.createRepairOrder({
        customerName,
        customerPhone: String(r.customerPhone || '').trim() || undefined,
        device: {
          deviceType,
          brand: String(r.brand || '').trim() || undefined,
          model: String(r.model || '').trim() || undefined,
          imei: String(r.imei || '').trim() || undefined,
        },
        reportedIssue: String(r.reportedIssue || '').trim() || undefined,
        initialCondition: String(r.initialCondition || '').trim() || undefined,
        accessories: String(r.accessories || '').trim() || undefined,
        note: String(r.note || '').trim() || undefined,
        createdBy: performedBy,
      });

      const targetStatus = String(r.status || '').trim();
      const warrantyMonths = Math.max(0, parseNumber(r.warrantyMonths, 0));
      if (targetStatus && VALID_REPAIR_STATUSES.includes(targetStatus) && targetStatus !== 'Tiếp nhận') {
        await repairOrderService.updateStatus(result.repairOrderId, targetStatus, warrantyMonths);
      } else if (warrantyMonths > 0) {
        await warrantyService.updateWarrantyByOrderCode({
          orderCode: result.repairOrderCode,
          warrantyMonths,
        });
      }

      created += 1;
    } catch (err) {
      errors.push({ row: rowNum, message: err.message || 'Lỗi không xác định' });
    }
  }

  logActivity({
    userId: performedBy,
    action: 'BULK_IMPORT_REPAIRS',
    targetTable: 'RepairOrders',
    description: `Nhập hàng loạt phiếu sửa chữa: tạo ${created}/${rows.length}, lỗi ${errors.length}`,
  });

  return { total: rows.length, created, updated: 0, succeeded: created, failed: errors.length, errors };
}

/* =====================================================================
   4. NHẬP HÀNG LOẠT BẢO HÀNH (WARRANTIES)
   ===================================================================== */
async function importWarranties(rawRows, performedBy) {
  const rows = normalizeRows('warranties', rawRows);
  await warrantyService.ensureManualWarrantyTable();

  let created = 0;
  let updated = 0;
  const errors = [];

  for (let idx = 0; idx < rows.length; idx += 1) {
    const r = rows[idx];
    const rowNum = idx + 2;
    try {
      const orderCode = String(r.orderCode || '').trim();
      const warrantyMonths = Math.max(0, parseNumber(r.warrantyMonths, 0));
      const warrantyExpiry = String(r.warrantyExpiry || '').trim() || undefined;

      // Nếu người dùng nhập mã đơn SO... hoặc mã phiếu RO... đã có trong DB → cập nhật thẳng
      if (orderCode) {
        const matched = await warrantyService.updateWarrantyByOrderCode({
          orderCode,
          warrantyMonths: warrantyMonths || 1,
          warrantyExpiry,
        });
        if (matched) {
          updated += 1;
          continue;
        }
      }

      await warrantyService.createManualWarranty({
        warrantyCode: orderCode || undefined,
        type: r.type || 'REPAIR',
        customerName: r.customerName,
        customerPhone: r.customerPhone,
        itemName: r.itemName,
        serialOrPlate: r.serialOrPlate,
        startDate: r.startDate,
        warrantyMonths: warrantyMonths || 1,
        warrantyExpiry,
        note: r.note,
        createdBy: performedBy,
      });
      created += 1;
    } catch (err) {
      errors.push({ row: rowNum, message: err.message || 'Lỗi không xác định' });
    }
  }

  logActivity({
    userId: performedBy,
    action: 'BULK_IMPORT_WARRANTIES',
    targetTable: 'ManualWarranties',
    description: `Nhập hàng loạt bảo hành: thêm ${created}, cập nhật ${updated}, lỗi ${errors.length}`,
  });

  return { total: rows.length, created, updated, succeeded: created + updated, failed: errors.length, errors };
}

async function executeImport(entity, rawRows, { mode, performedBy } = {}) {
  if (!Array.isArray(rawRows) || rawRows.length === 0) {
    throw new ApiError(400, 'Không có dòng dữ liệu nào để nhập');
  }
  if (entity === 'products') return importProducts(rawRows, performedBy);
  if (entity === 'inventory') return importInventory(rawRows, mode || 'import', performedBy);
  if (entity === 'repairs') return importRepairs(rawRows, performedBy);
  if (entity === 'warranties') return importWarranties(rawRows, performedBy);
  throw new ApiError(400, `Không hỗ trợ phân hệ: ${entity}`);
}

module.exports = {
  ENTITY_SPECS,
  getEntitySpec,
  normalizeRows,
  generateTemplate,
  executeImport,
};
