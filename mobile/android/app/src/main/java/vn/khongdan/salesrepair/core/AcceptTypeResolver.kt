package vn.khongdan.salesrepair.core

import java.util.Locale

data class ResolvedChooserMime(
    val primaryMimeType: String,
    val extraMimeTypes: Array<String>
)

/**
 * Chuẩn hóa thuộc tính `accept` từ `<input type="file">` (gồm cả đuôi `.xlsx`, `.csv`, `.json`
 * như trong BulkImportModal.jsx) sang chuẩn MIME type cho Android `Intent.EXTRA_MIME_TYPES`.
 */
object AcceptTypeResolver {

    private val EXTENSION_MIME_MAP = mapOf(
        "xlsx" to "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "xlsm" to "application/vnd.ms-excel.sheet.macroEnabled.12",
        "xls" to "application/vnd.ms-excel",
        "csv" to "text/csv",
        "tsv" to "text/tab-separated-values",
        "txt" to "text/plain",
        "json" to "application/json",
        "pdf" to "application/pdf",
        "png" to "image/png",
        "jpg" to "image/jpeg",
        "jpeg" to "image/jpeg",
        "webp" to "image/webp"
    )

    fun resolve(acceptTypes: Array<String>?): ResolvedChooserMime {
        if (acceptTypes.isNullOrEmpty()) {
            return ResolvedChooserMime("*/*", emptyArray())
        }

        val resolved = LinkedHashSet<String>()
        var sawWildcard = false

        for (rawEntry in acceptTypes) {
            for (token in rawEntry.split(',')) {
                val entry = token.trim().lowercase(Locale.ROOT)
                if (entry.isEmpty()) continue
                if (entry == "*/*") {
                    sawWildcard = true
                    continue
                }
                if (entry.contains('/')) {
                    resolved.add(entry)
                } else if (entry.startsWith('.')) {
                    val ext = entry.removePrefix(".")
                    val mapped = EXTENSION_MIME_MAP[ext]
                    if (mapped != null) {
                        resolved.add(mapped)
                        // Android thường nhận file .csv/.tsv là text/plain hoặc text/comma-separated-values
                        if (ext == "csv" || ext == "tsv") {
                            resolved.add("text/plain")
                        }
                    }
                }
            }
        }

        if (sawWildcard || resolved.isEmpty()) {
            return ResolvedChooserMime("*/*", emptyArray())
        }

        if (resolved.size == 1) {
            return ResolvedChooserMime(resolved.first(), emptyArray())
        }

        val allImages = resolved.all { it.startsWith("image/") }
        return if (allImages) {
            ResolvedChooserMime("image/*", resolved.toTypedArray())
        } else {
            ResolvedChooserMime("*/*", resolved.toTypedArray())
        }
    }
}
