package com.espanol.lernen

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.View
import android.webkit.RenderProcessGoneDetail
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import com.espanol.lernen.notify.Reminders
import com.espanol.lernen.sync.SyncBridge
import com.espanol.lernen.tts.Speaker
import org.json.JSONArray
import org.json.JSONObject

/** Die Oberfläche ist dieselbe wie im Web; hier kommt nur hinzu, was ein Browser nicht kann. */
class MainActivity : ComponentActivity() {

    private lateinit var web: WebView
    private lateinit var root: FrameLayout
    private lateinit var speaker: Speaker
    private lateinit var sync: SyncBridge

    private var notificationCallback: String? = null
    private var fileCallback: ValueCallback<Array<Uri>>? = null
    private var textToSave: String? = null
    private var fullscreen: View? = null
    private var fullscreenCallback: WebChromeClient.CustomViewCallback? = null

    private val notificationPermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) {
        notificationCallback?.let { id -> callback(id, true, Reminders.allowed(this).toString()) }
        notificationCallback = null
    }

    private val openFile = registerForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        fileCallback?.onReceiveValue(if (uri == null) null else arrayOf(uri))
        fileCallback = null
    }

    private val saveFile = registerForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri ->
        val text = textToSave
        textToSave = null
        if (uri != null && text != null) runCatching { contentResolver.openOutputStream(uri)?.use { it.write(text.toByteArray()) } }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        speaker = Speaker(this)
        sync = SyncBridge(this) { event, payload -> js("window.appEvent && window.appEvent(${quote(event)}, ${quote(payload)})") }

        web = WebView(this)
        root = FrameLayout(this).apply { addView(web) }
        setContentView(root)
        applyDark(true)
        // Platz für Statusleiste, Navigationsleiste und Tastatur lassen
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime())
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            WindowInsetsCompat.CONSUMED
        }

        val loader = WebViewAssetLoader.Builder().addPathHandler("/", AppFiles(assets)).build()
        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = false
            allowContentAccess = false
        }
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                loader.shouldInterceptRequest(request.url)

            // Fremde Seiten öffnet der Browser; nur das eingebettete Videofenster darf in der Seite laden
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (!request.isForMainFrame || request.url.host == HOST) return false
                openExternal(request.url)
                return true
            }

            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                recreate()
                return true
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                fileCallback?.onReceiveValue(null)
                fileCallback = callback
                return runCatching { openFile.launch("*/*") }.onFailure { fileCallback = null }.isSuccess
            }

            override fun onShowCustomView(view: View, callback: CustomViewCallback) {
                closeFullscreen()
                fullscreen = view
                fullscreenCallback = callback
                web.visibility = View.GONE
                root.setBackgroundColor(Color.BLACK)
                root.addView(view, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
            }

            override fun onHideCustomView() = closeFullscreen()
        }
        connectBridge()

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (fullscreen != null) return closeFullscreen()
                web.evaluateJavascript("!!(window.appBack && window.appBack())") { handled ->
                    if (handled != "true") moveTaskToBack(true)
                }
            }
        })

        web.loadUrl("$ORIGIN/index.html")
        Reminders.schedule(this)
    }

    /**
     * Verbindung zur Oberfläche. Nur die eigene Seite bekommt sie (Herkunft und Hauptfenster werden geprüft),
     * nicht die eingebetteten Videofenster. Sehr alte WebViews ohne diese Technik laufen wie die Webseite.
     */
    private fun connectBridge() {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER) || !WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) return
        val own = setOf(ORIGIN)
        WebViewCompat.addWebMessageListener(web, "appNative", own) { _, message, _, isMainFrame, _ ->
            val a = runCatching { JSONArray(message.data) }.getOrNull()
            if (isMainFrame && a != null) runCatching { onCall(a.getString(0), a) }
        }
        WebViewCompat.addDocumentStartJavaScript(
            web,
            """
            if (window === window.top) {
              const b = { syncAvailable: () => ${sync.available}, hasVoice: () => true };
              for (const m of ['speak', 'stopSpeaking', 'syncStart', 'signIn', 'signOut', 'writeDoc', 'setReminder', 'requestNotifications', 'setDark', 'openUrl', 'saveFile'])
                b[m] = (...a) => appNative.postMessage(JSON.stringify([m, ...a]));
              window.AndroidBridge = b;
            }
            """.trimIndent(),
            own,
        )
    }

    /** Aufrufe der Oberfläche: a[0] ist der Name, danach die Werte. Läuft auf dem UI-Thread. */
    private fun onCall(name: String, a: JSONArray) {
        when (name) {
            "speak" -> {
                val list = JSONArray(a.getString(1))
                speaker.speak((0 until list.length()).map { list.getString(it) }.filter { it.isNotBlank() }, a.optDouble(2, 1.0).toFloat())
            }
            "stopSpeaking" -> speaker.stop()
            "syncStart" -> sync.start()
            "signIn" -> sync.signIn()
            "signOut" -> sync.signOut()
            "writeDoc" -> { val id = a.getString(1); sync.write(a.getString(2), a.getString(3)) { error -> callback(id, error == null, error.orEmpty()) } }
            "setReminder" -> Reminders.update(applicationContext, a.getString(1))
            "requestNotifications" -> {
                if (Build.VERSION.SDK_INT >= 33 && !Reminders.allowed(this)) {
                    notificationCallback = a.getString(1)
                    notificationPermission.launch(Manifest.permission.POST_NOTIFICATIONS)
                } else callback(a.getString(1), true, Reminders.allowed(this).toString())
            }
            "setDark" -> applyDark(a.getBoolean(1))
            "openUrl" -> openExternal(Uri.parse(a.getString(1)))
            "saveFile" -> { textToSave = a.getString(2); runCatching { saveFile.launch(a.getString(1)) } }
        }
    }

    private fun openExternal(uri: Uri) {
        if (uri.scheme == "https" || uri.scheme == "http") runCatching { startActivity(Intent(Intent.ACTION_VIEW, uri)) }
    }

    private fun closeFullscreen() {
        val view = fullscreen ?: return
        root.removeView(view)
        fullscreen = null
        web.visibility = View.VISIBLE
        fullscreenCallback?.onCustomViewHidden()
        fullscreenCallback = null
        applyDark(dark)
    }

    override fun onResume() {
        super.onResume()
        Reminders.cancelNotification(this)
    }

    override fun onStop() {
        speaker.stop()
        super.onStop()
    }

    override fun onDestroy() {
        sync.stop()
        speaker.shutdown()
        web.destroy()
        super.onDestroy()
    }

    private fun quote(s: String): String = JSONObject.quote(s)

    private fun js(code: String) = runOnUiThread { if (!isDestroyed) web.evaluateJavascript(code, null) }

    private fun callback(id: String, ok: Boolean, payload: String) =
        js("window.appCallback && window.appCallback(${quote(id)}, $ok, ${quote(payload)})")

    private var dark = true

    private fun applyDark(value: Boolean) {
        dark = value
        val color = Color.parseColor(if (dark) "#12130f" else "#fffcf5")
        root.setBackgroundColor(color)
        web.setBackgroundColor(color)
        WindowCompat.getInsetsController(window, window.decorView).apply {
            isAppearanceLightStatusBars = !dark
            isAppearanceLightNavigationBars = !dark
        }
    }

    private companion object {
        const val HOST = WebViewAssetLoader.DEFAULT_DOMAIN
        const val ORIGIN = "https://$HOST"
    }
}
