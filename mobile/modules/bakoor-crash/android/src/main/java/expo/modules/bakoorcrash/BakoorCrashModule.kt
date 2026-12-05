package expo.modules.bakoorcrash

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class BakoorCrashModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("BakoorCrash")

    Function("lastCrash") {
      val context = appContext.reactContext
      if (context == null) "" else CrashNote.read(context) ?: ""
    }

    Function("clearCrash") {
      appContext.reactContext?.let { CrashNote.clear(it) }
      Unit
    }
  }
}
