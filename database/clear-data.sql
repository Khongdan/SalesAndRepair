/* =====================================================================
   clear-data.sql — XÓA SẠCH TOÀN BỘ DỮ LIỆU NGHIỆP VỤ TRONG SalesRepairDB
   NHƯNG GIỮ NGUYÊN CẤU TRÚC BẢNG VÀ KHUNG HỆ THỐNG TỐI THIỂU.

   ⚠️ CẢNH BÁO: Script này XÓA VĨNH VIỄN toàn bộ:
     - Sản phẩm, danh mục sản phẩm, bảng giá công sửa chữa
     - Khách hàng, thiết bị / xe
     - Đơn bán hàng, chi tiết đơn bán, thanh toán
     - Phiếu sửa chữa, báo giá, linh kiện sửa chữa
     - Giao dịch kho, ảnh hóa đơn nhập hàng
     - Bảo hành thủ công, nhật ký hoạt động
     - Thông tin cửa hàng đã nhập (đặt lại về mặc định trống)
     - Các tài khoản phụ (chỉ giữ lại tài khoản hệ thống UserID = 1)

   CÁCH CHẠY TRÊN DOCKER:
     docker exec -i sales-repair-sqlserver /opt/mssql-tools18/bin/sqlcmd \
       -S localhost -U sa -P "$MSSQL_SA_PASSWORD" -C -I -d SalesRepairDB \
       < database/clear-data.sql
   ===================================================================== */

USE SalesRepairDB;
GO

SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRANSACTION;

-- 1. Xóa bảng con (chi tiết / giao dịch / nhật ký) trước để không vướng khóa ngoại
IF OBJECT_ID('PriceQuoteDetails', 'U')     IS NOT NULL DELETE FROM PriceQuoteDetails;
IF OBJECT_ID('PriceQuotes', 'U')           IS NOT NULL DELETE FROM PriceQuotes;
IF OBJECT_ID('RepairOrderDetails', 'U')    IS NOT NULL DELETE FROM RepairOrderDetails;
IF OBJECT_ID('RepairComponents', 'U')      IS NOT NULL DELETE FROM RepairComponents;
IF OBJECT_ID('SalesOrderDetails', 'U')     IS NOT NULL DELETE FROM SalesOrderDetails;
IF OBJECT_ID('Payments', 'U')              IS NOT NULL DELETE FROM Payments;
IF OBJECT_ID('InventoryTransactions', 'U') IS NOT NULL DELETE FROM InventoryTransactions;
IF OBJECT_ID('IncomingInvoicePhotos', 'U') IS NOT NULL DELETE FROM IncomingInvoicePhotos;
IF OBJECT_ID('ManualWarranties', 'U')      IS NOT NULL DELETE FROM ManualWarranties;
IF OBJECT_ID('ActivityLogs', 'U')          IS NOT NULL DELETE FROM ActivityLogs;

-- 2. Xóa bảng cha nghiệp vụ
IF OBJECT_ID('RepairOrders', 'U')          IS NOT NULL DELETE FROM RepairOrders;
IF OBJECT_ID('Devices', 'U')               IS NOT NULL DELETE FROM Devices;
IF OBJECT_ID('SalesOrders', 'U')           IS NOT NULL DELETE FROM SalesOrders;
IF OBJECT_ID('Products', 'U')              IS NOT NULL DELETE FROM Products;
IF OBJECT_ID('RepairServices', 'U')        IS NOT NULL DELETE FROM RepairServices;
IF OBJECT_ID('Categories', 'U')            IS NOT NULL DELETE FROM Categories;
IF OBJECT_ID('Customers', 'U')             IS NOT NULL DELETE FROM Customers;

-- 3. Đặt lại thông tin cửa hàng về dòng mặc định trống (trước khi xóa user phụ do FK UpdatedBy)
IF OBJECT_ID('StoreSettings', 'U') IS NOT NULL
BEGIN
    IF EXISTS (SELECT 1 FROM StoreSettings WHERE StoreSettingsID = 1)
    BEGIN
        UPDATE StoreSettings
        SET StoreName = N'Cửa hàng của tôi',
            Address   = NULL,
            Phone     = NULL,
            Email     = NULL,
            TaxCode   = NULL,
            LogoURL   = NULL,
            UpdatedAt = SYSDATETIME(),
            UpdatedBy = NULL
        WHERE StoreSettingsID = 1;
    END
    ELSE
    BEGIN
        INSERT INTO StoreSettings (StoreSettingsID, StoreName)
        VALUES (1, N'Cửa hàng của tôi');
    END

    IF COL_LENGTH('StoreSettings', 'PaymentQrBankBin') IS NOT NULL
        EXEC(N'UPDATE StoreSettings SET PaymentQrBankBin = NULL, PaymentQrAccountNumber = NULL, PaymentQrAccountName = NULL WHERE StoreSettingsID = 1;');

    IF COL_LENGTH('StoreSettings', 'PaymentQrImageURL') IS NOT NULL
        EXEC(N'UPDATE StoreSettings SET PaymentQrImageURL = NULL WHERE StoreSettingsID = 1;');
END

-- 4. Bảo đảm khung Roles & UserID = 1 tồn tại, xóa các user demo/phụ khác
IF OBJECT_ID('Roles', 'U') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM Roles)
BEGIN
    INSERT INTO Roles (RoleName, Description) VALUES
    (N'ADMIN', N'Toàn quyền hệ thống'),
    (N'MANAGER', N'Quản lý bán hàng, kho, sửa chữa, báo cáo'),
    (N'CASHIER', N'Bán hàng, khách hàng, xem đơn hàng'),
    (N'TECHNICIAN', N'Xử lý phiếu sửa chữa được giao'),
    (N'WAREHOUSE', N'Nhập kho, xuất kho, kiểm kê');
END

IF OBJECT_ID('Users', 'U') IS NOT NULL
BEGIN
    DELETE FROM Users WHERE UserID <> 1;

    IF EXISTS (SELECT 1 FROM Users WHERE UserID = 1)
    BEGIN
        UPDATE Users
        SET FullName = N'Quản lý cửa hàng',
            Email    = NULL,
            Phone    = NULL,
            Status   = 'ACTIVE'
        WHERE UserID = 1;
    END
    ELSE
    BEGIN
        DECLARE @AdminRoleId INT = (SELECT TOP 1 RoleID FROM Roles WHERE RoleName = N'ADMIN');
        SET IDENTITY_INSERT Users ON;
        INSERT INTO Users (UserID, Username, PasswordHash, FullName, Email, Phone, RoleID, Status)
        VALUES (
            1,
            'admin',
            '$2a$10$PLACEHOLDERHASH.ADMIN000000000000000000000000000000',
            N'Quản lý cửa hàng',
            NULL,
            NULL,
            ISNULL(@AdminRoleId, 1),
            'ACTIVE'
        );
        SET IDENTITY_INSERT Users OFF;
    END
END

COMMIT TRANSACTION;
GO

-- 5. Đặt lại bộ đếm IDENTITY về 0 (chỉ trên bảng đã từng có dữ liệu để bản ghi tiếp theo luôn là 1)
DECLARE @tables TABLE (TableName SYSNAME);
INSERT INTO @tables (TableName) VALUES
('PriceQuoteDetails'),
('PriceQuotes'),
('RepairOrderDetails'),
('RepairComponents'),
('SalesOrderDetails'),
('Payments'),
('InventoryTransactions'),
('IncomingInvoicePhotos'),
('ManualWarranties'),
('ActivityLogs'),
('RepairOrders'),
('Devices'),
('SalesOrders'),
('Products'),
('RepairServices'),
('Categories'),
('Customers');

DECLARE @tbl SYSNAME;
DECLARE cur CURSOR LOCAL FAST_FORWARD FOR SELECT TableName FROM @tables;
OPEN cur;
FETCH NEXT FROM cur INTO @tbl;
WHILE @@FETCH_STATUS = 0
BEGIN
    IF OBJECT_ID(@tbl, 'U') IS NOT NULL
       AND EXISTS (
           SELECT 1
           FROM sys.identity_columns
           WHERE object_id = OBJECT_ID(@tbl) AND last_value IS NOT NULL
       )
    BEGIN
        DBCC CHECKIDENT (@tbl, RESEED, 0) WITH NO_INFOMSGS;
    END
    FETCH NEXT FROM cur INTO @tbl;
END
CLOSE cur;
DEALLOCATE cur;
GO

PRINT N'✅ Đã xóa sạch toàn bộ dữ liệu nghiệp vụ và đặt lại bộ đếm ID về 1.';
GO
