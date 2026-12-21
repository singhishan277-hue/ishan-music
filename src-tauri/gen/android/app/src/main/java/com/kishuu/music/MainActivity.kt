package com.kishuu.music

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.util.Log
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat

class MainActivity : TauriActivity() {
  private var appWebView: WebView? = null

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)

    // Edge to edge, but keep the app clear of the status bar, camera cutout and the
    // gesture/navigation bar. The padded strips show the app's black background.
    val content = findViewById<ViewGroup>(android.R.id.content)
    content.setBackgroundColor(Color.BLACK)
    ViewCompat.setOnApplyWindowInsetsListener(content) { view, insets ->
      val bars = insets.getInsets(
        WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout(),
      )
      view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
      insets
    }
    ViewCompat.requestApplyInsets(content)
  }

  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    appWebView = webView
    PlaybackService.webView = webView
    // Lets the web app tell Android when music is playing, so the foreground service and
    // media notification can start and stop with playback.
    webView.addJavascriptInterface(KishuuBridge(), "KishuuAndroid")
  }

  inner class KishuuBridge {
    @JavascriptInterface
    fun setPlaybackState(playing: Boolean, title: String?, artist: String?, artworkUrl: String?) {
      PlaybackService.playing = playing
      runOnUiThread {
        if (playing &&
          Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
          ContextCompat.checkSelfPermission(
            this@MainActivity,
            Manifest.permission.POST_NOTIFICATIONS,
          ) != PackageManager.PERMISSION_GRANTED
        ) {
          try {
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS)) { }
          } catch (_: Exception) {
          }
        }
        val intent = Intent(this@MainActivity, PlaybackService::class.java).apply {
          action = PlaybackService.ACTION_UPDATE
          putExtra(PlaybackService.EXTRA_PLAYING, playing)
          putExtra(PlaybackService.EXTRA_TITLE, title ?: "")
          putExtra(PlaybackService.EXTRA_ARTIST, artist ?: "")
        }
        try {
          ContextCompat.startForegroundService(this@MainActivity, intent)
        } catch (error: Exception) {
          Log.w("KishuuMusic", "Could not start the playback service", error)
        }
      }
    }
  }

  override fun onPause() {
    super.onPause()
    // Wry pauses the WebView when the activity pauses, which stops the hidden YouTube
    // player's audio. While music is playing or buffering, keep the page running so it
    // continues in the background and with the screen off.
    if (PlaybackService.playing) {
      appWebView?.onResume()
      appWebView?.resumeTimers()
    }
  }

  override fun onDestroy() {
    super.onDestroy()
    if (PlaybackService.webView === appWebView) PlaybackService.webView = null
    stopService(Intent(this, PlaybackService::class.java))
  }
}
