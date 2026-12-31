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

---

## Ứng dụng điện thoại (Android APK & iPhone Web)

Hệ thống dùng chung máy chủ HTTPS nội bộ qua **Tailscale VPN** (`https://shop-khongdan.duckdns.org`):

### Android — Tải file APK trực tiếp trên GitHub
- **Tải trực tiếp bản APK mới nhất:** [`SalesAndRepair-android.apk`](https://github.com/Khongdan/SalesAndRepair/releases/latest/download/SalesAndRepair-android.apk)
- **Trang tất cả các bản phát hành (kèm mã kiểm tra SHA-256):** [GitHub Releases](https://github.com/Khongdan/SalesAndRepair/releases/latest)

**Cách dùng:**
1. Cài đặt **Tailscale** trên điện thoại Android và đăng nhập vào mạng Tailscale của cửa hàng.
2. Cài file `SalesAndRepair-android.apk` vừa tải về (hỗ trợ Android 8.0+).
3. Mở **Sales & Repair**:
   - Nếu quên bật Tailscale, ứng dụng tự phát hiện ngay và hiện màn hình **"Cần bật Tailscale VPN"** kèm nút **Mở Tailscale** 1 chạm.
   - Bật VPN xong quay lại app, ứng dụng tự động kết nối và vào thẳng giao diện cửa hàng.
   - Có thể đổi địa chỉ máy chủ ngay ở đáy màn hình Cổng kết nối mà không cần build lại APK.

**Tự động đóng gói APK trên GitHub Actions:**
- Workflow [`.github/workflows/build-android-apk.yml`](.github/workflows/build-android-apk.yml) tự chạy unit test, build APK và cập nhật mục **Releases** mỗi khi đẩy mã nguồn mới trong `mobile/android/**`, tạo tag `android-v*`, hoặc bấm **Run workflow** thủ công trên GitHub.
- Để các bản phát hành mới cài đè trực tiếp lên app cũ không cần gỡ cài đặt, thêm 4 GitHub Repository Secrets (chỉ làm 1 lần): `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.

**Build APK ngay trên máy Windows (không ghi dữ liệu lên ổ `C:`):**
```powershell
# Chạy unit test Kotlin
.\scripts\build-android.ps1 -Task testDebugUnitTest

# Build bản debug APK (xuất ra mobile\android\dist\SalesAndRepair-android-debug.apk)
.\scripts\build-android.ps1 -Task assembleDebug

# Build bản release APK (có thể thêm -AllowDebugSigningForRelease khi chưa gắn keystore riêng)
.\scripts\build-android.ps1 -Task assembleRelease -AllowDebugSigningForRelease
```

### iPhone (iOS) — Dùng web toàn màn hình (PWA)
1. Bật **Tailscale VPN** trên iPhone, mở Safari truy cập `https://shop-khongdan.duckdns.org`.
2. Bấm nút **Chia sẻ (Share)** → **Thêm vào Màn hình chính (Add to Home Screen)** để ghim biểu tượng **Sales & Repair** và chạy toàn màn hình không thanh địa chỉ.
