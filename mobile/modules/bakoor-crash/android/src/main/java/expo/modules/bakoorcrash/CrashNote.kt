package expo.modules.bakoorcrash

import android.content.ContentProvider
import android.content.ContentValues
import android.content.Context
import android.database.Cursor
import android.net.Uri
import android.os.Build
import android.util.Log
import java.io.File

// The last crash, kept on the phone: when Bakoor closes on an error (native,
// or a JavaScript error that React Native turns into one), its text is
// written to a file in the app's own storage before Android closes the app.
// The next launch shows it once (App.js) so it can be reported. Nothing is
// sent anywhere.
object CrashNote {
  private const val FILE = "bakoor-last-crash.txt"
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
          append("Android ").append(Build.VERSION.RELEASE).append(" · ").append(Build.MANUFACTURER).append(' ').append(Build.MODEL).append('\n')
          append("thread: ").append(thread.name).append('\n')
          append(Log.getStackTraceString(error))
        }
        File(app.filesDir, FILE).writeText(text.take(LIMIT))
      } catch (ignored: Throwable) {
      }
      previous?.uncaughtException(thread, error)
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
