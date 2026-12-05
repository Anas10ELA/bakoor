package expo.modules.bakooralarm

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// JS → native: the week's Fajr alarms (src/lib/fajrAlarm.js) and the words of
// the buttons, kept on the phone; FajrAlarm sets the next one with Android.
class BakoorAlarmModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("BakoorAlarm")

    Function("setAlarms") { alarms: String, labels: String ->
      val context = appContext.reactContext
      if (context == null) {
        0.0
      } else {
        FajrAlarm.save(context, alarms, labels)
        FajrAlarm.schedule(context).toDouble()
      }
    }

    Function("clear") {
      appContext.reactContext?.let { FajrAlarm.clear(it) }
      Unit
    }
  }
}
