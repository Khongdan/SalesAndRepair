package vn.khongdan.salesrepair.core

import java.net.URI

enum class GateState {
    CHECKING,
    TAILSCALE_OFF,
    NO_INTERNET,
    SERVER_STARTING,
    SERVER_UNREACHABLE
}

data class NetworkSnapshot(
    val hasInternet: Boolean,
    val hasVpn: Boolean,
    val transportLabel: String
)

sealed class HealthProbeResult {
    data object Healthy : HealthProbeResult()
    data object DatabaseUnavailable : HealthProbeResult()
    data class Unreachable(val reason: String) : HealthProbeResult()
}

sealed class GateOutcome {
    data class Ready(val targetUrl: String) : GateOutcome()
    data class Blocked(val state: GateState, val snapshot: NetworkSnapshot) : GateOutcome()
}

object ConnectionGateEvaluator {

    fun evaluate(
        serverUrl: String,
        pendingTargetUrl: String?,
        snapshot: NetworkSnapshot,
        dnsResolver: (host: String) -> List<String>,
        retryOnceOnTransientFailure: Boolean = false,
        sleepBeforeRetry: () -> Unit = {},
        healthProbe: () -> HealthProbeResult
    ): GateOutcome = evaluate(
        serverUrl = serverUrl,
        pendingTargetUrl = pendingTargetUrl,
        snapshotProvider = { snapshot },
        dnsResolver = dnsResolver,
        retryOnceOnTransientFailure = retryOnceOnTransientFailure,
        sleepBeforeRetry = sleepBeforeRetry,
        healthProbe = healthProbe
    )

    fun evaluate(
        serverUrl: String,
        pendingTargetUrl: String?,
        snapshotProvider: () -> NetworkSnapshot,
        dnsResolver: (host: String) -> List<String>,
        retryOnceOnTransientFailure: Boolean = false,
        sleepBeforeRetry: () -> Unit = {},
        healthProbe: () -> HealthProbeResult
    ): GateOutcome {
        val firstOutcome = evaluateOnce(
            serverUrl = serverUrl,
            pendingTargetUrl = pendingTargetUrl,
            snapshot = snapshotProvider(),
            dnsResolver = dnsResolver,
            healthProbe = healthProbe
        )

        if (!retryOnceOnTransientFailure || firstOutcome !is GateOutcome.Blocked) {
            return firstOutcome
        }

        val retryable = firstOutcome.state == GateState.TAILSCALE_OFF ||
            firstOutcome.state == GateState.SERVER_UNREACHABLE ||
            firstOutcome.state == GateState.NO_INTERNET
        if (!retryable) {
            return firstOutcome
        }

        sleepBeforeRetry()
        if (Thread.currentThread().isInterrupted) {
            return firstOutcome
        }

        return evaluateOnce(
            serverUrl = serverUrl,
            pendingTargetUrl = pendingTargetUrl,
            snapshot = snapshotProvider(),
            dnsResolver = dnsResolver,
            healthProbe = healthProbe
        )
    }

    private fun evaluateOnce(
        serverUrl: String,
        pendingTargetUrl: String?,
        snapshot: NetworkSnapshot,
        dnsResolver: (host: String) -> List<String>,
        healthProbe: () -> HealthProbeResult
    ): GateOutcome {
        if (!snapshot.hasInternet) {
            return GateOutcome.Blocked(GateState.NO_INTERNET, snapshot)
        }

        val host = runCatching { URI(serverUrl.trim()).host.orEmpty() }.getOrDefault("")
        if (!snapshot.hasVpn && host.isNotBlank()) {
            val resolvedIps = runCatching { dnsResolver(host) }.getOrDefault(emptyList())
            if (resolvedIps.any { TailscaleIpDetector.isTailscaleCgnatIp(it) }) {
                return GateOutcome.Blocked(GateState.TAILSCALE_OFF, snapshot)
            }
        }

        return when (healthProbe()) {
            is HealthProbeResult.Healthy -> {
                val safeTarget = TrustedOriginGuard.extractAllowedDeepLink(pendingTargetUrl, serverUrl)
                    ?: "${serverUrl.trimEnd('/')}/"
                GateOutcome.Ready(safeTarget)
            }
            is HealthProbeResult.DatabaseUnavailable -> {
                GateOutcome.Blocked(GateState.SERVER_STARTING, snapshot)
            }
            is HealthProbeResult.Unreachable -> {
                val state = if (!snapshot.hasVpn) GateState.TAILSCALE_OFF else GateState.SERVER_UNREACHABLE
                GateOutcome.Blocked(state, snapshot)
            }
        }
    }
}
