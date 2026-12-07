package expo.modules.bakoorwidget

import android.annotation.SuppressLint
import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.SystemClock
import android.view.View
import android.widget.RemoteViews
import androidx.core.app.AlarmManagerCompat
import org.json.JSONArray
import org.json.JSONObject

// The home-screen widget (letter X). The app hands over every state ahead
// (src/lib/widgetDay.js: the next prayer, the day's line, today's dots, from
// now to the last adhan of the week it knows); the phone shows the state of
// this moment and sets an alarm for the next boundary. The countdown is a
// chronometer that Android keeps, so no app code runs each second.
object BakoorWidget {
  private const val PREFS = "bakoor-widget"
  private const val DATA = "data"
  private const val ALARM_REQUEST = 7311
  private const val OPEN_REQUEST = 7312
  private val DOTS = intArrayOf(R.id.bakoor_widget_dot1, R.id.bakoor_widget_dot2, R.id.bakoor_widget_dot3, R.id.bakoor_widget_dot4, R.id.bakoor_widget_dot5)

  fun save(context: Context, data: String) {
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(DATA, data).apply()
  }

  // Signing out: the widget forgets the account's day and says «افتح بكور».
  fun clear(context: Context) {
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().remove(DATA).apply()
    refresh(context)
  }

  private fun ids(context: Context): IntArray =
    AppWidgetManager.getInstance(context).getAppWidgetIds(ComponentName(context, BakoorWidgetProvider::class.java))

  // Draws every Bakoor widget on the home screen with the state of this
  // moment, then sets the alarm for the next boundary. Returns how many
  // widgets there are (none: no alarm is kept).
  fun refresh(context: Context): Int {
    val ids = ids(context)
    if (ids.isEmpty()) {
      cancelAlarm(context)
      return 0
    }
    val data = try {
      JSONObject(context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(DATA, null) ?: "{}")
    } catch (error: Exception) {
      JSONObject()
    }
    val states = data.optJSONArray("states") ?: JSONArray()
    val now = System.currentTimeMillis()
    var current: JSONObject? = null
    var nextBoundary = Long.MAX_VALUE
    for (index in 0 until states.length()) {
      val state = states.optJSONObject(index) ?: continue
      val start = state.optLong("start")
      val end = state.optLong("end")
      if (current == null && start <= now && now < end) current = state
      if (start > now && start < nextBoundary) nextBoundary = start
      if (end > now && end < nextBoundary) nextBoundary = end
    }
    AppWidgetManager.getInstance(context).updateAppWidget(ids, render(context, data, current, now))
    if (nextBoundary != Long.MAX_VALUE) setAlarm(context, nextBoundary) else cancelAlarm(context)
    return ids.size
  }

  private fun render(context: Context, data: JSONObject, state: JSONObject?, now: Long): RemoteViews {
    val english = data.optString("language") == "en"
    val views = RemoteViews(context.packageName, if (english) R.layout.bakoor_widget_ltr else R.layout.bakoor_widget)
    openApp(context)?.let { views.setOnClickPendingIntent(R.id.bakoor_widget_root, it) }
    val prayer = state?.optJSONObject("prayer")
    if (state == null || prayer == null) {
      // No day handed over yet, signed out, or a week without opening Bakoor.
      val fallback = data.optJSONObject("fallback")
      views.setViewVisibility(R.id.bakoor_widget_next_label, View.GONE)
      views.setViewVisibility(R.id.bakoor_widget_prayer_row, View.GONE)
      views.setViewVisibility(R.id.bakoor_widget_dots, View.GONE)
      views.setTextViewText(R.id.bakoor_widget_title, fallback?.optString("title")?.takeIf { it.isNotEmpty() } ?: context.getString(R.string.bakoor_widget_open_title))
      views.setTextViewText(R.id.bakoor_widget_text, fallback?.optString("text")?.takeIf { it.isNotEmpty() } ?: context.getString(R.string.bakoor_widget_open_text))
      return views
    }
    views.setViewVisibility(R.id.bakoor_widget_next_label, View.VISIBLE)
    views.setViewVisibility(R.id.bakoor_widget_prayer_row, View.VISIBLE)
    views.setViewVisibility(R.id.bakoor_widget_dots, View.VISIBLE)
    views.setTextViewText(R.id.bakoor_widget_next_label, data.optString("nextLabel").ifEmpty { context.getString(R.string.bakoor_widget_next) })
    views.setTextViewText(R.id.bakoor_widget_prayer_name, prayer.optString("name"))
    views.setTextViewText(R.id.bakoor_widget_prayer_time, prayer.optString("time"))
    // The chronometer counts in the phone's uptime, not the wall clock.
    val base = SystemClock.elapsedRealtime() + (prayer.optLong("at") - now)
    views.setChronometer(R.id.bakoor_widget_countdown, base, data.optString("countdown").ifEmpty { "%s" }, true)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) views.setChronometerCountDown(R.id.bakoor_widget_countdown, true)
    views.setTextViewText(R.id.bakoor_widget_title, state.optString("title"))
    views.setTextViewText(R.id.bakoor_widget_text, state.optString("text"))
    val dots = state.optJSONArray("dots") ?: JSONArray()
    DOTS.forEachIndexed { index, id ->
      views.setImageViewResource(id, if (dots.optBoolean(index)) R.drawable.bakoor_widget_dot_done else R.drawable.bakoor_widget_dot_open)
    }
    views.setContentDescription(R.id.bakoor_widget_dots, state.optString("dotsLabel"))
    return views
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
    Intent(context, BakoorWidgetTick::class.java),
    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
  )

  fun cancelAlarm(context: Context) {
    alarms(context).cancel(alarmIntent(context))
  }

  // RTC, not a wakeup alarm (as the live block): a sleeping phone is not
  // woken to redraw a widget nobody sees; it redraws when the screen comes
  // back on. Exact only when Android allows it, else within a few minutes.
  @SuppressLint("MissingPermission", "ScheduleExactAlarm")
  private fun setAlarm(context: Context, at: Long) {
    val manager = alarms(context)
    val exact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || manager.canScheduleExactAlarms()
    if (exact) AlarmManagerCompat.setExactAndAllowWhileIdle(manager, AlarmManager.RTC, at, alarmIntent(context))
    else AlarmManagerCompat.setAndAllowWhileIdle(manager, AlarmManager.RTC, at, alarmIntent(context))
  }
}

// The launcher's updates: added, resized, after a restart, every 30 minutes.
class BakoorWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    BakoorWidget.refresh(context)
  }

  // The last Bakoor widget removed: no alarm is left behind.
  override fun onDisabled(context: Context) {
    BakoorWidget.cancelAlarm(context)
  }
}

class BakoorWidgetTick : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    BakoorWidget.refresh(context)
  }
}
