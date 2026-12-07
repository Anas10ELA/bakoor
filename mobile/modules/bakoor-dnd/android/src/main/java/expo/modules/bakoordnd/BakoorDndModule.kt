package expo.modules.bakoordnd

import android.content.Intent
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// JS → native for «عدم الإزعاج أثناء التركيز» (FocusQuiet).
class BakoorDndModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("BakoorDnd")

    Function("hasAccess") {
      appContext.reactContext?.let { FocusQuiet.hasAccess(it) } ?: false
    }

    // The phone's own screen where the person allows Bakoor to change Do Not Disturb.
    Function("openAccessSettings") {
      val context = appContext.currentActivity ?: appContext.reactContext
      if (context == null) {
        false
      } else {
        val intent = Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS)
        if (appContext.currentActivity == null) intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        try {
          context.startActivity(intent)
          true
        } catch (error: Exception) {
          false
        }
      }
    }

    Function("start") { until: Double ->
      appContext.reactContext?.let { FocusQuiet.start(it, until.toLong()) } ?: false
    }

    Function("stop") {
      appContext.reactContext?.let { FocusQuiet.stop(it) }
      Unit
    }
  }
}
