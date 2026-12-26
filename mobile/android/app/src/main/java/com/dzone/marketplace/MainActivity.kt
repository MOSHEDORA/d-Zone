package com.dzone.marketplace

import android.Manifest
import android.annotation.SuppressLint
import android.app.AlertDialog
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Color
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Message
import android.provider.MediaStore
import android.view.HapticFeedbackConstants
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.GeolocationPermissions
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.RenderProcessGoneDetail
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class MainActivity : AppCompatActivity() {

    private lateinit var rootContainer: FrameLayout
    private lateinit var swipeRefresh: SmartSwipeRefreshLayout
    private lateinit var webView: WebView
    private lateinit var popupContainer: LinearLayout
    private lateinit var popupTitle: TextView
    private lateinit var popupCloseButton: Button
    private lateinit var popupWebViewSlot: FrameLayout
    private lateinit var progressBar: ProgressBar
    private lateinit var splashOverlay: LinearLayout
    private lateinit var splashStatusText: TextView
    private lateinit var offlineOverlay: LinearLayout
    private lateinit var offlineTitle: TextView
    private lateinit var offlineSubtitle: TextView
    private lateinit var offlineUrlText: TextView
    private lateinit var retryButton: Button
    private lateinit var serverSettingsButton: Button

    private var popupWebView: WebView? = null
    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private var pendingCameraPhotoUri: Uri? = null
    private var pendingGeoOrigin: String? = null
    private var pendingGeoCallback: GeolocationPermissions.Callback? = null

    private var hasCompletedInitialLoad = false
    private var mainFrameLoadFailed = false
    private var lastBackPressAt = 0L

    private val prefs by lazy {
        getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    }

    private val locationPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { grants ->
        val granted = grants[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
            grants[Manifest.permission.ACCESS_COARSE_LOCATION] == true
        pendingGeoCallback?.invoke(pendingGeoOrigin, granted, false)
        pendingGeoCallback = null
        pendingGeoOrigin = null
    }

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val callback = filePathCallback ?: return@registerForActivityResult
        filePathCallback = null

        val uris = mutableListOf<Uri>()
        if (result.resultCode == RESULT_OK) {
            val data = result.data
            if (data?.clipData != null) {
                val count = data.clipData!!.itemCount
                for (i in 0 until count) {
                    data.clipData!!.getItemAt(i).uri?.let { uris.add(it) }
                }
            } else if (data?.data != null) {
                uris.add(data.data!!)
            } else if (pendingCameraPhotoUri != null) {
                uris.add(pendingCameraPhotoUri!!)
            }
        }
        pendingCameraPhotoUri = null
        callback.onReceiveValue(if (uris.isEmpty()) null else uris.toTypedArray())
    }

    private val cameraPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { _ ->
        openFileChooserIntent(includeCamera = hasCameraPermission())
    }

    private var pendingFileChooserParams: WebChromeClient.FileChooserParams? = null
    private var networkCallback: ConnectivityManager.NetworkCallback? = null

    inner class DZoneNativeBridge {
        @JavascriptInterface
        fun setStatusBarColor(hex: String) {
            runOnUiThread {
                try {
                    val color = Color.parseColor(hex)
                    @Suppress("DEPRECATION")
                    window.statusBarColor = color
                    rootContainer.setBackgroundColor(color)
                } catch (_: Exception) {
                }
            }
        }

        @JavascriptInterface
        fun vibrateTap() {
            runOnUiThread {
                rootContainer.performHapticFeedback(
                    HapticFeedbackConstants.CLOCK_TICK,
                    HapticFeedbackConstants.FLAG_IGNORE_GLOBAL_SETTING
                )
            }
        }

        @JavascriptInterface
        fun setOverlayOpen(isOpen: Boolean) {
            swipeRefresh.overlayBlocked = isOpen
        }

        @JavascriptInterface
        fun setRefreshEnabled(enabled: Boolean) {
            runOnUiThread {
                swipeRefresh.isEnabled = enabled
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        rootContainer = findViewById(R.id.rootContainer)
        swipeRefresh = findViewById(R.id.swipeRefresh)
        webView = findViewById(R.id.webView)
        popupContainer = findViewById(R.id.popupContainer)
        popupTitle = findViewById(R.id.popupTitle)
        popupCloseButton = findViewById(R.id.popupCloseButton)
        popupWebViewSlot = findViewById(R.id.popupWebViewSlot)
        progressBar = findViewById(R.id.progressBar)
        splashOverlay = findViewById(R.id.splashOverlay)
        splashStatusText = findViewById(R.id.splashStatusText)
        offlineOverlay = findViewById(R.id.offlineOverlay)
        offlineTitle = findViewById(R.id.offlineTitle)
        offlineSubtitle = findViewById(R.id.offlineSubtitle)
        offlineUrlText = findViewById(R.id.offlineUrlText)
        retryButton = findViewById(R.id.retryButton)
        serverSettingsButton = findViewById(R.id.serverSettingsButton)

        // Keep content clear of status bar, gesture nav bar, AND soft keyboard on Android 15+
        ViewCompat.setOnApplyWindowInsetsListener(rootContainer) { view, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.ime())
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            insets
        }

        popupCloseButton.setOnClickListener {
            closePopupWindow()
        }

        configureWebView(webView)
        configureSwipeRefresh()
        configureOfflineButtons()
        configureBackHandling()
        registerNetworkMonitor()

        val initialUrl = resolveStartUrl(intent)
        if (isNetworkAvailable()) {
            loadStoreUrl(initialUrl)
        } else {
            showOfflineScreen(
                title = getString(R.string.offline_title),
                subtitle = getString(R.string.offline_subtitle)
            )
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        val deepUrl = extractDeepLinkUrl(intent)
        if (deepUrl != null && isNetworkAvailable()) {
            loadStoreUrl(deepUrl)
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureWebView(target: WebView) {
        val cookies = CookieManager.getInstance()
        cookies.setAcceptCookie(true)
        cookies.setAcceptThirdPartyCookies(target, true)

        val settings = target.settings
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.setGeolocationEnabled(true)
        settings.loadsImagesAutomatically = true
        settings.mediaPlaybackRequiresUserGesture = false
        settings.useWideViewPort = true
        settings.loadWithOverviewMode = true
        settings.setSupportZoom(false)
        settings.builtInZoomControls = false
        settings.displayZoomControls = false
        settings.allowFileAccess = true
        settings.allowContentAccess = true
        settings.javaScriptCanOpenWindowsAutomatically = true
        settings.setSupportMultipleWindows(true)
        settings.mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
        settings.textZoom = 100
        settings.cacheMode = if (isNetworkAvailable()) {
            WebSettings.LOAD_DEFAULT
        } else {
            WebSettings.LOAD_CACHE_ELSE_NETWORK
        }

        // Remove "; wv" token so Google Sign-In & Razorpay recognize a modern mobile browser
        val defaultUa = settings.userAgentString ?: ""
        val cleanUa = defaultUa.replace("; wv", "").trim()
        settings.userAgentString = "$cleanUa DZoneAndroid/${BuildConfig.VERSION_NAME}"

        // Leave layerType as NONE so Android WebView uses its native tile GPU compositor smoothly
        target.isVerticalScrollBarEnabled = true
        target.isHorizontalScrollBarEnabled = false
        target.scrollBarStyle = View.SCROLLBARS_INSIDE_OVERLAY
        target.addJavascriptInterface(DZoneNativeBridge(), "DZoneNative")

        target.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                return handleUrlNavigation(request.url)
            }

            @Deprecated("Deprecated in Java")
            override fun shouldOverrideUrlLoading(view: WebView, url: String): Boolean {
                return handleUrlNavigation(Uri.parse(url))
            }

            override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) {
                super.onPageStarted(view, url, favicon)
                mainFrameLoadFailed = false
                if (hasCompletedInitialLoad) {
                    progressBar.visibility = View.VISIBLE
                }
            }

            override fun onPageFinished(view: WebView, url: String?) {
                super.onPageFinished(view, url)
                swipeRefresh.isRefreshing = false
                progressBar.visibility = View.GONE
                CookieManager.getInstance().flush()
                injectOverlayScrollObserver(view)

                if (!mainFrameLoadFailed) {
                    offlineOverlay.visibility = View.GONE
                    hasCompletedInitialLoad = true
                    hideSplashOverlay()
                }
            }

            override fun onReceivedError(
                view: WebView,
                request: WebResourceRequest,
                error: WebResourceError
            ) {
                super.onReceivedError(view, request, error)
                if (request.isForMainFrame) {
                    mainFrameLoadFailed = true
                    swipeRefresh.isRefreshing = false
                    progressBar.visibility = View.GONE
                    hideSplashOverlay()
                    showOfflineScreen(
                        title = "Unable to reach D-Zone",
                        subtitle = "Could not sync with the live store (${error.description}). Tap Retry or check your Server URL."
                    )
                }
            }

            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    Toast.makeText(
                        this@MainActivity,
                        "Refreshing D-Zone...",
                        Toast.LENGTH_SHORT
                    ).show()
                    recreate()
                    return true
                }
                return super.onRenderProcessGone(view, detail)
            }
        }

        target.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView, newProgress: Int) {
                super.onProgressChanged(view, newProgress)
                if (hasCompletedInitialLoad) {
                    progressBar.progress = newProgress
                    progressBar.visibility = if (newProgress in 1..99) View.VISIBLE else View.GONE
                } else {
                    splashStatusText.text = when {
                        newProgress < 40 -> "Connecting to D-Zone cloud..."
                        newProgress < 80 -> "Syncing products, cart & orders..."
                        else -> "Almost ready..."
                    }
                    if (newProgress >= 90 && !mainFrameLoadFailed) {
                        hideSplashOverlay()
                    }
                }
            }

            override fun onGeolocationPermissionsShowPrompt(
                origin: String,
                callback: GeolocationPermissions.Callback
            ) {
                if (!isTrustedOrigin(origin)) {
                    callback.invoke(origin, false, false)
                    return
                }
                if (hasLocationPermission()) {
                    callback.invoke(origin, true, false)
                } else {
                    pendingGeoOrigin = origin
                    pendingGeoCallback = callback
                    locationPermissionLauncher.launch(
                        arrayOf(
                            Manifest.permission.ACCESS_FINE_LOCATION,
                            Manifest.permission.ACCESS_COARSE_LOCATION
                        )
                    )
                }
            }

            override fun onPermissionRequest(request: PermissionRequest) {
                if (isTrustedOrigin(request.origin.toString())) {
                    request.grant(request.resources)
                } else {
                    request.deny()
                }
            }

            override fun onShowFileChooser(
                webView: WebView,
                callback: ValueCallback<Array<Uri>>,
                fileChooserParams: FileChooserParams
            ): Boolean {
                filePathCallback?.onReceiveValue(null)
                filePathCallback = callback
                pendingFileChooserParams = fileChooserParams

                val acceptsImages = fileChooserParams.acceptTypes.any {
                    it.isBlank() || it.contains("image", ignoreCase = true) || it == "*/*"
                }
                if (acceptsImages && !hasCameraPermission()) {
                    cameraPermissionLauncher.launch(Manifest.permission.CAMERA)
                } else {
                    openFileChooserIntent(includeCamera = acceptsImages && hasCameraPermission())
                }
                return true
            }

            override fun onCreateWindow(
                view: WebView,
                isDialog: Boolean,
                isUserGesture: Boolean,
                resultMsg: Message
            ): Boolean {
                val popup = WebView(this@MainActivity).apply {
                    layoutParams = FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT
                    )
                }
                configurePopupWebView(popup)
                popupTitle.text = "Secure Sign-In / Payment"
                popupWebViewSlot.removeAllViews()
                popupWebViewSlot.addView(popup)
                popupContainer.visibility = View.VISIBLE
                swipeRefresh.overlayBlocked = true
                popupWebView = popup

                val transport = resultMsg.obj as? WebView.WebViewTransport ?: return false
                transport.webView = popup
                resultMsg.sendToTarget()
                return true
            }

            override fun onCloseWindow(window: WebView) {
                closePopupWindow()
            }
        }
    }

    /**
     * Watches body overflow changes (modals, CartDrawer, WishlistDrawer, sidebar, auth sheet)
     * and notifies SmartSwipeRefreshLayout immediately so pulling down inside overlays never reloads.
     */
    private fun injectOverlayScrollObserver(view: WebView) {
        val js = """
            (function() {
              if (window.__dzoneObserverAttached) return;
              window.__dzoneObserverAttached = true;
              function sync() {
                try {
                  var locked = !!window.__dzoneHasOpenOverlay || document.body.style.overflow === 'hidden';
                  if (window.DZoneNative && window.DZoneNative.setOverlayOpen) {
                    window.DZoneNative.setOverlayOpen(locked);
                  }
                } catch (e) {}
              }
              var mo = new MutationObserver(sync);
              if (document.body) {
                mo.observe(document.body, { attributes: true, attributeFilter: ['style', 'class'] });
              }
              document.addEventListener('touchstart', sync, { passive: true });
              sync();
            })();
        """.trimIndent()
        view.evaluateJavascript(js, null)
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configurePopupWebView(popup: WebView) {
        val cookies = CookieManager.getInstance()
        cookies.setAcceptThirdPartyCookies(popup, true)
        popup.settings.javaScriptEnabled = true
        popup.settings.domStorageEnabled = true
        popup.settings.javaScriptCanOpenWindowsAutomatically = true
        popup.settings.setSupportMultipleWindows(false)
        popup.settings.userAgentString = webView.settings.userAgentString

        popup.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val uri = request.url
                if (isExternalScheme(uri)) {
                    openExternalUri(uri)
                    return true
                }
                return false
            }

            override fun onPageFinished(view: WebView, url: String?) {
                super.onPageFinished(view, url)
                val title = view.title?.takeIf { it.isNotBlank() } ?: "Secure Sign-In / Payment"
                popupTitle.text = title
            }
        }
        popup.webChromeClient = object : WebChromeClient() {
            override fun onReceivedTitle(view: WebView, title: String?) {
                if (!title.isNullOrBlank()) {
                    popupTitle.text = title
                }
            }

            override fun onCloseWindow(window: WebView) {
                closePopupWindow()
            }
        }
    }

    private fun closePopupWindow() {
        popupWebView?.let { popup ->
            popupWebViewSlot.removeView(popup)
            popup.destroy()
        }
        popupWebView = null
        popupContainer.visibility = View.GONE
        swipeRefresh.overlayBlocked = false
        CookieManager.getInstance().flush()
    }

    private fun configureSwipeRefresh() {
        swipeRefresh.setColorSchemeResources(
            R.color.dzone_crimson,
            R.color.dzone_gold,
            R.color.dzone_emerald
        )
        swipeRefresh.setProgressBackgroundColorSchemeResource(R.color.dzone_cream)
        swipeRefresh.setDistanceToTriggerSync((resources.displayMetrics.density * 140).toInt())
        swipeRefresh.setOnChildScrollUpCallback { _, _ ->
            popupWebView != null ||
                swipeRefresh.overlayBlocked ||
                webView.scrollY > 0 ||
                webView.canScrollVertically(-1)
        }
        swipeRefresh.setOnRefreshListener {
            if (isNetworkAvailable()) {
                webView.settings.cacheMode = WebSettings.LOAD_DEFAULT
                webView.reload()
            } else {
                swipeRefresh.isRefreshing = false
                showOfflineScreen(
                    title = getString(R.string.offline_title),
                    subtitle = getString(R.string.offline_subtitle)
                )
            }
        }
    }

    private fun configureOfflineButtons() {
        retryButton.setOnClickListener {
            if (isNetworkAvailable()) {
                offlineOverlay.visibility = View.GONE
                val target = webView.url?.takeIf { it.startsWith("http") } ?: getConfiguredBaseUrl()
                loadStoreUrl(target)
            } else {
                Toast.makeText(this, "Still offline. Check Wi-Fi or mobile data.", Toast.LENGTH_SHORT).show()
            }
        }
        serverSettingsButton.setOnClickListener {
            showServerUrlDialog()
        }
    }

    private fun configureBackHandling() {
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (popupWebView != null) {
                    if (popupWebView?.canGoBack() == true) {
                        popupWebView?.goBack()
                    } else {
                        closePopupWindow()
                    }
                    return
                }
                // Let the SPA close drawers/modals/sub-screens cleanly before exiting
                webView.evaluateJavascript(
                    "(function(){ try { return window.__dzoneHandleBack ? !!window.__dzoneHandleBack() : false; } catch(e) { return false; } })()"
                ) { result ->
                    if (result == "true") {
                        return@evaluateJavascript
                    }
                    if (webView.canGoBack()) {
                        webView.goBack()
                        return@evaluateJavascript
                    }
                    val now = System.currentTimeMillis()
                    if (now - lastBackPressAt < 2000) {
                        finish()
                    } else {
                        lastBackPressAt = now
                        Toast.makeText(
                            this@MainActivity,
                            getString(R.string.press_back_again),
                            Toast.LENGTH_SHORT
                        ).show()
                    }
                }
            }
        })
    }

    private fun registerNetworkMonitor() {
        val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        val request = NetworkRequest.Builder()
            .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
            .build()
        val callback = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) {
                runOnUiThread {
                    if (offlineOverlay.visibility == View.VISIBLE) {
                        offlineOverlay.visibility = View.GONE
                        val target = webView.url?.takeIf { it.startsWith("http") }
                            ?: getConfiguredBaseUrl()
                        loadStoreUrl(target)
                    }
                }
            }
        }
        networkCallback = callback
        try {
            cm.registerNetworkCallback(request, callback)
        } catch (_: Exception) {
        }
    }

    private fun handleUrlNavigation(uri: Uri): Boolean {
        val scheme = uri.scheme?.lowercase(Locale.ROOT) ?: return false

        if (isExternalScheme(uri)) {
            openExternalUri(uri)
            return true
        }

        if (scheme == "http" || scheme == "https") {
            val host = uri.host?.lowercase(Locale.ROOT) ?: ""
            val baseHost = Uri.parse(getConfiguredBaseUrl()).host?.lowercase(Locale.ROOT) ?: ""
            val allowedInWebView = host == baseHost ||
                host.endsWith(".onrender.com") ||
                host.endsWith(".razorpay.com") ||
                host.endsWith(".google.com") ||
                host.endsWith(".googleapis.com") ||
                host.endsWith(".gstatic.com") ||
                host == "accounts.google.com" ||
                host.endsWith(".openstreetmap.org")

            if (!allowedInWebView) {
                openExternalUri(uri)
                return true
            }
            return false
        }

        return false
    }

    private fun isExternalScheme(uri: Uri): Boolean {
        val scheme = uri.scheme?.lowercase(Locale.ROOT) ?: return false
        return scheme in setOf(
            "upi", "tez", "phonepe", "paytmmp", "bhim", "credpay",
            "tel", "mailto", "sms", "whatsapp", "geo", "intent", "market"
        )
    }

    private fun openExternalUri(uri: Uri) {
        try {
            val intent = if (uri.scheme.equals("intent", ignoreCase = true)) {
                Intent.parseUri(uri.toString(), Intent.URI_INTENT_SCHEME)
            } else {
                Intent(Intent.ACTION_VIEW, uri)
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            startActivity(intent)
        } catch (_: ActivityNotFoundException) {
            Toast.makeText(
                this,
                "No app installed to handle this action (${uri.scheme}).",
                Toast.LENGTH_SHORT
            ).show()
        } catch (_: Exception) {
            Toast.makeText(this, "Unable to open external link.", Toast.LENGTH_SHORT).show()
        }
    }

    private fun openFileChooserIntent(includeCamera: Boolean) {
        val params = pendingFileChooserParams
        val allowMultiple = params?.mode == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE

        val contentIntent = Intent(Intent.ACTION_GET_CONTENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            val accept = params?.acceptTypes?.firstOrNull { it.isNotBlank() } ?: "*/*"
            type = if (accept.contains(",")) "*/*" else accept
            if (allowMultiple) {
                putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
            }
        }

        val initialIntents = mutableListOf<Intent>()
        if (includeCamera) {
            createCameraCaptureIntent()?.let { initialIntents.add(it) }
        }

        val chooser = Intent.createChooser(contentIntent, "Select file or photo").apply {
            if (initialIntents.isNotEmpty()) {
                putExtra(Intent.EXTRA_INITIAL_INTENTS, initialIntents.toTypedArray())
            }
        }

        try {
            fileChooserLauncher.launch(chooser)
        } catch (_: Exception) {
            filePathCallback?.onReceiveValue(null)
            filePathCallback = null
            pendingCameraPhotoUri = null
            Toast.makeText(this, "Unable to open file picker.", Toast.LENGTH_SHORT).show()
        }
    }

    private fun createCameraCaptureIntent(): Intent? {
        return try {
            val photoDir = File(cacheDir, "camera_photos").apply { mkdirs() }
            val stamp = SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(Date())
            val photoFile = File(photoDir, "DZONE_$stamp.jpg")
            val uri = FileProvider.getUriForFile(
                this,
                "${BuildConfig.APPLICATION_ID}.fileprovider",
                photoFile
            )
            pendingCameraPhotoUri = uri
            Intent(MediaStore.ACTION_IMAGE_CAPTURE).apply {
                putExtra(MediaStore.EXTRA_OUTPUT, uri)
                addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
            }
        } catch (_: Exception) {
            pendingCameraPhotoUri = null
            null
        }
    }

    private fun showServerUrlDialog() {
        val input = EditText(this).apply {
            setText(getConfiguredBaseUrl())
            hint = BuildConfig.DEFAULT_APP_URL
            setSingleLine(true)
            setPadding(48, 32, 48, 32)
        }
        AlertDialog.Builder(this)
            .setTitle("D-Zone Server URL")
            .setMessage("Default connects to the live D-Zone cloud so all devices stay in sync. Change only for a custom deployment.")
            .setView(input)
            .setPositiveButton("Save & Connect") { _, _ ->
                val raw = input.text.toString().trim().trimEnd('/')
                val normalized = when {
                    raw.isBlank() -> BuildConfig.DEFAULT_APP_URL
                    raw.startsWith("http://") || raw.startsWith("https://") -> raw
                    else -> "https://$raw"
                }
                prefs.edit().putString(KEY_SERVER_URL, normalized).apply()
                offlineOverlay.visibility = View.GONE
                loadStoreUrl(normalized)
            }
            .setNeutralButton("Reset Default") { _, _ ->
                prefs.edit().remove(KEY_SERVER_URL).apply()
                offlineOverlay.visibility = View.GONE
                loadStoreUrl(BuildConfig.DEFAULT_APP_URL)
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun loadStoreUrl(url: String) {
        offlineUrlText.text = url
        webView.settings.cacheMode = if (isNetworkAvailable()) {
            WebSettings.LOAD_DEFAULT
        } else {
            WebSettings.LOAD_CACHE_ELSE_NETWORK
        }
        webView.loadUrl(url)
    }

    private fun hideSplashOverlay() {
        if (splashOverlay.visibility == View.VISIBLE) {
            splashOverlay.animate()
                .alpha(0f)
                .setDuration(220L)
                .withEndAction {
                    splashOverlay.visibility = View.GONE
                    splashOverlay.alpha = 1f
                }
                .start()
        }
    }

    private fun showOfflineScreen(title: String, subtitle: String) {
        hideSplashOverlay()
        offlineTitle.text = title
        offlineSubtitle.text = subtitle
        offlineUrlText.text = getConfiguredBaseUrl()
        offlineOverlay.visibility = View.VISIBLE
    }

    private fun getConfiguredBaseUrl(): String {
        return prefs.getString(KEY_SERVER_URL, BuildConfig.DEFAULT_APP_URL)
            ?.takeIf { it.isNotBlank() }
            ?: BuildConfig.DEFAULT_APP_URL
    }

    private fun resolveStartUrl(intent: Intent?): String {
        return extractDeepLinkUrl(intent) ?: getConfiguredBaseUrl()
    }

    private fun extractDeepLinkUrl(intent: Intent?): String? {
        val data = intent?.data ?: return null
        return when (data.scheme?.lowercase(Locale.ROOT)) {
            "https", "http" -> data.toString()
            "dzone" -> {
                val path = listOfNotNull(data.host, data.path?.trimStart('/'))
                    .filter { it.isNotBlank() }
                    .joinToString("/")
                val query = data.encodedQuery?.let { "?$it" } ?: ""
                if (path.isBlank()) getConfiguredBaseUrl()
                else "${getConfiguredBaseUrl()}/$path$query"
            }
            else -> null
        }
    }

    private fun isTrustedOrigin(origin: String): Boolean {
        val uri = Uri.parse(origin)
        val host = uri.host?.lowercase(Locale.ROOT) ?: return false
        val baseHost = Uri.parse(getConfiguredBaseUrl()).host?.lowercase(Locale.ROOT) ?: ""
        return host == baseHost || host.endsWith(".onrender.com")
    }

    private fun hasLocationPermission(): Boolean {
        return ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.ACCESS_FINE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED || ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.ACCESS_COARSE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
    }

    private fun hasCameraPermission(): Boolean {
        return ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.CAMERA
        ) == PackageManager.PERMISSION_GRANTED
    }

    private fun isNetworkAvailable(): Boolean {
        val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        val active = cm.activeNetwork ?: return false
        val caps = cm.getNetworkCapabilities(active) ?: return false
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    }

    override fun onResume() {
        super.onResume()
        webView.onResume()
    }

    override fun onPause() {
        CookieManager.getInstance().flush()
        webView.onPause()
        super.onPause()
    }

    override fun onDestroy() {
        networkCallback?.let { cb ->
            try {
                val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
                cm.unregisterNetworkCallback(cb)
            } catch (_: Exception) {
            }
        }
        closePopupWindow()
        webView.destroy()
        super.onDestroy()
    }

    companion object {
        private const val PREFS_NAME = "dzone_mobile_prefs"
        private const val KEY_SERVER_URL = "server_base_url"
    }
}
