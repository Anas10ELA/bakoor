package expo.modules.bakoorlive

import android.Manifest
import android.annotation.SuppressLint
import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.AlarmManagerCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import org.json.JSONArray
import org.json.JSONObject

// The current block pinned in the notification shade, with a countdown to
// its end that Android itself keeps (a chronometer, so no app code runs
// each second). At each segment boundary an alarm brings the next segment;
// after the last one the notification goes. Silent, low importance.
object LiveBlock {
  private const val CHANNEL = "bakoor-live"
  private const val NOTIFICATION_ID = 7301
  private const val ALARM_REQUEST = 7302
  private const val OPEN_REQUEST = 7303
  private const val PREFS = "bakoor-live"
  private const val SEGMENTS = "segments"
  private const val CHANNEL_NAME = "channelName"
  private const val GOLD = 0xFFB9811F.toInt()

  fun save(context: Context, segments: String, channelName: String) {
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
      .putString(SEGMENTS, segments)
      .putString(CHANNEL_NAME, channelName)
      .apply()
  }

  fun clear(context: Context) {
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().remove(SEGMENTS).apply()
    alarms(context).cancel(alarmIntent(context))
    NotificationManagerCompat.from(context).cancel(NOTIFICATION_ID)
  }

  // Shows the segment of this moment (or nothing) and sets the alarm for
  // the next boundary. Returns whether a segment is shown.
  fun refresh(context: Context): Boolean {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val segments = try { JSONArray(prefs.getString(SEGMENTS, "[]")) } catch (error: Exception) { JSONArray() }
    val now = System.currentTimeMillis()
    var current: JSONObject? = null
    var nextBoundary = Long.MAX_VALUE
    for (index in 0 until segments.length()) {
      val segment = segments.optJSONObject(index) ?: continue
      val start = segment.optLong("start")
      val end = segment.optLong("end")
      if (current == null && start <= now && now < end) current = segment
      if (start > now && start < nextBoundary) nextBoundary = start
      if (end > now && end < nextBoundary) nextBoundary = end
    }
    val shown = current != null && show(context, current, now, prefs.getString(CHANNEL_NAME, null) ?: "Bakoor")
    if (!shown) NotificationManagerCompat.from(context).cancel(NOTIFICATION_ID)
    if (nextBoundary != Long.MAX_VALUE) setAlarm(context, nextBoundary) else alarms(context).cancel(alarmIntent(context))
    return shown
  }

  @SuppressLint("MissingPermission")
  private fun show(context: Context, segment: JSONObject, now: Long, channelName: String): Boolean {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
      ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
    ) return false
    val manager = NotificationManagerCompat.from(context)
    if (!manager.areNotificationsEnabled()) return false
    ensureChannel(context, channelName)
    val end = segment.optLong("end")
    val builder = NotificationCompat.Builder(context, CHANNEL)
      .setSmallIcon(smallIcon(context))
      .setColor(GOLD)
      .setContentTitle(segment.optString("title"))
      .setContentText(segment.optString("text"))
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setSilent(true)
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .setCategory(NotificationCompat.CATEGORY_STATUS)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setShowWhen(true)
      .setWhen(end)
      .setUsesChronometer(true)
      .setChronometerCountDown(true)
      // Gone at its end even if the alarm comes late (no exact-alarm permission).
      .setTimeoutAfter(end - now)
    openApp(context)?.let { builder.setContentIntent(it) }
    manager.notify(NOTIFICATION_ID, builder.build())
    return true
  }

  private fun ensureChannel(context: Context, name: String) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val manager = context.getSystemService(NotificationManager::class.java) ?: return
    val channel = NotificationChannel(CHANNEL, name, NotificationManager.IMPORTANCE_LOW)
    channel.setShowBadge(false)
    manager.createNotificationChannel(channel)
  }

  // The dawn mark from expo-notifications' config plugin, else the app icon.
  private fun smallIcon(context: Context): Int {
    val icon = context.resources.getIdentifier("notification_icon", "drawable", context.packageName)
    return if (icon != 0) icon else context.applicationInfo.icon
  }

  private fun openApp(context: Context): PendingIntent? {
    val intent = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return null
    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    return PendingIntent.getActivity(context, OPEN_REQUEST, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  private fun alarms(context: Context): AlarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager

  private fun alarmIntent(context: Context): PendingIntent = PendingIntent.getBroadcast(
    context,
    ALARM_REQUEST,
    Intent(context, LiveBlockReceiver::class.java),
    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
  )

  // RTC (not a wakeup alarm): a sleeping phone is not woken to swap the
  // segment; it swaps when the screen comes back on. Exact only when
  // Android allows it (checked here), else within a few minutes.
  @SuppressLint("MissingPermission", "ScheduleExactAlarm")
  private fun setAlarm(context: Context, at: Long) {
    val manager = alarms(context)
    val exact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || manager.canScheduleExactAlarms()
    if (exact) AlarmManagerCompat.setExactAndAllowWhileIdle(manager, AlarmManager.RTC, at, alarmIntent(context))
    else AlarmManagerCompat.setAndAllowWhileIdle(manager, AlarmManager.RTC, at, alarmIntent(context))
  }
}

class LiveBlockReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    LiveBlock.refresh(context)
  }
}
