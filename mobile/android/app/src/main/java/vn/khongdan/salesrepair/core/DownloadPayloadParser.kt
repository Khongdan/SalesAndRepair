package vn.khongdan.salesrepair.core

import java.util.Base64
import java.util.Locale

data class ParsedDownload(
    val safeFileName: String,
    val mimeType: String,
    val bytes: ByteArray
)

object DownloadPayloadParser {

    const val DEFAULT_MAX_BYTES: Int = 25 * 1024 * 1024
    private const val GENERIC_MIME = "application/octet-stream"

    fun parse(
        filename: String?,
        mimeType: String?,
        base64Data: String,
        maxBytes: Int = DEFAULT_MAX_BYTES
    ): ParsedDownload? {
        val trimmed = base64Data.trim()
        if (trimmed.isEmpty()) return null

        var detectedMime = mimeType?.trim()?.takeIf { it.isNotEmpty() }
        val payload = if (trimmed.startsWith("data:", ignoreCase = true)) {
            val commaIndex = trimmed.indexOf(',')
            if (commaIndex <= 0) return null
            val header = trimmed.substring(5, commaIndex)
            if (detectedMime.isNullOrBlank()) {
                val semi = header.indexOf(';')
                detectedMime = (if (semi > 0) header.substring(0, semi) else header).trim()
            }
            trimmed.substring(commaIndex + 1).trim()
        } else {
            trimmed
        }

        if (payload.isEmpty()) return null

        // Kiểm tra giới hạn kích thước trước khi decode (cho phép dư 5% cho ký tự xuống dòng MIME)
        val maxEncodedChars = ((maxBytes.toLong() * 4L) / 3L) + (maxBytes.toLong() / 20L) + 1024L
        if (payload.length.toLong() > maxEncodedChars) {
            return null
        }

        val bytes = try {
            Base64.getMimeDecoder().decode(payload)
        } catch (_: IllegalArgumentException) {
            return null
        }

        if (bytes.isEmpty() || bytes.size > maxBytes) {
            return null
        }

        val provisionalMime = detectedMime?.takeIf { it.contains('/') } ?: GENERIC_MIME
        val safeName = sanitizeFileName(filename, provisionalMime)
        val resolvedMime = if (provisionalMime.equals(GENERIC_MIME, ignoreCase = true)) {
            inferMimeFromExtension(safeName) ?: GENERIC_MIME
        } else {
            provisionalMime
        }

        return ParsedDownload(
            safeFileName = safeName,
            mimeType = resolvedMime,
            bytes = bytes
        )
    }

    private fun inferMimeFromExtension(fileName: String): String? {
        val ext = fileName.substringAfterLast('.', "").lowercase(Locale.ROOT)
        return when (ext) {
            "xlsx" -> "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            "xlsm" -> "application/vnd.ms-excel.sheet.macroEnabled.12"
            "xls" -> "application/vnd.ms-excel"
            "csv" -> "text/csv"
            "tsv", "txt" -> "text/plain"
            "json" -> "application/json"
            "pdf" -> "application/pdf"
            "png" -> "image/png"
            "jpg", "jpeg" -> "image/jpeg"
            "webp" -> "image/webp"
            else -> null
        }
    }

    private fun sanitizeFileName(raw: String?, mimeType: String): String {
        val base = raw
            ?.replace('\\', '/')
            ?.substringAfterLast('/')
            ?.trim()
            ?.replace(Regex("[\\u0000-\\u001F<>:\"|?*]"), "_")
            ?.trimStart('.')
            .orEmpty()

        if (base.isNotEmpty()) {
            if (base.length <= 120) return base
            val dot = base.lastIndexOf('.')
            return if (dot in 1 until base.length - 1 && base.length - dot <= 12) {
                val ext = base.substring(dot)
                base.substring(0, 120 - ext.length) + ext
            } else {
                base.take(120)
            }
        }

        val ext = when (mimeType.lowercase(Locale.ROOT)) {
            "image/png" -> ".png"
            "image/jpeg", "image/jpg" -> ".jpg"
            "text/csv" -> ".csv"
            "application/pdf" -> ".pdf"
            "application/json" -> ".json"
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" -> ".xlsx"
            else -> ".bin"
        }
        return "tai-xuong$ext"
    }
}
