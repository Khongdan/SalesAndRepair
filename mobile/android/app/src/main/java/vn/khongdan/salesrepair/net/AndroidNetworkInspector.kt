package vn.khongdan.salesrepair.net

import android.content.Context
import android.content.Intent
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Build
import android.provider.Settings
import vn.khongdan.salesrepair.BuildConfig
import vn.khongdan.salesrepair.R
import vn.khongdan.salesrepair.core.NetworkSnapshot

class AndroidNetworkInspector(private val context: Context) {

    fun captureSnapshot(): NetworkSnapshot {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
            ?: return NetworkSnapshot(
                hasInternet = false,
                hasVpn = false,
                transportLabel = context.getString(R.string.transport_none)
            )

        val activeNetwork = cm.activeNetwork
        val activeCaps = if (activeNetwork != null) cm.getNetworkCapabilities(activeNetwork) else null

        var hasInternet = activeCaps?.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) == true
        var hasVpn = activeCaps?.hasTransport(NetworkCapabilities.TRANSPORT_VPN) == true
        var hasWifi = activeCaps?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true
        var hasCellular = activeCaps?.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) == true

        // Một số ROM Android tách mạng VPN khỏi activeNetwork mặc định; duyệt thêm tất cả network đang hoạt động.
        @Suppress("DEPRECATION")
        val allNetworks = cm.allNetworks
        for (net in allNetworks) {
            val caps = cm.getNetworkCapabilities(net) ?: continue
            if (caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN)) {
                hasVpn = true
            }
            if (caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)) {
                hasInternet = true
                if (caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) hasWifi = true
                if (caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)) hasCellular = true
            }
        }

        val transportLabel = when {
            !hasInternet -> context.getString(R.string.transport_none)
            hasWifi -> context.getString(R.string.transport_wifi)
            hasCellular -> context.getString(R.string.transport_cellular)
            else -> context.getString(R.string.transport_other)
        }

        return NetworkSnapshot(
            hasInternet = hasInternet,
            hasVpn = hasVpn,
            transportLabel = transportLabel
        )
    }

    fun isTailscaleInstalled(): Boolean {
        return context.packageManager.getLaunchIntentForPackage(BuildConfig.TAILSCALE_PACKAGE) != null
    }

    fun openTailscaleOrFallback(): Boolean {
        val pm = context.packageManager
        val launchIntent = pm.getLaunchIntentForPackage(BuildConfig.TAILSCALE_PACKAGE)
        if (launchIntent != null) {
            launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(launchIntent)
            return true
        }

        // Chưa cài Tailscale -> mở trang cài đặt trên Play Store (fallback cài đặt VPN nếu không có Play Store)
        val playIntent = Intent(
            Intent.ACTION_VIEW,
            Uri.parse("market://details?id=${BuildConfig.TAILSCALE_PACKAGE}")
        ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        if (runCatching { context.startActivity(playIntent); true }.getOrDefault(false)) {
            return true
        }

        // Fallback cuối: mở cài đặt VPN của hệ thống
        return runCatching {
            context.startActivity(
                Intent(Settings.ACTION_VPN_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            )
            true
        }.getOrDefault(false)
    }

    fun openNetworkSettings() {
        val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            Intent(Settings.Panel.ACTION_INTERNET_CONNECTIVITY)
        } else {
            Intent(Settings.ACTION_WIRELESS_SETTINGS)
        }
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        runCatching { context.startActivity(intent) }.onFailure {
            runCatching {
                context.startActivity(
                    Intent(Settings.ACTION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                )
            }
        }
    }
}
