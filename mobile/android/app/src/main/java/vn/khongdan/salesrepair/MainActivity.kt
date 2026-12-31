package vn.khongdan.salesrepair

import android.Manifest
import android.animation.ObjectAnimator
import android.animation.ValueAnimator
import android.annotation.SuppressLint
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.MediaStore
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.PermissionRequest
import android.webkit.SslErrorHandler
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.annotation.ColorRes
import androidx.annotation.DrawableRes
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.isVisible
import androidx.core.view.updateLayoutParams
import androidx.core.view.updatePadding
import com.google.android.material.snackbar.Snackbar
import vn.khongdan.salesrepair.core.AcceptTypeResolver
import vn.khongdan.salesrepair.core.ConnectionGateEvaluator
import vn.khongdan.salesrepair.core.GateOutcome
import vn.khongdan.salesrepair.core.GateState
import vn.khongdan.salesrepair.core.NetworkSnapshot
import vn.khongdan.salesrepair.core.TrustedOriginGuard
import vn.khongdan.salesrepair.data.ServerConfigStore
import vn.khongdan.salesrepair.databinding.ActivityMainBinding
import vn.khongdan.salesrepair.net.AndroidNetworkInspector
import vn.khongdan.salesrepair.net.HttpHealthProber
import vn.khongdan.salesrepair.ui.ServerUrlBottomSheet
import vn.khongdan.salesrepair.web.AndroidHostBridge
import vn.khongdan.salesrepair.web.WebBridgeScripts
import java.io.File
import java.net.URI
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger

class MainActivity : AppCompatActivity() {

    private lateinit var binding: ActivityMainBinding
    private lateinit var serverConfigStore: ServerConfigStore
    private lateinit var networkInspector: AndroidNetworkInspector
    private lateinit var hostBridge: AndroidHostBridge

    private val mainHandler = Handler(Looper.getMainLooper())
    private val probeExecutor = Executors.newSingleThreadExecutor()
    private val probeGeneration = AtomicInteger(0)

    private var webViewLoaded = false
    private var currentIsLightTheme = false
    private var currentGateState: GateState = GateState.CHECKING
    private var pendingTargetUrl: String? = null
    private var launchedExternalGateAction = false
    private var lastPausedAtMs = 0L
    private var lastBackPressedAtMs = 0L
    private var pendingResumeRunnable: Runnable? = null
    private var orbPulseAnimator: ObjectAnimator? = null

    // Camera permission & file chooser state
    private var pendingWebPermissionRequest: PermissionRequest? = null
    private var pendingFilePathCallback: ValueCallback<Array<Uri>>? = null
    private var pendingCameraCaptureUri: Uri? = null
    private var pendingCameraFileChooser = false

    private val cameraPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            val webReq = pendingWebPermissionRequest
            pendingWebPermissionRequest = null
            if (webReq != null) {
                if (granted) {
                    webReq.grant(arrayOf(PermissionRequest.RESOURCE_VIDEO_CAPTURE))
                } else {
                    webReq.deny()
                    Toast.makeText(this, R.string.toast_camera_denied, Toast.LENGTH_LONG).show()
                }
            }

            if (pendingCameraFileChooser) {
                pendingCameraFileChooser = false
                if (granted) {
                    launchCameraCaptureIntent()
                } else {
                    Toast.makeText(this, R.string.toast_camera_denied, Toast.LENGTH_LONG).show()
                    launchGalleryChooser(arrayOf("image/*"))
                }
            }
        }

    private val fileChooserLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val callback = pendingFilePathCallback
            pendingFilePathCallback = null
            if (callback == null) return@registerForActivityResult

            if (result.resultCode != RESULT_OK) {
                callback.onReceiveValue(null)
                return@registerForActivityResult
            }

            val data = result.data
            val uris = buildList {
                val clipData = data?.clipData
                if (clipData != null && clipData.itemCount > 0) {
                    for (i in 0 until clipData.itemCount) {
                        clipData.getItemAt(i)?.uri?.let { add(it) }
                    }
                } else {
                    data?.data?.let { add(it) }
                }
            }
            callback.onReceiveValue(if (uris.isEmpty()) null else uris.toTypedArray())
        }

    private val cameraCaptureLauncher =
        registerForActivityResult(ActivityResultContracts.TakePicture()) { saved ->
            val callback = pendingFilePathCallback
            val uri = pendingCameraCaptureUri
            pendingFilePathCallback = null
            pendingCameraCaptureUri = null
            if (callback == null) return@registerForActivityResult

            if (saved && uri != null) {
                callback.onReceiveValue(arrayOf(uri))
            } else {
                callback.onReceiveValue(null)
            }
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.auto(Color.TRANSPARENT, Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.auto(Color.TRANSPARENT, Color.TRANSPARENT)
        )

        binding = ActivityMainBinding.inflate(layoutInflater)
        setContentView(binding.root)

        serverConfigStore = ServerConfigStore(this)
        networkInspector = AndroidNetworkInspector(this)
        binding.appVersionPill.text = "v${BuildConfig.VERSION_NAME}"
        applySystemBarsForTheme(isLight = !isSystemNightMode())

        setupWindowInsets()
        setupWebView()
        setupGateActions()
        setupBackNavigation()

        captureDeepLinkFromIntent(intent)
        runGateCheck(retryOnTransientFailure = false)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        val deepLink = captureDeepLinkFromIntent(intent)
        if (deepLink != null && webViewLoaded && !binding.connectionGateScroll.isVisible) {
            binding.shopWebView.loadUrl(deepLink)
            pendingTargetUrl = null
        } else if (deepLink != null) {
            runGateCheck(retryOnTransientFailure = false)
        }
    }

    override fun onPause() {
        super.onPause()
        lastPausedAtMs = SystemClock.elapsedRealtime()
        pendingResumeRunnable?.let { mainHandler.removeCallbacks(it) }
        pendingResumeRunnable = null
        binding.shopWebView.onPause()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) {
            applySystemBarsForTheme(currentIsLightTheme)
        }
    }

    override fun onResume() {
        super.onResume()
        binding.shopWebView.onResume()
        if (!webViewLoaded || binding.connectionGateScroll.isVisible) {
            applySystemBarsForTheme(isLight = !isSystemNightMode())
        }

        val cameBackFromExternalAction = launchedExternalGateAction
        launchedExternalGateAction = false
        val awayDurationMs = if (lastPausedAtMs > 0L) SystemClock.elapsedRealtime() - lastPausedAtMs else 0L

        if (!webViewLoaded || binding.connectionGateScroll.isVisible) {
            // Người dùng quay lại từ Tailscale / Cài đặt mạng -> tự kiểm tra kết nối lại sau 500ms
            if (cameBackFromExternalAction || currentGateState != GateState.CHECKING) {
                scheduleResumeProbe(
                    delayMs = if (cameBackFromExternalAction) 500L else 250L,
                    backgroundOnly = false,
                    retryOnce = cameBackFromExternalAction
                )
            }
        } else if (cameBackFromExternalAction || binding.floatingBanner.isVisible || awayDurationMs >= 5000L) {
            // Đang dùng dở trong WebView -> kiểm tra ngầm không xóa trạng thái đang nhập
            scheduleResumeProbe(
                delayMs = if (cameBackFromExternalAction) 500L else 300L,
                backgroundOnly = true,
                retryOnce = cameBackFromExternalAction
            )
        }
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        if (!webViewLoaded || binding.connectionGateScroll.isVisible) {
            recreate()
        }
    }

    override fun onDestroy() {
        pendingResumeRunnable?.let { mainHandler.removeCallbacks(it) }
        stopOrbPulse()
        pendingFilePathCallback?.onReceiveValue(null)
        pendingFilePathCallback = null
        pendingWebPermissionRequest?.deny()
        pendingWebPermissionRequest = null
        hostBridge.release()
        binding.shopWebView.apply {
            stopLoading()
            removeJavascriptInterface(JS_BRIDGE_NAME)
            destroy()
        }
        probeExecutor.shutdownNow()
        super.onDestroy()
    }

    private fun setupWindowInsets() {
        val gateBaseTop = binding.connectionGateContent.paddingTop
        val gateBaseBottom = binding.connectionGateContent.paddingBottom
        val floatingBaseMarginTop = (12 * resources.displayMetrics.density).toInt()

        ViewCompat.setOnApplyWindowInsetsListener(binding.rootContainer) { _, insets ->
            val bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
            )
            val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
            val bottomInset = maxOf(bars.bottom, ime.bottom)

            binding.connectionGateContent.updatePadding(
                top = gateBaseTop + bars.top,
                bottom = gateBaseBottom + bottomInset
            )
            binding.shopWebView.updateLayoutParams<ViewGroup.MarginLayoutParams> {
                topMargin = bars.top
                bottomMargin = bottomInset
            }
            binding.floatingBanner.updateLayoutParams<ViewGroup.MarginLayoutParams> {
                topMargin = floatingBaseMarginTop + bars.top
            }
            insets
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun setupWebView() {
        hostBridge = AndroidHostBridge(
            context = this,
            webViewProvider = { binding.shopWebView },
            trustedOriginProvider = { serverConfigStore.getServerUrl() },
            onThemeChangedCallback = { isLight -> applySystemBarsForTheme(isLight) },
            onDownloadSavedCallback = { fileName, uri, mimeType ->
                showDownloadSavedSnackbar(fileName, uri, mimeType)
            },
            onDownloadFailedCallback = {
                Toast.makeText(this, R.string.toast_download_failed, Toast.LENGTH_SHORT).show()
            }
        )

        CookieManager.getInstance().setAcceptCookie(true)
        CookieManager.getInstance().setAcceptThirdPartyCookies(binding.shopWebView, false)

        binding.shopWebView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = false
            allowContentAccess = true
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            cacheMode = WebSettings.LOAD_DEFAULT
            useWideViewPort = true
            loadWithOverviewMode = true
            setSupportZoom(false)
            builtInZoomControls = false
            displayZoomControls = false
        }

        binding.shopWebView.addJavascriptInterface(hostBridge, JS_BRIDGE_NAME)

        binding.shopWebView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val targetUri = request.url ?: return false
                val targetStr = targetUri.toString()
                val serverBase = serverConfigStore.getServerUrl()
                if (TrustedOriginGuard.isSameOrigin(targetStr, serverBase)) {
                    return false
                }
                openExternalUri(targetUri)
                return true
            }

            override fun onPageFinished(view: WebView, url: String?) {
                super.onPageFinished(view, url)
                val serverBase = serverConfigStore.getServerUrl()
                if (TrustedOriginGuard.isSameOrigin(url, serverBase)) {
                    webViewLoaded = true
                    stopOrbPulse()
                    binding.connectionGateScroll.visibility = View.GONE
                    binding.floatingBanner.visibility = View.GONE
                    binding.shopWebView.visibility = View.VISIBLE
                    view.evaluateJavascript(WebBridgeScripts.INJECT_BRIDGE_JS, null)
                }
            }

            override fun onReceivedError(
                view: WebView,
                request: WebResourceRequest,
                error: WebResourceError
            ) {
                super.onReceivedError(view, request, error)
                if (!request.isForMainFrame) return

                // Chặn tuyệt đối trang lỗi xấu mặc định của WebView -> quay về Cổng kết nối Tailscale
                val failedUrl = request.url?.toString()
                val serverBase = serverConfigStore.getServerUrl()
                if (TrustedOriginGuard.isSameOrigin(failedUrl, serverBase)) {
                    pendingTargetUrl = failedUrl
                }
                webViewLoaded = false
                binding.shopWebView.visibility = View.GONE
                binding.floatingBanner.visibility = View.GONE
                binding.connectionGateScroll.visibility = View.VISIBLE
                applySystemBarsForTheme(isLight = !isSystemNightMode())
                runGateCheck(retryOnTransientFailure = false)
            }

            override fun onReceivedSslError(
                view: WebView,
                handler: SslErrorHandler,
                error: android.net.http.SslError
            ) {
                // Không bao giờ bỏ qua lỗi chứng chỉ SSL
                handler.cancel()
                webViewLoaded = false
                binding.shopWebView.visibility = View.GONE
                binding.connectionGateScroll.visibility = View.VISIBLE
                renderGateState(
                    state = GateState.SERVER_UNREACHABLE,
                    snapshot = networkInspector.captureSnapshot()
                )
            }
        }

        binding.shopWebView.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest) {
                val serverBase = serverConfigStore.getServerUrl()
                val origin = request.origin?.toString()
                val wantsCamera = request.resources.contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)

                if (!wantsCamera || !TrustedOriginGuard.isSameOrigin(origin, serverBase)) {
                    request.deny()
                    return
                }

                runOnUiThread {
                    if (hasCameraPermission()) {
                        request.grant(arrayOf(PermissionRequest.RESOURCE_VIDEO_CAPTURE))
                    } else {
                        pendingWebPermissionRequest?.deny()
                        pendingWebPermissionRequest = request
                        cameraPermissionLauncher.launch(Manifest.permission.CAMERA)
                    }
                }
            }

            override fun onShowFileChooser(
                webView: WebView,
                filePathCallback: ValueCallback<Array<Uri>>,
                fileChooserParams: FileChooserParams
            ): Boolean {
                pendingFilePathCallback?.onReceiveValue(null)
                pendingFilePathCallback = filePathCallback

                val acceptTypes = fileChooserParams.acceptTypes
                    ?.map { it.trim() }
                    ?.filter { it.isNotEmpty() }
                    ?.toTypedArray()
                    ?: arrayOf("*/*")

                if (fileChooserParams.isCaptureEnabled) {
                    if (hasCameraPermission()) {
                        launchCameraCaptureIntent()
                    } else {
                        pendingCameraFileChooser = true
                        cameraPermissionLauncher.launch(Manifest.permission.CAMERA)
                    }
                } else {
                    launchGalleryChooser(acceptTypes)
                }
                return true
            }
        }
    }

    private fun setupGateActions() {
        binding.primaryActionButton.setOnClickListener {
            when (currentGateState) {
                GateState.TAILSCALE_OFF -> {
                    launchedExternalGateAction = true
                    networkInspector.openTailscaleOrFallback()
                }
                GateState.NO_INTERNET -> {
                    launchedExternalGateAction = true
                    networkInspector.openNetworkSettings()
                }
                GateState.SERVER_STARTING,
                GateState.SERVER_UNREACHABLE -> {
                    runGateCheck(retryOnTransientFailure = false)
                }
                GateState.CHECKING -> Unit
            }
        }

        binding.secondaryActionButton.setOnClickListener {
            when (currentGateState) {
                GateState.TAILSCALE_OFF,
                GateState.NO_INTERNET -> {
                    runGateCheck(retryOnTransientFailure = false)
                }
                GateState.SERVER_STARTING,
                GateState.SERVER_UNREACHABLE -> {
                    launchedExternalGateAction = true
                    networkInspector.openTailscaleOrFallback()
                }
                GateState.CHECKING -> Unit
            }
        }

        binding.changeServerUrlButton.setOnClickListener {
            openServerUrlSettings()
        }

        binding.headerSettingsButton.setOnClickListener {
            openServerUrlSettings()
        }

        binding.floatingOpenTailscaleBtn.setOnClickListener {
            launchedExternalGateAction = true
            networkInspector.openTailscaleOrFallback()
        }

        binding.floatingRetryBtn.setOnClickListener {
            runMidSessionHealthCheck(retryOnTransientFailure = false)
        }

        binding.floatingRetryBtn.setOnLongClickListener {
            openServerUrlSettings()
            true
        }
    }

    private fun setupBackNavigation() {
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (binding.shopWebView.isVisible) {
                    if (binding.shopWebView.canGoBack()) {
                        binding.shopWebView.goBack()
                        return
                    }
                    val now = SystemClock.elapsedRealtime()
                    if (now - lastBackPressedAtMs <= 2000L) {
                        finish()
                    } else {
                        lastBackPressedAtMs = now
                        Toast.makeText(this@MainActivity, R.string.toast_back_to_exit, Toast.LENGTH_SHORT).show()
                    }
                } else {
                    finish()
                }
            }
        })
    }

    private fun openServerUrlSettings() {
        ServerUrlBottomSheet.show(
            context = this,
            currentUrl = serverConfigStore.getServerUrl(),
            onSave = { normalized ->
                serverConfigStore.saveServerUrl(normalized)
                pendingTargetUrl = null
                webViewLoaded = false
                binding.floatingBanner.visibility = View.GONE
                binding.shopWebView.visibility = View.GONE
                binding.connectionGateScroll.visibility = View.VISIBLE
                applySystemBarsForTheme(isLight = !isSystemNightMode())
                runGateCheck(retryOnTransientFailure = false)
            },
            onReset = {
                serverConfigStore.resetToDefault()
                pendingTargetUrl = null
                webViewLoaded = false
                binding.floatingBanner.visibility = View.GONE
                binding.shopWebView.visibility = View.GONE
                binding.connectionGateScroll.visibility = View.VISIBLE
                applySystemBarsForTheme(isLight = !isSystemNightMode())
                runGateCheck(retryOnTransientFailure = false)
            }
        )
    }

    private fun scheduleResumeProbe(delayMs: Long, backgroundOnly: Boolean, retryOnce: Boolean) {
        pendingResumeRunnable?.let { mainHandler.removeCallbacks(it) }
        val runnable = Runnable {
            pendingResumeRunnable = null
            if (backgroundOnly) {
                runMidSessionHealthCheck(retryOnTransientFailure = retryOnce)
            } else {
                runGateCheck(retryOnTransientFailure = retryOnce)
            }
        }
        pendingResumeRunnable = runnable
        mainHandler.postDelayed(runnable, delayMs)
    }

    private fun runGateCheck(retryOnTransientFailure: Boolean) {
        val token = probeGeneration.incrementAndGet()
        val serverUrl = serverConfigStore.getServerUrl()
        val initialSnapshot = networkInspector.captureSnapshot()
        renderGateState(GateState.CHECKING, initialSnapshot)

        probeExecutor.execute {
            val outcome = ConnectionGateEvaluator.evaluate(
                serverUrl = serverUrl,
                pendingTargetUrl = pendingTargetUrl,
                snapshotProvider = { networkInspector.captureSnapshot() },
                dnsResolver = { host -> HttpHealthProber.resolveHostIps(host) },
                retryOnceOnTransientFailure = retryOnTransientFailure,
                sleepBeforeRetry = { sleepQuietly(1200L) },
                healthProbe = { HttpHealthProber.probeHealth(serverUrl) }
            )

            mainHandler.post {
                if (isFinishing || isDestroyed || token != probeGeneration.get()) return@post
                when (outcome) {
                    is GateOutcome.Ready -> {
                        pendingTargetUrl = null
                        binding.floatingBanner.visibility = View.GONE
                        binding.shopWebView.loadUrl(outcome.targetUrl)
                    }
                    is GateOutcome.Blocked -> {
                        renderGateState(outcome.state, outcome.snapshot)
                    }
                }
            }
        }
    }

    private fun runMidSessionHealthCheck(retryOnTransientFailure: Boolean) {
        val token = probeGeneration.incrementAndGet()
        val serverUrl = serverConfigStore.getServerUrl()

        probeExecutor.execute {
            val outcome = ConnectionGateEvaluator.evaluate(
                serverUrl = serverUrl,
                pendingTargetUrl = null,
                snapshotProvider = { networkInspector.captureSnapshot() },
                dnsResolver = { host -> HttpHealthProber.resolveHostIps(host) },
                retryOnceOnTransientFailure = retryOnTransientFailure,
                sleepBeforeRetry = { sleepQuietly(1200L) },
                healthProbe = { HttpHealthProber.probeHealth(serverUrl) }
            )

            mainHandler.post {
                if (isFinishing || isDestroyed || token != probeGeneration.get()) return@post
                when (outcome) {
                    is GateOutcome.Ready -> {
                        binding.floatingBanner.visibility = View.GONE
                    }
                    is GateOutcome.Blocked -> {
                        val isVpnLost = outcome.state == GateState.TAILSCALE_OFF
                        binding.floatingMessage.setText(
                            if (isVpnLost) R.string.floating_tailscale_lost
                            else R.string.floating_server_lost
                        )
                        binding.floatingOpenTailscaleBtn.visibility =
                            if (isVpnLost || outcome.state == GateState.SERVER_UNREACHABLE) View.VISIBLE
                            else View.GONE
                        binding.floatingBanner.visibility = View.VISIBLE
                    }
                }
            }
        }
    }

    private fun sleepQuietly(durationMs: Long) {
        try {
            Thread.sleep(durationMs)
        } catch (_: InterruptedException) {
            Thread.currentThread().interrupt()
        }
    }

    private fun renderGateState(state: GateState, snapshot: NetworkSnapshot) {
        currentGateState = state
        val serverUrl = serverConfigStore.getServerUrl()
        val hostDisplay = runCatching { URI(serverUrl).host }.getOrNull()?.takeIf { it.isNotBlank() } ?: serverUrl
        binding.diagServerUrl.text = serverUrl
        binding.diagServerUrl.contentDescription = "${getString(R.string.diag_server_label)}: $hostDisplay"

        // Cập nhật 2 Bento Tile: Mạng & Tailscale VPN
        binding.diagNetworkValue.text = snapshot.transportLabel
        val netColor = ContextCompat.getColor(
            this,
            if (snapshot.hasInternet) R.color.ws_success else R.color.ws_danger
        )
        binding.diagNetworkDot.background = GradientDrawable().apply {
            shape = GradientDrawable.OVAL
            setColor(netColor)
        }

        val vpnColor = ContextCompat.getColor(
            this,
            if (snapshot.hasVpn) R.color.ws_primary else R.color.ws_warning
        )
        binding.diagVpnValue.setText(if (snapshot.hasVpn) R.string.diag_vpn_on else R.string.diag_vpn_off)
        binding.diagVpnValue.setTextColor(vpnColor)
        binding.diagVpnDot.background = GradientDrawable().apply {
            shape = GradientDrawable.OVAL
            setColor(vpnColor)
        }

        binding.tailscaleQuickSteps.visibility =
            if (state == GateState.TAILSCALE_OFF) View.VISIBLE else View.GONE

        val tailscaleInstalled = networkInspector.isTailscaleInstalled()

        when (state) {
            GateState.CHECKING -> {
                applyBannerTone(
                    glowColorRes = R.color.ws_banner_glow_primary,
                    accentColorRes = R.color.ws_primary,
                    softBgRes = R.color.ws_primary_soft,
                    borderColorRes = R.color.ws_primary_border,
                    iconRes = R.drawable.ic_brand_wrench,
                    showProgress = true
                )
                binding.gateBadgeText.setText(R.string.gate_checking_badge)
                binding.gateTitle.setText(R.string.gate_checking_title)
                binding.gateDescription.setText(R.string.gate_checking_desc)
                binding.primaryActionButton.visibility = View.INVISIBLE
                binding.secondaryActionButton.visibility = View.INVISIBLE
                startOrbPulse()
            }

            GateState.TAILSCALE_OFF -> {
                applyBannerTone(
                    glowColorRes = R.color.ws_banner_glow_warning,
                    accentColorRes = R.color.ws_warning,
                    softBgRes = R.color.ws_warning_soft,
                    borderColorRes = R.color.ws_warning_border,
                    iconRes = R.drawable.ic_vpn_off,
                    showProgress = false
                )
                binding.gateBadgeText.setText(R.string.gate_tailscale_badge)
                binding.gateTitle.setText(R.string.gate_tailscale_title)
                binding.gateDescription.setText(R.string.gate_tailscale_desc)
                binding.primaryActionLabel.setText(
                    if (tailscaleInstalled) R.string.action_open_tailscale else R.string.action_install_tailscale
                )
                binding.primaryActionIcon.setImageResource(R.drawable.ic_external_launch)
                binding.secondaryActionLabel.setText(R.string.action_retry_connect)
                binding.secondaryActionIcon.setImageResource(R.drawable.ic_refresh)
                binding.primaryActionButton.visibility = View.VISIBLE
                binding.secondaryActionButton.visibility = View.VISIBLE
                stopOrbPulse()
            }

            GateState.NO_INTERNET -> {
                applyBannerTone(
                    glowColorRes = R.color.ws_banner_glow_danger,
                    accentColorRes = R.color.ws_danger,
                    softBgRes = R.color.ws_danger_soft,
                    borderColorRes = R.color.ws_danger_border,
                    iconRes = R.drawable.ic_wifi_off,
                    showProgress = false
                )
                binding.gateBadgeText.setText(R.string.gate_offline_badge)
                binding.gateTitle.setText(R.string.gate_offline_title)
                binding.gateDescription.setText(R.string.gate_offline_desc)
                binding.primaryActionLabel.setText(R.string.action_open_network_settings)
                binding.primaryActionIcon.setImageResource(R.drawable.ic_external_launch)
                binding.secondaryActionLabel.setText(R.string.action_retry_connect)
                binding.secondaryActionIcon.setImageResource(R.drawable.ic_refresh)
                binding.primaryActionButton.visibility = View.VISIBLE
                binding.secondaryActionButton.visibility = View.VISIBLE
                stopOrbPulse()
            }

            GateState.SERVER_STARTING -> {
                applyBannerTone(
                    glowColorRes = R.color.ws_banner_glow_warning,
                    accentColorRes = R.color.ws_warning,
                    softBgRes = R.color.ws_warning_soft,
                    borderColorRes = R.color.ws_warning_border,
                    iconRes = R.drawable.ic_server_alert,
                    showProgress = false
                )
                binding.gateBadgeText.setText(R.string.gate_starting_badge)
                binding.gateTitle.setText(R.string.gate_starting_title)
                binding.gateDescription.setText(R.string.gate_starting_desc)
                binding.primaryActionLabel.setText(R.string.action_retry_connect)
                binding.primaryActionIcon.setImageResource(R.drawable.ic_refresh)
                binding.secondaryActionLabel.setText(
                    if (tailscaleInstalled) R.string.action_open_tailscale else R.string.action_install_tailscale
                )
                binding.secondaryActionIcon.setImageResource(R.drawable.ic_external_launch)
                binding.primaryActionButton.visibility = View.VISIBLE
                binding.secondaryActionButton.visibility = View.VISIBLE
                stopOrbPulse()
            }

            GateState.SERVER_UNREACHABLE -> {
                applyBannerTone(
                    glowColorRes = R.color.ws_banner_glow_danger,
                    accentColorRes = R.color.ws_danger,
                    softBgRes = R.color.ws_danger_soft,
                    borderColorRes = R.color.ws_danger_border,
                    iconRes = R.drawable.ic_server_alert,
                    showProgress = false
                )
                binding.gateBadgeText.setText(R.string.gate_unreachable_badge)
                binding.gateTitle.setText(R.string.gate_unreachable_title)
                binding.gateDescription.setText(R.string.gate_unreachable_desc)
                binding.primaryActionLabel.setText(R.string.action_retry_connect)
                binding.primaryActionIcon.setImageResource(R.drawable.ic_refresh)
                binding.secondaryActionLabel.setText(
                    if (tailscaleInstalled) R.string.action_open_tailscale else R.string.action_install_tailscale
                )
                binding.secondaryActionIcon.setImageResource(R.drawable.ic_external_launch)
                binding.primaryActionButton.visibility = View.VISIBLE
                binding.secondaryActionButton.visibility = View.VISIBLE
                stopOrbPulse()
            }
        }
    }

    private fun applyBannerTone(
        @ColorRes glowColorRes: Int,
        @ColorRes accentColorRes: Int,
        @ColorRes softBgRes: Int,
        @ColorRes borderColorRes: Int,
        @DrawableRes iconRes: Int,
        showProgress: Boolean
    ) {
        val glowColor = ContextCompat.getColor(this, glowColorRes)
        val accentColor = ContextCompat.getColor(this, accentColorRes)
        val softBg = ContextCompat.getColor(this, softBgRes)
        val borderColor = ContextCompat.getColor(this, borderColorRes)
        val density = resources.displayMetrics.density

        binding.bannerCardLayout.setGlowColor(glowColor)

        binding.statusOrbOuter.background = GradientDrawable().apply {
            shape = GradientDrawable.OVAL
            setColor(softBg)
            setStroke((1f * density).toInt().coerceAtLeast(1), borderColor)
        }
        binding.statusOrbContainer.background = GradientDrawable().apply {
            shape = GradientDrawable.OVAL
            setColor(softBg)
            setStroke((1.2f * density).toInt().coerceAtLeast(1), borderColor)
        }
        binding.gateBadgePill.background = GradientDrawable().apply {
            shape = GradientDrawable.RECTANGLE
            cornerRadius = 999f * density
            setColor(softBg)
            setStroke((1f * density).toInt().coerceAtLeast(1), borderColor)
        }
        binding.gateBadgeDot.background = GradientDrawable().apply {
            shape = GradientDrawable.OVAL
            setColor(accentColor)
        }
        binding.gateBadgeText.setTextColor(accentColor)

        binding.gateStatusIcon.setImageResource(iconRes)
        binding.gateStatusIcon.setColorFilter(accentColor)
        binding.gateStatusIcon.visibility = if (showProgress) View.GONE else View.VISIBLE
        binding.gateProgress.visibility = if (showProgress) View.VISIBLE else View.GONE
    }

    private fun startOrbPulse() {
        if (!ValueAnimator.areAnimatorsEnabled()) return
        if (orbPulseAnimator?.isRunning == true) return
        orbPulseAnimator = ObjectAnimator.ofFloat(binding.statusOrbContainer, View.ALPHA, 1f, 0.58f).apply {
            duration = 900L
            repeatMode = ValueAnimator.REVERSE
            repeatCount = ValueAnimator.INFINITE
            start()
        }
    }

    private fun stopOrbPulse() {
        orbPulseAnimator?.cancel()
        orbPulseAnimator = null
        binding.statusOrbContainer.alpha = 1f
    }

    private fun captureDeepLinkFromIntent(intent: Intent?): String? {
        if (intent?.action != Intent.ACTION_VIEW) return null
        val allowed = TrustedOriginGuard.extractAllowedDeepLink(
            intentUrl = intent.dataString,
            trustedBaseUrl = serverConfigStore.getServerUrl()
        )
        if (allowed != null) {
            pendingTargetUrl = allowed
        }
        return allowed
    }

    private fun hasCameraPermission(): Boolean {
        return ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) ==
            PackageManager.PERMISSION_GRANTED
    }

    private fun launchCameraCaptureIntent() {
        try {
            val cacheDir = File(cacheDir, "camera").apply { if (!exists()) mkdirs() }
            val photoFile = File.createTempFile("capture_", ".jpg", cacheDir)
            val uri = FileProvider.getUriForFile(this, "$packageName.fileprovider", photoFile)
            pendingCameraCaptureUri = uri
            cameraCaptureLauncher.launch(uri)
        } catch (_: Exception) {
            pendingFilePathCallback?.onReceiveValue(null)
            pendingFilePathCallback = null
        }
    }

    private fun launchGalleryChooser(acceptTypes: Array<String>) {
        val resolved = AcceptTypeResolver.resolve(acceptTypes)
        val intent = Intent(Intent.ACTION_GET_CONTENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = resolved.primaryMimeType
            if (resolved.extraMimeTypes.isNotEmpty()) {
                putExtra(Intent.EXTRA_MIME_TYPES, resolved.extraMimeTypes)
            }
        }
        runCatching {
            fileChooserLauncher.launch(Intent.createChooser(intent, getString(R.string.app_name)))
        }.onFailure {
            pendingFilePathCallback?.onReceiveValue(null)
            pendingFilePathCallback = null
        }
    }

    private fun showDownloadSavedSnackbar(fileName: String, contentUri: Uri?, mimeType: String) {
        val snackbar = Snackbar.make(
            binding.rootContainer,
            getString(R.string.toast_download_saved, fileName),
            Snackbar.LENGTH_LONG
        )
        if (contentUri != null) {
            snackbar.setAction(R.string.action_open_file) {
                val viewIntent = Intent(Intent.ACTION_VIEW).apply {
                    setDataAndType(contentUri, mimeType)
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }
                runCatching { startActivity(viewIntent) }.onFailure {
                    Toast.makeText(this, R.string.toast_no_app_for_link, Toast.LENGTH_SHORT).show()
                }
            }
        }
        snackbar.show()
    }

    private fun openExternalUri(uri: Uri) {
        val scheme = uri.scheme?.lowercase()
        if (scheme != "http" && scheme != "https" && scheme != "tel" && scheme != "mailto") {
            return
        }
        runCatching {
            startActivity(Intent(Intent.ACTION_VIEW, uri))
        }.onFailure {
            Toast.makeText(this, R.string.toast_no_app_for_link, Toast.LENGTH_SHORT).show()
        }
    }

    private fun isSystemNightMode(): Boolean {
        val mask = resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK
        return mask == Configuration.UI_MODE_NIGHT_YES
    }

    private fun applySystemBarsForTheme(isLight: Boolean) {
        currentIsLightTheme = isLight
        val bgColor = ContextCompat.getColor(
            this,
            if (isLight) R.color.p_slate_100 else R.color.p_obsidian_950
        )
        binding.rootContainer.setBackgroundColor(bgColor)
        val controller = WindowCompat.getInsetsController(window, window.decorView)
        controller.isAppearanceLightStatusBars = isLight
        controller.isAppearanceLightNavigationBars = isLight
    }

    companion object {
        private const val JS_BRIDGE_NAME = "AndroidHost"
    }
}
