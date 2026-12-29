/**
 * Service dữ liệu Products. Toàn bộ query dùng parameterized input
 * để chống SQL Injection. Việc trừ/cộng Quantity liên quan tồn kho
 * KHÔNG nằm ở đây — được thực hiện trong inventory.service.js kèm transaction.
 */
const { sql, getPool } = require('../config/db');
const ApiError = require('../utils/apiError');
const { normalizeScanCode, normalizeBarcodeInput, parseWarrantyMonths } = require('../utils/barcode');

const ENSURE_BARCODE_COL_SQL = `
  IF NOT EXISTS (
    SELECT 1 FROM sys.columns
    WHERE object_id = OBJECT_ID('Products') AND name = 'Barcode'
  )
  BEGIN
    ALTER TABLE Products ADD Barcode NVARCHAR(100) NULL;
  END;
`;

const ENSURE_WARRANTY_COL_SQL = `
  IF NOT EXISTS (
    SELECT 1 FROM sys.columns
    WHERE object_id = OBJECT_ID('Products') AND name = 'DefaultWarrantyMonths'
  )
  BEGIN
    ALTER TABLE Products ADD DefaultWarrantyMonths INT NOT NULL
      CONSTRAINT DF_Products_DefaultWarrantyMonths DEFAULT 0
      CONSTRAINT CK_Products_DefaultWarrantyMonths CHECK (DefaultWarrantyMonths >= 0);
  END;
`;

const ENSURE_BARCODE_INDEX_SQL = `
  IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE object_id = OBJECT_ID('Products') AND name = 'UX_Products_Barcode'
  )
  BEGIN
    CREATE UNIQUE INDEX UX_Products_Barcode ON Products(Barcode) WHERE Barcode IS NOT NULL;
  END;
`;

/**
 * Tạo hàm tự động nâng cấp 2 cột Barcode/DefaultWarrantyMonths và filtered unique
 * index qua 3 batch T-SQL tách biệt (tránh lỗi SQL Server biên dịch CREATE UNIQUE
 * INDEX trước khi ALTER TABLE thêm cột Barcode), đồng thời dùng chung 1 promise
 * cho các request khởi động đồng thời và tự thử lại nếu DB tạm thời lỗi.
 */
function createBarcodeColumnsEnsurer(runQuery) {
  let ensured = false;
  let inFlight = null;

  return function ensure() {
    if (ensured) return Promise.resolve();
    if (!inFlight) {
      inFlight = (async () => {
        await runQuery(ENSURE_BARCODE_COL_SQL);
        await runQuery(ENSURE_WARRANTY_COL_SQL);
        await runQuery(ENSURE_BARCODE_INDEX_SQL);
        ensured = true;
      })().catch((err) => {
        inFlight = null;
        throw err;
      });
    }
    return inFlight;
  };
}

const ensureProductBarcodeColumns = createBarcodeColumnsEnsurer(async (sqlText) => {
  const pool = await getPool();
  await pool.request().query(sqlText);
});

async function listProducts({ page = 1, pageSize = 20, search = '', categoryId, status } = {}) {
  await ensureProductBarcodeColumns();
  const pool = await getPool();
  const offset = (page - 1) * pageSize;

  const request = pool
    .request()
    .input('offset', sql.Int, offset)
    .input('pageSize', sql.Int, pageSize)
    .input('search', sql.NVarChar(150), `%${search}%`);

  let where = 'WHERE (p.ProductName LIKE @search OR p.ProductCode LIKE @search OR p.Barcode LIKE @search)';
  if (categoryId) {
    request.input('categoryId', sql.Int, categoryId);
    where += ' AND p.CategoryID = @categoryId';
  }
  if (status) {
    request.input('status', sql.NVarChar(20), status);
    where += ' AND p.Status = @status';
  }

  const result = await request.query(`
    SELECT p.ProductID, p.ProductCode, p.Barcode, p.ProductName, p.CategoryID, c.CategoryName,
           p.Brand, p.Model, p.ImportPrice, p.SalePrice, p.Quantity, p.MinStock,
           p.DefaultWarrantyMonths, p.Unit, p.Description, p.ImageURL, p.Location, p.Status, p.CreatedAt
    FROM Products p
    LEFT JOIN Categories c ON c.CategoryID = p.CategoryID
    ${where}
    ORDER BY p.ProductID DESC
    OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY
  `);

  const countRequest = pool.request().input('search', sql.NVarChar(150), `%${search}%`);
  let countWhere = 'WHERE (ProductName LIKE @search OR ProductCode LIKE @search OR Barcode LIKE @search)';
  if (categoryId) {
    countRequest.input('categoryId', sql.Int, categoryId);
    countWhere += ' AND CategoryID = @categoryId';
  }
  if (status) {
    countRequest.input('status', sql.NVarChar(20), status);
    countWhere += ' AND Status = @status';
  }
  const countResult = await countRequest.query(`SELECT COUNT(*) AS total FROM Products ${countWhere}`);

  return { items: result.recordset, total: countResult.recordset[0].total, page, pageSize };
}

async function findById(productId) {
  await ensureProductBarcodeColumns();
  const pool = await getPool();
  const result = await pool
    .request()
    .input('productId', sql.Int, productId)
    .query(`
      SELECT p.ProductID, p.ProductCode, p.Barcode, p.ProductName, p.CategoryID, c.CategoryName,
             p.Brand, p.Model, p.ImportPrice, p.SalePrice, p.Quantity, p.MinStock,
             p.DefaultWarrantyMonths, p.Unit, p.Description, p.ImageURL, p.Location, p.Status, p.CreatedAt, p.UpdatedAt
      FROM Products p
      LEFT JOIN Categories c ON c.CategoryID = p.CategoryID
      WHERE p.ProductID = @productId
    `);
  return result.recordset[0] || null;
}

async function findByCode(productCode) {
  await ensureProductBarcodeColumns();
  const pool = await getPool();
  const result = await pool
    .request()
    .input('productCode', sql.NVarChar(30), productCode)
    .query('SELECT ProductID FROM Products WHERE ProductCode = @productCode');
  return result.recordset[0] || null;
}

async function findByBarcode(barcode, excludeProductId = null) {
  await ensureProductBarcodeColumns();
  const normalized = normalizeBarcodeInput(barcode);
  if (!normalized) return null;
  const pool = await getPool();
  const req = pool.request().input('barcode', sql.NVarChar(100), normalized);
  let extra = '';
  if (excludeProductId) {
    req.input('excludeId', sql.Int, excludeProductId);
    extra = ' AND ProductID <> @excludeId';
  }
  const result = await req.query(`
    SELECT ProductID, ProductCode, ProductName, Barcode
    FROM Products
    WHERE Barcode = @barcode${extra}
  `);
  return result.recordset[0] || null;
}

/**
 * Tra cứu sản phẩm theo mã vừa quét (mã vạch 1D, mã SP nội bộ, hoặc URL mã QR cửa hàng).
 * Ưu tiên khớp chính xác Barcode trước ProductCode.
 * Trả về cả sản phẩm hết hàng / ngừng kinh doanh để tầng gọi tự phân loại thông báo rõ ràng.
 */
async function findByScanCode(rawCode) {
  await ensureProductBarcodeColumns();
  const code = normalizeScanCode(rawCode);
  if (!code || code.length > 100) return null;
  const pool = await getPool();
  const result = await pool
    .request()
    .input('code', sql.NVarChar(100), code)
    .query(`
      SELECT TOP 1
             p.ProductID, p.ProductCode, p.Barcode, p.ProductName, p.CategoryID, c.CategoryName,
             p.Brand, p.Model, p.ImportPrice, p.SalePrice, p.Quantity, p.MinStock,
             p.DefaultWarrantyMonths, p.Unit, p.Description, p.ImageURL, p.Location, p.Status
      FROM Products p
      LEFT JOIN Categories c ON c.CategoryID = p.CategoryID
      WHERE p.Barcode = @code OR p.ProductCode = @code
      ORDER BY CASE WHEN p.Barcode = @code THEN 0 ELSE 1 END, p.ProductID DESC
    `);
  return result.recordset[0] || null;
}

/**
 * Dữ liệu công khai cho trang quét mã QR (không cần đăng nhập) — khách hàng
 * bất kỳ quét mã dán trên xe/máy đều xem được. CHỈ trả về các trường an
 * toàn để lộ ra ngoài: KHÔNG có ImportPrice và KHÔNG có số lượng tồn kho chính xác.
 */
async function findPublicByCode(productCode) {
  await ensureProductBarcodeColumns();
  const pool = await getPool();
  const result = await pool
    .request()
    .input('productCode', sql.NVarChar(30), productCode)
    .query(`
      SELECT p.ProductCode, p.ProductName, p.Brand, p.Model, p.SalePrice,
             p.DefaultWarrantyMonths, p.Unit, p.Description, p.ImageURL, c.CategoryName,
             CASE WHEN p.Quantity > 0 THEN 1 ELSE 0 END AS InStock
      FROM Products p
      LEFT JOIN Categories c ON c.CategoryID = p.CategoryID
      WHERE p.ProductCode = @productCode AND p.Status = 'ACTIVE'
    `);
  return result.recordset[0] || null;
}

async function listLowStock() {
  const pool = await getPool();
  const result = await pool.request().query(`
    SELECT ProductID, ProductCode, ProductName, Quantity, MinStock
    FROM Products
    WHERE Quantity <= MinStock AND Status = 'ACTIVE'
    ORDER BY (Quantity - MinStock) ASC
  `);
  return result.recordset;
}

/**
 * Tự sinh mã sản phẩm dạng SP001, SP002... (đúng định dạng seed data có sẵn).
 * Người dùng KHÔNG tự nhập mã — máy luôn tự tăng dựa trên mã lớn nhất hiện có.
 */
async function generateProductCode() {
  const pool = await getPool();
  const result = await pool.request().query(`
    SELECT TOP 1 ProductCode FROM Products
    WHERE ProductCode LIKE 'SP[0-9][0-9][0-9]%'
    ORDER BY LEN(ProductCode) DESC, ProductCode DESC
  `);
  const lastCode = result.recordset[0]?.ProductCode;
  const lastNumber = lastCode ? parseInt(lastCode.replace(/^SP/, ''), 10) || 0 : 0;
  const nextNumber = lastNumber + 1;
  return `SP${String(nextNumber).padStart(3, '0')}`;
}

async function assertBarcodeUnique(barcode, excludeProductId = null) {
  if (!barcode) return;
  const conflict = await findByBarcode(barcode, excludeProductId);
  if (conflict) {
    throw new ApiError(
      409,
      `Mã vạch "${barcode}" đã được gán cho sản phẩm ${conflict.ProductCode} — ${conflict.ProductName}`,
    );
  }
}

async function createProduct(p) {
  await ensureProductBarcodeColumns();
  const barcode = normalizeBarcodeInput(p.barcode);
  const defaultWarrantyMonths = parseWarrantyMonths(p.defaultWarrantyMonths, p.hasWarranty);
  await assertBarcodeUnique(barcode, null);

  const pool = await getPool();
  // Thử tối đa 5 lần phòng trường hợp đụng độ ProductCode do 2 người tạo cùng lúc.
  let lastError;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const productCode = await generateProductCode();
    try {
      const result = await pool
        .request()
        .input('productCode', sql.NVarChar(30), productCode)
        .input('barcode', sql.NVarChar(100), barcode)
        .input('productName', sql.NVarChar(150), p.productName)
        .input('categoryId', sql.Int, p.categoryId || null)
        .input('brand', sql.NVarChar(100), p.brand || null)
        .input('model', sql.NVarChar(100), p.model || null)
        .input('importPrice', sql.Decimal(18, 2), p.importPrice || 0)
        .input('salePrice', sql.Decimal(18, 2), p.salePrice || 0)
        .input('quantity', sql.Int, p.quantity || 0)
        .input('minStock', sql.Int, p.minStock || 0)
        .input('defaultWarrantyMonths', sql.Int, defaultWarrantyMonths)
        .input('unit', sql.NVarChar(20), p.unit || 'Cái')
        .input('description', sql.NVarChar(1000), p.description || null)
        .input('imageUrl', sql.NVarChar(500), p.imageUrl || null)
        .input('location', sql.NVarChar(100), p.location || null)
        .query(`
          INSERT INTO Products
            (ProductCode, Barcode, ProductName, CategoryID, Brand, Model, ImportPrice, SalePrice,
             Quantity, MinStock, DefaultWarrantyMonths, Unit, Description, ImageURL, Location)
          OUTPUT INSERTED.ProductID
          VALUES
            (@productCode, @barcode, @productName, @categoryId, @brand, @model, @importPrice, @salePrice,
             @quantity, @minStock, @defaultWarrantyMonths, @unit, @description, @imageUrl, @location)
        `);
      return result.recordset[0].ProductID;
    } catch (err) {
      const isDuplicate = err?.number === 2627 || err?.number === 2601;
      if (!isDuplicate) throw err;
      if (String(err.message || '').includes('UX_Products_Barcode')) {
        throw new ApiError(409, `Mã vạch "${barcode}" đã tồn tại trên sản phẩm khác`);
      }
      lastError = err;
    }
  }
  throw lastError;
}

async function updateProduct(productId, p) {
  await ensureProductBarcodeColumns();
  const barcode = normalizeBarcodeInput(p.barcode);
  const defaultWarrantyMonths = parseWarrantyMonths(p.defaultWarrantyMonths, p.hasWarranty);
  await assertBarcodeUnique(barcode, productId);

  const pool = await getPool();
  try {
    await pool
      .request()
      .input('productId', sql.Int, productId)
      .input('barcode', sql.NVarChar(100), barcode)
      .input('productName', sql.NVarChar(150), p.productName)
      .input('categoryId', sql.Int, p.categoryId || null)
      .input('brand', sql.NVarChar(100), p.brand || null)
      .input('model', sql.NVarChar(100), p.model || null)
      .input('importPrice', sql.Decimal(18, 2), p.importPrice || 0)
      .input('salePrice', sql.Decimal(18, 2), p.salePrice || 0)
      .input('minStock', sql.Int, p.minStock || 0)
      .input('defaultWarrantyMonths', sql.Int, defaultWarrantyMonths)
      .input('unit', sql.NVarChar(20), p.unit || 'Cái')
      .input('description', sql.NVarChar(1000), p.description || null)
      .input('imageUrl', sql.NVarChar(500), p.imageUrl || null)
      .input('location', sql.NVarChar(100), p.location || null)
      .input('status', sql.NVarChar(20), p.status || 'ACTIVE')
      .query(`
        UPDATE Products
        SET Barcode = @barcode, ProductName = @productName, CategoryID = @categoryId, Brand = @brand, Model = @model,
            ImportPrice = @importPrice, SalePrice = @salePrice, MinStock = @minStock,
            DefaultWarrantyMonths = @defaultWarrantyMonths, Unit = @unit,
            Description = @description, ImageURL = @imageUrl, Location = @location, Status = @status,
            UpdatedAt = SYSDATETIME()
        WHERE ProductID = @productId
      `);
  } catch (err) {
    if ((err?.number === 2627 || err?.number === 2601) && String(err.message || '').includes('UX_Products_Barcode')) {
      throw new ApiError(409, `Mã vạch "${barcode}" đã tồn tại trên sản phẩm khác`);
    }
    throw err;
  }
  // Lưu ý: Quantity KHÔNG được cập nhật trực tiếp qua endpoint này —
  // mọi thay đổi tồn kho phải đi qua module Inventory (nhập/xuất/điều chỉnh) để đảm bảo có lịch sử.
}

async function softDeleteProduct(productId) {
  const pool = await getPool();
  await pool
    .request()
    .input('productId', sql.Int, productId)
    .query("UPDATE Products SET Status = 'DISCONTINUED', UpdatedAt = SYSDATETIME() WHERE ProductID = @productId");
}

module.exports = {
  createBarcodeColumnsEnsurer,
  ensureProductBarcodeColumns,
  listProducts,
  findById,
  findByCode,
  findByBarcode,
  findByScanCode,
  findPublicByCode,
  listLowStock,
  generateProductCode,
  createProduct,
  updateProduct,
  softDeleteProduct,
};
