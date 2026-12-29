/**
 * Tiện ích chuẩn hóa mã quét (mã vạch 1D hoặc URL mã QR cửa hàng) và
 * thông số bảo hành mặc định cho sản phẩm.
 */

const QR_PRODUCT_PATH_RE = /\/scan\/(?:products|components)\/([^/?#]+)/i;

/**
 * Chuẩn hóa chuỗi vừa quét từ máy quét USB/Bluetooth hoặc camera:
 * - Bỏ ký tự điều khiển (CR/LF/TAB) và khoảng trắng thừa.
 * - Nếu là URL mã QR công khai của cửa hàng (.../scan/products/SP007 hoặc
 *   .../scan/components/SP007), tự động trích xuất mã SP007.
 */
function normalizeScanCode(raw) {
  if (raw === null || raw === undefined) return '';
  const cleaned = String(raw).replace(/[\r\n\t]+/g, '').trim();
  if (!cleaned) return '';

  const match = cleaned.match(QR_PRODUCT_PATH_RE);
  if (match && match[1]) {
    try {
      return decodeURIComponent(match[1]).trim();
    } catch {
      return match[1].trim();
    }
  }
  return cleaned;
}

/**
 * Chuẩn hóa mã vạch trước khi lưu vào DB: chuỗi rỗng -> null để không xung đột
 * với filtered unique index UX_Products_Barcode.
 */
function normalizeBarcodeInput(raw) {
  const code = normalizeScanCode(raw);
  return code || null;
}

/**
 * Phân tích cờ "Có bảo hành" từ file Excel/JSON hoặc form.
 * Trả về true, false, hoặc null nếu không khai báo.
 */
function parseHasWarrantyFlag(raw) {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'boolean') return raw;
  const s = String(raw).trim().toLowerCase();
  if (!s) return null;
  if (['true', '1', 'yes', 'y', 'co', 'có', 'x', '✓'].includes(s)) return true;
  if (['false', '0', 'no', 'n', 'khong', 'không', 'k', '-'].includes(s)) return false;
  return null;
}

/**
 * Chuẩn hóa số tháng bảo hành mặc định (>= 0, nguyên).
 * Nếu hasWarranty được truyền rõ ràng là false -> luôn trả 0.
 */
function parseWarrantyMonths(rawMonths, hasWarranty = null) {
  if (hasWarranty === false) return 0;
  const n = Number(rawMonths);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.floor(n);
}

module.exports = {
  normalizeScanCode,
  normalizeBarcodeInput,
  parseHasWarrantyFlag,
  parseWarrantyMonths,
};
