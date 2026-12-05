package expo.modules.bakoorlive

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// JS → native: the rest of today's path as segments (src/lib/liveBlock.js),
// kept on the phone and shown one at a time by LiveBlock.
class BakoorLiveModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("BakoorLive")

    Function("start") { segments: String, channelName: String ->
      val context = appContext.reactContext
      if (context == null) {
        false
      } else {
        LiveBlock.save(context, segments, channelName)
        LiveBlock.refresh(context)
      }
    }

    Function("stop") {
      appContext.reactContext?.let { LiveBlock.clear(it) }
      Unit
    }
  }
}
