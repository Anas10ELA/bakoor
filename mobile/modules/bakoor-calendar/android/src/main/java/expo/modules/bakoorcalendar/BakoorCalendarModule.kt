package expo.modules.bakoorcalendar

import android.Manifest
import android.content.ContentUris
import android.content.pm.PackageManager
import android.provider.CalendarContract
import androidx.core.content.ContextCompat
import expo.modules.interfaces.permissions.Permissions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// «مواعيد تقويم الهاتف» (letter Y): the busy times of a day from the
// calendars shown on the phone, so the planner keeps them free
// (src/lib/phoneCalendar.js). Read only, and only times: the query never
// asks for titles, places, notes or guests.
class BakoorCalendarModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("BakoorCalendar")

    AsyncFunction("getAccess") { promise: Promise ->
      Permissions.getPermissionsWithPermissionsManager(appContext.permissions, promise, Manifest.permission.READ_CALENDAR)
    }

    // The phone's own dialog, after the person turns the setting on.
    AsyncFunction("requestAccess") { promise: Promise ->
      Permissions.askForPermissionsWithPermissionsManager(appContext.permissions, promise, Manifest.permission.READ_CALENDAR)
    }

    // Every occurrence (repeating events included) between two moments:
    // { begin, end, allDay, busy, cancelled }, times in ms.
    AsyncFunction("busyBetween") { from: Double, to: Double ->
      val context = appContext.reactContext ?: return@AsyncFunction emptyList<Map<String, Any>>()
      if (ContextCompat.checkSelfPermission(context, Manifest.permission.READ_CALENDAR) != PackageManager.PERMISSION_GRANTED) {
        return@AsyncFunction emptyList<Map<String, Any>>()
      }
      val uri = CalendarContract.Instances.CONTENT_URI.buildUpon().also {
        ContentUris.appendId(it, from.toLong())
        ContentUris.appendId(it, to.toLong())
      }.build()
      val projection = arrayOf(
        CalendarContract.Instances.BEGIN,
        CalendarContract.Instances.END,
        CalendarContract.Instances.ALL_DAY,
        CalendarContract.Instances.AVAILABILITY,
        CalendarContract.Instances.STATUS,
      )
      val events = mutableListOf<Map<String, Any>>()
      context.contentResolver.query(uri, projection, "${CalendarContract.Instances.VISIBLE} = 1", null, "${CalendarContract.Instances.BEGIN} ASC")?.use { cursor ->
        while (cursor.moveToNext() && events.size < 200) {
          events.add(
            mapOf(
              "begin" to cursor.getLong(0).toDouble(),
              "end" to cursor.getLong(1).toDouble(),
              "allDay" to (cursor.getInt(2) == 1),
              "busy" to (cursor.getInt(3) != CalendarContract.Events.AVAILABILITY_FREE),
              "cancelled" to (cursor.getInt(4) == CalendarContract.Events.STATUS_CANCELED),
            ),
          )
        }
      }
      events
    }
  }
}
