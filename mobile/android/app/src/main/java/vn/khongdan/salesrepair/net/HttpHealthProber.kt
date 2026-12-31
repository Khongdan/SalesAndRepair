package vn.khongdan.salesrepair.net

import org.json.JSONObject
import vn.khongdan.salesrepair.core.HealthProbeResult
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.URL
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

object HttpHealthProber {

    private const val DNS_TIMEOUT_MS = 1500L
    private const val CONNECT_TIMEOUT_MS = 3500
    private const val READ_TIMEOUT_MS = 3500

    private val dnsExecutor = Executors.newCachedThreadPool()

    fun resolveHostIps(host: String): List<String> {
        if (host.isBlank()) return emptyList()
        val future = dnsExecutor.submit<List<String>> {
            InetAddress.getAllByName(host).mapNotNull { it.hostAddress }
        }
        return try {
            future.get(DNS_TIMEOUT_MS, TimeUnit.MILLISECONDS)
        } catch (_: Exception) {
            future.cancel(true)
            emptyList()
        }
    }

    fun probeHealth(serverBaseUrl: String): HealthProbeResult {
        val normalized = serverBaseUrl.trimEnd('/')
        var conn: HttpURLConnection? = null
        return try {
            val url = URL("$normalized/api/health")
            conn = (url.openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = CONNECT_TIMEOUT_MS
                readTimeout = READ_TIMEOUT_MS
                instanceFollowRedirects = false
                useCaches = false
                setRequestProperty("Accept", "application/json")
                setRequestProperty("Cache-Control", "no-cache")
            }

            val code = conn.responseCode
            when (code) {
                HttpURLConnection.HTTP_OK -> {
                    val body = conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
                    val parsedOk = runCatching {
                        JSONObject(body).optBoolean("success", false)
                    }.getOrDefault(false)
                    if (parsedOk) {
                        HealthProbeResult.Healthy
                    } else {
                        HealthProbeResult.Unreachable("Phản hồi /api/health không hợp lệ")
                    }
                }
                HttpURLConnection.HTTP_UNAVAILABLE -> HealthProbeResult.DatabaseUnavailable
                else -> HealthProbeResult.Unreachable("HTTP $code")
            }
        } catch (e: Exception) {
            HealthProbeResult.Unreachable(e.message ?: e.javaClass.simpleName)
        } finally {
            conn?.disconnect()
        }
    }
}
