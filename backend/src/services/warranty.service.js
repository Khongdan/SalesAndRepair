/**
 * Service Bảo hành.
 * Gộp 3 nguồn bảo hành trong hệ thống:
 *  - SalesOrderDetails.WarrantyMonths/WarrantyExpiry — bảo hành từ đơn bán hàng.
 *  - RepairOrders.WarrantyMonths/WarrantyExpiry — bảo hành từ phiếu sửa chữa.
 *  - ManualWarranties — bảo hành nhập trực tiếp hoặc nhập hàng loạt từ Excel/JSON.
 */
const { sql, getPool } = require('../config/db');
const ApiError = require('../utils/apiError');

let tableEnsured = false;

async function ensureManualWarrantyTable() {
  if (tableEnsured) return;
  const pool = await getPool();
  await pool.request().query(`
    IF OBJECT_ID('ManualWarranties', 'U') IS NULL
    BEGIN
      CREATE TABLE ManualWarranties (
        ManualWarrantyID  INT           IDENTITY(1,1) PRIMARY KEY,
        WarrantyCode      NVARCHAR(30)  NOT NULL UNIQUE,
        WarrantyType      NVARCHAR(20)  NOT NULL DEFAULT 'REPAIR',
        CustomerName      NVARCHAR(150) NOT NULL,
        CustomerPhone     NVARCHAR(30)  NULL,
        ItemName          NVARCHAR(255) NOT NULL,
        SerialOrPlate     NVARCHAR(100) NULL,
        StartDate         DATETIME2     NOT NULL DEFAULT SYSDATETIME(),
        WarrantyMonths    INT           NOT NULL DEFAULT 1,
        WarrantyExpiry    DATETIME2     NOT NULL,
        Note              NVARCHAR(500) NULL,
        CreatedBy         INT           NULL,
        CreatedAt         DATETIME2     NOT NULL DEFAULT SYSDATETIME()
      );
      CREATE INDEX IX_ManualWarranties_Phone ON ManualWarranties(CustomerPhone);
      CREATE INDEX IX_ManualWarranties_Expiry ON ManualWarranties(WarrantyExpiry);
    END
  `);
  tableEnsured = true;
}

function daysLeft(expiry) {
  if (!expiry) return null;
  const diffMs = new Date(expiry).getTime() - Date.now();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

function withStatus(row) {
  const dl = daysLeft(row.warrantyExpiry);
  let status = 'NONE';
  if (row.warrantyExpiry) {
    if (dl < 0) status = 'EXPIRED';
    else if (dl <= 7) status = 'EXPIRING_SOON';
    else status = 'ACTIVE';
  }
  return { ...row, daysLeft: dl, status };
}

function computeExpiry(startDate, warrantyMonths, explicitExpiry) {
  if (explicitExpiry) {
    const d = new Date(explicitExpiry);
    if (!Number.isNaN(d.getTime())) return d;
  }
  const base = startDate ? new Date(startDate) : new Date();
  const safeBase = Number.isNaN(base.getTime()) ? new Date() : base;
  const exp = new Date(safeBase.getTime());
  exp.setMonth(exp.getMonth() + Math.max(0, Number(warrantyMonths) || 0));
  return exp;
}

async function generateManualWarrantyCode() {
  await ensureManualWarrantyTable();
  const pool = await getPool();
  const result = await pool.request().query(`
    SELECT TOP 1 WarrantyCode FROM ManualWarranties
    WHERE WarrantyCode LIKE 'BH[0-9][0-9][0-9]%'
    ORDER BY LEN(WarrantyCode) DESC, WarrantyCode DESC
  `);
  const last = result.recordset[0]?.WarrantyCode;
  const nextNum = (last ? parseInt(last.replace(/^BH/, ''), 10) || 0 : 0) + 1;
  return `BH${String(nextNum).padStart(3, '0')}`;
}

async function createManualWarranty({
  warrantyCode,
  type = 'REPAIR',
  customerName,
  customerPhone,
  itemName,
  serialOrPlate,
  startDate,
  warrantyMonths,
  warrantyExpiry,
  note,
  createdBy,
}) {
  await ensureManualWarrantyTable();
  if (!customerName || !String(customerName).trim()) {
    throw new ApiError(400, 'Thiếu tên khách hàng');
  }
  if (!itemName || !String(itemName).trim()) {
    throw new ApiError(400, 'Thiếu tên sản phẩm / xe được bảo hành');
  }

  const normalizedType = String(type || 'REPAIR').toUpperCase().includes('SALE') || String(type || '').toLowerCase().includes('bán')
    ? 'SALE'
    : 'REPAIR';
  const months = Math.max(0, Number(warrantyMonths) || 0);
  const start = startDate && !Number.isNaN(new Date(startDate).getTime()) ? new Date(startDate) : new Date();
  const expiry = computeExpiry(start, months > 0 ? months : 1, warrantyExpiry);
  const effectiveMonths = months > 0
    ? months
    : Math.max(1, Math.round((expiry.getTime() - start.getTime()) / (1000 * 60 * 60 * 24 * 30)));

  const pool = await getPool();
  let lastError;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = (warrantyCode && attempt === 0) ? String(warrantyCode).trim() : await generateManualWarrantyCode();
    try {
      const result = await pool
        .request()
        .input('code', sql.NVarChar(30), code)
        .input('type', sql.NVarChar(20), normalizedType)
        .input('customerName', sql.NVarChar(150), String(customerName).trim())
        .input('customerPhone', sql.NVarChar(30), customerPhone ? String(customerPhone).trim() : null)
        .input('itemName', sql.NVarChar(255), String(itemName).trim())
        .input('serialOrPlate', sql.NVarChar(100), serialOrPlate ? String(serialOrPlate).trim() : null)
        .input('startDate', sql.DateTime2, start)
        .input('warrantyMonths', sql.Int, effectiveMonths)
        .input('warrantyExpiry', sql.DateTime2, expiry)
        .input('note', sql.NVarChar(500), note ? String(note).trim() : null)
        .input('createdBy', sql.Int, createdBy || null)
        .query(`
          INSERT INTO ManualWarranties
            (WarrantyCode, WarrantyType, CustomerName, CustomerPhone, ItemName, SerialOrPlate,
             StartDate, WarrantyMonths, WarrantyExpiry, Note, CreatedBy)
          OUTPUT INSERTED.ManualWarrantyID, INSERTED.WarrantyCode
          VALUES
            (@code, @type, @customerName, @customerPhone, @itemName, @serialOrPlate,
             @startDate, @warrantyMonths, @warrantyExpiry, @note, @createdBy)
        `);
      return result.recordset[0];
    } catch (err) {
      const isDup = err?.number === 2627 || err?.number === 2601;
      if (!isDup) throw err;
      lastError = err;
    }
  }
  throw lastError;
}

/**
 * Cập nhật bảo hành trực tiếp cho 1 mã phiếu sửa chữa (RO...) hoặc đơn bán hàng (SO...)
 * nếu tồn tại. Trả về true nếu đã cập nhật, false nếu không tìm thấy mã đơn/phiếu.
 */
async function updateWarrantyByOrderCode({ orderCode, warrantyMonths, warrantyExpiry }) {
  if (!orderCode) return false;
  const code = String(orderCode).trim();
  const pool = await getPool();
  const months = Math.max(1, Number(warrantyMonths) || 1);
  const expiry = computeExpiry(new Date(), months, warrantyExpiry);

  const repairRes = await pool
    .request()
    .input('code', sql.NVarChar(30), code)
    .input('months', sql.Int, months)
    .input('expiry', sql.DateTime2, expiry)
    .query(`
      UPDATE RepairOrders
      SET WarrantyMonths = @months, WarrantyExpiry = @expiry
      WHERE RepairOrderCode = @code
    `);
  if (repairRes.rowsAffected[0] > 0) return true;

  const saleRes = await pool
    .request()
    .input('code', sql.NVarChar(30), code)
    .input('months', sql.Int, months)
    .input('expiry', sql.DateTime2, expiry)
    .query(`
      UPDATE sod
      SET sod.WarrantyMonths = @months, sod.WarrantyExpiry = @expiry
      FROM SalesOrderDetails sod
      JOIN SalesOrders so ON so.SalesOrderID = sod.SalesOrderID
      WHERE so.SalesOrderCode = @code
    `);
  return saleRes.rowsAffected[0] > 0;
}

async function deleteManualWarranty(id) {
  await ensureManualWarrantyTable();
  const pool = await getPool();
  const res = await pool
    .request()
    .input('id', sql.Int, Number(id))
    .query('DELETE FROM ManualWarranties WHERE ManualWarrantyID = @id');
  if (res.rowsAffected[0] === 0) {
    throw new ApiError(404, 'Không tìm thấy bản ghi bảo hành để xóa');
  }
}

async function listRecent(limit = 50) {
  await ensureManualWarrantyTable();
  const pool = await getPool();

  const salesResult = await pool.request().input('limit', sql.Int, limit).query(`
    SELECT TOP (@limit) 'SALE' AS type, so.SalesOrderID AS orderId, so.SalesOrderCode AS orderCode,
           so.OrderDate AS [date], c.FullName AS customerName, c.Phone AS customerPhone,
           p.ProductName AS itemName, NULL AS serialOrPlate,
           sod.WarrantyMonths AS warrantyMonths, sod.WarrantyExpiry AS warrantyExpiry,
           0 AS isManual
    FROM SalesOrderDetails sod
    JOIN SalesOrders so ON so.SalesOrderID = sod.SalesOrderID
    LEFT JOIN Customers c ON c.CustomerID = so.CustomerID
    JOIN Products p ON p.ProductID = sod.ProductID
    WHERE sod.WarrantyMonths > 0
    ORDER BY so.OrderDate DESC
  `);

  const repairResult = await pool.request().input('limit', sql.Int, limit).query(`
    SELECT TOP (@limit) 'REPAIR' AS type, ro.RepairOrderID AS orderId, ro.RepairOrderCode AS orderCode,
           ISNULL(ro.CompletedDate, ro.ReceivedDate) AS [date], c.FullName AS customerName, c.Phone AS customerPhone,
           LTRIM(RTRIM(d.DeviceType + N' ' + ISNULL(d.Brand, '') + N' ' + ISNULL(d.Model, ''))) AS itemName,
           d.IMEI AS serialOrPlate,
           ro.WarrantyMonths AS warrantyMonths, ro.WarrantyExpiry AS warrantyExpiry,
           0 AS isManual
    FROM RepairOrders ro
    JOIN Customers c ON c.CustomerID = ro.CustomerID
    JOIN Devices d ON d.DeviceID = ro.DeviceID
    WHERE ro.WarrantyMonths > 0
    ORDER BY ISNULL(ro.CompletedDate, ro.ReceivedDate) DESC
  `);

  const manualResult = await pool.request().input('limit', sql.Int, limit).query(`
    SELECT TOP (@limit) WarrantyType AS type, ManualWarrantyID AS orderId, WarrantyCode AS orderCode,
           StartDate AS [date], CustomerName AS customerName, CustomerPhone AS customerPhone,
           ItemName AS itemName, SerialOrPlate AS serialOrPlate,
           WarrantyMonths AS warrantyMonths, WarrantyExpiry AS warrantyExpiry,
           Note AS note, 1 AS isManual
    FROM ManualWarranties
    ORDER BY ManualWarrantyID DESC
  `);

  const rows = [...manualResult.recordset, ...salesResult.recordset, ...repairResult.recordset].map(withStatus);
  rows.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
  return rows.slice(0, limit);
}

async function search(keyword) {
  await ensureManualWarrantyTable();
  const pool = await getPool();
  const kw = `%${keyword.trim()}%`;

  const salesResult = await pool.request().input('kw', sql.NVarChar(200), kw).query(`
    SELECT 'SALE' AS type, so.SalesOrderID AS orderId, so.SalesOrderCode AS orderCode,
           so.OrderDate AS [date], c.FullName AS customerName, c.Phone AS customerPhone,
           p.ProductName AS itemName, NULL AS serialOrPlate,
           sod.WarrantyMonths AS warrantyMonths, sod.WarrantyExpiry AS warrantyExpiry,
           0 AS isManual
    FROM SalesOrderDetails sod
    JOIN SalesOrders so ON so.SalesOrderID = sod.SalesOrderID
    LEFT JOIN Customers c ON c.CustomerID = so.CustomerID
    JOIN Products p ON p.ProductID = sod.ProductID
    WHERE sod.WarrantyMonths > 0 AND (c.Phone LIKE @kw OR c.FullName LIKE @kw OR so.SalesOrderCode LIKE @kw OR p.ProductName LIKE @kw)
  `);

  const repairResult = await pool.request().input('kw', sql.NVarChar(200), kw).query(`
    SELECT 'REPAIR' AS type, ro.RepairOrderID AS orderId, ro.RepairOrderCode AS orderCode,
           ISNULL(ro.CompletedDate, ro.ReceivedDate) AS [date], c.FullName AS customerName, c.Phone AS customerPhone,
           LTRIM(RTRIM(d.DeviceType + N' ' + ISNULL(d.Brand, '') + N' ' + ISNULL(d.Model, ''))) AS itemName,
           d.IMEI AS serialOrPlate,
           ro.WarrantyMonths AS warrantyMonths, ro.WarrantyExpiry AS warrantyExpiry,
           0 AS isManual
    FROM RepairOrders ro
    JOIN Customers c ON c.CustomerID = ro.CustomerID
    JOIN Devices d ON d.DeviceID = ro.DeviceID
    WHERE ro.WarrantyMonths > 0 AND (c.Phone LIKE @kw OR c.FullName LIKE @kw OR d.IMEI LIKE @kw OR ro.RepairOrderCode LIKE @kw)
  `);

  const manualResult = await pool.request().input('kw', sql.NVarChar(200), kw).query(`
    SELECT WarrantyType AS type, ManualWarrantyID AS orderId, WarrantyCode AS orderCode,
           StartDate AS [date], CustomerName AS customerName, CustomerPhone AS customerPhone,
           ItemName AS itemName, SerialOrPlate AS serialOrPlate,
           WarrantyMonths AS warrantyMonths, WarrantyExpiry AS warrantyExpiry,
           Note AS note, 1 AS isManual
    FROM ManualWarranties
    WHERE CustomerPhone LIKE @kw OR CustomerName LIKE @kw OR SerialOrPlate LIKE @kw OR WarrantyCode LIKE @kw OR ItemName LIKE @kw
  `);

  const rows = [...manualResult.recordset, ...salesResult.recordset, ...repairResult.recordset].map(withStatus);
  rows.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
  return rows;
}

async function getExpiring({ days = 30 } = {}) {
  await ensureManualWarrantyTable();
  const pool = await getPool();

  const salesResult = await pool.request().input('days', sql.Int, days).query(`
    SELECT 'SALE' AS type, so.SalesOrderCode AS orderCode, c.FullName AS customerName, c.Phone AS customerPhone,
           p.ProductName AS itemName, sod.WarrantyExpiry AS warrantyExpiry
    FROM SalesOrderDetails sod
    JOIN SalesOrders so ON so.SalesOrderID = sod.SalesOrderID
    LEFT JOIN Customers c ON c.CustomerID = so.CustomerID
    JOIN Products p ON p.ProductID = sod.ProductID
    WHERE sod.WarrantyMonths > 0
      AND sod.WarrantyExpiry BETWEEN SYSDATETIME() AND DATEADD(DAY, @days, SYSDATETIME())
  `);

  const repairResult = await pool.request().input('days', sql.Int, days).query(`
    SELECT 'REPAIR' AS type, ro.RepairOrderCode AS orderCode, c.FullName AS customerName, c.Phone AS customerPhone,
           LTRIM(RTRIM(d.DeviceType + N' ' + ISNULL(d.Brand, '') + N' ' + ISNULL(d.Model, ''))) AS itemName,
           ro.WarrantyExpiry AS warrantyExpiry
    FROM RepairOrders ro
    JOIN Customers c ON c.CustomerID = ro.CustomerID
    JOIN Devices d ON d.DeviceID = ro.DeviceID
    WHERE ro.WarrantyMonths > 0
      AND ro.WarrantyExpiry BETWEEN SYSDATETIME() AND DATEADD(DAY, @days, SYSDATETIME())
  `);

  const manualResult = await pool.request().input('days', sql.Int, days).query(`
    SELECT WarrantyType AS type, WarrantyCode AS orderCode, CustomerName AS customerName, CustomerPhone AS customerPhone,
           ItemName AS itemName, WarrantyExpiry AS warrantyExpiry
    FROM ManualWarranties
    WHERE WarrantyMonths > 0
      AND WarrantyExpiry BETWEEN SYSDATETIME() AND DATEADD(DAY, @days, SYSDATETIME())
  `);

  const rows = [...manualResult.recordset, ...salesResult.recordset, ...repairResult.recordset].map(withStatus);
  rows.sort((a, b) => new Date(a.warrantyExpiry) - new Date(b.warrantyExpiry));
  return rows;
}

module.exports = {
  ensureManualWarrantyTable,
  createManualWarranty,
  updateWarrantyByOrderCode,
  deleteManualWarranty,
  listRecent,
  search,
  getExpiring,
};
