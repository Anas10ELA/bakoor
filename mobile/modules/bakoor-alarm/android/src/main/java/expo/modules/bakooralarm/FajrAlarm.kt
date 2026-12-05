package expo.modules.bakooralarm

import android.Manifest
import android.annotation.SuppressLint
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import androidx.core.app.AlarmManagerCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import org.json.JSONArray
import org.json.JSONObject

// The Fajr alarm. Android's alarm clock (setAlarmClock: exact, not delayed by
// battery saving, shown as the next alarm in the status bar) wakes the phone
// at Fajr; the notification rings on the alarm sound, which plays while the
// phone is on silent, and repeats (FLAG_INSISTENT) until «استيقظت» or
// «غفوة 5 د» is pressed, the shade is opened, or 10 minutes pass. Only the
// next alarm is set; each ring sets the one after it.
object FajrAlarm {
  const val ACTION_FIRE = "app.bakoor.alarm.FIRE"
  const val ACTION_SNOOZE_FIRE = "app.bakoor.alarm.SNOOZE_FIRE"
  const val ACTION_AWAKE = "app.bakoor.alarm.AWAKE"
  const val ACTION_SNOOZE = "app.bakoor.alarm.SNOOZE"
  private const val EXTRA_TITLE = "title"
  private const val EXTRA_TEXT = "text"

  private const val CHANNEL = "bakoor-fajr-alarm"
  private const val NOTIFICATION_ID = 7400
  private const val FIRE_REQUEST = 7401
  private const val SNOOZE_FIRE_REQUEST = 7402
  private const val AWAKE_REQUEST = 7403
  private const val SNOOZE_REQUEST = 7404
  private const val OPEN_REQUEST = 7405
  private const val PREFS = "bakoor-alarm"
  private const val ALARMS = "alarms"
  private const val LABELS = "labels"
  private const val GOLD = 0xFFB9811F.toInt()
  private const val RING_FOR = 10 * 60_000L
  // A ring that comes this late (the phone was off) is skipped.
  private const val LATE_LIMIT = 30 * 60_000L
  private val PATTERN = longArrayOf(0, 900, 700, 900, 700)

  fun save(context: Context, alarms: String, labels: String) {
    prefs(context).edit().putString(ALARMS, alarms).putString(LABELS, labels).apply()
  }

  fun clear(context: Context) {
    prefs(context).edit().remove(ALARMS).apply()
    val manager = alarms(context)
    manager.cancel(broadcast(context, ACTION_FIRE, FIRE_REQUEST))
    manager.cancel(broadcast(context, ACTION_SNOOZE_FIRE, SNOOZE_FIRE_REQUEST))
    NotificationManagerCompat.from(context).cancel(NOTIFICATION_ID)
  }

  // Sets the next alarm after `after`; returns its time, or 0 when none.
  fun schedule(context: Context, after: Long = System.currentTimeMillis()): Long {
    var next = Long.MAX_VALUE
    val list = list(context)
    for (index in 0 until list.length()) {
      val at = list.optJSONObject(index)?.optLong("at") ?: continue
      if (at > after && at < next) next = at
    }
    val operation = broadcast(context, ACTION_FIRE, FIRE_REQUEST)
    if (next == Long.MAX_VALUE) {
      alarms(context).cancel(operation)
      return 0
    }
    setAlarm(context, next, operation)
    return next
  }

  // An alarm came: ring the one that is due (unless it is long past), then
  // set the next.
  fun fire(context: Context) {
    val now = System.currentTimeMillis()
    var due: JSONObject? = null
    val list = list(context)
    for (index in 0 until list.length()) {
      val alarm = list.optJSONObject(index) ?: continue
      val at = alarm.optLong("at")
      if (at <= now + 60_000 && at > now - LATE_LIMIT && (due == null || at > due.optLong("at"))) due = alarm
    }
    due?.let { ring(context, it.optString("title"), it.optString("text")) }
    schedule(context, now + 60_000)
  }

  fun snooze(context: Context, title: String, text: String) {
    NotificationManagerCompat.from(context).cancel(NOTIFICATION_ID)
    val minutes = labels(context).optInt("snoozeMinutes", 5)
    val intent = Intent(context, FajrAlarmReceiver::class.java)
      .setAction(ACTION_SNOOZE_FIRE)
      .putExtra(EXTRA_TITLE, title)
      .putExtra(EXTRA_TEXT, text)
    val operation = PendingIntent.getBroadcast(context, SNOOZE_FIRE_REQUEST, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    setAlarm(context, System.currentTimeMillis() + minutes * 60_000L, operation)
  }

  fun awake(context: Context) {
    NotificationManagerCompat.from(context).cancel(NOTIFICATION_ID)
    alarms(context).cancel(broadcast(context, ACTION_SNOOZE_FIRE, SNOOZE_FIRE_REQUEST))
  }

  fun ringAgain(context: Context, intent: Intent) {
    ring(context, intent.getStringExtra(EXTRA_TITLE) ?: "", intent.getStringExtra(EXTRA_TEXT) ?: "")
  }

  @SuppressLint("MissingPermission")
  private fun ring(context: Context, title: String, text: String) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
      ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
    ) return
    val manager = NotificationManagerCompat.from(context)
    if (!manager.areNotificationsEnabled()) return
    val labels = labels(context)
    val sound = alarmSound()
    ensureChannel(context, labels.optString("channel", "Fajr"), sound)
    val awakeIntent = broadcast(context, ACTION_AWAKE, AWAKE_REQUEST)
    val snoozeIntent = PendingIntent.getBroadcast(
      context,
      SNOOZE_REQUEST,
      Intent(context, FajrAlarmReceiver::class.java).setAction(ACTION_SNOOZE).putExtra(EXTRA_TITLE, title).putExtra(EXTRA_TEXT, text),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
    val builder = NotificationCompat.Builder(context, CHANNEL)
      .setSmallIcon(smallIcon(context))
      .setColor(GOLD)
      .setContentTitle(title)
      .setContentText(text)
      .setPriority(NotificationCompat.PRIORITY_MAX)
      .setCategory(NotificationCompat.CATEGORY_ALARM)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setOngoing(true)
      .setAutoCancel(true)
      .setSound(sound, AudioManager.STREAM_ALARM)
      .setVibrate(PATTERN)
      .setTimeoutAfter(RING_FOR)
      .addAction(0, labels.optString("awake", "OK"), awakeIntent)
      .addAction(0, labels.optString("snooze", "Snooze"), snoozeIntent)
    openApp(context)?.let { builder.setContentIntent(it) }
    val notification = builder.build()
    notification.flags = notification.flags or Notification.FLAG_INSISTENT
    manager.notify(NOTIFICATION_ID, notification)
  }

  // The phone's alarm tone; on the alarm stream, so it plays on silent.
  private fun alarmSound(): Uri =
    RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM) ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)

  private fun ensureChannel(context: Context, name: String, sound: Uri) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val manager = context.getSystemService(NotificationManager::class.java) ?: return
    val channel = NotificationChannel(CHANNEL, name, NotificationManager.IMPORTANCE_HIGH)
    channel.setSound(
      sound,
      AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_ALARM)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
        .build(),
    )
    channel.enableVibration(true)
    channel.vibrationPattern = PATTERN
    channel.lockscreenVisibility = Notification.VISIBILITY_PUBLIC
    manager.createNotificationChannel(channel)
  }

  // setAlarmClock when Android allows exact alarms; otherwise the closest
  // Android gives (may come a few minutes late, so «اسمح بها» is shown).
  @SuppressLint("MissingPermission", "ScheduleExactAlarm")
  private fun setAlarm(context: Context, at: Long, operation: PendingIntent) {
    val manager = alarms(context)
    val exact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || manager.canScheduleExactAlarms()
    try {
      if (exact) manager.setAlarmClock(AlarmManager.AlarmClockInfo(at, openApp(context)), operation)
      else AlarmManagerCompat.setAndAllowWhileIdle(manager, AlarmManager.RTC_WAKEUP, at, operation)
    } catch (error: SecurityException) {
      AlarmManagerCompat.setAndAllowWhileIdle(manager, AlarmManager.RTC_WAKEUP, at, operation)
    }
  }

  private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  private fun list(context: Context): JSONArray =
    try { JSONArray(prefs(context).getString(ALARMS, "[]")) } catch (error: Exception) { JSONArray() }

  private fun labels(context: Context): JSONObject =
    try { JSONObject(prefs(context).getString(LABELS, "{}") ?: "{}") } catch (error: Exception) { JSONObject() }

  private fun alarms(context: Context): AlarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager

  private fun broadcast(context: Context, action: String, request: Int): PendingIntent = PendingIntent.getBroadcast(
    context,
    request,
    Intent(context, FajrAlarmReceiver::class.java).setAction(action),
    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
  )

  private fun smallIcon(context: Context): Int {
    val icon = context.resources.getIdentifier("notification_icon", "drawable", context.packageName)
    return if (icon != 0) icon else context.applicationInfo.icon
  }

  private fun openApp(context: Context): PendingIntent? {
    val intent = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return null
    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    return PendingIntent.getActivity(context, OPEN_REQUEST, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }
}

class FajrAlarmReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    when (intent.action) {
      FajrAlarm.ACTION_FIRE -> FajrAlarm.fire(context)
      FajrAlarm.ACTION_SNOOZE_FIRE -> FajrAlarm.ringAgain(context, intent)
      FajrAlarm.ACTION_AWAKE -> FajrAlarm.awake(context)
      FajrAlarm.ACTION_SNOOZE -> FajrAlarm.snooze(
        context,
        intent.getStringExtra("title") ?: "",
        intent.getStringExtra("text") ?: "",
      )
    }
  }
}

class FajrAlarmRestore : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    FajrAlarm.schedule(context)
  }
}
