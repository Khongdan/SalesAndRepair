package vn.khongdan.salesrepair.core

import java.net.URI
import java.util.Locale

/**
 * So khớp nghiêm ngặt origin (scheme + host + cổng thực tế) để khóa các JavaScript bridge
 * và deep-link chỉ hoạt động trên đúng máy chủ cửa hàng đã cấu hình.
 */
object TrustedOriginGuard {

    fun isSameOrigin(candidateUrl: String?, trustedBaseUrl: String): Boolean {
        if (candidateUrl.isNullOrBlank() || trustedBaseUrl.isBlank()) return false
        val candidate = parseOrigin(candidateUrl) ?: return false
        val trusted = parseOrigin(trustedBaseUrl) ?: return false
        return candidate == trusted
    }

    fun extractAllowedDeepLink(intentUrl: String?, trustedBaseUrl: String): String? {
        val trimmed = intentUrl?.trim() ?: return null
        val uri = runCatching { URI(trimmed) }.getOrNull() ?: return null
        if (!uri.rawUserInfo.isNullOrEmpty()) return null
        if (!isSameOrigin(trimmed, trustedBaseUrl)) return null
        return trimmed
    }

    private data class Origin(val scheme: String, val host: String, val port: Int)

    private fun parseOrigin(raw: String): Origin? {
        val uri = try {
            URI(raw.trim())
        } catch (_: Exception) {
            return null
        }
        val scheme = uri.scheme?.lowercase(Locale.ROOT) ?: return null
        if (scheme != "https" && scheme != "http") return null
        val host = uri.host?.lowercase(Locale.ROOT)?.takeIf { it.isNotBlank() } ?: return null
        val effectivePort = when {
            uri.port != -1 -> uri.port
            scheme == "https" -> 443
            else -> 80
        }
        return Origin(scheme, host, effectivePort)
    }
}
