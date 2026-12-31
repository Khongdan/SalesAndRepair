package vn.khongdan.salesrepair.data

import android.content.Context
import vn.khongdan.salesrepair.BuildConfig

class ServerConfigStore(context: Context) {

    private val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    fun getServerUrl(): String {
        val saved = prefs.getString(KEY_SERVER_URL, null)?.trim()
        return if (saved.isNullOrEmpty()) BuildConfig.DEFAULT_SERVER_URL else saved
    }

    fun saveServerUrl(normalizedUrl: String) {
        prefs.edit().putString(KEY_SERVER_URL, normalizedUrl).apply()
    }

    fun resetToDefault(): String {
        prefs.edit().remove(KEY_SERVER_URL).apply()
        return BuildConfig.DEFAULT_SERVER_URL
    }

    companion object {
        private const val PREFS_NAME = "sales_repair_server_config"
        private const val KEY_SERVER_URL = "server_url"
    }
}
