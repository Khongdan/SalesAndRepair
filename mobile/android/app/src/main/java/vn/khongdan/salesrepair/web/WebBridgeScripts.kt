package vn.khongdan.salesrepair.web

/**
 * Đoạn JavaScript nhẹ tiêm vào WebView CHỈ KHI trang khớp đúng origin máy chủ tin cậy:
 * 1. Bắt `window.print()` -> AndroidHost.printPage(title) (hóa đơn A6, phiếu sửa chữa).
 * 2. Bắt `window.open('', '_blank')` + `document.write(...)` -> AndroidHost.printHtml(html, title)
 *    (in tem mã QR / mã vạch 1D trong QRCodeModal.jsx mà không cần sửa frontend/src/).
 * 3. Bọc `URL.createObjectURL` + `HTMLAnchorElement.prototype.click` để lưu mượt cả `blob:`
 *    (ngay cả khi web gọi `revokeObjectURL` ngay sau click) lẫn `data:image/png` về Downloads.
 * 4. Đồng bộ thay đổi `data-theme` (`dark` / `light`) để đổi màu thanh trạng thái Android.
 */
object WebBridgeScripts {

    val INJECT_BRIDGE_JS: String = """
        (function () {
          if (window.__SRM_ANDROID_BRIDGED__ || !window.AndroidHost) return;
          window.__SRM_ANDROID_BRIDGED__ = true;

          // 1. In trang hiện tại (PrintContext.jsx -> window.print())
          window.print = function () {
            try {
              window.AndroidHost.printPage(document.title || 'HoaDon_SalesAndRepair');
            } catch (e) {}
          };

          // 2. Bắt popup in rỗng của QRCodeModal.jsx: window.open('', '_blank', ...)
          var nativeOpen = window.open ? window.open.bind(window) : null;
          window.open = function (url, target, features) {
            var isBlankPrintPopup = !url || url === '' || url === 'about:blank';
            if (isBlankPrintPopup) {
              var chunks = [];
              var printed = false;
              var flushPrint = function () {
                if (printed) return;
                printed = true;
                var html = chunks.join('');
                if (!html) return;
                var titleMatch = html.match(/<title[^>]*>([^<]*)<\/title>/i);
                var title = titleMatch ? titleMatch[1].trim() : 'Tem_MaVach';
                try {
                  window.AndroidHost.printHtml(html, title);
                } catch (e) {}
              };
              return {
                document: {
                  write: function (s) { chunks.push(String(s || '')); },
                  writeln: function (s) { chunks.push(String(s || '') + '\n'); },
                  close: function () { flushPrint(); }
                },
                print: function () { flushPrint(); },
                focus: function () {},
                close: function () {}
              };
            }
            return nativeOpen ? nativeOpen(url, target, features) : null;
          };

          // 3. Giữ tham chiếu Blob trước khi revokeObjectURL đồng bộ và bắt <a download> blob:/data:
          var blobStore = new Map();
          var nativeCreateObjectURL = URL.createObjectURL.bind(URL);
          var nativeRevokeObjectURL = URL.revokeObjectURL.bind(URL);

          URL.createObjectURL = function (obj) {
            var url = nativeCreateObjectURL(obj);
            if (obj instanceof Blob) {
              blobStore.set(url, obj);
              setTimeout(function () { blobStore.delete(url); }, 60000);
            }
            return url;
          };

          URL.revokeObjectURL = function (url) {
            // Trì hoãn xóa khỏi blobStore 15 giây để Android kịp đọc xong Base64
            setTimeout(function () { blobStore.delete(url); }, 15000);
            return nativeRevokeObjectURL(url);
          };

          var MAX_DOWNLOAD_BYTES = 25 * 1024 * 1024;
          var MAX_DATA_URL_LENGTH = 36 * 1024 * 1024;

          function sendBlobToAndroid(blob, filename) {
            if (!blob || blob.size > MAX_DOWNLOAD_BYTES) {
              try {
                window.AndroidHost.saveDownloadedFile(filename || 'tai-xuong', '', '');
              } catch (e) {}
              return;
            }
            var reader = new FileReader();
            reader.onloadend = function () {
              try {
                var dataUrl = String(reader.result || '');
                window.AndroidHost.saveDownloadedFile(
                  filename || 'tai-xuong',
                  blob.type || 'application/octet-stream',
                  dataUrl
                );
              } catch (e) {}
            };
            reader.readAsDataURL(blob);
          }

          var nativeAnchorClick = HTMLAnchorElement.prototype.click;
          HTMLAnchorElement.prototype.click = function () {
            try {
              var href = this.getAttribute('href') || this.href || '';
              var hasDownload = this.hasAttribute('download');
              var filename = this.getAttribute('download') || '';

              if (hasDownload && href.indexOf('blob:') === 0) {
                var cachedBlob = blobStore.get(href);
                if (cachedBlob) {
                  sendBlobToAndroid(cachedBlob, filename);
                  return;
                }
                fetch(href)
                  .then(function (r) { return r.blob(); })
                  .then(function (b) { sendBlobToAndroid(b, filename); })
                  .catch(function () {});
                return;
              }

              if (hasDownload && href.indexOf('data:') === 0) {
                if (href.length > MAX_DATA_URL_LENGTH) {
                  window.AndroidHost.saveDownloadedFile(filename || 'tai-xuong', '', '');
                  return;
                }
                var mimeMatch = href.match(/^data:([^;,]+)/i);
                var mime = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
                window.AndroidHost.saveDownloadedFile(filename || 'tai-xuong', mime, href);
                return;
              }
            } catch (e) {}
            return nativeAnchorClick.apply(this, arguments);
          };

          // 4. Đồng bộ theme Dark / Light lên thanh trạng thái Android
          function notifyTheme() {
            try {
              var t = document.documentElement.getAttribute('data-theme') || 'dark';
              window.AndroidHost.onThemeChanged(t);
            } catch (e) {}
          }
          notifyTheme();
          if (typeof MutationObserver !== 'undefined') {
            var obs = new MutationObserver(notifyTheme);
            obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
          }
        })();
    """.trimIndent()
}
