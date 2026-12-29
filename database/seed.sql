/* =====================================================================
   SALES & REPAIR MANAGEMENT — KHỞI TẠO HỆ THỐNG TỐI THIỂU (KHÔNG CÓ DỮ LIỆU MẪU)

   File này chỉ chèn dữ liệu hệ thống tối thiểu để ứng dụng hoạt động
   bình thường không lỗi khóa ngoại trên database hoàn toàn trắng:
     1. Bảng Roles & Permissions (danh mục vai trò hệ thống).
     2. Tài khoản hệ thống mặc định (UserID = 1, gắn với DEFAULT_USER_ID=1
        trong chế độ không cần đăng nhập).
     3. Dòng cài đặt cửa hàng trống (StoreSettingsID = 1) để trang Cài đặt
        và chức năng in hóa đơn hoạt động ngay.

   KHÔNG chèn bất kỳ dữ liệu nghiệp vụ mẫu nào (không có sản phẩm, danh mục,
   khách hàng, đơn bán, phiếu sửa chữa, dịch vụ, giao dịch kho hay nhật ký).
   ===================================================================== */

USE SalesRepairDB;
GO

/* ---------- 1. Roles & Permissions hệ thống ---------- */
IF NOT EXISTS (SELECT 1 FROM Roles)
BEGIN
    INSERT INTO Roles (RoleName, Description) VALUES
    (N'ADMIN', N'Toàn quyền hệ thống'),
    (N'MANAGER', N'Quản lý bán hàng, kho, sửa chữa, báo cáo'),
    (N'CASHIER', N'Bán hàng, khách hàng, xem đơn hàng'),
    (N'TECHNICIAN', N'Xử lý phiếu sửa chữa được giao'),
    (N'WAREHOUSE', N'Nhập kho, xuất kho, kiểm kê');
END
GO

IF NOT EXISTS (SELECT 1 FROM Permissions)
BEGIN
    INSERT INTO Permissions (PermissionCode, Description) VALUES
    ('PRODUCT_MANAGE', N'Quản lý sản phẩm'),
    ('INVENTORY_MANAGE', N'Quản lý kho'),
    ('SALES_CREATE', N'Tạo đơn bán hàng'),
    ('REPAIR_MANAGE', N'Quản lý phiếu sửa chữa'),
    ('REPORT_VIEW', N'Xem báo cáo'),
    ('USER_MANAGE', N'Quản lý người dùng');
END
GO

/* ---------- 2. Tài khoản hệ thống mặc định (UserID = 1 cho DEFAULT_USER_ID) ---------- */
IF NOT EXISTS (SELECT 1 FROM Users WHERE UserID = 1)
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
GO

/* ---------- 3. Dòng StoreSettings mặc định (trống — tự cấu hình trong trang Cài đặt) ---------- */
IF NOT EXISTS (SELECT 1 FROM StoreSettings WHERE StoreSettingsID = 1)
BEGIN
    INSERT INTO StoreSettings (StoreSettingsID, StoreName)
    VALUES (1, N'Cửa hàng của tôi');
END
GO

PRINT N'✅ Đã khởi tạo khung hệ thống tối thiểu (database trắng sạch, không có dữ liệu mẫu).';
GO
