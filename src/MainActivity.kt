package com.evyap.likit

import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Message
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.HorizontalScrollView
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import android.window.OnBackInvokedDispatcher

private const val EXTRACT_JS = """
(function(){
  try {
    var sel = String(window.getSelection ? window.getSelection().toString() : '');
    var useSel = sel.trim().length > 20;
    var structured = [];
    function cellText(cell) {
      var input = cell.querySelector ? cell.querySelector('input') : null;
      return String((input && input.value) || cell.innerText || cell.textContent || '').replace(/\s+/g, ' ').trim();
    }
    if (!useSel) {
      Array.prototype.some.call(document.querySelectorAll('table'), function(table) {
        var rows = Array.prototype.slice.call(table.querySelectorAll('tr'));
        var headerIndex = -1, ingredientIndex = -1, percentIndex = -1;
        rows.some(function(row, index) {
          var cells = Array.prototype.slice.call(row.querySelectorAll('th,td'));
          var labels = cells.map(cellText);
          var i = labels.findIndex(function(label) { return /^(ingredient|flavor|flavour|aroma)$/i.test(label); });
          var p = labels.findIndex(function(label) { return /^(%|percent|percentage|flavou?r\s*%)$/i.test(label); });
          if (i >= 0 && p >= 0) { headerIndex = index; ingredientIndex = i; percentIndex = p; return true; }
          return false;
        });
        if (headerIndex < 0) return false;
        rows.slice(headerIndex + 1).forEach(function(row) {
          var cells = Array.prototype.slice.call(row.querySelectorAll('th,td'));
          if (cells.length <= Math.max(ingredientIndex, percentIndex)) return;
          var name = cellText(cells[ingredientIndex]);
          if (!name || /^(nicotine(?: juice)?|pg\b|vg\b|water\/vodka|total base|totals?|strength|flavou?r total)$/i.test(name)) return;
          var match = cellText(cells[percentIndex]).match(/\d+(?:[.,]\d+)?/);
          var pct = match ? parseFloat(match[0].replace(',', '.')) : 0;
          if (pct > 0 && pct <= 40) structured.push({name:name, pct:pct});
        });
        return structured.length > 0;
      });
    }
    var bodyText = document.body ? document.body.innerText : '';
    var txt = useSel ? sel : bodyText;
    var flavorText = useSel ? sel : (structured.length ? structured.map(function(f) { return f.name + ' ' + f.pct + '%'; }).join('\n') : bodyText);
    if (txt.length > 30000) txt = txt.substring(0, 30000);
    if (flavorText.length > 8000) flavorText = flavorText.substring(0, 8000);
    var h = document.querySelector('h1');
    var title = (h && h.innerText && h.innerText.trim()) || document.title;
    return JSON.stringify({url: location.href, host: location.hostname, title: title, text: txt, flavorText: flavorText, flavors: structured, fromStructured: !useSel && structured.length > 0, fromSel: useSel});
  } catch (e) {
    return JSON.stringify({url: location.href, host: location.hostname, title: document.title, text: '', fromSel: false});
  }
})()
"""

class MainActivity : Activity() {

    private lateinit var prefs: SharedPreferences
    private lateinit var app: WebView
    private lateinit var site: WebView
    private lateinit var sitePanel: LinearLayout
    private lateinit var chipRow: LinearLayout
    private lateinit var progress: ProgressBar
    private var siteVisible = false
    private var siteStarted = false

    private val sites = LinkedHashMap<String, String>()
    private val lastUrl = HashMap<String, String>()
    private var currentSite = "ELR"

    private fun dp(v: Int): Int = (v * resources.displayMetrics.density).toInt()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        prefs = getSharedPreferences("evyap", Context.MODE_PRIVATE)
        window.statusBarColor = Color.parseColor("#0A0908")
        window.navigationBarColor = Color.parseColor("#0C0A07")

        sites["ELR"] = "https://e-liquid-recipes.com/"
        sites["ATF"] = "https://alltheflavors.com/recipes?sort_order=rating"
        sites["Reddit"] = "https://old.reddit.com/r/DIY_eJuice/"
        sites["DIYorDIE"] = "https://diyordievaping.com/"
        loadCustomSites()

        buildUi()

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            onBackInvokedDispatcher.registerOnBackInvokedCallback(
                OnBackInvokedDispatcher.PRIORITY_DEFAULT
            ) { handleBack() }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun buildUi() {
        val root = FrameLayout(this)
        root.setBackgroundColor(Color.parseColor("#0A0908"))

        // --- uygulama (yerel HTML) ---
        app = WebView(this)
        app.setBackgroundColor(Color.parseColor("#0A0908"))
        app.settings.javaScriptEnabled = true
        app.settings.domStorageEnabled = true
        app.addJavascriptInterface(Bridge(), "Android")
        app.webViewClient = WebViewClient()
        app.loadUrl("file:///android_asset/index.html")
        root.addView(
            app,
            FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        )

        // --- site paneli ---
        sitePanel = LinearLayout(this)
        sitePanel.orientation = LinearLayout.VERTICAL
        sitePanel.setBackgroundColor(Color.parseColor("#0A0908"))
        sitePanel.visibility = View.GONE

        val scroll = HorizontalScrollView(this)
        scroll.isHorizontalScrollBarEnabled = false
        chipRow = LinearLayout(this)
        chipRow.orientation = LinearLayout.HORIZONTAL
        chipRow.setPadding(dp(6), dp(6), dp(6), dp(2))
        scroll.addView(chipRow)
        sitePanel.addView(
            scroll,
            LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            )
        )

        val actions = LinearLayout(this)
        actions.orientation = LinearLayout.HORIZONTAL
        actions.setPadding(dp(6), dp(2), dp(6), dp(4))
        actions.addView(smallBtn("◀ Geri", false) { if (site.canGoBack()) site.goBack() }, weightParams())
        actions.addView(smallBtn("↻", false) { site.reload() }, weightParams())
        actions.addView(smallBtn("✕ Uygulamaya Dön", false) { hideSites() }, weightParams())
        actions.addView(smallBtn("🌍", false) { openExternal() }, weightParams())
        actions.addView(
            smallBtn("💾 Reçeteyi Kaydet", true) { saveFromSite() },
            LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 2.2f).apply {
                setMargins(dp(3), 0, dp(3), 0)
            }
        )
        sitePanel.addView(
            actions,
            LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            )
        )

        progress = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal)
        progress.max = 100
        sitePanel.addView(
            progress,
            LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(3))
        )

        site = WebView(this)
        site.settings.javaScriptEnabled = true
        site.settings.domStorageEnabled = true
        site.settings.builtInZoomControls = true
        site.settings.displayZoomControls = false
        site.settings.loadWithOverviewMode = true
        site.settings.useWideViewPort = true
        site.settings.userAgentString = site.settings.userAgentString
            .replace("; wv", "")
            .replace("Version/4.0 ", "")
        CookieManager.getInstance().setAcceptCookie(true)
        CookieManager.getInstance().setAcceptThirdPartyCookies(site, true)
        site.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView?, url: String?): Boolean = false

            override fun onReceivedError(view: WebView?, request: WebResourceRequest?, error: WebResourceError?) {
                if (request != null && request.isForMainFrame) {
                    Toast.makeText(this@MainActivity, "Sayfa açılamadı: " + (error?.description ?: ""), Toast.LENGTH_LONG).show()
                }
            }

            override fun onReceivedHttpError(view: WebView?, request: WebResourceRequest?, errorResponse: WebResourceResponse?) {
                if (request != null && request.isForMainFrame && errorResponse != null && errorResponse.statusCode >= 400) {
                    Toast.makeText(this@MainActivity, "Site HTTP " + errorResponse.statusCode + " hatası verdi", Toast.LENGTH_LONG).show()
                }
            }
        }
        site.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                progress.progress = newProgress
                progress.visibility = if (newProgress >= 100) View.GONE else View.VISIBLE
            }

            override fun onCreateWindow(
                view: WebView?,
                isDialog: Boolean,
                isUserGesture: Boolean,
                resultMsg: Message?
            ): Boolean {
                val msg = resultMsg ?: return false
                val transport = msg.obj as? WebView.WebViewTransport ?: return false
                transport.webView = view
                msg.sendToTarget()
                return true
            }
        }
        sitePanel.addView(
            site,
            LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f)
        )
        root.addView(
            sitePanel,
            FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        )
        buildChips()

        setContentView(root)
    }

    private fun weightParams(): LinearLayout.LayoutParams =
        LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply {
            setMargins(dp(3), 0, dp(3), 0)
        }

    private fun smallBtn(text: String, primary: Boolean, onClick: () -> Unit): TextView {
        val t = TextView(this)
        t.text = text
        t.textSize = 13f
        t.gravity = Gravity.CENTER
        t.setPadding(dp(10), dp(9), dp(10), dp(9))
        t.setTextColor(if (primary) Color.parseColor("#111111") else Color.parseColor("#F5E7C8"))
        t.setBackgroundColor(if (primary) Color.parseColor("#FFB020") else Color.parseColor("#241A10"))
        t.setOnClickListener { onClick() }
        return t
    }

    private fun buildChips() {
        chipRow.removeAllViews()
        val custom = prefs.getString("customSites", "") ?: ""
        for ((name, url) in sites) {
            val c = smallBtn(name, name == currentSite) { openSite(name) }
            if (custom.contains(url)) {
                c.setOnLongClickListener {
                    val targetUrl = sites[name]
                    AlertDialog.Builder(this)
                        .setTitle("'$name' silinsin mi?")
                        .setPositiveButton("Sil") { _, _ ->
                            sites.remove(name)
                            val updated = custom.split("\n")
                                .map { it.trim() }
                                .filter { it.isNotEmpty() && it != targetUrl }
                                .joinToString("\n")
                            prefs.edit().putString("customSites", updated).apply()
                            buildChips()
                        }
                        .setNegativeButton("Vazgeç", null)
                        .show()
                    true
                }
            }
            chipRow.addView(
                c,
                LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT
                ).apply { setMargins(dp(3), 0, dp(3), 0) }
            )
        }
        val add = smallBtn("＋ Site ekle", false) { addCustomSite() }
        chipRow.addView(
            add,
            LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            ).apply { setMargins(dp(3), 0, dp(3), 0) }
        )
    }

    private fun openSite(name: String) {
        val cur = site.url
        if (siteStarted && cur != null) lastUrl[currentSite] = cur
        currentSite = name
        buildChips()
        site.loadUrl(lastUrl[name] ?: sites[name] ?: "https://e-liquid-recipes.com/")
        siteStarted = true
    }

    private fun openExternal() {
        val u = site.url
        if (u != null) {
            try {
                startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(u)))
            } catch (e: Exception) {
                Toast.makeText(this, "Tarayıcı açılamadı", Toast.LENGTH_SHORT).show()
            }
        }
    }

    fun showSites() {
        app.visibility = View.GONE
        sitePanel.visibility = View.VISIBLE
        siteVisible = true
        if (!siteStarted) openSite(currentSite)
    }

    fun hideSites() {
        sitePanel.visibility = View.GONE
        app.visibility = View.VISIBLE
        siteVisible = false
    }

    private fun saveFromSite() {
        site.evaluateJavascript(EXTRACT_JS) { res ->
            if (res == null || res == "null") {
                Toast.makeText(this, "Sayfa okunamadı", Toast.LENGTH_SHORT).show()
            } else {
                hideSites()
                app.evaluateJavascript("openFromSite(" + res + ")", null)
            }
        }
    }

    private fun addCustomSite() {
        val input = EditText(this)
        input.hint = "https://..."
        AlertDialog.Builder(this)
            .setTitle("Site adresi")
            .setView(input)
            .setPositiveButton("Ekle") { _, _ ->
                var u = input.text.toString().trim()
                if (u.isNotEmpty()) {
                    if (!u.startsWith("http")) u = "https://$u"
                    val host = u.removePrefix("https://")
                        .removePrefix("http://")
                        .removePrefix("www.")
                        .substringBefore("/")
                    sites[host] = u
                    val saved = prefs.getString("customSites", "") ?: ""
                    prefs.edit().putString("customSites", saved + u + "\n").apply()
                    openSite(host)
                }
            }
            .setNegativeButton("Vazgeç", null)
            .show()
    }

    private fun loadCustomSites() {
        val saved = prefs.getString("customSites", "") ?: ""
        for (line in saved.split("\n")) {
            val u = line.trim()
            if (u.isNotEmpty()) {
                val host = u.removePrefix("https://")
                    .removePrefix("http://")
                    .removePrefix("www.")
                    .substringBefore("/")
                sites[host] = u
            }
        }
    }

    private fun handleBack() {
        if (siteVisible) {
            if (site.canGoBack()) site.goBack() else hideSites()
            return
        }
        app.evaluateJavascript("A.back()") { r ->
            if (r != "true") finish()
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            handleBack()
        } else {
            super.onBackPressed()
        }
    }

    inner class Bridge {
        @JavascriptInterface
        fun load(key: String): String = prefs.getString("d_$key", "") ?: ""

        @JavascriptInterface
        fun save(key: String, value: String) {
            prefs.edit().putString("d_$key", value).apply()
        }

        @JavascriptInterface
        fun copy(text: String) {
            runOnUiThread {
                val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                cm.setPrimaryClip(ClipData.newPlainText("evyap", text))
            }
        }

        @JavascriptInterface
        fun openUrl(url: String) {
            runOnUiThread {
                this@MainActivity.showSites()
                siteStarted = true
                site.loadUrl(url)
            }
        }

        @JavascriptInterface
        fun showSites() {
            runOnUiThread { this@MainActivity.showSites() }
        }
    }
}

