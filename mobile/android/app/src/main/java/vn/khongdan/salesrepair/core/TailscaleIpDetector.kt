package vn.khongdan.salesrepair.core

/**
 * Nhận diện địa chỉ IP thuộc dải CGNAT của Tailscale (100.64.0.0/10: 100.64.0.0 – 100.127.255.255).
 */
object TailscaleIpDetector {

    fun isTailscaleCgnatIp(ip: String?): Boolean {
        if (ip.isNullOrBlank()) return false
        val parts = ip.trim().split('.')
        if (parts.size != 4) return false

        val octets = IntArray(4)
        for (i in 0 until 4) {
            val part = parts[i]
            if (part.isEmpty() || part.length > 3 || !part.all { it in '0'..'9' }) return false
            val value = part.toIntOrNull() ?: return false
            if (value !in 0..255) return false
            octets[i] = value
        }

        return octets[0] == 100 && octets[1] in 64..127
    }
}
