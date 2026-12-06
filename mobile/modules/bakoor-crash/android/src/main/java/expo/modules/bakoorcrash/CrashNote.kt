package expo.modules.bakoorcrash

import android.app.ActivityManager
import android.app.ApplicationExitInfo
import android.content.ContentProvider
import android.content.ContentValues
import android.content.Context
import android.database.Cursor
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import android.util.Log
import java.io.File

// The last crash, kept on the phone: when Bakoor closes on an error (native,
// or a JavaScript error that React Native turns into one), its text is
// written to a file in the app's own storage before Android closes the app,
// and a copy to the phone's Downloads (bakoor-crash.txt), readable in the
// Files app even when Bakoor cannot open at all. At the next start Android's
// own record of why the app last closed (crashes in native code too) goes to
// Downloads as bakoor-exit.txt. Nothing is sent anywhere.
object CrashNote {
  private const val FILE = "bakoor-last-crash.txt"
  private const val PREFS = "bakoor-crash"
  private const val LAST_EXIT = "lastExit"
  private const val LIMIT = 8000
  @Volatile private var installed = false

  fun install(context: Context) {
    if (installed) return
    installed = true
    val app = context.applicationContext ?: context
    val previous = Thread.getDefaultUncaughtExceptionHandler()
    Thread.setDefaultUncaughtExceptionHandler { thread, error ->
      try {
        val text = buildString {
          append(java.util.Date().toString()).append('\n')
          append(device()).append('\n')
          append("thread: ").append(thread.name).append('\n')
          append(Log.getStackTraceString(error))
        }.take(LIMIT)
        try { File(app.filesDir, FILE).writeText(text) } catch (ignored: Throwable) {}
        toDownloads(app, "bakoor-crash.txt", text)
      } catch (ignored: Throwable) {
      }
      previous?.uncaughtException(thread, error)
    }
    try { lastExit(app) } catch (ignored: Throwable) {}
  }

  private fun device() = "Android ${Build.VERSION.RELEASE} (API ${Build.VERSION.SDK_INT}) · ${Build.MANUFACTURER} ${Build.MODEL}"

  // Android 11+: why the app last closed, once per closing.
  private fun lastExit(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return
    val manager = context.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager ?: return
    val exits = manager.getHistoricalProcessExitReasons(context.packageName, 0, 5)
    val last = exits.firstOrNull { it.reason == ApplicationExitInfo.REASON_CRASH || it.reason == ApplicationExitInfo.REASON_CRASH_NATIVE || it.reason == ApplicationExitInfo.REASON_ANR || it.reason == ApplicationExitInfo.REASON_INITIALIZATION_FAILURE } ?: return
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    if (prefs.getLong(LAST_EXIT, 0L) == last.timestamp) return
    prefs.edit().putLong(LAST_EXIT, last.timestamp).apply()
    val reason = when (last.reason) {
      ApplicationExitInfo.REASON_CRASH -> "crash (Java/Kotlin or JavaScript)"
      ApplicationExitInfo.REASON_CRASH_NATIVE -> "crash in native code"
      ApplicationExitInfo.REASON_ANR -> "not responding (ANR)"
      else -> "failed to start"
    }
    val text = buildString {
      append(java.util.Date(last.timestamp).toString()).append('\n')
      append(device()).append('\n')
      append("reason: ").append(reason).append('\n')
      append("description: ").append(last.description ?: "-").append('\n')
      append("status: ").append(last.status).append('\n')
      // An ANR's trace is text; a native crash's tombstone is binary, so it is left out.
      if (last.reason == ApplicationExitInfo.REASON_ANR) {
        try { last.traceInputStream?.bufferedReader()?.use { append(it.readText().take(LIMIT)) } } catch (ignored: Throwable) {}
      }
    }
    toDownloads(context, "bakoor-exit.txt", text.take(LIMIT))
  }

  // The phone's Downloads (Android 10+, no permission needed for the app's own file).
  private fun toDownloads(context: Context, name: String, text: String) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return
    try {
      val values = ContentValues().apply {
        put(MediaStore.Downloads.DISPLAY_NAME, name)
        put(MediaStore.Downloads.MIME_TYPE, "text/plain")
      }
      val resolver = context.contentResolver
      val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values) ?: return
      resolver.openOutputStream(uri)?.use { it.write(text.toByteArray()) }
    } catch (ignored: Throwable) {
    }
  }

  fun read(context: Context): String? = try {
    val file = File(context.filesDir, FILE)
    if (file.exists()) file.readText() else null
  } catch (error: Throwable) {
    null
  }

  fun clear(context: Context) {
    try { File(context.filesDir, FILE).delete() } catch (ignored: Throwable) {}
  }
}

class CrashNoteProvider : ContentProvider() {
  override fun onCreate(): Boolean {
    context?.let { CrashNote.install(it) }
    return true
  }
  override fun query(uri: Uri, projection: Array<String>?, selection: String?, selectionArgs: Array<String>?, sortOrder: String?): Cursor? = null
  override fun getType(uri: Uri): String? = null
  override fun insert(uri: Uri, values: ContentValues?): Uri? = null
  override fun delete(uri: Uri, selection: String?, selectionArgs: Array<String>?): Int = 0
  override fun update(uri: Uri, values: ContentValues?, selection: String?, selectionArgs: Array<String>?): Int = 0
}
