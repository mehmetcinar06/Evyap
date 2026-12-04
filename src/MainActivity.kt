
package com.evyap.likit

import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.SharedPreferences
import android.graphics.Color
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.HorizontalScrollView
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast

private const val EXTRACT_JS = """
(function(){
  try {
    var sel = String(window.getSelection ? window.getSelection().toString() : '');
    var useSel = sel.trim().length > 20;
    var txt = useSel ? sel : (document.body ? document.body.innerText : '');
    if (txt.length > 30000) txt = txt.substring(0, 30000);
    var h = document.querySelector('h1');
    var title = (h && h.innerText && h.innerText.trim()) || document.title;
    return JSON.stringify({url: location.href, host: location.hostname, title: title, text: txt, fromSel: useSel});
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
    private lateinit var bottomNav: LinearLayout

    private val tabViews = ArrayList<TextView>()
    private val tabPages = listOf("home", "coll", "site", "steep", "stock")
    private val tabLabels = listOf(
        "⌂\nAna Sayfa",
        "📚\nKoleksiyon",
        "🌐\nSiteler",
        "⏳\nDemlenme",
        "📦\nStok"
    )

    private val sites = LinkedHashMap<String, String>()
    private val lastUrl = HashMap<String, String>()
    private var currentSite = "ELR"
    private var currentTab = 0
    private var pageReady = false
    private var siteStarted = false

    private fun dp(v: Int): Int =
        (v * resources.displayMetrics.density).toInt()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        prefs = getSharedPreferences("evyap", Context.MODE_PRIVATE)

        window.statusBarColor = Color.parseColor("#0F1115")
        window.navigationBarColor = Color.parseColor("#171A21")

        sites["ELR"] = "https://e-liquid-recipes.com/"
        sites["ATF"] = "https://alltheflavors.com/recipes?sort_order=rating"
        sites["Reddit"] = "https://old.reddit.com/r/DIY_eJuice/"
        sites["DIYorDIE"] = "https://diyordievaping.com/"

        loadCustomSites()
        buildUi()
        selectTab(0)
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun buildUi() {

        val root = LinearLayout(this)
        root.orientation = LinearLayout.VERTICAL
        root.setBackgroundColor(Color.parseColor("#0F1115"))

        val content = FrameLayout(this)

        root.addView(
            content,
            LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                0,
                1f
            )
        )

        // Ana uygulama WebView
        app = WebView(this)
        app.setBackgroundColor(Color.parseColor("#0F1115"))
        app.settings.javaScriptEnabled = true
        app.settings.domStorageEnabled = true
        app.addJavascriptInterface(Bridge(), "Android")

        app.webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView?, url: String?) {
                pageReady = true
            }
        }

        app.loadUrl("file:///android_asset/index.html")

        content.addView(
            app,
            FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        )

        // Site paneli
        sitePanel = LinearLayout(this)
        sitePanel.orientation = LinearLayout.VERTICAL
        sitePanel.setBackgroundColor(Color.parseColor("#0F1115"))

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

        actions.addView(
            smallBtn("◀ Geri", false) {
                if (site.canGoBack()) site.goBack()
            },
            weightParams()
        )

        actions.addView(
            smallBtn("↻", false) {
                site.reload()
            },
            weightParams()
        )

        actions.addView(
            smallBtn("💾 Reçeteyi Kaydet", true) {
                saveFromSite()
            },
            LinearLayout.LayoutParams(
                0,
                ViewGroup.LayoutParams.WRAP_CONTENT,
                2.2f
            ).apply {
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

        progress = ProgressBar(
            this,
            null,
            android.R.attr.progressBarStyleHorizontal
        )

        progress.max = 100

        sitePanel.addView(
            progress,
            LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                dp(3)
            )
        )

        site = WebView(this)

        site.settings.javaScriptEnabled = true
        site.settings.domStorageEnabled = true
        site.settings.builtInZoomControls = true
        site.settings.displayZoomControls = false
        site.settings.loadWithOverviewMode = true
        site.settings.useWideViewPort = true
        site.settings.javaScriptCanOpenWindowsAutomatically = true
        site.settings.setSupportMultipleWindows(true)
        site.settings.loadsImagesAutomatically = true

        // WebView kullanıcı aracısı
        site.settings.userAgentString =
            site.settings.userAgentString
                .replace("; wv", "")
                .replace("Version/4.0 ", "")

        CookieManager.getInstance().setAcceptCookie(true)
        CookieManager.getInstance().setAcceptThirdPartyCookies(site, true)

        site.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(
                view: WebView?,
                url: String?
            ): Boolean = false
        }

        site.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(
                view: WebView?,
                newProgress: Int
            ) {
                progress.progress = newProgress
                progress.visibility =
                    if (newProgress >= 100) View.GONE else View.VISIBLE
            }
        }

        sitePanel.addView(
            site,
            LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                0,
                1f
            )
        )

        content.addView(
            sitePanel,
            FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        )

        buildChips()

        // Alt navigasyon
        val bar = LinearLayout(this)
        bottomNav = bar
        bar.orientation = LinearLayout.HORIZONTAL
        bar.setBackgroundColor(Color.parseColor("#171A21"))
        bar.visibility = View.GONE

        for (i in tabLabels.indices) {
            val t = TextView(this)
            t.text = tabLabels[i]
            t.textSize = 11f
            t.gravity = Gravity.CENTER
            t.setPadding(0, dp(8), 0, dp(8))

            t.setOnClickListener {
                bottomNav.visibility = View.VISIBLE
                selectTab(i)
            }

            tabViews.add(t)

            bar.addView(
                t,
                LinearLayout.LayoutParams(
                    0,
                    ViewGroup.LayoutParams.WRAP_CONTENT,
                    1f
                )
            )
        }

        root.addView(
            bar,
            LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            )
        )

        setContentView(root)
    }

    private fun weightParams(): LinearLayout.LayoutParams =
        LinearLayout.LayoutParams(
            0,
            ViewGroup.LayoutParams.WRAP_CONTENT,
            1f
        ).apply {
            setMargins(dp(3), 0, dp(3), 0)
        }

    private fun smallBtn(
        text: String,
        primary: Boolean,
        onClick: () -> Unit
    ): TextView {

        val t = TextView(this)
        t.text = text
        t.textSize = 13f
        t.gravity = Gravity.CENTER
        t.setPadding(dp(10), dp(9), dp(10), dp(9))

        t.setTextColor(
            if (primary) Color.parseColor("#111111")
            else Color.parseColor("#E8EAF0")
        )

        t.setBackgroundColor(
            if (primary) Color.parseColor("#FFB020")
            else Color.parseColor("#242936")
        )

        t.setOnClickListener { onClick() }

        return t
    }

    private fun buildChips() {

        chipRow.removeAllViews()

        for ((name, _) in sites) {
            val c = smallBtn(name, name == currentSite) {
                openSite(name)
            }

            chipRow.addView(
                c,
                LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT
                ).apply {
                    setMargins(dp(3), 0, dp(3), 0)
                }
            )
        }

        val add = smallBtn("＋ Site ekle", false) {
            addCustomSite()
        }

        chipRow.addView(
            add,
            LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            ).apply {
                setMargins(dp(3), 0, dp(3), 0)
            }
        )
    }

    private fun openSite(name: String) {

        val cur = site.url

        if (siteStarted && cur != null) {
            lastUrl[currentSite] = cur
        }

        currentSite = name
        buildChips()

        site.loadUrl(
            lastUrl[name]
                ?: sites[name]
                ?: "https://e-liquid-recipes.com/"
        )

        siteStarted = true
    }

    private fun ensureSite() {
        if (!siteStarted) openSite(currentSite)
    }

    private fun selectTab(i: Int) {

        if (i !in tabPages.indices) return

        currentTab = i

        for (k in tabViews.indices) {
            tabViews[k].setTextColor(
                if (k == i) Color.parseColor("#FFB020")
                else Color.parseColor("#8B93A7")
            )
        }

        if (i == 2) {
            app.visibility = View.GONE
            sitePanel.visibility = View.VISIBLE
            ensureSite()
        } else {
            sitePanel.visibility = View.GONE
            app.visibility = View.VISIBLE

            if (pageReady) {
                app.evaluateJavascript(
                    "showPage('${tabPages[i]}')",
                    null
                )
            }
        }
    }

    private fun saveFromSite() {

        site.evaluateJavascript(EXTRACT_JS) { res ->

            if (res == null || res == "null") {
                Toast.makeText(
                    this,
                    "Sayfa okunamadı",
                    Toast.LENGTH_SHORT
                ).show()
            } else {
                selectTab(1)
                app.evaluateJavascript(
                    "openFromSite($res)",
                    null
                )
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

                    if (!u.startsWith("http")) {
                        u = "https://$u"
                    }

                    val host = u
                        .removePrefix("https://")
                        .removePrefix("http://")
                        .removePrefix("www.")
                        .substringBefore("/")

                    sites[host] = u

                    val saved =
                        prefs.getString("customSites", "") ?: ""

                    prefs.edit()
                        .putString("customSites", saved + u + "\n")
                        .apply()

                    openSite(host)
                }
            }
            .setNegativeButton("Vazgeç", null)
            .show()
    }

    private fun loadCustomSites() {

        val saved =
            prefs.getString("customSites", "") ?: ""

        for (line in saved.split("\n")) {

            val u = line.trim()

            if (u.isNotEmpty()) {

                val host = u
                    .removePrefix("https://")
                    .removePrefix("http://")
                    .removePrefix("www.")
                    .substringBefore("/")

                sites[host] = u
            }
        }
    }

    @Suppress("DEPRECATION")
    override fun onBackPressed() {

        if (currentTab == 2) {

            if (site.canGoBack()) {
                site.goBack()
            } else {
                selectTab(0)
            }

            return
        }

        app.evaluateJavascript("A.back()") { r ->

            if (r != "true") {

                if (currentTab != 0) {
                    selectTab(0)
                } else {
                    finish()
                }
            }
        }
    }

    inner class Bridge {

        @JavascriptInterface
        fun load(key: String): String =
            prefs.getString("d_$key", "") ?: ""

        @JavascriptInterface
        fun save(key: String, value: String) {
            prefs.edit().putString("d_$key", value).apply()
        }

        @JavascriptInterface
        fun copy(text: String) {
            runOnUiThread {
                val cm = getSystemService(
                    Context.CLIPBOARD_SERVICE
                ) as ClipboardManager

                cm.setPrimaryClip(
                    ClipData.newPlainText("evyap", text)
                )
            }
        }

        @JavascriptInterface
        fun openUrl(url: String) {
            runOnUiThread {
                bottomNav.visibility = View.VISIBLE
                selectTab(2)
                siteStarted = true
                site.loadUrl(url)
            }
        }

        @JavascriptInterface
        fun showNavigation() {
            runOnUiThread {
                bottomNav.visibility = View.VISIBLE
            }
        }

        @JavascriptInterface
        fun tab(i: Int) {
            runOnUiThread {
                bottomNav.visibility = View.VISIBLE
                selectTab(i)
            }
        }
    }
}
