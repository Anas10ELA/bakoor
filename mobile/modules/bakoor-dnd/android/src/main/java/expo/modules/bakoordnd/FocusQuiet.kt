package expo.modules.bakoordnd

import android.annotation.SuppressLint
import android.app.AlarmManager
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.AlarmManagerCompat

// «عدم الإزعاج أثناء التركيز» (letter Y): Do Not Disturb, priority only (the
// person's own exceptions and alarms still come through, the Fajr alarm
// among them), while the focus screen is open. Bakoor only puts back what it
// changed: if Do Not Disturb was already on, it is left alone; if the person
// changed it during focus, it is left as they set it. An alarm at the
// block's end puts it back even if Bakoor was closed mid-focus.
object FocusQuiet {
  private const val PREFS = "bakoor-focus-quiet"
  private const val OURS = "ours"
  private const val PREVIOUS = "previous"
  private const val ALARM_REQUEST = 7321

  private fun manager(context: Context): NotificationManager =
    context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

  fun hasAccess(context: Context): Boolean = manager(context).isNotificationPolicyAccessGranted

  // Returns whether Do Not Disturb is now on because of Bakoor.
  fun start(context: Context, until: Long): Boolean {
    if (!hasAccess(context)) return false
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val notifications = manager(context)
    val current = notifications.currentInterruptionFilter
    val ours = prefs.getBoolean(OURS, false)
    // Already quiet by the person's own choice: nothing to do, nothing to undo.
    if (!ours && current != NotificationManager.INTERRUPTION_FILTER_ALL) return false
    if (!ours) prefs.edit().putBoolean(OURS, true).putInt(PREVIOUS, current).apply()
    notifications.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_PRIORITY)
    setAlarm(context, until)
    return true
  }

  fun stop(context: Context) {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    alarms(context).cancel(alarmIntent(context))
    if (!prefs.getBoolean(OURS, false)) return
    val previous = prefs.getInt(PREVIOUS, NotificationManager.INTERRUPTION_FILTER_ALL)
    prefs.edit().remove(OURS).remove(PREVIOUS).apply()
    if (!hasAccess(context)) return
    val notifications = manager(context)
    // Changed by the person meanwhile: theirs now, left as it is.
    if (notifications.currentInterruptionFilter != NotificationManager.INTERRUPTION_FILTER_PRIORITY) return
    notifications.setInterruptionFilter(previous)
  }

  private fun alarms(context: Context): AlarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager

  private fun alarmIntent(context: Context): PendingIntent = PendingIntent.getBroadcast(
    context,
    ALARM_REQUEST,
    Intent(context, FocusQuietReceiver::class.java),
    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
  )

  // A wakeup alarm: the phone must not stay silent past the block because it slept.
  @SuppressLint("MissingPermission", "ScheduleExactAlarm")
  private fun setAlarm(context: Context, at: Long) {
    val manager = alarms(context)
    val exact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || manager.canScheduleExactAlarms()
    if (exact) AlarmManagerCompat.setExactAndAllowWhileIdle(manager, AlarmManager.RTC_WAKEUP, at, alarmIntent(context))
    else AlarmManagerCompat.setAndAllowWhileIdle(manager, AlarmManager.RTC_WAKEUP, at, alarmIntent(context))
  }
}

class FocusQuietReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    FocusQuiet.stop(context)
  }
}
