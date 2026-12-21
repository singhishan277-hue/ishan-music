package com.kishuu.music

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.MediaMetadata
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.webkit.WebView

/**
 * Keeps music playing while the app is in the background or the screen is off.
 *
 * The audio itself plays in the hidden YouTube player inside the app's WebView. This service
 * runs in the foreground with the mediaPlayback type (so Android does not freeze the app),
 * holds a partial wake lock, and shows a media notification with a MediaSession so the
 * lock screen and notification controls work.
 */
class PlaybackService : Service() {
    companion object {
        const val ACTION_UPDATE = "com.kishuu.music.action.UPDATE"
        const val ACTION_TOGGLE = "com.kishuu.music.action.TOGGLE"
        const val ACTION_NEXT = "com.kishuu.music.action.NEXT"
        const val ACTION_PREVIOUS = "com.kishuu.music.action.PREVIOUS"
        const val EXTRA_PLAYING = "playing"
        const val EXTRA_TITLE = "title"
        const val EXTRA_ARTIST = "artist"

        private const val CHANNEL_ID = "kishuu_playback"
        private const val NOTIFICATION_ID = 4201

        /** True while the app is playing or buffering; read by MainActivity.onPause. */
        @Volatile
        var playing: Boolean = false

        /** The app's WebView, so notification and lock-screen buttons reach the player. */
        @Volatile
        var webView: WebView? = null

        @Volatile
        private var title: String = ""

        @Volatile
        private var artist: String = ""
    }

    private lateinit var session: MediaSession
    private var wakeLock: PowerManager.WakeLock? = null

    override fun onCreate() {
        super.onCreate()
        createChannel()
        session = MediaSession(this, "KishuuMusic")
        session.setCallback(object : MediaSession.Callback() {
            override fun onPlay() = sendCommand("play")
            override fun onPause() = sendCommand("pause")
            override fun onSkipToNext() = sendCommand("next")
            override fun onSkipToPrevious() = sendCommand("previous")
            override fun onStop() = sendCommand("pause")
        })
        session.isActive = true
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun createChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Playback",
                NotificationManager.IMPORTANCE_LOW,
            ).apply {
                description = "Shows the song that is playing"
                setShowBadge(false)
            }
            val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            manager.createNotificationChannel(channel)
        }
    }

    private fun sendCommand(command: String) {
        val view = webView ?: return
        view.post {
            try {
                view.evaluateJavascript(
                    "window.__kishuuMediaCommand && window.__kishuuMediaCommand('$command')",
                    null,
                )
            } catch (_: Exception) {
            }
        }
    }

    private fun actionIntent(action: String, requestCode: Int): PendingIntent {
        val intent = Intent(this, PlaybackService::class.java).apply { this.action = action }
        return PendingIntent.getService(
            this,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
    }

    private fun updateSessionState() {
        session.setMetadata(
            MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, title.ifBlank { "Kishuu Music" })
                .putString(MediaMetadata.METADATA_KEY_ARTIST, artist)
                .build(),
        )
        session.setPlaybackState(
            PlaybackState.Builder()
                .setActions(
                    PlaybackState.ACTION_PLAY or
                        PlaybackState.ACTION_PAUSE or
                        PlaybackState.ACTION_PLAY_PAUSE or
                        PlaybackState.ACTION_SKIP_TO_NEXT or
                        PlaybackState.ACTION_SKIP_TO_PREVIOUS,
                )
                .setState(
                    if (playing) PlaybackState.STATE_PLAYING else PlaybackState.STATE_PAUSED,
                    PlaybackState.PLAYBACK_POSITION_UNKNOWN,
                    if (playing) 1f else 0f,
                )
                .build(),
        )
        session.isActive = true
    }

    @Suppress("DEPRECATION")
    private fun buildNotification(): Notification {
        val openApp = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Notification.Builder(this, CHANNEL_ID)
        } else {
            Notification.Builder(this)
        }
        val playPauseIcon =
            if (playing) android.R.drawable.ic_media_pause else android.R.drawable.ic_media_play
        return builder
            .setSmallIcon(R.drawable.ic_stat_music)
            .setContentTitle(title.ifBlank { "Kishuu Music" })
            .setContentText(artist.ifBlank { if (playing) "Playing" else "Paused" })
            .setContentIntent(openApp)
            .setOnlyAlertOnce(true)
            .setShowWhen(false)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setOngoing(playing)
            .addAction(
                Notification.Action.Builder(
                    android.R.drawable.ic_media_previous,
                    "Previous",
                    actionIntent(ACTION_PREVIOUS, 1),
                ).build(),
            )
            .addAction(
                Notification.Action.Builder(
                    playPauseIcon,
                    if (playing) "Pause" else "Play",
                    actionIntent(ACTION_TOGGLE, 2),
                ).build(),
            )
            .addAction(
                Notification.Action.Builder(
                    android.R.drawable.ic_media_next,
                    "Next",
                    actionIntent(ACTION_NEXT, 3),
                ).build(),
            )
            .setStyle(
                Notification.MediaStyle()
                    .setMediaSession(session.sessionToken)
                    .setShowActionsInCompactView(0, 1, 2),
            )
            .build()
    }

    private fun updateWakeLock() {
        if (playing) {
            if (wakeLock == null) {
                val power = getSystemService(Context.POWER_SERVICE) as PowerManager
                wakeLock = power.newWakeLock(
                    PowerManager.PARTIAL_WAKE_LOCK,
                    "KishuuMusic:Playback",
                ).apply { setReferenceCounted(false) }
            }
            try {
                wakeLock?.acquire()
            } catch (_: Exception) {
            }
        } else {
            try {
                if (wakeLock?.isHeld == true) wakeLock?.release()
            } catch (_: Exception) {
            }
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_TOGGLE -> sendCommand("toggle")
            ACTION_NEXT -> sendCommand("next")
            ACTION_PREVIOUS -> sendCommand("previous")
            ACTION_UPDATE -> {
                playing = intent.getBooleanExtra(EXTRA_PLAYING, playing)
                title = intent.getStringExtra(EXTRA_TITLE) ?: title
                artist = intent.getStringExtra(EXTRA_ARTIST) ?: artist
            }
        }
        updateSessionState()
        val notification = buildNotification()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK,
            )
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
        updateWakeLock()
        return START_NOT_STICKY
    }

    override fun onDestroy() {
        try {
            if (wakeLock?.isHeld == true) wakeLock?.release()
        } catch (_: Exception) {
        }
        wakeLock = null
        try {
            session.isActive = false
            session.release()
        } catch (_: Exception) {
        }
        super.onDestroy()
    }
}
