# Sales & Repair Management System

Phần mềm quản lý bán hàng (POS mã vạch, kích hoạt bảo hành tự động, quét bằng camera điện thoại) và sửa chữa cho cửa hàng phụ tùng xe máy, xe đạp.

![Luồng bán hàng mã vạch và bảo hành tự động](assets/workflow-barcode-warranty.svg)

---

## Minh họa giao diện

![Giao diện POS và điện thoại làm máy quét không dây](assets/ui-pos-remote-scanner.svg)

![Form thêm sản phẩm có bảo hành và in tem mã vạch 1D](assets/ui-product-barcode-form.svg)

---

## Lệnh chạy chương trình

### 1. Chạy trực tiếp trên máy (Node.js + SQL Server)

**Chuẩn bị Database (chạy 1 lần trên SQL Server):**
- DB mới hoàn toàn: chạy `database/schema.sql`, sau đó chạy `database/seed.sql` *(chỉ khởi tạo khung hệ thống tối thiểu, không chèn dữ liệu mẫu)*.
- DB đã có từ trước muốn nâng cấp cột mới: chạy thêm `database/migrations/007_add_product_barcode_warranty.sql` *(backend cũng tự kiểm tra và bổ sung cột khi khởi động)*.
- DB đang chạy muốn xóa sạch toàn bộ dữ liệu nghiệp vụ về trạng thái trắng: chạy `database/clear-data.sql`.

**Cấu hình môi trường:**
```bash
cp backend/.env.example backend/.env
```

**Cài đặt và chạy cả Backend + Frontend cùng lúc:**
```bash
npm run install:all
npm run dev
```

| Thành phần | Địa chỉ |
|---|---|
| Giao diện chính | http://localhost:5173 |
| Backend API | http://localhost:5000/api |
| Kiểm tra kết nối DB | http://localhost:5000/api/health |

**Các lệnh khác:**
```bash
# Chạy riêng từng phần
npm run dev:backend
npm run dev:frontend

# Build giao diện production
npm run build --prefix frontend

# Chạy unit test backend
npm test --prefix backend
```

---

### 2. Chạy bằng Docker Compose

**Chạy nội bộ (HTTP — `http://localhost:5173`):**
```bash
docker compose up -d --build
```

**Chạy kèm HTTPS Caddy (dùng để mở camera điện thoại quét mã vạch):**
```bash
docker compose --profile duckdns up -d --build
```

**Xem log & dừng hệ thống:**
```bash
docker compose logs -f app
docker compose down
```
