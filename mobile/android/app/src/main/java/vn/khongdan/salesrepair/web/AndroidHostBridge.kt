package vn.khongdan.salesrepair.web

import android.content.ContentValues
import android.content.Context
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.print.PrintAttributes
import android.print.PrintManager
import android.provider.MediaStore
import android.webkit.JavascriptInterface
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.core.content.FileProvider
import vn.khongdan.salesrepair.R
import vn.khongdan.salesrepair.core.DownloadPayloadParser
import vn.khongdan.salesrepair.core.TrustedOriginGuard
import java.io.File
import java.util.concurrent.Executors

class AndroidHostBridge(
    private val context: Context,
    private val webViewProvider: () -> WebView,
    private val trustedOriginProvider: () -> String,
    private val onThemeChangedCallback: (Boolean) -> Unit,
    private val onDownloadSavedCallback: (fileName: String, contentUri: Uri?, mimeType: String) -> Unit,
    private val onDownloadFailedCallback: () -> Unit
) {
    private val mainHandler = Handler(Looper.getMainLooper())
    private val ioExecutor = Executors.newSingleThreadExecutor()

    // Giữ tham chiếu mạnh tới WebView in ẩn đang chạy để tránh bị GC trước khi PrintManager lấy nội dung
    private var activeOffscreenPrintWebView: WebView? = null

    @JavascriptInterface
    fun printPage(rawTitle: String?) {
        runIfTrustedOrigin { webView ->
            val jobName = sanitizeJobName(rawTitle)
            val printManager = context.getSystemService(Context.PRINT_SERVICE) as? PrintManager ?: return@runIfTrustedOrigin
            val adapter = webView.createPrintDocumentAdapter(jobName)
            printManager.print(jobName, adapter, PrintAttributes.Builder().build())
        }
    }

    @JavascriptInterface
    fun printHtml(rawHtml: String?, rawTitle: String?) {
        if (rawHtml.isNullOrBlank()) return
        runIfTrustedOrigin { _ ->
            val jobName = sanitizeJobName(rawTitle)
            val printManager = context.getSystemService(Context.PRINT_SERVICE) as? PrintManager ?: return@runIfTrustedOrigin

            activeOffscreenPrintWebView?.destroy()
            val hiddenWebView = WebView(context).apply {
                settings.javaScriptEnabled = false
                settings.allowFileAccess = false
                settings.allowContentAccess = false
                settings.blockNetworkLoads = true
                webViewClient = object : WebViewClient() {
                    override fun onPageFinished(view: WebView, url: String?) {
                        val adapter = view.createPrintDocumentAdapter(jobName)
                        printManager.print(jobName, adapter, PrintAttributes.Builder().build())
                    }
                }
            }
            activeOffscreenPrintWebView = hiddenWebView
            hiddenWebView.loadDataWithBaseURL(null, rawHtml, "text/html", "UTF-8", null)
        }
    }

    @JavascriptInterface
    fun saveDownloadedFile(filename: String?, mimeType: String?, base64OrDataUrl: String?) {
        runIfTrustedOrigin { _ ->
            if (base64OrDataUrl.isNullOrBlank()) {
                onDownloadFailedCallback()
                return@runIfTrustedOrigin
            }
            ioExecutor.execute {
                val parsed = DownloadPayloadParser.parse(filename, mimeType, base64OrDataUrl)
                if (parsed == null) {
                    mainHandler.post(onDownloadFailedCallback)
                    return@execute
                }
                val savedUri = persistToDownloads(parsed.safeFileName, parsed.mimeType, parsed.bytes)
                mainHandler.post {
                    if (savedUri != null) {
                        onDownloadSavedCallback(parsed.safeFileName, savedUri, parsed.mimeType)
                    } else {
                        onDownloadFailedCallback()
                    }
                }
            }
        }
    }

    @JavascriptInterface
    fun onThemeChanged(theme: String?) {
        runIfTrustedOrigin { _ ->
            val isLight = theme.equals("light", ignoreCase = true)
            onThemeChangedCallback(isLight)
        }
    }

    fun release() {
        mainHandler.post {
            activeOffscreenPrintWebView?.destroy()
            activeOffscreenPrintWebView = null
        }
    }

    private fun runIfTrustedOrigin(block: (WebView) -> Unit) {
        mainHandler.post {
            val webView = webViewProvider()
            val currentUrl = webView.url
            val trustedBase = trustedOriginProvider()
            if (TrustedOriginGuard.isSameOrigin(currentUrl, trustedBase)) {
                block(webView)
            }
        }
    }

    private fun sanitizeJobName(raw: String?): String {
        val cleaned = raw?.trim()?.replace(Regex("[\\r\\n]+"), " ")?.take(80).orEmpty()
        return cleaned.ifBlank { context.getString(R.string.print_default_job_name) }
    }

    private fun persistToDownloads(fileName: String, mimeType: String, bytes: ByteArray): Uri? {
        return try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val resolver = context.contentResolver
                val values = ContentValues().apply {
                    put(MediaStore.Downloads.DISPLAY_NAME, fileName)
                    put(MediaStore.Downloads.MIME_TYPE, mimeType)
                    put(MediaStore.Downloads.RELATIVE_PATH, "${Environment.DIRECTORY_DOWNLOADS}/SalesAndRepair")
                    put(MediaStore.Downloads.IS_PENDING, 1)
                }
                val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values) ?: return null
                try {
                    val out = resolver.openOutputStream(uri)
                    if (out == null) {
                        runCatching { resolver.delete(uri, null, null) }
                        return null
                    }
                    out.use { stream ->
                        stream.write(bytes)
                        stream.flush()
                    }
                    values.clear()
                    values.put(MediaStore.Downloads.IS_PENDING, 0)
                    resolver.update(uri, values, null, null)
                    uri
                } catch (_: Exception) {
                    runCatching { resolver.delete(uri, null, null) }
                    null
                }
            } else {
                // Android 8-9: lưu vào thư mục Downloads riêng của app (không cần quyền WRITE_EXTERNAL_STORAGE)
                val dir = File(context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "SalesAndRepair")
                if (!dir.exists()) dir.mkdirs()
                val target = uniqueFile(dir, fileName)
                target.writeBytes(bytes)
                FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", target)
            }
        } catch (_: Exception) {
            null
        }
    }

    private fun uniqueFile(dir: File, name: String): File {
        var candidate = File(dir, name)
        if (!candidate.exists()) return candidate
        val dot = name.lastIndexOf('.')
        val stem = if (dot > 0) name.substring(0, dot) else name
        val ext = if (dot > 0) name.substring(dot) else ""
        var counter = 1
        while (candidate.exists()) {
            candidate = File(dir, "${stem}_$counter$ext")
            counter++
        }
        return candidate
    }
}
