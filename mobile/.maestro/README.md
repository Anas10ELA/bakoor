# Screen tests (Maestro)

Five flows drive the Android app on an emulator or a phone, in the demo
(«استكشف يومًا تجريبيًا»): no account, nothing sent to Appwrite.

| Flow | What it checks |
|---|---|
| `01-now.yaml` | «الآن»: the four tabs, «هذه اللحظة», «إعداد يومي» opens the day's setup |
| `02-plan-day.yaml` | «يومي»: one line becomes a task in «ما أدخلته», «ابنِ مسار اليوم», «اعتماد المسار», the approved day from Fajr |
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

First run: 2026-12-22, all five passing on an API 35 emulator (Pixel 6,
x86_64) with a local release build (signed with the debug key).

Needs, on the computer that runs them:

1. Java 17 and the Android SDK (platform-tools, emulator, a system image),
   or a phone with USB debugging that `adb devices` lists.
2. Maestro: https://docs.maestro.dev/getting-started/installing-maestro
   (on Windows its zip from GitHub, with `maestro.bat`).
3. The app installed: the latest EAS `preview` APK, or a local build:
   `npx expo prebuild --platform android --clean`, then in `android/`
   `gradlew assembleRelease -PreactNativeArchitectures=x86_64` and
   `adb install app/build/outputs/apk/release/app-release.apk`.

Then, from `mobile/`:

```
maestro test .maestro
maestro test .maestro/02-plan-day.yaml   # one flow
```

Screenshots (`takeScreenshot`) land in the folder Maestro runs from. The
flows tap the demo only, so they never need a password.

## Windows notes (from the first run)

- Build and run from a short path with no Arabic letters (for example a
  `git worktree` at `C:\b`, with `mobile` renamed `m` there). Gradle's C++
  step fails on Windows' 260-character path limit from deeper folders, and
  Maestro cannot open its output folder under `بكور`. Even at `C:\b\m` the
  C++ step needs its folder moved: after prebuild, add
  `android { externalNativeBuild { cmake { buildStagingDirectory = file("C:/x") } } }`
  to that copy's `android/app/build.gradle` (generated, never committed).
- A shell with `NoDefaultCurrentDirectoryInExePath` set needs
  `.\gradlew.bat`, not `gradlew.bat`.

## Writing flows

- Do not use `hideKeyboard`: on Android it presses Back, which closes a
  form or leaves the app when the keyboard is already gone.
- A scroll that starts on a focused text field moves the text, not the
  page; swipe once from lower on the screen first (see `02-plan-day.yaml`).
- Give long screens 30 s to scroll (the English settings page is longer
  than the Arabic one, and an emulator is slower than a phone).
- What lands on today's path depends on the clock, so check what the user
  entered and that the path was approved, not a task's slot.
