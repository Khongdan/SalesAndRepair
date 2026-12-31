package vn.khongdan.salesrepair.core

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Base64

class CoreLogicTest {

    // ---------- TailscaleIpDetector (Review Focus #1) ----------

    @Test
    fun tailscaleCgnatDetectsBoundaryAndActualServerIp() {
        assertTrue(TailscaleIpDetector.isTailscaleCgnatIp("100.64.0.0"))
        assertTrue(TailscaleIpDetector.isTailscaleCgnatIp("100.100.206.10"))
        assertTrue(TailscaleIpDetector.isTailscaleCgnatIp("100.127.255.255"))
    }

    @Test
    fun tailscaleCgnatRejectsAdjacentOutOfRangeAndLanIps() {
        assertFalse(TailscaleIpDetector.isTailscaleCgnatIp("100.63.255.255"))
        assertFalse(TailscaleIpDetector.isTailscaleCgnatIp("100.128.0.0"))
        assertFalse(TailscaleIpDetector.isTailscaleCgnatIp("192.168.10.188"))
        assertFalse(TailscaleIpDetector.isTailscaleCgnatIp("127.0.0.1"))
        assertFalse(TailscaleIpDetector.isTailscaleCgnatIp("not-an-ip"))
        assertFalse(TailscaleIpDetector.isTailscaleCgnatIp("100.100.999.1"))
        assertFalse(TailscaleIpDetector.isTailscaleCgnatIp("fd7a:115c:a1e0::1"))
    }

    // ---------- ServerUrlPolicy (Review Focus #2) ----------

    @Test
    fun normalizesValidHttpsUrlAndStripsTrailingSlashAndPath() {
        val result = ServerUrlPolicy.normalizeAndValidate(
            raw = "  HTTPS://Shop-KhongDan.DuckDNS.org/sales/  ",
            allowCleartext = false
        )
        assertEquals(
            ServerUrlValidation.Valid("https://shop-khongdan.duckdns.org"),
            result
        )
    }

    @Test
    fun addsHttpsSchemeWhenOmitted() {
        val result = ServerUrlPolicy.normalizeAndValidate(
            raw = "shop-khongdan.duckdns.org",
            allowCleartext = false
        )
        assertEquals(
            ServerUrlValidation.Valid("https://shop-khongdan.duckdns.org"),
            result
        )
    }

    @Test
    fun preservesExplicitNonDefaultPort() {
        val result = ServerUrlPolicy.normalizeAndValidate(
            raw = "https://shop-khongdan.duckdns.org:8443/",
            allowCleartext = false
        )
        assertEquals(
            ServerUrlValidation.Valid("https://shop-khongdan.duckdns.org:8443"),
            result
        )
    }

    @Test
    fun releaseRejectsCleartextHttpIncludingUppercaseScheme() {
        val lower = ServerUrlPolicy.normalizeAndValidate("http://192.168.1.10:5173", allowCleartext = false)
        val upper = ServerUrlPolicy.normalizeAndValidate("HTTP://192.168.1.10:5173", allowCleartext = false)
        assertTrue(lower is ServerUrlValidation.Invalid)
        assertTrue(upper is ServerUrlValidation.Invalid)
    }

    @Test
    fun debugAllowsCleartextHttpOnPrivateLan() {
        val result = ServerUrlPolicy.normalizeAndValidate("http://192.168.1.10:5173/", allowCleartext = true)
        assertEquals(ServerUrlValidation.Valid("http://192.168.1.10:5173"), result)
    }

    @Test
    fun rejectsEmptyMalformedOrCredentialBearingUrls() {
        assertTrue(ServerUrlPolicy.normalizeAndValidate("", allowCleartext = true) is ServerUrlValidation.Invalid)
        assertTrue(ServerUrlPolicy.normalizeAndValidate("   ", allowCleartext = true) is ServerUrlValidation.Invalid)
        assertTrue(ServerUrlPolicy.normalizeAndValidate("ftp://shop.example.com", allowCleartext = true) is ServerUrlValidation.Invalid)
        assertTrue(ServerUrlPolicy.normalizeAndValidate("https://user:pass@shop-khongdan.duckdns.org", allowCleartext = false) is ServerUrlValidation.Invalid)
        assertTrue(ServerUrlPolicy.normalizeAndValidate("https://", allowCleartext = false) is ServerUrlValidation.Invalid)
        assertTrue(ServerUrlPolicy.normalizeAndValidate("https://has space.com", allowCleartext = false) is ServerUrlValidation.Invalid)
    }

    // ---------- TrustedOriginGuard (Review Focus #3) ----------

    @Test
    fun matchesExactOriginAndRejectsSpoofedSubdomainOrDifferentPortOrScheme() {
        val trusted = "https://shop-khongdan.duckdns.org"
        assertTrue(TrustedOriginGuard.isSameOrigin("https://shop-khongdan.duckdns.org/", trusted))
        assertTrue(TrustedOriginGuard.isSameOrigin("https://SHOP-KHONGDAN.duckdns.org/sales?id=1", trusted))
        assertTrue(TrustedOriginGuard.isSameOrigin("https://shop-khongdan.duckdns.org:443/repairs", trusted))

        assertFalse(TrustedOriginGuard.isSameOrigin("https://shop-khongdan.duckdns.org.evil.com/", trusted))
        assertFalse(TrustedOriginGuard.isSameOrigin("http://shop-khongdan.duckdns.org/", trusted))
        assertFalse(TrustedOriginGuard.isSameOrigin("https://shop-khongdan.duckdns.org:8443/", trusted))
        assertFalse(TrustedOriginGuard.isSameOrigin("about:blank", trusted))
        assertFalse(TrustedOriginGuard.isSameOrigin(null, trusted))
    }

    @Test
    fun extractsAllowedDeepLinkOnlyWhenOriginMatches() {
        val trusted = "https://shop-khongdan.duckdns.org"
        assertEquals(
            "https://shop-khongdan.duckdns.org/remote-scanner/abc-123",
            TrustedOriginGuard.extractAllowedDeepLink(
                "https://shop-khongdan.duckdns.org/remote-scanner/abc-123",
                trusted
            )
        )
        assertEquals(
            "https://shop-khongdan.duckdns.org/scan/products/SP001",
            TrustedOriginGuard.extractAllowedDeepLink(
                "https://shop-khongdan.duckdns.org/scan/products/SP001",
                trusted
            )
        )
        assertNull(
            TrustedOriginGuard.extractAllowedDeepLink(
                "https://shop-khongdan.duckdns.org.evil.com/remote-scanner/abc",
                trusted
            )
        )
        assertNull(
            TrustedOriginGuard.extractAllowedDeepLink(
                "https://user:pass@shop-khongdan.duckdns.org/sales",
                trusted
            )
        )
        assertNull(TrustedOriginGuard.extractAllowedDeepLink("javascript:alert(1)", trusted))
    }

    // ---------- ConnectionGateEvaluator (All 5 States + CGNAT fast path + retry) ----------

    @Test
    fun returnsNoInternetImmediatelyWithoutCallingHealthProbe() {
        var probeCalls = 0
        val outcome = ConnectionGateEvaluator.evaluate(
            serverUrl = "https://shop-khongdan.duckdns.org",
            pendingTargetUrl = null,
            snapshot = NetworkSnapshot(hasInternet = false, hasVpn = false, transportLabel = "Không có mạng"),
            dnsResolver = { listOf("100.100.206.10") },
            healthProbe = {
                probeCalls++
                HealthProbeResult.Healthy
            }
        )
        assertEquals(0, probeCalls)
        assertTrue(outcome is GateOutcome.Blocked)
        assertEquals(GateState.NO_INTERNET, (outcome as GateOutcome.Blocked).state)
    }

    @Test
    fun shortCircuitsToTailscaleOffWhenNoVpnAndDnsResolvesToTailscaleCgnat() {
        var probeCalls = 0
        val outcome = ConnectionGateEvaluator.evaluate(
            serverUrl = "https://shop-khongdan.duckdns.org",
            pendingTargetUrl = null,
            snapshot = NetworkSnapshot(hasInternet = true, hasVpn = false, transportLabel = "Wi-Fi"),
            dnsResolver = { listOf("100.100.206.10") },
            healthProbe = {
                probeCalls++
                HealthProbeResult.Unreachable("timeout")
            }
        )
        assertEquals(0, probeCalls)
        assertEquals(GateState.TAILSCALE_OFF, (outcome as GateOutcome.Blocked).state)
    }

    @Test
    fun allowsDirectAccessWithoutVpnWhenHostIsLanAndHealthSucceeds() {
        val outcome = ConnectionGateEvaluator.evaluate(
            serverUrl = "http://192.168.10.188:5173",
            pendingTargetUrl = "http://192.168.10.188:5173/sales",
            snapshot = NetworkSnapshot(hasInternet = true, hasVpn = false, transportLabel = "Wi-Fi"),
            dnsResolver = { listOf("192.168.10.188") },
            healthProbe = { HealthProbeResult.Healthy }
        )
        assertEquals(
            GateOutcome.Ready("http://192.168.10.188:5173/sales"),
            outcome
        )
    }

    @Test
    fun mapsHttp503ToServerStarting() {
        val outcome = ConnectionGateEvaluator.evaluate(
            serverUrl = "https://shop-khongdan.duckdns.org",
            pendingTargetUrl = null,
            snapshot = NetworkSnapshot(hasInternet = true, hasVpn = true, transportLabel = "Wi-Fi"),
            dnsResolver = { listOf("100.100.206.10") },
            healthProbe = { HealthProbeResult.DatabaseUnavailable }
        )
        assertEquals(GateState.SERVER_STARTING, (outcome as GateOutcome.Blocked).state)
    }

    @Test
    fun mapsUnreachableWithVpnOnToServerUnreachable() {
        val outcome = ConnectionGateEvaluator.evaluate(
            serverUrl = "https://shop-khongdan.duckdns.org",
            pendingTargetUrl = null,
            snapshot = NetworkSnapshot(hasInternet = true, hasVpn = true, transportLabel = "4G/5G"),
            dnsResolver = { listOf("100.100.206.10") },
            healthProbe = { HealthProbeResult.Unreachable("Connection refused") }
        )
        assertEquals(GateState.SERVER_UNREACHABLE, (outcome as GateOutcome.Blocked).state)
    }

    @Test
    fun mapsUnreachableWithVpnOffAndNonCgnatOrFailedDnsToTailscaleOff() {
        val outcome = ConnectionGateEvaluator.evaluate(
            serverUrl = "https://shop-khongdan.duckdns.org",
            pendingTargetUrl = null,
            snapshot = NetworkSnapshot(hasInternet = true, hasVpn = false, transportLabel = "Wi-Fi"),
            dnsResolver = { emptyList() },
            healthProbe = { HealthProbeResult.Unreachable("UnknownHostException") }
        )
        assertEquals(GateState.TAILSCALE_OFF, (outcome as GateOutcome.Blocked).state)
    }

    @Test
    fun retriesTransientFirstFailureOnResumeWhenVpnJustConnected() {
        var calls = 0
        val outcome = ConnectionGateEvaluator.evaluate(
            serverUrl = "https://shop-khongdan.duckdns.org",
            pendingTargetUrl = "https://shop-khongdan.duckdns.org/remote-scanner/s1",
            snapshot = NetworkSnapshot(hasInternet = true, hasVpn = true, transportLabel = "Wi-Fi"),
            dnsResolver = { listOf("100.100.206.10") },
            retryOnceOnTransientFailure = true,
            sleepBeforeRetry = {},
            healthProbe = {
                calls++
                if (calls == 1) HealthProbeResult.Unreachable("route warming up")
                else HealthProbeResult.Healthy
            }
        )
        assertEquals(2, calls)
        assertEquals(
            GateOutcome.Ready("https://shop-khongdan.duckdns.org/remote-scanner/s1"),
            outcome
        )
    }

    @Test
    fun retriesFastPathTailscaleOffWhenVpnRegistersDuringRetry() {
        var snapshotCalls = 0
        var probeCalls = 0
        val outcome = ConnectionGateEvaluator.evaluate(
            serverUrl = "https://shop-khongdan.duckdns.org",
            pendingTargetUrl = null,
            snapshotProvider = {
                snapshotCalls++
                if (snapshotCalls == 1) {
                    NetworkSnapshot(hasInternet = true, hasVpn = false, transportLabel = "Wi-Fi")
                } else {
                    NetworkSnapshot(hasInternet = true, hasVpn = true, transportLabel = "Wi-Fi")
                }
            },
            dnsResolver = { listOf("100.100.206.10") },
            retryOnceOnTransientFailure = true,
            sleepBeforeRetry = {},
            healthProbe = {
                probeCalls++
                HealthProbeResult.Healthy
            }
        )
        assertEquals(2, snapshotCalls)
        assertEquals(1, probeCalls)
        assertEquals(GateOutcome.Ready("https://shop-khongdan.duckdns.org/"), outcome)
    }

    @Test
    fun abortsRetryWithoutSecondProbeWhenThreadIsInterrupted() {
        var probeCalls = 0
        try {
            val outcome = ConnectionGateEvaluator.evaluate(
                serverUrl = "https://shop-khongdan.duckdns.org",
                pendingTargetUrl = null,
                snapshotProvider = {
                    NetworkSnapshot(hasInternet = true, hasVpn = true, transportLabel = "Wi-Fi")
                },
                dnsResolver = { listOf("100.100.206.10") },
                retryOnceOnTransientFailure = true,
                sleepBeforeRetry = { Thread.currentThread().interrupt() },
                healthProbe = {
                    probeCalls++
                    HealthProbeResult.Unreachable("timeout")
                }
            )
            assertEquals(1, probeCalls)
            assertEquals(GateState.SERVER_UNREACHABLE, (outcome as GateOutcome.Blocked).state)
        } finally {
            Thread.interrupted()
        }
    }

    // ---------- DownloadPayloadParser (Review Focus #4) ----------

    @Test
    fun sanitizesPathTraversalFilenameAndDecodesBase64AndDataUri() {
        val rawBytes = "hello-excel".toByteArray(Charsets.UTF_8)
        val b64 = Base64.getEncoder().encodeToString(rawBytes)

        val parsed = DownloadPayloadParser.parse(
            filename = "../../evil/bao-cao.xlsx",
            mimeType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            base64Data = "data:application/octet-stream;base64,$b64"
        )
        assertNotNull(parsed)
        assertEquals("bao-cao.xlsx", parsed!!.safeFileName)
        assertArrayEquals(rawBytes, parsed.bytes)
    }

    @Test
    fun fallsBackToSafeDefaultFilenameWhenBlankAndRejectsOversizedPayload() {
        val smallB64 = Base64.getEncoder().encodeToString(byteArrayOf(1, 2, 3))
        val parsed = DownloadPayloadParser.parse(
            filename = "   ",
            mimeType = "image/png",
            base64Data = smallB64
        )
        assertNotNull(parsed)
        assertEquals("tai-xuong.png", parsed!!.safeFileName)

        val oversizedB64 = Base64.getEncoder().encodeToString(ByteArray(1024))
        val rejected = DownloadPayloadParser.parse(
            filename = "big.xlsx",
            mimeType = "application/octet-stream",
            base64Data = oversizedB64,
            maxBytes = 512
        )
        assertNull(rejected)
    }

    @Test
    fun infersMimeTypeFromFileExtensionWhenGenericOrBlank() {
        val raw = Base64.getEncoder().encodeToString("data".toByteArray(Charsets.UTF_8))

        val xlsx = DownloadPayloadParser.parse("bao-cao.xlsx", "application/octet-stream", raw)
        assertEquals("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", xlsx!!.mimeType)

        val csv = DownloadPayloadParser.parse("cong-no.csv", "", raw)
        assertEquals("text/csv", csv!!.mimeType)

        val json = DownloadPayloadParser.parse("backup.json", "application/octet-stream", raw)
        assertEquals("application/json", json!!.mimeType)
    }

    // ---------- AcceptTypeResolver (File Picker MIME normalization) ----------

    @Test
    fun normalizesDotExtensionsToAndroidMimeTypes() {
        val resolved = AcceptTypeResolver.resolve(
            arrayOf(".xlsx", ".xlsm", ".json", ".csv", ".tsv", ".txt")
        )
        assertEquals("*/*", resolved.primaryMimeType)
        assertTrue(resolved.extraMimeTypes.none { it.startsWith(".") })
        assertTrue(resolved.extraMimeTypes.contains("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
        assertTrue(resolved.extraMimeTypes.contains("text/csv"))
        assertTrue(resolved.extraMimeTypes.contains("application/json"))
        assertTrue(resolved.extraMimeTypes.contains("text/plain"))
    }
}
