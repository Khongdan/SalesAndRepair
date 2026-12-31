package vn.khongdan.salesrepair.core

import java.net.URI

sealed class ServerUrlValidation {
    data class Valid(val normalizedUrl: String) : ServerUrlValidation()
    data class Invalid(val reason: String) : ServerUrlValidation()
}

object ServerUrlPolicy {

    fun normalizeAndValidate(raw: String, allowCleartext: Boolean): ServerUrlValidation {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) {
            return ServerUrlValidation.Invalid("Vui lòng nhập địa chỉ máy chủ.")
        }
        if (trimmed.any { it.isWhitespace() }) {
            return ServerUrlValidation.Invalid("Địa chỉ máy chủ không được chứa khoảng trắng.")
        }

        val withScheme = if (trimmed.contains("://")) trimmed else "https://$trimmed"
        val uri = try {
            URI(withScheme)
        } catch (_: Exception) {
            return ServerUrlValidation.Invalid("Định dạng địa chỉ máy chủ không hợp lệ.")
        }

        val scheme = uri.scheme?.lowercase()
        if (scheme != "https" && scheme != "http") {
            return ServerUrlValidation.Invalid("Chỉ hỗ trợ giao thức https:// hoặc http://.")
        }
        if (scheme == "http" && !allowCleartext) {
            return ServerUrlValidation.Invalid(
                "Bản phát hành yêu cầu HTTPS (https://) để bảo mật và dùng được camera quét mã."
            )
        }

        if (!uri.rawUserInfo.isNullOrEmpty()) {
            return ServerUrlValidation.Invalid("Địa chỉ máy chủ không được chứa tên đăng nhập hoặc mật khẩu.")
        }

        val host = uri.host?.lowercase()
        if (host.isNullOrBlank()) {
            return ServerUrlValidation.Invalid("Thiếu tên miền hoặc địa chỉ IP máy chủ.")
        }

        val port = uri.port
        if (port < -1 || port == 0 || port > 65535) {
            return ServerUrlValidation.Invalid("Số cổng (port) không hợp lệ.")
        }

        val isDefaultPort = (scheme == "https" && port == 443) || (scheme == "http" && port == 80)
        val portSuffix = if (port != -1 && !isDefaultPort) ":$port" else ""
        return ServerUrlValidation.Valid("$scheme://$host$portSuffix")
    }
}
