# Screen tests (Maestro)

Five flows drive the Android app on an emulator or a phone, in the demo
(«استكشف يومًا تجريبيًا»): no account, nothing sent to Appwrite.

| Flow | What it checks |
|---|---|
| `01-now.yaml` | «الآن»: the four tabs, «هذه اللحظة», «إعداد يومي» opens the day's setup |
| `02-plan-day.yaml` | «يومي»: one line becomes a task, «ابنِ مسار اليوم», «اعتماد المسار», the task on the timeline |
| `03-habits.yaml` | «العادات»: a new habit from the form, then listed |
| `04-sleep.yaml` | «حسابي» › «مواعيد نومي»: the calculator opens and its duration changes |
| `05-settings-language-night.yaml` | «حسابي» › «المظهر واللغة»: night theme, English, back to Arabic |

`subflows/start-demo.yaml` clears the app's data, opens the demo and skips
the first-run guide if it shows. Controls are found by `testID`
(`explore-demo`, `tab-now|day|habits|account`, `quick-task-input`,
`build-day-path`, `approve-path`, `new-habit`, `save-habit`,
`quick-start-skip`) and by the app's own words. `tests/maestroFlows.test.mjs`
(part of `node --test`) checks that every id still exists and every word is
still the app's text, so a renamed button fails there first.

## Running them

Needs, on the computer that runs them (none of this is on the development
machine as of 2026-12-21, so the flows have not been run yet):

1. Java 17+ and the Android SDK (an emulator, or a phone with USB debugging
   and `adb devices` listing it).
2. Maestro: https://docs.maestro.dev/getting-started/installing-maestro
   (on Windows: through WSL, or the Windows install in its docs).
3. The app installed: the latest EAS `preview` APK (`eas build --profile
   preview`), or a development build (`npx expo run:android`).

Then, from `mobile/`:

```
maestro test .maestro
maestro test .maestro/02-plan-day.yaml   # one flow
```

Screenshots (`takeScreenshot`) land in the folder Maestro runs from. The
flows tap the demo only, so they never need a password.
