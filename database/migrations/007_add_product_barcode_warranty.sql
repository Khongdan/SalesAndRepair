/* =====================================================================
   Migration 007 — Thêm mã vạch sản phẩm (Barcode) & bảo hành mặc định
                   (DefaultWarrantyMonths) cho bảng Products

   An toàn để chạy nhiều lần (idempotent) trên database đã có sẵn dữ liệu.
   ===================================================================== */

USE SalesRepairDB;
GO

SET QUOTED_IDENTIFIER ON;
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.columns
    WHERE object_id = OBJECT_ID('Products') AND name = 'Barcode'
)
BEGIN
    ALTER TABLE Products ADD Barcode NVARCHAR(100) NULL;
    PRINT N'✅ Đã thêm cột Barcode vào Products.';
END
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.columns
    WHERE object_id = OBJECT_ID('Products') AND name = 'DefaultWarrantyMonths'
)
BEGIN
    ALTER TABLE Products ADD DefaultWarrantyMonths INT NOT NULL
        CONSTRAINT DF_Products_DefaultWarrantyMonths DEFAULT 0
        CONSTRAINT CK_Products_DefaultWarrantyMonths CHECK (DefaultWarrantyMonths >= 0);
    PRINT N'✅ Đã thêm cột DefaultWarrantyMonths vào Products.';
END
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE object_id = OBJECT_ID('Products') AND name = 'UX_Products_Barcode'
)
BEGIN
    CREATE UNIQUE INDEX UX_Products_Barcode
        ON Products(Barcode)
        WHERE Barcode IS NOT NULL;
    PRINT N'✅ Đã tạo unique index UX_Products_Barcode.';
END
GO
