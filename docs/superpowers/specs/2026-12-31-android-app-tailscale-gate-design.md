# Thiết kế Ứng dụng Android (WebView Shell + Cổng kết nối Tailscale VPN) & PWA nhẹ cho iPhone

- **Ngày:** 2026-12-31
- **Dự án:** Sales & Repair Management System (`e:\KhongDan\Workspace\SalesAndRepair`)
- **Trạng thái:** Bản nháp chờ người dùng duyệt

---

## 1. Mục tiêu & Lý do (Intent & Why)

Hệ thống Sales & Repair hiện vận hành theo chế độ gia đình (không màn hình đăng nhập ở `backend/src/middleware/auth.middleware.js`), chạy sau reverse proxy HTTPS Caddy + DuckDNS chỉ lắng nghe trên IP nội bộ Tailscale (`https://shop-khongdan.duckdns.org` → `100.100.206.10`). Giao diện web (`frontend`) đã được tối ưu sâu cho màn hình di động (thanh 5 tab dưới đáy, trang `More`, safe-area, bộ quét mã vạch `zxing-wasm`).

Người dùng muốn:
- **Trên iPhone:** Tiếp tục dùng trình duyệt web (tránh rào cản build/ký chứng chỉ iOS ngoài App Store), nhưng có thể ghim ra màn hình chính đẹp và mở toàn màn hình gọn gàng hơn.
- **Trên Android:** Có một ứng dụng cài đặt riêng (file APK) trỏ thẳng vào máy chủ web hiện tại. Khi mở app mà **quên bật Tailscale VPN**, thay vì gặp trang lỗi trình duyệt khó hiểu hoặc chờ timeout kéo dài, app hiển thị màn hình thông báo rõ ràng theo đúng phong cách **Workshop Studio**, hỗ trợ **mở thẳng Tailscale trong 1 chạm** và **tự động kết nối lại vào cửa hàng** ngay khi quay về app.

---

## 2. Phạm vi: Goals, Non-Goals & Anti-Goals

### Goals (Mục tiêu phải đạt)
1. Ứng dụng Android native nhẹ (`mobile/android/`), đóng gói thành file `.apk` cài trực tiếp lên điện thoại Android của gia đình.
2. Màn hình **Cổng kết nối (Connection Gate)** native phát hiện nhanh và phân biệt rõ các trạng thái: đang kiểm tra, chưa bật Tailscale VPN, không có mạng Wi-Fi/4G, máy chủ đang khởi động database (HTTP 503), và không liên lạc được máy chủ dù VPN đã bật.
3. Nút hành động 1 chạm mở thẳng ứng dụng Tailscale (`com.tailscale.ipn`); nếu chưa cài Tailscale thì mở trang cài đặt trên Play Store hoặc cài đặt VPN của hệ thống.
4. Tự động kiểm tra lại kết nối và mở cửa hàng ngay khi người dùng quay lại app (`onResume`) sau khi bật Tailscale.
5. Hỗ trợ trọn vẹn mọi chức năng đang có của web bên trong WebView:
   - Quét mã vạch / QR bằng camera sau (`getUserMedia` + `zxing-wasm` + âm báo + rung phản hồi).
   - Chụp ảnh / chọn ảnh từ thư viện để tải lên (`ImageUploadField`, ảnh hóa đơn nhập kho, sản phẩm).
   - In hóa đơn A6, phiếu sửa chữa, tem mã vạch (`window.print()` → Android `PrintManager`).
   - Xuất và lưu file báo cáo CSV / Excel `.xlsx` (tải `blob:` về thư mục `Downloads/SalesAndRepair`).
   - Điều hướng nút Back Android mượt mà trong SPA và mở link ngoài (`tel:`, `mailto:`, website ngoài) bằng ứng dụng hệ thống tương ứng.
6. Cho phép chỉnh sửa địa chỉ máy chủ mặc định (`https://shop-khongdan.duckdns.org`) ngay trong app (ẩn gọn ở cuối màn hình Cổng kết nối và khi nhấn giữ/mở cài đặt kết nối) mà không phải build lại APK nếu sau này đổi domain/IP.
7. Đồng bộ thẩm mỹ với **Workshop Studio Design System** (`frontend/src/styles/global.css`), hỗ trợ cả **Dark (`Workshop Obsidian`)** và **Light (`Crisp Porcelain`)**, có bộ icon app & splash screen đồng bộ.
8. Nâng cấp nhẹ **PWA** cho `frontend` (`manifest.webmanifest`, icon PNG, thẻ meta Apple) để trải nghiệm web trên **iPhone** đẹp như app khi thêm ra màn hình chính.
9. Thiết lập sẵn **kênh tải APK trực tiếp trên GitHub** (`.github/workflows/build-android-apk.yml` tự động build, chạy unit test và phát hành file `SalesAndRepair-android.apk` lên GitHub Releases tại `https://github.com/Khongdan/SalesAndRepair/releases/latest/download/SalesAndRepair-android.apk`, kèm liên kết tải rõ ràng trong `README.md` và trang `More.jsx` khi mở bằng trình duyệt web ngoài app).

### Non-Goals (Không nằm trong phạm vi đợt này)
- Không viết lại các màn hình nghiệp vụ (POS, Sửa chữa, Bảo hành, Kho, Báo cáo) bằng UI native Android.
- Không hỗ trợ hoạt động ngoại tuyến (offline queue / đồng bộ SQLite cục bộ).
- Không phát hành lên Google Play Store hoặc App Store; không build app iOS native.
- Không thay đổi kiến trúc xác thực gia đình (không thêm đăng nhập/JWT) và không mở port server ra Internet công cộng.
- Không làm kết nối máy in nhiệt Bluetooth ESC/POS riêng (dùng Android Print Service / Wi-Fi / lưu PDF qua `PrintManager`).

### Anti-Goals (Những điều bị xem là thất bại dù app vẫn chạy)
- Hiển thị trang lỗi mặc định của Chrome/Android WebView (`net::ERR_ADDRESS_UNREACHABLE`, `ERR_NAME_NOT_RESOLVED`) thay vì màn hình Cổng kết nối.
- Làm mất dữ liệu giỏ hàng hoặc biểu mẫu khách đang nhập dở khi Tailscale tạm rớt giữa chừng (phải hiện banner nổi nhẹ thay vì phá hủy WebView ngay lập tức).
- Chờ timeout 10–30 giây mới báo quên bật Tailscale khi thiết bị rõ ràng đang không bật VPN.
- Chặn nhầm người dùng khi máy chủ thật sự truy cập được qua `/api/health` (ví dụ đang mở bằng split-DNS/HTTPS nội bộ hoặc test mạng LAN trên bản `debug` mà không bật VPN).
- Ghi SDK, Gradle cache hoặc dữ liệu build xuống ổ `C:`.

---

## 3. Các phương án đã cân nhắc (Approaches)

| Phương án | Mô tả ngắn | Ưu điểm | Đánh đổi | Trạng thái |
|---|---|---|---|---|
| **1. Android WebView Shell bằng Kotlin** | App Android native mỏng gồm Splash + màn hình Cổng kết nối Tailscale + WebView có bridge cho camera, file, in ấn, tải blob; nạp trực tiếp web từ server. | Nhẹ (~3–5 MB); kiểm tra `TRANSPORT_VPN` tức thì; mở app Tailscale & tự reconnect bằng `onResume`; sửa web trên server là cả iPhone và Android tự cập nhật, không cần cài lại APK. | Luôn cần kết nối server (phù hợp sẵn với yêu cầu gốc); chỉ cho Android. | **Đã chọn** *(người dùng chọn)* |
| **2. Bọc `frontend` bằng Capacitor** | Đóng gói React build vào trong APK, gọi API tới server; viết plugin native nhỏ để check VPN và mở Tailscale. | Mở shell cục bộ nhanh; thuận tiện nếu tương lai cần nhiều plugin phần cứng (vd: Bluetooth POS). | Mỗi lần cập nhật giao diện web phải build & cài lại APK cho các máy Android (dễ lệch bản với web iPhone); phải cấu hình thêm CORS/origin cho Capacitor. | Không chọn |
| **3. Viết app Android độc lập (Flutter / Compose / RN)** | Xây lại toàn bộ màn hình POS, sửa chữa, bảo hành, in A6, quét mã vạch bằng native gọi REST API. | 100% native cho mọi màn hình. | Chi phí xây và bảo trì gấp nhiều lần (duy trì 2 giao diện song song) trong khi bản web hiện tại đã làm UI mobile rất hoàn chỉnh. | Không chọn |

---

## 4. Ràng buộc kỹ thuật & Môi trường (Constraints)

1. **Tương thích Android:** `minSdk = 26` (Android 8.0), `targetSdk = 35` (Android 15), `compileSdk = 35`. Viết bằng **Kotlin**, sử dụng AndroidX + Material Components (XML/View hoặc Compose — để người xây chọn, xem mục 10, nhưng bắt buộc đảm bảo APK nhẹ và khớp chính xác token màu/font/khoảng cách).
2. **Android 11+ Package Visibility:** Bắt buộc khai báo khối `<queries>` trong `AndroidManifest.xml` cho package `com.tailscale.ipn` để `packageManager.getLaunchIntentForPackage("com.tailscale.ipn")` hoạt động trên Android 11–15+.
3. **Quyền Android tối thiểu cần thiết:**
   - `INTERNET`, `ACCESS_NETWORK_STATE` (kiểm tra mạng & `TRANSPORT_VPN`).
   - `CAMERA` (chỉ xin runtime khi người dùng bấm quét mã vạch hoặc chụp ảnh trong web).
   - `VIBRATE` (phục vụ `navigator.vibrate()` trong `frontend/src/utils/scanFeedback.js`).
   - Không yêu cầu quyền `READ_EXTERNAL_STORAGE` / `WRITE_EXTERNAL_STORAGE` cũ trên Android 10+; dùng Photo Picker / `GetContent` và `MediaStore.Downloads`.
4. **Cơ chế HTTPS & Bảo mật WebView:**
   - **Bản `release`:** Bắt buộc `https://` (`src/main/res/xml/network_security_config.xml` đặt `<base-config cleartextTrafficPermitted="false">`). Màn hình đổi địa chỉ máy chủ trên bản `release` từ chối `http://` kèm thông báo giải thích rằng kết nối HTTPS bắt buộc để bảo mật và bật camera quét mã (`getUserMedia`). *(Quyết định đề xuất của người thiết kế.)*
   - **Bản `debug`:** Bật `cleartextTrafficPermitted="true"` riêng tại `src/debug/res/xml/network_security_config.xml` để thử nghiệm nhanh với IP mạng LAN (`http://192.168.x.x:5173`) mà không hạ chuẩn bảo mật của bản `release`.
   - Các JavaScript bridge (`AndroidHost`) **chỉ được phép chạy** khi URL hiện tại khớp đúng origin của máy chủ đã cấu hình (không lộ bridge cho trang ngoài).
   - Không bỏ qua lỗi chứng chỉ SSL (`onReceivedSslError` phải gọi `handler.cancel()`, tuyệt đối không `proceed()`).
5. **Quy tắc lưu trữ (Không ghi lên ổ `C:`):**
   - Toàn bộ mã nguồn app nằm tại `mobile/android/` trong workspace `e:\KhongDan\Workspace\SalesAndRepair`.
   - Công cụ build tải thêm phục vụ dự án (Android `cmdline-tools` / `android-sdk`, `android-home`) đặt trong `e:\KhongDan\Workspace\SalesAndRepair\tools\` và đưa vào `.gitignore`.
   - Sử dụng JDK 17 sẵn có (`E:\Solfwares\Tools\jdk-17`) và `GRADLE_USER_HOME` tại `E:\Solfwares\Tools\gradle-home` (đã tồn tại trên ổ `E:`). Mọi lệnh build đi qua script wrapper thiết lập sẵn `JAVA_HOME`, `ANDROID_HOME`, `ANDROID_USER_HOME`, `GRADLE_USER_HOME` để không rơi cache nào vào `C:\Users\...`.

---

## 5. Trải nghiệm người dùng & Máy trạng thái Cổng kết nối

### 5.1. Nội dung thông báo chuẩn — Giọng văn A *(Người dùng đã chọn)*

| Trạng thái (`GateState`) | Huy hiệu (Eyebrow Badge) | Tiêu đề (Headline) | Mô tả ngắn (Subtext) | Nút chính (Primary CTA) | Nút phụ (Secondary CTA) |
|---|---|---|---|---|---|
| `CHECKING` | `ĐANG KIỂM TRA KẾT NỐI` *(Teal)* | **Đang kết nối tới cửa hàng...** | Đang kiểm tra mạng riêng Tailscale và trạng thái máy chủ. | *(Ẩn / tiến trình)* | *(Ẩn)* |
| `TAILSCALE_OFF` | `TAILSCALE ĐANG TẮT` *(Amber)* | **Cần bật Tailscale VPN** | Bật mạng riêng Tailscale để kết nối an toàn tới máy chủ cửa hàng. | **Mở Tailscale** *(nếu chưa cài app: **Cài Tailscale**)* | **Thử kết nối lại** |
| `NO_INTERNET` | `KHÔNG CÓ MẠNG` *(Rose)* | **Không có kết nối mạng** | Kiểm tra lại Wi-Fi hoặc dữ liệu di động rồi bật Tailscale để tiếp tục. | **Mở cài đặt mạng** | **Thử kết nối lại** |
| `SERVER_STARTING` | `MÁY CHỦ ĐANG KHỞI ĐỘNG` *(Amber)* | **Máy chủ đang khởi động** | Kết nối Tailscale đã sẵn sàng, đang chờ cơ sở dữ liệu cửa hàng hoạt động lại. | **Thử kết nối lại** | **Mở Tailscale** |
| `SERVER_UNREACHABLE` | `KHÔNG THẤY MÁY CHỦ` *(Rose)* | **Chưa thấy máy chủ cửa hàng** | Tailscale đã bật, nhưng máy chủ có thể đang tắt hoặc đang khởi động lại. | **Thử kết nối lại** | **Mở Tailscale** |

### 5.2. Thuật toán phát hiện kết nối (Pre-flight Probe)

Endpoint kiểm tra của backend hiện có sẵn: `GET <serverUrl>/api/health` (`backend/src/routes/health.routes.js`):
- Trả về **HTTP 200** với JSON `{ "success": true, "data": { "status": "ok", "database": "connected", ... } }` khi cả Express và SQL Server đều ổn.
- Trả về **HTTP 503** khi Express đang chạy nhưng SQL Server chưa kết nối được.

Quy trình kiểm tra khi mở app hoặc bấm **Thử kết nối lại** (timeout ngắn, không treo giao diện):
1. **Kiểm tra mạng hệ thống (`ConnectivityManager`):**
   - Không có mạng active có `NET_CAPABILITY_INTERNET` → chuyển ngay sang `NO_INTERNET` (< 50ms).
   - Xác định loại kết nối hiện tại (`Wi-Fi` / `4G-5G` / `Khác`) và cờ `hasVpn = caps.hasTransport(TRANSPORT_VPN)` để hiển thị dòng chẩn đoán.
2. **Đường tắt phát hiện nhanh khi quên bật Tailscale (`!hasVpn`):**
   - Phân giải DNS cho host cấu hình (ví dụ `shop-khongdan.duckdns.org`, timeout 1.5s).
   - Nếu `!hasVpn` **và** IP phân giải thuộc dải CGNAT của Tailscale (`100.64.0.0/10`, ví dụ `100.100.206.10`) → không cần đợi TCP timeout, chuyển ngay sang `TAILSCALE_OFF` (phản hồi < 200ms).
   - Ngược lại (ví dụ host là IP LAN `192.168.x.x` hoặc `hasVpn == true`) → chuyển sang bước 3.
3. **Gọi thăm dò `GET <serverUrl>/api/health` (connect timeout 3.5s, read timeout 3.5s):**
   - HTTP 200 (và JSON có `success == true`) → chuyển sang chế độ **WebView** và nạp `pendingTargetUrl` (nếu app được mở từ liên kết sâu như `/remote-scanner/:sessionId` hoặc `/scan/...` cùng origin máy chủ) hoặc mặc định `<serverUrl>/`.
   - HTTP 503 → chuyển sang `SERVER_STARTING`.
   - Lỗi mạng / timeout / không phân giải được DNS:
     - Nếu `!hasVpn` → `TAILSCALE_OFF`.
     - Nếu `hasVpn` → `SERVER_UNREACHABLE`.

### 5.3. Luồng quay lại tự động & Mất kết nối giữa phiên

1. **Từ màn hình Cổng kết nối:**
   - Người dùng bấm **Mở Tailscale** → gọi Intent mở `com.tailscale.ipn` (fallback: mở Play Store `market://details?id=com.tailscale.ipn` hoặc `Settings.ACTION_VPN_SETTINGS` nếu máy không có Play Store).
   - Khi người dùng bật công tắc Tailscale rồi chuyển về app (`onResume`) → app tự động chạy lại Pre-flight Probe ngay lập tức (có debounce 500ms để mạng VPN kịp ổn định; nếu vừa bật VPN mà probe đầu lỗi sau 400ms thì tự retry 1 lần nữa sau 1.2s rồi mới chốt trạng thái lỗi). Thành công là mở thẳng giao diện cửa hàng.
2. **Khi đang dùng WebView (giữa phiên làm việc):**
   - **Lỗi nạp trang chính (`onReceivedError` với `request.isForMainFrame == true`):** Chặn trang lỗi mặc định của WebView, chuyển sạch về màn hình **Cổng kết nối** (chạy Pre-flight Probe để báo đúng `TAILSCALE_OFF` / `NO_INTERNET` / `SERVER_UNREACHABLE`).
   - **Quay lại app sau khi ẩn đi (`onResume` sau ≥ 5 giây khi WebView đã tải xong trang):** Chạy 1 kiểm tra `/api/health` ngầm ở nền:
     - Nếu vẫn ổn → không làm phiền người dùng.
     - Nếu mất VPN / mất kết nối → **không xóa WebView** (tránh mất giỏ hàng/phiếu sửa đang gõ dở); hiển thị **Floating Status Banner** gọn ở mép trên dưới status bar: *"Mất kết nối Tailscale VPN"* + nút nhỏ **"Mở Tailscale"** + nút **"Thử lại"**. Khi VPN có lại hoặc kiểm tra lại thành công, banner tự ẩn đi.

### 5.4. Đổi địa chỉ máy chủ (Server URL Settings)

- Ở đáy màn hình Cổng kết nối có liên kết gọn **"Đổi địa chỉ máy chủ"** (cũng có thể mở từ banner mất kết nối nếu bấm giữ nút Thử lại, đề phòng trường hợp server đổi domain mới).
- Mở bottom sheet / dialog nhỏ:
  - Ô nhập URL (font monospace), giá trị mặc định: `https://shop-khongdan.duckdns.org`.
  - Chuẩn hóa tự động (bỏ dấu `/` thừa ở cuối, tự thêm `https://` nếu chưa có scheme, báo lỗi inline nếu URL sai định dạng).
  - 2 nút: **Lưu & Kiểm tra lại** và **Khôi phục mặc định**.
- Lưu bền vững bằng `SharedPreferences` cục bộ.

---

## 6. Hệ thống Thiết kế & Banner (Workshop Studio Design System)

Toàn bộ giao diện native Android (Splash, Cổng kết nối, Floating Banner, Bottom Sheet đổi URL, Icon ứng dụng) tuân thủ hệ token 3 lớp của [frontend/src/styles/global.css](file:///e:/KhongDan/Workspace/SalesAndRepair/frontend/src/styles/global.css):

### 6.1. Bảng màu 3 lớp (Primitive → Semantic → Component)

| Vai trò Token | Dark — Workshop Obsidian | Light — Crisp Porcelain | Ghi chú tương phản |
|---|---|---|---|
| `color.bg` | `#080C12` | `#F1F5F9` | Nền màn hình chính |
| `color.surface` | `#111824` | `#FFFFFF` | Thẻ Hero Banner & thẻ chẩn đoán |
| `color.surface2` | `#172131` | `#F8FAFC` | Nền nút phụ / ô nhập URL |
| `color.border` | `rgba(148,163,184,0.16)` | `#E2E8F0` | Viền thẻ rõ ở cả 2 mode |
| `color.text` | `#F1F5F9` | `#0F172A` | Tương phản > 12:1 |
| `color.textSecondary` | `#CBD5E1` | `#334155` | Tương phản > 7:1 |
| `color.muted` | `#8FA2BA` | `#475569` | Tương phản ≥ 4.8:1 |
| `color.primary` / `onPrimary` | `#14B8A6` / `#031A18` | `#0D9488` / `#FFFFFF` | CTA chính (Precision Teal) |
| `color.warning` / `soft` | `#F59E0B` / `rgba(245,158,11,0.14)` | `#B45309` / `rgba(217,119,6,0.11)` | Trạng thái chờ Tailscale / Đang khởi động |
| `color.danger` / `soft` | `#F87171` / `rgba(248,113,113,0.14)` | `#B91C1C` / `rgba(185,28,28,0.09)` | Mất mạng / Không thấy server |
| `banner.gridLine` | `rgba(255,255,255,0.035)` | `rgba(15,23,42,0.04)` | Lưới kỹ thuật 24dp |

### 6.2. Typography, Icon & Bố cục Hero Banner

- **Typography:** Gói sẵn font **Plus Jakarta Sans** (Regular 400, SemiBold 600, Bold 700 — hỗ trợ dấu tiếng Việt sắc nét) và **JetBrains Mono** (Medium 500 — hiển thị URL server và thông số chẩn đoán) vào `res/font/`. Hỗ trợ phóng to chữ hệ thống (Dynamic Type / `sp`) mà không cắt chữ (bọc nội dung trong `NestedScrollView` / `ScrollView`).
- **Biểu tượng vector (SVG / VectorDrawable):** Đồng bộ nét `1.8dp`, đầu tròn (`strokeLineCap="round"`), tuyệt đối không dùng emoji làm icon hệ thống:
  - Logo thương hiệu: Biểu tượng cờ-lê (`WrenchBrandIcon` từ `frontend/src/components/ui/Icons.jsx`).
  - Trạng thái `TAILSCALE_OFF`: Khiên VPN gạch chéo / khóa mạng riêng (`ShieldOff` / `Lock`).
  - Trạng thái `NO_INTERNET`: Biểu tượng Wi-Fi gạch chéo.
  - Trạng thái `SERVER_STARTING` / `SERVER_UNREACHABLE`: Biểu tượng máy chủ + cảnh báo.
- **Hero Status Banner (nửa trên màn hình Cổng kết nối):**
  - Bo góc `20dp`, viền hairline, nền lưới kỹ thuật mảnh (`24dp` grid) + vầng sáng radial mềm ở góc trên đổi màu theo trạng thái (Amber khi chờ Tailscale, Teal khi đang kết nối, Rose khi lỗi).
  - Bố cục bên trong: Vòng tròn biểu tượng `64dp` (có hiệu ứng xung nhẹ tôn trọng `ANIMATOR_DURATION_SCALE` / reduced motion) → Eyebrow pill có chấm trạng thái → Headline `22sp Bold` → Subtext `14sp Regular`.
- **Thẻ chẩn đoán gọn (Diagnostic Card):** 2 dòng ngắn hiển thị:
  - Máy chủ (`shop-khongdan.duckdns.org`, font `JetBrains Mono`).
  - Trạng thái tức thời (`Mạng: Wi-Fi · VPN: Tắt` hoặc `Mạng: 4G · VPN: Đã bật`).
- **Vùng thao tác 1 tay (Action Stack ở dưới):**
  - Nút chính (Primary CTA): Chiều cao tối thiểu `52dp` (vượt chuẩn Android `48dp`), bo góc `14dp`, gradient Precision Teal.
  - Nút phụ (Secondary CTA): Chiều cao `48dp`, bo góc `14dp`, cách nút chính `12dp`.
  - Liên kết *"Đổi địa chỉ máy chủ"*: Vùng chạm tối thiểu `48dp` chiều cao, đặt gọn ở đáy.
- **Edge-to-Edge & Accessibility:**
  - Tôn trọng đầy đủ `WindowInsetsCompat` (status bar, tai thỏ/camera đục lỗ, thanh cử chỉ đáy).
  - Tất cả nút và thẻ trạng thái có `contentDescription` / live region (`ACCESSIBILITY_LIVE_REGION_POLITE`) cho TalkBack; icon trang trí đặt `importantForAccessibility="no"`.
- **Adaptive Launcher Icon & Splash Screen:**
  - Nền icon `#080C12` với ánh chuyển tinh tế sang `#0D1F22`, biểu tượng cờ-lê Workshop Teal `#14B8A6` kèm điểm nhấn hổ phách nhỏ `#F59E0B` nằm trong vùng an toàn (safe zone 66%) để hiển thị chuẩn trên mọi kiểu bo icon Android (tròn, squircle, vuông bo).
  - Dùng AndroidX SplashScreen API (`Theme.SplashScreen`) đồng bộ nền Obsidian/Porcelain để không bị chớp màn hình trắng khi mở app.

---

## 7. Năng lực WebView & Cầu nối Native (AndroidHost Bridges)

Khi WebView nạp `<serverUrl>/`:

1. **Cấu hình WebView cốt lõi:**
   - Bật `javaScriptEnabled = true`, `domStorageEnabled = true` (giữ `localStorage` cho `srm-theme`, `srm-barcode-preferred-camera`), `databaseEnabled = true`, `mediaPlaybackRequiresUserGesture = false` (camera & âm thanh bíp quét mã chạy mượt).
   - Cho phép `CookieManager` & HTTP cache chuẩn để tải tài nguyên nhanh.
   - Chế độ kéo-để-tải-lại (`SwipeRefreshLayout`): **tắt mặc định hoặc chỉ kích hoạt ở trang lỗi**, tránh xung đột cử chỉ vuốt lên/xuống trên bảng, modal và camera scanner của POS. *(Quyết định đề xuất của người thiết kế — xem mục 10.)*
2. **Camera & Quét mã vạch (`BarcodeScannerModal`, `CameraCaptureModal`, `RemoteScanner`):**
   - Trong `WebChromeClient.onPermissionRequest`: kiểm tra origin khớp server đã cấu hình → nếu yêu cầu `RESOURCE_VIDEO_CAPTURE`, xin quyền `Manifest.permission.CAMERA` (nếu chưa có) rồi gọi `request.grant(request.resources)`. Nếu người dùng từ chối, gọi `request.deny()`.
3. **Chọn tệp & Chụp ảnh upload (`ImageUploadField`, `BulkImportModal`, `InvoicePhotoPanel`):**
   - Triển khai `WebChromeClient.onShowFileChooser`:
     - Hỗ trợ chọn ảnh từ thư viện, chọn file `.xlsx`/`.csv` theo `acceptTypes`.
     - Khi `<input capture="environment">` được kích hoạt (`fileChooserParams.isCaptureEnabled`), mở trực tiếp Camera qua `FileProvider` nội bộ để trả URI ảnh về WebView; có fallback hủy sạch `onReceiveValue(null)` để WebView không bị treo input lần sau.
4. **In ấn (`PrintContext.jsx` và in tem mã QR/mã vạch trong `QRCodeModal.jsx` — xử lý hoàn toàn phía Android, không cần sửa `frontend/src/`):**
   - Android WebView mặc định bỏ qua `window.print()`, đồng thời `QRCodeModal.jsx` in tem bằng `window.open('', '_blank')` + `printWindow.document.write(html)` + `window.print()` trong cửa sổ tạm.
   - Khi trang từ origin tin cậy tải xong (`onPageFinished`), app tiêm đoạn JS nhỏ:
     - Gán `window.print = () => window.AndroidHost.printPage(document.title || 'HoaDon')` → Kotlin gọi `PrintManager.print(jobName, webView.createPrintDocumentAdapter(jobName), ...)` cho hóa đơn A6 & phiếu sửa chữa (`PrintContext.jsx`).
     - Bắt trường hợp `window.open('', '_blank', ...)` từ origin tin cậy (chỉ khi URL rỗng hoặc `about:blank`): trả về đối tượng cửa sổ tạm gom nội dung `document.write(...)` và khi `document.close()` / `print()` được gọi thì đẩy HTML sang `AndroidHost.printHtml(html, title)`. Phía Kotlin nạp HTML đó vào một `WebView` ẩn tạm thời (tắt JS bridge, khóa truy cập file/mạng ngoài) rồi đưa vào `PrintManager` để in tem QR/mã vạch ngay, không phụ thuộc việc deploy lại frontend. *(Quyết định đề xuất của người thiết kế.)*
5. **Tải báo cáo CSV, Excel & ảnh QR/mã vạch (`report.service.js`, `warranty.service.js`, `import.service.js`, `QRCodeModal.jsx`):**
   - Các service xuất CSV/XLSX gọi `URL.revokeObjectURL(url)` **ngay sau `link.click()`**, còn `QRCodeModal.jsx` tải ảnh bằng `data:image/png;base64,...` — cả hai đều không đi được qua `DownloadManager` chuẩn của Android.
   - App tiêm helper (chỉ trên origin tin cậy) bọc `URL.createObjectURL` (lưu tạm tham chiếu `Blob` trong `Map` trước khi bị `revokeObjectURL` thu hồi, tự giải phóng sau khi đọc) và chặn `HTMLAnchorElement.prototype.click` cho các thẻ `<a download>` có `href` bắt đầu bằng `blob:` hoặc `data:`. Helper chuyển dữ liệu sang Base64 rồi gọi `AndroidHost.saveDownloadedFile(filename, mimeType, base64Data)` (giới hạn an toàn ≤ 25 MB).
   - Phía Kotlin ghi file vào `Downloads/SalesAndRepair/` bằng `MediaStore.Downloads` (Android 10+) hoặc thư mục `Downloads` tương ứng, sau đó hiện thông báo / Snackbar kèm nút **Mở file**.
6. **Nút Back Android, Liên kết sâu (Deep Link) & Liên kết ngoài:**
   - Khi bấm Back: nếu `webView.canGoBack()` thì quay lại trang trước trong SPA; khi ở trang gốc của cửa hàng, bấm Back lần 1 hiện toast *"Nhấn lại lần nữa để thoát"*, bấm lần 2 trong 2 giây mới thoát app (tránh chạm nhầm thoát giữa lúc bán hàng).
   - `shouldOverrideUrlLoading`: URL cùng origin server nạp ngay trong WebView; `tel:`, `mailto:` và URL ngoài domain mở bằng `Intent.ACTION_VIEW` của hệ thống.
   - **Deep Link (tùy chọn mở liên kết cửa hàng trong app):** Khai báo `ACTION_VIEW` `intent-filter` cho `https://shop-khongdan.duckdns.org` (`launchMode="singleTask"`, xử lý cả `onCreate` và `onNewIntent`) để nếu người dùng mở liên kết `/remote-scanner/:sessionId` hoặc `/scan/...` bằng app, URL đích (`pendingTargetUrl`) đi qua Cổng kết nối Tailscale rồi nạp đúng đường dẫn đó thay vì đẩy về trang chủ `/`. *(Lưu ý: vì domain chỉ nội bộ Tailscale nên Android 12+ không tự xác minh `assetlinks.json` qua máy chủ Google; mặc định quét QR bằng camera hệ thống vẫn mở Chrome trừ khi người dùng bật "Mở liên kết được hỗ trợ" trong Cài đặt ứng dụng Android — quyết định đề xuất của người thiết kế.)*
7. **Đồng bộ thanh trạng thái (Status/Nav Bar) với `srm-theme`:**
   - Quan sát sự thay đổi theme của web (`meta[name="theme-color"]` / `data-theme` trong `ThemeContext.jsx`) qua `AndroidHost.onThemeChanged(theme)` để cập nhật màu chữ/icon thanh trạng thái sáng/tối khớp hoàn toàn với giao diện người dùng đang chọn trong mục **Thêm** (`More.jsx`).

---

## 8. Nâng cấp PWA nhẹ cho iPhone Web

Để người dùng iPhone mở `https://shop-khongdan.duckdns.org` trên Safari rồi chọn **Chia sẻ → Thêm vào Màn hình chính** có cảm giác gọn như app mà **không phát sinh lỗi cache dữ liệu**:
- Thêm thư mục `frontend/public/` chứa:
  - `manifest.webmanifest` (`name: "Sales & Repair"`, `short_name: "Cửa hàng"`, `display: "standalone"`, `start_url: "/"`, `background_color: "#080C12"`, `theme_color: "#080C12"`).
  - Bộ icon PNG tạo đồng bộ từ cùng thiết kế Workshop Studio với app Android (`apple-touch-icon.png` 180×180, `icon-192.png`, `icon-512.png`, `icon-512-maskable.png`).
- Bổ sung vào `frontend/index.html`: `<link rel="manifest">`, `<link rel="apple-touch-icon">`, `<meta name="apple-mobile-web-app-capable" content="yes">`, `<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">`, `<meta name="apple-mobile-web-app-title" content="Sales & Repair">`.
- **Chủ đích không thêm Service Worker offline cache** để tránh tình trạng cache cũ làm kẹt API hoặc bản cập nhật mới của web.

---

## 9. Cấu trúc dự án & Quy trình Build APK

```text
e:\KhongDan\Workspace\SalesAndRepair\
├── frontend/
│   ├── index.html                      # + thẻ meta PWA / Apple standalone
│   └── public/
│       ├── manifest.webmanifest
│       └── icons/                      # 180, 192, 512, 512-maskable PNG
├── mobile/
│   └── android/                        # Dự án Android Kotlin + Gradle
│       ├── app/
│       │   ├── build.gradle.kts
│       │   └── src/main/
│       │       ├── AndroidManifest.xml # <queries> Tailscale, CAMERA, VIBRATE, FileProvider
│       │       ├── java/vn/khongdan/salesrepair/...
│       │       └── res/                # tokens colors (day/night), fonts, vector icons, layouts
│       ├── build.gradle.kts
│       ├── settings.gradle.kts
│       └── gradle/wrapper/
├── scripts/
│   └── build-android.ps1               # Script build APK (chỉ dùng ổ E: & <project>\tools\)
└── tools/                              # (gitignored) android-sdk, android-home
```

- **Ký APK cài đặt gia đình:**
  - `debug` APK dùng để cài thử nhanh.
  - `release` APK ký bằng keystore cục bộ lưu ngoài git (ví dụ `tools/signing/release.keystore` + biến môi trường / `local.properties` không commit), đảm bảo về sau nếu cần cài đè bản mới thì không mất `SharedPreferences` hay dữ liệu WebView.
- **Phát hành APK tự động trên GitHub Releases (`.github/workflows/build-android-apk.yml`):**
  - Chạy khi push thay đổi trong `mobile/android/**`, khi tạo tag `android-v*`, hoặc khi bấm **Run workflow** thủ công trên GitHub Actions.
  - Tự động chạy `./gradlew testDebugUnitTest`, sau đó build APK cài đặt được (`SalesAndRepair-android.apk`): nếu repo đã cấu hình GitHub Secrets (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`) thì ký bằng keystore release cố định; nếu chưa cấu hình secret thì tự ký bản cài đặt được ngay để release đầu tiên hoạt động liền, kèm hướng dẫn ngắn trong release notes.
  - Đăng lên GitHub Releases (tag `android-latest` hoặc tag phiên bản `android-v*`) với đường dẫn tải cố định `https://github.com/Khongdan/SalesAndRepair/releases/latest/download/SalesAndRepair-android.apk` kèm `SHA256SUMS.txt`.

---

## 10. Phân định quyết định & Kiểm thử chấp nhận

### Người dùng đã quyết định
- Kiến trúc: **Phương án 1** (Android WebView Shell nhẹ bằng Kotlin; iPhone tiếp tục dùng web).
- Giọng văn thông báo: **Phong cách A** (*"Cần bật Tailscale VPN"* / *"Chưa thấy máy chủ cửa hàng"* / *"Không có kết nối mạng"*).
- Bảo mật truy cập: Bắt buộc bật Tailscale VPN, giữ nguyên chế độ gia đình không đăng nhập.

### Các đề xuất mặc định đã điền vào thiết kế *(người dùng có thể chỉnh nếu muốn)*
1. **Tên hiển thị app trên điện thoại:** `Sales & Repair` (Application ID: `vn.khongdan.salesrepair`).
2. **Tắt kéo-để-tải-lại (`SwipeRefreshLayout`) trong WebView** để tránh trượt nhầm khi cuộn danh sách POS/sửa chữa hoặc thao tác camera quét mã; khi cần tải lại đã có nút trên banner lỗi hoặc điều hướng trong web.
3. **Bổ sung PWA manifest + icon cho web iPhone** (không dùng Service Worker cache) để iPhone ghim ra màn hình chính đẹp đồng bộ.
4. **Hỗ trợ đổi URL máy chủ ngay trong app** (mặc định `https://shop-khongdan.duckdns.org`) lưu cục bộ bằng `SharedPreferences`.
5. **Tách thêm trạng thái `SERVER_STARTING` (HTTP 503)** dựa trên route `/api/health` có sẵn của backend, và dùng **Floating Banner không phá WebView** khi mất Tailscale giữa phiên làm việc.
6. **Không động vào ổ `C:`:** Đặt Android SDK vào `tools/android-sdk` trong workspace và dùng `E:\Solfwares\Tools\jdk-17` + `E:\Solfwares\Tools\gradle-home`.
7. **In tem QR/mã vạch & tải file xử lý hoàn toàn ở phía Android:** Không cần sửa `frontend/src/` (APK chạy trọn vẹn ngay cả trước khi build/deploy lại Docker frontend) bằng cách chặn popup in rỗng của `QRCodeModal.jsx` sang `AndroidHost.printHtml(...)` và giữ tham chiếu `Blob` trước `URL.revokeObjectURL` (cùng `data:` URI) cho `AndroidHost.saveDownloadedFile(...)`.
8. **Chính sách HTTP cleartext theo build variant:** Bản `release` bắt buộc HTTPS (`cleartextTrafficPermitted="false"`); bản `debug` bật `cleartextTrafficPermitted="true"` riêng cho việc test trên mạng LAN `http://192.168.x.x`.
9. **Hỗ trợ deep-link có kiểm tra Tailscale:** Khai báo `ACTION_VIEW` (`singleTask` + `pendingTargetUrl`) cho `https://shop-khongdan.duckdns.org` để nếu người dùng chọn mở link `/remote-scanner/:sessionId` hoặc `/scan/...` bằng app thì vẫn đi qua Cổng kết nối Tailscale và vào đúng trang; còn nếu không bật "Mở liên kết được hỗ trợ" trên Android 12+ thì quét QR ngoài vẫn mở bằng Chrome như cũ.

### Để lại cho bước lập kế hoạch & cài đặt (Left to the Builder)
- Chọn View/XML hay Jetpack Compose cho màn hình Cổng kết nối (miễn giữ kích thước APK nhỏ, đáp ứng đúng token màu/font/48dp touch target/safe-area và có unit test cho state machine + URL validator).
- Chi tiết cấu trúc lớp Kotlin nội bộ (`ConnectionGateStateMachine`, `HealthProbe`, `AndroidHostBridge`, `BlobDownloadHandler`), cấu hình ProGuard/R8 cho bản release, và bộ unit test (JVM JUnit tests cho logic kiểm tra VPN/CGNAT/HTTP 503/URL normalization + kiểm tra build ra APK hoàn chỉnh).

### Tiêu chí kiểm chứng khi hoàn thành
- Unit test vượt qua 100% cho state machine (đủ 5 trạng thái, đường tắt CGNAT `100.64.0.0/10`, HTTP 503, chuẩn hóa URL).
- Build thành công file APK (`assembleDebug` và hướng dẫn/kịch bản ký `assembleRelease`) với **0 tệp cache ghi mới vào ổ `C:`**.
- Kiểm thử thực tế trên Android: tắt Tailscale → mở app thấy ngay màn hình *"Cần bật Tailscale VPN"* → bấm **Mở Tailscale** → bật VPN → quay lại app → tự vào cửa hàng; thử quét mã vạch camera sau, tải ảnh lên, in hóa đơn A6 (hiện Android PrintManager), xuất Excel `.xlsx` (lưu về Downloads).
- Kiểm thử `npm run build --prefix frontend` thành công và các file PWA (`manifest.webmanifest`, icons) được đóng gói đúng trong `frontend/dist`.
