package expo.modules.bakoorwidget

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// JS → native: the widget's states (src/lib/widgetDay.js), kept on the phone
// and shown one at a time by BakoorWidget. Returns how many Bakoor widgets
// are on the home screen.
class BakoorWidgetModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("BakoorWidget")

    Function("update") { data: String ->
      val context = appContext.reactContext
      if (context == null) {
        0
      } else {
        BakoorWidget.save(context, data)
        BakoorWidget.refresh(context)
      }
    }

    Function("clear") {
      appContext.reactContext?.let { BakoorWidget.clear(it) }
      Unit
    }
  }
}
