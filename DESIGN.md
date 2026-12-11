---
version: alpha
name: Bakoor (بكور) — Dawn
description: A calm, prayer-anchored day planner. Arabic-first and right-to-left, on a cool paper ground with deep dawn indigo for structure and a single warm sunrise gold for the one action that matters. The day is read around the five prayers; free time is shown, never left as blank space.

colors:
  # Light ("day") theme — the values that win in src/brand-polish.css
  canvas: "#f9fafc"          # --planner-bg
  surface: "#ffffff"         # --planner-panel
  ink: "#192027"             # --planner-ink
  muted: "#56616b"           # --planner-muted
  hairline: "#d9dee4"        # --planner-line
  indigo: "#28345c"          # --planner-green (name is historical: it is the brand indigo)
  indigo-deep: "#1c2541"     # --planner-green-2
  indigo-soft: "#edf0f7"     # --planner-mint
  dawn-action: "#ffc857"     # primary button fill
  dawn-action-hover: "#ffd67d"
  dawn-ink: "#0b132b"        # text on dawn-action, strong edges
  sun: "#ba7c14"             # --bakoor-sun, small warm accents
  gold: "#b9811f"            # --planner-gold, free-time pills, capacity ribbon, prayer dots
  gold-soft: "#f9eed7"
  gold-text: "#8a5f14"       # --bakoor-gold-text, gold as small text (>= 5:1); night #e4b04e
  prayer: "#956517"          # --bakoor-prayer
  prayer-soft: "#fbf1db"
  blue: "#2f7190"            # --planner-blue (task tones)
  coral: "#a55460"           # --planner-coral (errors, overload)
  night:
    canvas: "#181a1e"
    surface: "#22252b"
    ink: "#f9fbff"
    muted: "#b9c0cc"
    hairline: "#454a55"
    accent: "#ffcf6a"        # indigo becomes sunrise gold at night
    accent-soft: "#332e23"
    sun: "#ffc857"
    prayer: "#f3c568"
    prayer-soft: "#352f22"

typography:
  family: '"IBM Plex Sans Arabic", Tahoma, "Segoe UI", Arial, sans-serif'   # var(--bakoor-font), bundled (src/fonts.css)
  weights: [400, 600, 700]
  countdown: { fontSize: 56px, fontWeight: 750, lineHeight: 1.1, numerals: tabular }
  title: { fontSize: 18px-24px, fontWeight: 700 }
  body: { fontSize: 14px-16px, fontWeight: 400 }
  meta: { fontSize: 12px-13px, color: muted }

rounded:
  xs: 3px
  sm: 6px      # slim timeline rows
  md: 7px-8px  # cards, timeline blocks, buttons (the common case)
  lg: 10px     # panels, ribbon, inputs
  sheet: 18px  # bottom sheet top corners
  full: 999px  # pills (free-time pills, chips)

spacing:
  gutter: 6px          # between any two items on a timeline (ROW_GUTTER)
  page: 16px           # side gutter on phones
  touch: 44px          # minimum touch target
---

## Overview

Bakoor plans a Muslim's day around the five prayers. The interface should feel like an early
morning: quiet, unhurried and clear. The ground is a cool paper white (`canvas`), structure is
drawn in dawn indigo (`indigo`), and there is one warm colour of action: sunrise gold
(`dawn-action`) for the single most important button on a screen. At night the system inverts:
graphite grounds, and gold takes over the accent role that indigo plays by day.

The product is **Arabic-first and right-to-left**. English is a full second language, mirrored
with `dir="ltr"`. Times, durations and number ranges are wrapped in `dir="ltr"` so they never
reorder inside Arabic text.

**Key characteristics**
- One warm action per screen (`dawn-action` with `dawn-ink` text); everything else is outline or text.
- The day is read in five **stations** (Fajr→Dhuhr, Dhuhr→Asr, Asr→Maghrib, Maghrib→Isha, Isha→end).
- Prayers are anchors, drawn as **slim rows**, never as tasks to drag.
- Free time is never blank space: it is an **elastic pill** that can be tapped to fill.
- Calm motion: short, `transform`/`opacity` only, all of it off under reduced motion.

## Colors

- **Indigo** (`indigo`): headings accents, active navigation, focus rings, the brand mark. Not a button fill.
- **Dawn action** (`dawn-action` / `dawn-ink`): the primary button only ("ابنِ يومي", "أضف إلى يومي", "اعتماد المسار").
- **Gold family** (`gold`, `sun`, `prayer`): prayer dots, free-time pills, the capacity ribbon fill, small celebrations. Gold marks *time*, not *action*. Gold as **small text** (eyebrows, greeting, «نُقلت», week headings) uses `gold-text` (`--bakoor-gold-text`), never `gold`, which reads only 3.4:1 on white; fills, lines and large text keep `gold`.
- **Coral** (`coral`): errors and an overloaded day. Never decorative.
- **Neutrals** (`ink`, `muted`, `hairline`, `surface`, `canvas`): everything else.
- Night theme is selected with `:root[data-theme="night"]`; every colour above has a night value. Never hard-code a light-only colour in a component.

## Typography

- One family for Arabic and English: **IBM Plex Sans Arabic** (SIL OFL 1.1), weights 400/600/700, bundled in `src/assets/fonts` and loaded from `src/fonts.css` with `unicode-range`, so Arabic and Latin files load only when needed. Never a font server: the service worker saves the files at install, so text looks the same offline. Use `var(--bakoor-font)`; Tahoma is only the fallback.
- Big numbers (the Now countdown, the routine timer) use the same family at 56/700 with `tabular-nums`. The share card is drawn with it too (it waits for the font before drawing).
- Titles 18–24px bold; body 14–16px; meta lines 12–13px in `muted`.
- Inputs are at least 16px so phones do not zoom on focus.
- Durations are written naturally in Arabic (ساعة، ساعتان، 3 ساعات و15 د) via `freeDurationText`.

## Layout

- Phone first (375px wide); 16px side gutter; no horizontal scroll.
- **App shell, not a web page**: a 56px header with only the logo (tapping it goes home to «الآن»). **«حسابي»** (account tab) opens with a profile card — a 64px avatar (one of Bakoor's own — first letter, dawn, crescent, star, book, sprout, mountain, cup, all in the identity's colours, no violet; a photo upload joins the same picker later), a greeting line «أهلاً بك،» on the first day / «مرحباً بعودتك،» after, the name 24/32, e-mail and place 12/16, a 48 edit button that opens «ملفك» (name field + 4-a-row avatar grid of 56 in 64 cells + «احفظ»; the name is never an e-mail), and up to three 72-high stat tiles (today's prayers, this week's habits, days with Bakoor) — then the settings in order of daily use: يومك (sleep, profile), الصلاة، التذكيرات، المظهر، البيانات، الدعم والخصوصية، الحساب. The bottom bar has **four tabs** — الآن، يومي، العادات، حسابي — with a 24px icon and a 12px label; the active tab is marked by a gold capsule behind its icon (Material 3 style). No tap highlight, no text selection on chrome, no rubber-band pull in installed mode; the header respects the status bar (`viewport-fit=cover`).
- **Launch**: the page's first paint (index.html), the in-app loading screen and the phone's launch screen are the same thing: the full-bleed icon (96px, 24px corners) centred on `#0b132b`. The installable icon is full-bleed (`bakoor-icon-*.png`, purpose `maskable`) so Android's shape never shows empty corners.
- **Time fields** (`TimeField`): never the system clock dialog. A field shows «10:30 م»; tapping opens a bottom sheet with hour and minute wheels that snap (minutes in 5s), a centred gold band, a ص/م switch, and one large pill «تم 10:30 م»; «اكتب الوقت» falls back to typing. Values stay "HH:MM" (24 h).
- **Booking time yourself** («حجز وقت بنفسي»): a block that crosses a prayer is accepted as typed; the prayer keeps its time and the day shows the block cut around it (`bookingAroundPrayers` / `splitAroundPrayers`). Under the fields a gold-soft note says so in the fields' own 12-hour form: «يتخلله صلاة المغرب (5:40 م – 6:15 م)؛ يبقى وقت الصلاة محفوظًا، ويظهر البلوك في يومك: 6:15 م – 8:48 م.» Refused only when nothing is left outside the prayer. Any time in a message is written like the fields (`clock12`).
- **Hybrid timeline** (live day and proposal):
  - Blocks keep a readable height (at least 84px, more if their content needs it — measured after render).
  - Prayers and adhkar are **slim rows**: 30px slot, 24px visible, time · name · check.
  - Free stretches of 15+ minutes inside a station become **gap pills**, height `min(88, max(36, 36 + 22·ln(m/15)))`.
  - A day with nothing but prayers fits in **624px** (13 × 48 touch slots): pills shrink proportionally above 48, keeping their order. A Ramadan day has three more slim rows (السحور، الإفطار، التراويح): 16 × 48 = 768.
  - **Friday**: Dhuhr's slim row is «صلاة الجمعة», from the time the person leaves for the mosque (0–60 min before the adhan, default 30) until 45 minutes after it. **Ramadan** (Umm al-Qura month 9, «وضع رمضان» on «تلقائي»): «السحور» ends at the imsak (Fajr − 10, 30 min), «الإفطار» follows the Maghrib prayer (30 min, never into Isha), «التراويح» follows Isha (60 min); all three are locked worship rows like the adhkar. The adhan times themselves never move for these (`src/lib/prayerRules.js`).
  - Every item sits in its slot with an 8px gutter (4 above, 4 below). Nothing overlaps.
  - Hour lines are hidden inside a compressed free stretch (the pill shows its own range).
- **Capacity ribbon** at the top of a timeline: "مشغول X٪ · متاح Y٪" and the usable free time.

## Spacing & sizing (8pt grid, `src/spacing.css`)

Every space and height is a multiple of 4 or 8; nothing is 5, 10 or 15. Type is a Major Third (×1.25) rounded to the grid. Every control has a **48×48 touch area**, even when its visible icon is 24×24. The numbers live as tokens (`--space-*`, `--text-*`, `--hit`) and in `timelineScale.js` (`GRID`, `ROW_GUTTER`, `COMPACT_ROW_HEIGHT`).

| Token | Value | Use |
|---|---|---|
| `--space-1` | 4 | icon to its label |
| `--space-2` | 8 | between related items; the timeline gutter |
| `--space-3` | 12 | inside compact rows; card top/bottom padding |
| `--space-4` | 16 | page edge, card sides, below a block |
| `--space-6` | 24 | between groups |
| `--space-8` | 32 | between sections |
| `--hit` | 48 | smallest touch area |
| type | 12/16 · 16/24 · 20/28 · 24/32 · 32/40 | tertiary (times) · secondary (tasks, body) · primary (prayer names) · titles · the countdown |

Fixed sizes on a phone: header 56 · bottom bar 80 (12 + 32 capsule + 4 + 16 label + 16) · floating add 56, 16 from the edge and the bar · Settings and «…» 48 · capacity ribbon 96 (12% of an 812 screen: 16 + 24 + 8 + 16 + 8 + 8 + 16) · routine button 72.

Bottom bar and the Base44 badge (phones, `src/spacing.css`): the badge is fixed 16 from the bottom and 40 high, so the bar floats `--bakoor-nav-lift` = 56 + safe area above the screen's edge, 12 from the sides, 20 radius, a hairline and a soft shadow; the content's bottom padding, the floating add, toasts, the proposal's action bar and the lock bar all add the same lift, and bottom sheets end with it too (their last button never sits under the badge). If the badge goes (paid plan), set the lift to the safe area alone. Heights use `100dvh` after a `100vh` fallback.

Timeline (live day): every item sits in a slot that is a multiple of 8 and includes an 8 gutter (4 above, 4 below), so two items are always exactly 8 apart.
- Prayer/adhkar row: 40 visible (48 slot); prayer name 20/28 bold, adhkar 16/24; time 12/16; check 24 inside a 48 touch area that meets, never overlaps, the next row's.
- Task card: at least 72 (12 + 48 touch row + 12), sides 16, title 16/24 (two lines max), time 12/16; slot 80 for 30 min, 96 for 1 h, 112 for 2 h, 128 at most; taller content is measured and rounded up to 8. Icon actions are 48×48 with 20 icons; «ابدأ التركيز» is a 48-high pill.
- Free-time pill: slot = the log formula rounded to 8, never under 48 (a 40 pill, full touch area) nor over 96; spent free time 32 (not tappable).
- Minutes too short to use (under 15, no pill) take no room on the live day, so the 8 rhythm is never broken; the proposal keeps real minutes for dragging.
- An empty day needs at least 13 × 48 = 624 (5 prayers, 2 adhkar, 6 pills); the earlier 460 target predates the 48dp rule.

Habits: rows at least 72 (12 + 48 + 12), check 24 in 48, «…» 48, week dots 8 with 4 between.

## Elevation & depth

Soft depth (`src/polish.css`, loaded last): cards and panels float with `--bakoor-shadow-card` (`0 1px 2px` + `0 8px 24px`, very light) instead of a hard border; dialogs, sheets and toasts use `--bakoor-shadow-raised`. At night a faint edge (`--bakoor-card-edge`) is kept because shadows barely show on dark grounds. The primary (gold) button carries a faint warm glow. No glassmorphism, no neon glow, no gradients on working screens (the sign-in brand panel and the share card are the indigo gradients).

## Shapes

- Cards, panels, live-day capsules: `--bakoor-radius-card` 16px. Dialogs and sheets: `--bakoor-radius-dialog` 20px. Buttons, inputs, chips, menus' items: `--bakoor-radius-control` 12px (menus themselves 14px). Timeline blocks in the proposal keep 7–8px so dragging stays precise.
- Free-time pills: 18px radius (a full pill when short, a soft rounded rectangle when tall — never an oval). Slim rows: 6px with a 3px coloured inline-start edge.
- Pills and chips are fully rounded (999px). Free-time pills use a **dashed** gold border; past free time a **dotted** hairline.

## Components

- **Primary button**: `dawn-action` fill, `dawn-ink` text, 44–50px tall, icon + verb + object.
- **Secondary button**: surface fill, hairline border, ink text.
- **Live day screen** (Structured-style): the title and one **"…" menu** (edit path, review day, rescue day, estimate note); nothing else above the timeline but the capacity ribbon, which also carries the day's progress ("3 من 14") and its status chip (مريح / ضيق / مزدحم). A floating **"+"** (56px, dawn-action, bottom inline-end) opens the bottom sheet on the next usable free stretch.
- **Live card (capsule)**: height `min(150, 84 + 28·log2(minutes/30))`, grown to fit its content; 16px radius, no border, soft shadow, tone tint; a 36px round icon with a thin 4px time track under it; titles wrap to two lines. The next task to work on shows a labeled **"ابدأ التركيز"** pill under its title; other cards keep icon actions.
- **Spent free time** (over, or under 15 minutes left) shrinks to the 36px minimum pill.
- **Timeline block** (proposal): surface tint of its tone, coloured inline-start edge, title, time range `dir="ltr"`, actions (focus, could-not-do, check).
- **Slim prayer row**: time, name, "الحالية/التالية" label when active, 24px round check with a 44×30px hit area that never overlaps a neighbour's.
- **Gap pill**: dashed, `+ {duration} فراغ`, the time range when it is tall enough; tap opens the **bottom sheet**.
- **Planning flow**: two steps — «الاستعداد» then «المسار» (Structured). «ابنِ مسار اليوم» on the setup screen builds the proposal directly; there is no separate review screen. On the proposal, the session count, task time and what is left outside the day sit in the capacity ribbon's header; «كيف اتُّخذت قرارات اليوم؟» is inside the plan-options fold. Notes about the proposal (starts from now, a task skipped as a habit repeat) fold into one line with a «+N» chip; «the day is over» always stays fully visible. On phones the «مقترح فقط» badge is hidden (the title already says «مسار مقترح»).
- **Week strip** (top of «الآن», «إعداد يومك» and the live day; not on the proposal step, whose header already names the day): a 48 title button with the month («نوفمبر 2026», or «جمادى الآخرة 1448 هـ») and a «ميلادي/هجري» chip — tapping it switches calendar (also in «حسابي ← المظهر», saved per device). Seven 48-wide day cells (88 high: short name 12/16, the day in a 40 circle, five 4px dots); Saturday first in Arabic, Sunday in English. The five dots are that day's prayers, gold when prayed (kept on the device for 21 days, no times or tasks). The chosen day is a gold capsule (white number inside), today has a gold ring, past days are dimmer. Only today and tomorrow open (they are the days Bakoor plans); on the week's last day the strip slides one day so tomorrow stays visible. It replaces the old «اليوم / غدًا» switch.
- **Continue with Google** («المتابعة عبر Google», sign-in and sign-up only): below the submit button, after an «أو» divider; a real `<button>`, white with a #dadce0 hairline in both themes (Google's sign-in branding), Google's four-colour G at 18px, as tall as the submit button (50px), 4px radius like the form. While leaving: a spinner and «ننقلك إلى Google…», disabled. Each failure has its own message in a card right under the Google button (so the tapped button never moves), `role="alert"`; the card holds its own action — in an app's own browser «انسخ رابط بكور لفتحه في المتصفح» copies origin + path only and reads «تم النسخ» for 2 s (`aria-live="polite"`). On phones the sign-in form starts at the top, not the middle. One «أو» only (between «تسجيل الدخول» and Google); «استكشف يومًا تجريبيًا» is a box-less text button under «ليس لديك حساب؟», 16 apart. Hidden if `GOOGLE_SIGN_IN_ENABLED` is false.
- **Support and privacy** («حسابي ← الدعم والخصوصية»): two 60-high links. «أرسل ملاحظة» opens a bottom sheet: three 48-high kind pills in one row (مشكلة، فكرة، أخرى; the chosen one indigo-soft with an indigo edge), a 5-line message field (16/24, up to 1000 characters, a tabular `n/1000` count at the end side), one muted line saying only the operator reads it, and one gold «أرسل» (its icon mirrored in RTL). A failed send keeps the text and says why (offline, or try later); a sent note becomes a green «وصلتنا ملاحظتك» line and «تم». In a demo there is no form: the sheet says notes need an account and its gold button opens the sign-up form. «الخصوصية» opens `/privacy.html`, a standalone page (Arabic then English, same tokens, light and dark) also linked under the sign-in form as a quiet 48-high text link. The page states only what the code does; when retention, storage or third parties change, update it in the same change (a unit test checks its numbers).
  - **«احذف حسابي»** (accounts only, last row of «الحساب», title in coral): a bottom sheet — what is deleted and when (30 days), «نزّل نسخة من بياناتي أولاً», a 44-high «أفهم أن الحذف نهائي» checkbox, and a coral «أرسل طلب الحذف» that stays disabled until it is ticked. It sends one request (Feedback, screen `account-delete`); nothing is deleted from the app. Then «وصل طلبك» and «سجّل الخروج».
- **Carrying the demo over** (`DemoCarrySheet`, once per account after sign-in, inside `.planner-app`): «أكمل ما بدأته في التجربة», what the demo holds on this device («عادات: 1، مهام: 1، أوقات محجوزة: 1»), up to six titles, then «انقلها إلى حسابي» (primary) and «لا، ابدأ من جديد». A failure keeps what arrived and offers «أعد المحاولة».
- **«احصد يومك»** (Now, after Isha or at the day's end, today's approved plan): a panel like the Now cards — a gold moon, «أنجزت 2 من 4 من مهام اليوم. ما بقي:», up to three open titles, and «انقلها إلى الغد (n)» (48 high), the same move as «لم تُنجز اليوم». Moved tasks leave today's count; with nothing open it reads «أنجزت كل مهام اليوم».
- **«راجع يومي»** (the «…» menu; in Now as a link once the day winds down): a sheet with three result tiles (rate, done/planned, deep work), energy as the three-bolt segment, focus as five 48 stars, the main reason only when something was left, «تعديل واحد للغد», the «انتقل إلى تخطيط الغد» switch, and one gold «حفظ المراجعة» («تحديث المراجعة» once saved). In the phone app the reason is eight 48-high wrap buttons, not a dropdown.
- **Five-prayer days** (Now, under the prayer dots, from 2 days): one centred gold-text line «أيام متتالية بالصلوات الخمس: 3», from this device's three-week record. No flame, no badge.
- **«كيف كان أسبوعك الأول؟»** (Now, accounts, day 7 to 30, once): three pill choices (44 high), then an optional two-line note and «أرسل»; the thanks replaces the question; × closes it for good.
- **«ابدأ بقالب جاهز»** (Habits, Arabic, fewer than three active habits, «عاداتي» view): three of Bakoor's templates as 64-high cards (name, blurb, «4 عادات» in gold text), «اعرض كل القوالب (7)», and «إخفاء» for good. A tap opens the usual template sheet («من بكور»).
- **Prayer reminder lead** (Account → reminders, shown once «تنبيه الأذان» is on): «عند الأذان / قبل الأذان بـ 5 / 10 / 15 د». An early reminder reads «الظهر بعد 10 د» / «أذان الظهر عند 12:00.».
- **Phone reminders** (the phone app, Account → «التذكيرات»): the phone schedules a week of notifications itself, so they arrive with the app closed and offline. Rows: «تنبيه الأذان» (switch; asks the system permission on first turn-on; blocked → «التنبيهات ممنوعة لبكور من إعدادات الهاتف» and a «افتح إعدادات الهاتف» button), its lead, «التنبيه في الدقيقة نفسها» with «اسمح بها» only while Android's exact-alarm permission is missing, «تذكير التخطيط المسائي» («بعد العشاء · 6:47 م», the account's setting), then the haptics switch and a muted MoonStar note on how they arrive. An adhan notification reads «حان وقت صلاة العصر» / «أذان العصر الآن · 3:20 م» and carries one action, «تم», which opens Bakoor and marks that prayer in today's path (or says why it cannot: no approved path, already marked). An early reminder has no «تم»: the prayer's time has not come. On a Friday with «صلاة الجمعة في المسجد» the Dhuhr reminder says «الجمعة», and «حان الذهاب إلى الجمعة» comes at the leaving time when that is earlier. Tapping the evening reminder opens tomorrow's setup. The notification icon is the dawn mark in white (sun, two arcs, horizon), tinted gold.
- **Live block** (the phone app, Android; Account → «التذكيرات» → «العدّ التنازلي في شريط الإشعارات», on by default): while today's path is approved, one silent, low-importance notification stays pinned with the current block's title, «حتى 2:00 م · التالي: صلاة العصر», and a countdown to its end that the system keeps (a chronometer). Free time is a segment of its own, «فسحة في يومك» / «التالي: صلاة العصر · 3:20 م», counting down to the next block, never blank. At each end the next segment replaces it; after the last block it goes. Done blocks leave it at once (their time becomes free time). Tapping it opens Bakoor. Never a sound or a vibration.
- **Sleep helper** («مساعد النوم», the website's SleepCalculator): opened from «مواعيد نومي» in «الآن» once the day winds down, «النوم» in «مساعد التخطيط», and «حسابي» → «يومك» (the row shows «تنام 10:30 م · تستيقظ 6:45 ص»). In the phone app it is a full screen with a 48 close: the kicker and «ابدأ يومك من الليلة السابقة», a «متى أستيقظ؟ / متى أنام؟» segment, the answer card (icon in gold-soft, the time at 44 with ص/م, «في اليوم التالي»), the time field (`TimeField` wheels), the length as a 48 «−»/«+» stepper in quarter hours plus 7/8/9-hour chips (no slider), the settling time as a select, then bed / asleep / wake rows, the Fajr card (gold-soft with TriangleAlert when Fajr falls inside the night, never coral) with «الاستيقاظ قبل الفجر بـ15 دقيقة» or «نم الآن حتى الفجر», the one-night card with «أضف القيلولة إلى مسار الغد» (after the Dhuhr prayer block), and one gold «حفظ مواعيد النوم». Saving also ends the planned day at the bedtime (`dayEndForBedtime`). Times are the city's clock.
- **Fajr alarm** (the phone app, Android; Account → «التذكيرات» → «منبّه الفجر», off until turned on): rings on the phone's alarm tone and the alarm stream, so it is heard on silent, repeating with vibration until «استيقظت» or «غفوة 5 د» (two plain notification actions, «استيقظت» first), for at most 10 minutes. Text: «منبّه الفجر» / «أذان الفجر الآن · 5:05 ص» or «الفجر بعد 15 د · 5:05 ص» (the mosque's minutes, the city's clock). While on, «متى يرنّ» is a select (at the adhan / 10, 15, 20, 30, 45 min before) with «المنبّه التالي: غدًا 4:50 ص» under it. It is a heads-up notification, never a full-screen takeover, and never moves or replaces the Fajr prayer block.
- **Your mosque, Friday and Ramadan** (Account → الصلاة, after «قاعدة العروض العالية»; `src/lib/prayerRules.js`, `PrayerOffsetsSheet.jsx`): «مواقيت مسجدك» shows the minutes in use («العشاء +5 · المغرب +3», or «كما تحسبها طريقة الحساب») and «تغيير» opens a bottom sheet with one 52-high row per prayer: the name, then a 44×44 «−» / value / «+» stepper (±30 min; the value is `<bdi dir="ltr">` so «−1 د» reads right), «أعد الضبط» and one primary «تم» that saves. The minutes move the adhan everywhere (the day, «الآن», reminders, the sleep helper) because they come from the person's own mosque. «صلاة الجمعة في المسجد» is a switch; while on, «الذهاب إلى الجمعة» picks «عند الأذان / قبل الأذان بـ 15 / 30 / 45 / 60 د». «وضع رمضان»: «تلقائي في رمضان / متوقف». Kept on the device first, then on the account (`UserPreference.prayer_rules`); if the account cannot take it yet: «حُفظ على هذا الجهاز فقط…».
- **«أضف بكور إلى شاشتك الرئيسية»** (Now, from the second day the app is opened, not installed, not inside another app's browser): a Now panel with a blue download icon, one line on why, and either «أضِفه الآن» (the browser's own install dialog) or, on iPhone Safari, the two Share-button steps; × is «ليس الآن» and rests it 30 days.
- **Typing on a phone**: the page shrinks with the keyboard (`interactive-widget=resizes-content`), so bottom sheets sit above it; while a field is in use and the keyboard is up, the floating bar and the add button step aside (`html[data-keyboard="open"]`).
  - When this tab has hit an error, the note sheet adds one unticked 44-high checkbox row «أرفق آخر الأخطاء على هذا الجهاز (n)» above the privacy line; ticked, a small LTR monospace box (max 96 high, scrolls) shows exactly the text that will be appended (`src/lib/errorLog.js`, AUDIT.md A-07).
- **Moving a task** (edit mode on the proposal, `src/lib/moveTask.js`): a swipe scrolls; a 220ms long press (mouse: at once) lifts the card with a light vibration — 2% larger, a deep shadow and a gold edge — and it follows the finger. A dashed gold landing slot shows the exact time it will get, and the tasks in the way slide (160ms) to where they would go, outlined in gold. Drop rules: in a task's first half it takes that task's place, in its second half it goes right after it; everything later moves later just enough, a task that would cross a prayer goes right after the prayer; prayers never move. Nothing is refused unless the day has no room (the slot turns coral). Near the top or bottom edge the day scrolls by itself. After the drop a toast says what moved («وتأخّر ما بعدها») with «تراجع» for 6 seconds. Arrow keys move by 5 (Shift: 15); up into the previous task trades places with it. In the phone app (`mobile/`) the same edit mode opens from the live day's «…» menu («تعديل المسار»): the free-time pills step aside, «اعتماد المسار» saves the edited path as a new revision and «إلغاء التعديل» drops it; a plain tap on a task opens two 48-high buttons under its time, «أبكر 15 دقيقة» / «أخّر 15 دقيقة» (the same step as the arrow keys), so a move never needs the gesture.
- **Zaid (زيد)** — built, switched OFF until the next update (`ZAID_ENABLED`, see docs/next-update-zaid.md) (habits tab, `src/lib/zaid.js`, `ZaidSheet.jsx`): a 72-high entry row under the habits title (Zaid's mark: a gold crescent on dawn indigo, never a robot) and «+ عادة جديدة» both open a full-height sheet. Zaid's bubbles are white with a hairline on the start side, the person's are indigo-soft on the end side, 16/24 text; a three-dot typing bubble while waiting. Quick replies are 48-high pills in one scrolling row above a pill input and a gold send button. When the habit is agreed, a card appears in the conversation: title 20/28 and minutes, the prayer as a gold-soft pill, the hard-day minimum, the setup step and the reward with gold icons, the identity line in indigo, and one gold «احجزها في يومي». Booked, it turns green «في يومك» with «افتح يومي» and «تراجع». Only the person's yes books (the model can never book); the demo runs the same steps with fixed questions and no AI. «أضفها بنفسي» under the input opens the form. Zaid asks one question at a time, ties every habit to a prayer, and never gives religious rulings or medical advice.
- **Templates (قوالب, Hevy-style shared routines)** (`src/lib/blueprint.js`): «شارك روتيني» in the live day's «…» menu and a 48 share icon beside «+ عادة جديدة» open a bottom sheet: from the habits tab a «روتين أي يوم؟» row of 40 pills (كل الأيام + the seven weekdays, Saturday first in Arabic) keeps only that day's habits («روتين يوم الأحد»); a name field (a name is suggested from the main prayer), 64-high item rows with a 24 round check (habits on, one-off tasks off, prayers and reservations never offered), a square card preview (dawn indigo, name 72px, prayers as gold pills, up to five items, «3 عادات · 70 دقيقة»), a 56-high row «يظهر للمستلم: صمّمه …» read from the account's name (never typed in the sheet) with a switch to send without a name, the link itself in a 48 read-only field, an optional «أرفق صورة القالب», one gold «شارك الرابط (n)» and «انسخ الرابط». The routine travels inside the link after «#bp=» (never stored, nothing else in it); index.html keeps it before the Base44 SDK cleans the address. The friend sees the same rows with the time each gets in their own day and one muted status line (full window → later; «عندك مثلها» unticked; no room → unticked), «صمّمه أنس» as the eyebrow when a name came with it, a 48 «عدّل» on each row that opens an editor under it (name 48, seven prayer pills 40, a −/+ 5-minute stepper 48; the time and status follow each edit at once; editing an item ticks it; «أرجع القالب كما أُرسل»), a «متى تطبّقه؟» row of four 48 segments (اليوم، غداً، يوم آخر → the next seven days as pills, كل أسبوع → weekday pills, preset to the sent day) — the preview shows that day — and one gold «أضف إلى يومي / إلى يوم الخميس / إلى روتيني الأسبوعي (n)»; one day adds tasks on that date that follow their prayers (Task.period_anchor, read by the planner except the entity's default «morning»), weekly adds habits on the chosen weekdays; a day other than today then opens in «يومي»; items become daily habits on their prayers, and a toast offers «تراجع». Signed out, a gold-edged card «قالب بانتظارك» sits above the sign-up form with «جرّبه في يوم تجريبي». No feed, likes or counters. Link previews use `public/brand/og-image.png` (1200×630).
- **My week (أسبوعي)** (`WeeklyRoutine.jsx`, habits tab toggle «عاداتي / أسبوعي»): one 48-high segmented track of seven day names only (no numbers; the count is in each tab's label for screen readers): the chosen day a gold pill, today a short gold underline, an empty day muted, «روتين يوم الاثنين» 20/28 with «عادتان · 60 دقيقة», the day's habits grouped by prayer (gold 12/16 headings, 56 rows: title, minutes · «كل يوم» or its days), two 48 secondary buttons «أضف ليوم …» (the habit form opens with that day only) and «انسخ هذا اليوم إلى…» (weekday pills + gold «انسخ (n)»; adds the days to that day's own habits, every-day habits untouched), and two text links «شارك روتين يوم …» / «شارك الأسبوع كاملاً». Habits' repeat_days stay the single source. A week template carries each item's days (a 7-bit number per item); the friend's sheet adds «أسبوعياً» (each item on its days, editable per item) and a row of the template's days (count each, empty days dimmed); «اليوم / غداً / يوم آخر» apply the shown day's routine to that date.
- **Quick add** (Things 3): one line, «مثال: مراجعة درس 30د بعد العصر…». Bakoor reads the length (30د، ساعة ونص، 1h 30m), the prayer anchor (بعد العصر، الصبح، after asr, tonight) and «ضروري» / "!"; what it read shows as small chips under the line. Energy, length, time and the minimum version sit in a folded «التفاصيل» row that shows its current values. Enter adds and keeps the cursor in the line for the next task.
- **Habits list** (Things 3 / Fabulous): one rounded panel, a row per habit — a 28px gold result circle (filled when done, dashed when partly logged, muted when not due), the name with one detail line (amount · prayer anchor, or what was logged), the week as seven dots (gold = done, light gold = partly, open gold = today, faint coral ring = missed, small grey = rest day; oldest at the start of the line), and a borderless «…» menu (log yesterday when missed, edit, pause). One summary line above: «1 من 3 اليوم · 67٪ هذا الأسبوع». Presets live behind «اكتشف أوراداً وعادات».
- **Habits tab in the phone app** (letter M): the same list in one card (rows 72, the 28 circle in a 48 target, 8px dots, a borderless 48 «…» that opens a bottom sheet of 56 rows: «سجّل لأمس», «تعديل العادة», «إيقاف العادة مؤقتًا»). The header is «استمرارية الأسبوع» over «العادات والأوراد» with the one gold «عادة جديدة». The habit form is a bottom sheet: every choice is a 48-high chip (indigo-soft when chosen), the seven days are 48-high pills (indigo when on), the minimum sits on gold-soft, the preview on indigo-soft, and the gold save is pinned under the sheet. A unit saved as a word is shown as it is, never as a key.
- **Templates and «أسبوعي» in the phone app** (letter N, `mobile/src/Blueprints.js`, `WeekRoutine.js`): the habits header adds the 48 share icon (hairline, beside the one gold «عادة جديدة»), and under it a «عاداتي / أسبوعي» track of two 48 segments (the chosen one white on indigo-soft). «أسبوعي» is the website's: one rounded track of seven 48 tabs with one-letter day names (the full name and the count for screen readers), the chosen day a gold pill, today a 16×2 gold line, an empty day dimmed; the day's habits by prayer in one card (rows 56); «أضف ليوم …» and «انسخ هذا اليوم إلى…» are full-width 48 secondary buttons, one above the other; the copy panel (indigo-soft) has 48 day pills and the gold «انسخ (n)». The share and template sheets are bottom sheets with every choice a 48 chip; the share sheet has no picture card and no «انسخ الرابط» (the phone's own share list has «نسخ»). A template's add is the sheet's gold footer button, the note under it muted. After adding, a toast on dawn indigo deep sits above the bar: one line in white and a gold «تراجع» (48), 7 seconds. A template link opens the app at the website's address (`https://…base44.app/#bp=…`) or `bakoor://…#bp=…`.
- **Welcome, profile and fingerprint in the phone app** (letter O, `mobile/src/QuickStart.js`, `Profile.js`, `FingerprintScreen.js`): full-screen, canvas background. The welcome has a 48 dawn-ink mark with a gold sparkle, the gold «الخطوة n من 3» kicker, the 20/28 title, «لاحقًا» as a 48 text button, and three 4-high progress bars (gold when reached). Its five prayer tiles are prayer-soft, the time on one line (LTR number) and ص/م under it. Choices are 48 pills (indigo border and indigo-soft when chosen); a list that would wrap unevenly at 375 uses full-width rows or two columns instead. The day's result line sits on gold-soft. The footer keeps «رجوع» (secondary) beside the one gold action (twice as wide). The profile card's avatar is 64 with a 3 gold ring, drawn from the website's gradients; the edit is a 48 pencil; the stats are three tiles (gold 10%, min 72, label above a 20/28 tabular number). The avatar picker is a grid of 64 targets, the chosen one ringed in gold. The fingerprint's four steps sit in the same rounded gold-pill track as «أسبوعي» (icon over label, 48); each step opens at its top; its summary card is indigo-soft without a shadow.
- **Continue with Google in the phone app** (letter P, `mobile/src/SignIn.js`): the website's button as is (white, #dadce0 hairline, 4 radius, 50 high, the four-colour G at 18, «المتابعة عبر Google» 600 in #1f1f1f), after a hairline «أو» divider under the email buttons. While Google's page is open: a spinner and «ننقلك إلى Google…»; a second tap does nothing. Its failures use the website's wording, in coral under the buttons like the other sign-in errors.
- **The demo in the phone app** (letter Q): «استكشف يومًا تجريبيًا» is a box-less text button under the Google button. Inside the demo:
  - The header shows a «تجربة» pill on the far side from the brand: goldSoft fill, goldText 700 at meta size, 32 high with an 8 hit slop. It sits beside the «بكور» button, never inside it, and opens «حسابي».
  - «حسابي» › الحساب shows «نسخة تجريبية», the website's demo line in muted text, and a secondary «أنشئ حسابًا» button (back to sign-in, the demo kept).
  - After signing in, once per account: the website's carry sheet, «أكمل ما بدأته في التجربة». It lists up to 6 of the visitor's own items as bullets (then «و{count} غيرها»). The gold «انقلها إلى حسابي» sits over a secondary «لا، ابدأ من جديد». When done: «صارت في حسابك» and «تم». Errors are coral, under the list.
- **Data, support and deletion in the phone app** (letter R, «حسابي»), in the website's order: بياناتك, then الدعم والخصوصية, then الحساب.
  - «بياناتك» holds the description in muted text and a secondary «تنزيل بياناتي» (Download icon). The result line goes under it: muted on success, coral on failure.
  - Rows that open something (`LinkRow`, the website's settings-link): icon at the start, a 700 title over a muted line, a chevron pointing left, at least 64 high, hairline between rows. «احذف حسابي» is the one with a coral title; its icon stays ink.
  - «أرسل ملاحظة» sheet:
    - kind chips in 3 columns, each with an icon (Bug, Lightbulb, MessageSquareText);
    - a 120-high field with a LTR `n/1000` counter under it;
    - the privacy line in muted text;
    - a gold «أرسل» with the Send icon flipped for RTL.
  - Done states (note sent, deletion requested): a green check in a soft green square beside the sentence.
  - «احذف حسابي» sheet:
    - a secondary «نزّل نسخة من بياناتي أولاً»;
    - a 48-high checkbox row «أفهم أن الحذف نهائي» (24 box, indigo when ticked);
    - a gold «أرسل طلب الحذف», disabled until the box is ticked.
- **English in the phone app** (letter S): Arabic is the default and is drawn right to left; English is the exact mirror image.
  - Screens are written right to left. In English every style is mirrored as it is read (`src/lib/mirrorStyle.js`): left ↔ right sides, `row` ↔ `row-reverse`, text alignment, and `alignItems` in a column. Vertical things never change. Text that is left-to-right on purpose (a link, a code, a time) stays where it is.
  - Use `styleSheet(...)` from `mobile/src/lang.js`, never `StyleSheet.create`, and `ArrowForward` / `ArrowBack` / `ChevronForward` for arrows that follow reading order. An icon flipped for RTL (Send, skip) is flipped only in Arabic.
  - Times read «5:05 ص» in Arabic and «5:05 AM» in English (`clockText`).
  - «حسابي» › «المظهر واللغة»: a «اللغة» row with a two-option segment («العربية» / «English»), the chosen one on surface with an indigo label, 48 high.
  - The sign-in screen has a small language button in the top end corner («EN» or «ع» with the Languages icon, 48 target).
- **Night in the phone app** (letter T): the website's night palette, chosen like on the website («المظهر»: تلقائي بحسب الوقت، نهاري، ليلي، مثل جهازي; a select that opens its choices in a sheet, with the website's hint line under it).
  - Every colour comes from `colors` in `mobile/src/theme.js`, which has a day and a night value for each one. Never write a hex in a screen. The exceptions are fixed on purpose: Google's white button, avatar gradients, and the dawn-ink launch screen.
  - Write every sheet as `styleSheet(() => ({ … }))`, so it is rebuilt for night.
  - At night indigo becomes sunrise gold, so what was white on indigo becomes dark on gold. Gold buttons keep dawn-ink text in both themes. Text on green turns dark at night (`onGreen`).
  - Toasts: a dark navy panel by day, a raised graphite one (`toast`) at night, with light text and a gold «تراجع».
  - Week-strip numbers use `ink`, not `dawnInk` (that colour is only for text on gold).
  - «تلقائي» changes only when the app comes back to the front, never while it is open.
- **Offline in the phone app** (letter U): the whole app works without a connection, then syncs. Being offline is not an error, so it is never coral.
  - Header: a quiet pill at the end of the header, like the demo badge: «بلا اتصال» with a CloudOff icon, `muted` on `indigoSoft`, 32 high with an 8 hit slop. It opens «حسابي». Only when the sign-in has ended elsewhere does it turn coral («أعد الدخول» on `coralSoft`), because that needs the person to act.
  - «حسابي» › «الحساب»: a «المزامنة» row under «مسجّل باسم», with one line saying where things stand («كل تغييراتك في حسابك. آخر مزامنة 3:53 م.», «تغييرات تُرسل الآن: 2.», or the offline line) and a secondary «زامن الآن» (RefreshCw, 48 high; «نزامن…» while it runs).
  - Changes the account refused: one coral line under that row with a secondary «حسنًا». This is the only coral in sync.
  - Signing out with changes not sent: the app tries to send them first. If some are still waiting, a sheet asks «تغييرات لم تصل إلى حسابك», with a gold «ابقَ حتى تُرسل» as the main action and a secondary «اخرج واحذفها».
  - A phone that has never read the account, opened offline: the day and habits screens say «نحتاج اتصالًا مرة واحدة…» instead of a failure, and fill in by themselves once the account arrives.
- **The phone's location** (letter V): the website's rules (`src/lib/geolocation.js`). The permission is asked for only after a tap on «استخدم موقعي», never by itself.
  - «حسابي» › «الموقع»: two stacked secondaries, «استخدم موقعي» (LocateFixed; «حدّث موقعي» once in use; «نحدّد موقعك…» while it runs) and «تعديل الموقع» («أدخل المدينة يدويًا» once in use), then one muted meta line explaining the rounding.
  - In use, the row's line reads «نستخدم موقعك التقريبي · 24.71, 46.68». The coordinates are wrapped in LTR isolates so they keep their order in Arabic.
  - A refusal, location turned off, or a timeout is one coral line that names the way out (type the city, or allow it in the phone's settings).
  - Welcome, step 1: the same «استخدم موقعي» button above «غيّر المدينة», with the explanation line under it. The place reads «نستخدم موقعك التقريبي».
  - Travel: a quiet check on opening and on coming back, at most every 30 minutes. A move over 25 km saves the new place and shows the toast «لاحظنا أنك في مدينة أخرى…». No dialog.
- **Adding from anywhere** (letter W, phone app): nothing is saved until the person taps the form's own add button.
  - App icon shortcuts (long press): «مهمة جديدة» (plus) and «مهمة بالصوت» (microphone), each a gold #FFC857 disc with an ink #0B132B sign. English phones read "New task" / "Voice task".
  - Text shared from another app (text or a link only) becomes one line of at most 80 characters, cut at a word.
  - Both open «يومي» on today: before approval, «إعداد يومك»'s name field (filled, focused, "task" tab); after, the next free time's sheet, as the floating «+» opens it. No free time left: tomorrow once, then the toast «لا وقت فارغ اليوم ولا غدًا…».
  - Voice: a microphone button at the end of the name field (Mic; indigo-soft square, 44 inside the field with a 2 px hit slop, 48 in the sheet). Listening fills it indigo, its label becomes «أوقف الاستماع», and the meta line «أستمع… قل مهمتك ثم توقّف.» appears under the field. The words fill the field as they come; what was typed stays in front. A refusal, nothing heard, or no service is one coral line under the form that names the way out (type it, or allow the microphone in the phone's settings). Hidden on phones with no speech service.
- **Home-screen widget** (letter X, phone app; redrawn Swiss-style in post-beta batch 2; `modules/bakoor-widget`, states from `src/lib/widgetDay.js`): 4×2 by default, resizable. A surface card (radius 24, padding 16 × 12, 1 px hairline border) in the theme's colours, day or night by the phone's own mode. One large size only (the next prayer), one accent (gold for time).
  - Top line: «الصلاة القادمة» (11 bold, muted) and, at the end, the tasks pill «المهام الباقية: 2» or «أنهيت مهام اليوم» (11 bold gold-text on gold-soft, fully round). The pill shows only with an approved path, until midnight.
  - The prayer's name (24 bold, ink), its time (24 medium, gold-text, LTR), and the countdown «بعد 1:23:45» (13, muted; a chronometer Android keeps).
  - The day's line, one line: the live block's title in bold ink, then « · » and its «حتى…» line in muted (13). Free time reads «فسحة في يومك»; before approval «رتّب يومك»; after the path «انتهى مسار اليوم · رتّب غدك قبل النوم.» Never blank.
  - The five prayers of the next prayer's day as a strip of equal columns (an 8 dot and the name, 11): done = gold dot, muted name; next = thick gold ring on gold-soft, gold-text bold name; time passed unmarked = muted outline, muted name; later = muted outline, ink name. Read aloud as «صلّيت 3 من 5 اليوم». After Isha it is tomorrow's strip.
  - The whole card opens Bakoor. No data or signed out: «بكور · افتح بكور لتظهر مواقيتك ويومك.» System font (a widget cannot load the app's font files).
- **Qibla** (letter Y, phone app; `src/lib/qibla.js`): «القبلة» is a small outline pill (Compass + meta label, indigo; 36 high with a 6 px hit slop) beside the clock in «هذه اللحظة».
  - It opens a full screen: close (48) and «اتجاه القبلة», then a 260 dial on the surface colour. The dial turns against the phone: muted ticks every 10°, «ش» at north, a gold line from the centre to the Kaaba (dark square, gold band and edge). A fixed indigo pointer at the top is where the phone points.
  - Under it: «استدر يمينًا 40°» / «استدر يسارًا 12°» (22 bold ink), or «أنت تتجه إلى القبلة» in green with the ring turning green and one light tap; then «القبلة على 136° من الشمال» and «مكة على بُعد 1287 كم» (meta, muted).
  - Low compass accuracy: «حرّك الهاتف… على شكل 8» in gold-text (advice, not an error). No compass reading: the dial stays north-up and one muted line explains how to use it.
  - No location yet: the explanation and one gold «اسمح بالموقع التقريبي»; refusals use the location's coral lines (letter V).
- **Do Not Disturb during focus** (letter Y, phone app): a switch in «حسابي» › «التذكيرات», under the live countdown, off by default. Turning it on without Android's access opens the phone's own access screen and shows one muted note; while access is missing, an outline «اسمح بتغيير «عدم الإزعاج»» (BellOff) stays under the switch. In focus, one centred meta line with BellOff, muted: «"عدم الإزعاج" مُفعّل حتى تُغلق التركيز.» No dialog of Bakoor's own.
- **Build and break habits** (post-beta batch 3, phone app; `src/lib/habitKinds.js`, `mobile/src/BreakHabits.js`): a new habit's form opens with a two-way switch «أبني عادة / أترك عادة» (Sprout / ShieldCheck; the «عاداتي/أسبوعي» segmented style, 48 high); an existing habit keeps its kind.
  - Build: as before, plus a gold-text meta line under the anchor chips, «الإشارة: بعد العصر والأذكار، قراءة 10 صفحات.» (the prayer is the cue), and in the row a green meta line «متتالية: 5» from two due days in a row (today not done yet does not break it).
  - Break: a short form (name «ما الذي تريد أن تتركه؟», category, an indigo-soft hint that no time is booked). Each habit is its own surface card under the list: the days free large (28, bold ink, Arabic counted as يوم واحد / يومان / 3 أيام / 11 يوماً; «اليوم الأول» on day one), «بلا «…»» in muted, «أطول مدة» when the best run is longer, an indigo-soft «زيد» line (Lightbulb) with the urge's usual time and the alternative, then one outline button «تعثّرت اليوم».
  - A slip is saved on the tap (optimistic), and a bottom sheet «لا بأس، تبدأ من جديد» asks when the urge came (prayer-period chips and «لا أعرف», 48) and shows «زيد يقترح» with three ideas (56-high rows, round check, title and muted tip), the one chosen last time first. «احفظ وابدأ من جديد» keeps the time and the pick; closing keeps the slip only. The card then shows «ألغِ التعثّر» (text button, RotateCcw). Never coral, never shaming words.
  - Break habits are never booked in the day, never counted in «X من Y» or the week, and never shared in a routine.
- **Amounts are counted as Arabic counts** (`src/lib/unitCount.js`): «صفحة واحدة»، «صفحتان»، «4 صفحات»، «12 صفحة»، «12 حزباً»، never «5 دقيقة» or «2 صفحة». Unit chips in the form stay singular («دقيقة»، «صفحة»).
- **Habits to build, closer** (post-beta batch 5, after «العادات الذرية» and «قوة العادات»; `src/lib/habitGrowth.js`). The build form adds a hairline-bordered group «اجعلها أقرب إليك (اختياري)»: «من تريد أن تكون؟» (identity, muted hint «كل مرة تنجزها صوت لهذا الشخص»), «جهّز الإشارة قبلها» with two suggestion chips by category (tap fills the field), and «اربطها بما تحب».
  - The row adds muted lines under the streak: «أنا شخص يقرأ كل يوم · 14 صوتاً لها» and «جهّز: … · مع: …». When the last due day was missed and today is not done, an indigo-soft panel under the row: «فاتتك أمس، واليوم يكفي الحد الأدنى.» (or «فاتتك مرتين…») with a 48-high surface button «سجّل الحد الأدنى: 2 صفحة» (Minimize2, indigo) that logs the minimum in one tap.
  - Zayd's card (surface card above the templates, Sparkles kicker «زيد يقترح»): «ارفعها قليلاً إلى 11 صفحة؟» after two weeks done in full, or «خفّفها إلى 7 صفحات حتى تثبت؟» after three misses in a week; gold «نعم، عدّلها» and text «ليس الآن». Either answer waits 14 days.
  - The setup step is added as a second line to that prayer's reminder («جهّز: …»).
- **Habits to break as a habit loop** (post-beta batch 4, after «العادات الذرية» and «قوة العادات»; `src/lib/habitKinds.js`, `mobile/src/BreakHabits.js`). The break form has no category: it asks «ماذا تعطيك هذه العادة؟» (six reward chips, required: the alternative must give the same thing), «متى تأتيك غالباً؟» (prayer-period chips and «لا أعرف»), «بدلها سأفعل» (four idea rows chosen by the reward, the first picked), a gold-text plan line «خطتك: حين تأتيك الرغبة بعد العشاء: …», «اجعلها أصعب» (one of five steps) and an optional reason.
  - The card adds the plan (gold text), the step and «تذكّر لماذا» (muted), «قاومت الرغبة مرتين» (green), «بلا تعثّر: 27 من 30» (muted, from a week on), and in the indigo-soft Zayd line «لا تتعثّر مرتين» after a slip plus the usual cue once seen twice («زيد: تأتيك غالباً بعد العشاء، في السرير، وأنت متعب.»).
  - The card's main action is gold «تأتيني الرغبة الآن» (Timer). Its sheet «الرغبة موجة، وتهدأ» shows the reason, the plan first among three ideas, an optional two-minute timer (gold-soft panel, LTR digits 28) and a footer «هل مرّت الرغبة؟» with «نعم، مرّت» (gold) and «لا، تعثّرت» (text). The slip sheet adds «أين كنت؟» and «بماذا كنت تشعر؟» chips; the feeling re-ranks the ideas.
  - Zayd learns offline: an idea after which the urge passed climbs, one before a slip falls. Never coral, never shaming words; a slip never hides what was resisted.
- **«تجهيز الغد»** (post-beta batch 2, phone app; `src/lib/tomorrowPrep.js`): one outline button «جهّز الغد» (Sunrise) in «احصد يومك» after Isha, over a muted line «2 جاهزة لتنتقل إلى الغد.», and the same item in «خيارات اليوم» for today. It opens a bottom sheet: kicker «تجهيز الغد», title «غدك بلمسة واحدة», a muted lead, then two groups (meta bold muted headings): «لم تكتمل اليوم» (open tasks, picked) and «كرّرها غداً» (done today or recurring; a routine, done on two days or more, is picked and shows Repeat2 «تتكرّر عندك»). Each row is 56 high, a 24 square check at the start (gold-action fill when picked) and the row on gold-soft with a gold border. The footer is one primary button «جهّز الغد (3)» (disabled at 0). One tap closes the sheet and shows the toast at once; moves keep the same task, repeats are new tasks for tomorrow; habits never appear (they return on their own).
- **Skip, delete and past days** (post-beta batch 1, phone app): a long press (450 ms) on a task or booked-time card skips it: at once the card goes to surface colour at 55% opacity, flat, with a dashed hairline border and a muted «تخطّيتها» kicker; its check button stays (done after all clears the skip), focus and «تعذر تنفيذها» hide, and «التالي» moves on. A swipe right past 96 px reveals a muted Trash2 behind the card and opens a bottom sheet «لماذا تحذف «…»؟» with three outline answers (أنجزتها خارج التطبيق / لم أعد بحاجة إليها / الوقت لا يكفي) and a text «احذفها دون سبب»; the card leaves the day at once, its time becomes a free-time pill, and the toast offers «تراجع». Prayers and adhkar never skip or delete. Both have screen-reader actions; a muted one-line hint shows until either is used once. The week strip pages back by seven days with 48×48 chevrons beside the month title, up to two weeks of past days; a past day is titled «يوم مضى», has no menu, «الآن/التالي», focus, routine or add button, and a never-planned past day offers only «سجّل صلوات هذا اليوم» (prayers only).
- **Phone calendar events** (letter Y, phone app): a switch in «حسابي» › «التذكيرات», under Do Not Disturb, off by default. Turning it on brings Android's own permission dialog (nothing of Bakoor's before it). Each busy, timed event of the planned day becomes a fixed block titled «موعد في تقويمك» with the subtitle «من تقويم هاتفك», in the profile colour like the day-fingerprint reservations; the planner splits it around prayers as any fixed block (prayers never move). When the permission is refused, one muted meta line and an outline «افتح إعدادات الهاتف» (CalendarDays) stay under the switch.
- **Routine mode** (Routinery): when two or more open blocks follow each other (under 10 minutes apart, 90 minutes in all at most) and the first starts within 30 minutes, a green «ابدأ روتين الصباح · 3 خطوات · 80 د» button appears in «الآن» and on the live day (named after the prayer period: الصباح، الظهر، العصر، المغرب، الليل). It opens a full screen: «الخطوة 2 من 3», story-style progress bars, the step's icon and title, a large timer ring for its planned length, a big «تم» (a habit: «أتممته» and «الحد الأدنى (n)»), then «إيقاف مؤقت» and «تخطَّ». «تم» saves through the normal path and moves straight on; time running out only taps once and shows «انتهى الوقت», it never marks anything done. The end screen: «أتممت روتين الصباح», steps and minutes, «تقبّل الله» if a prayer was in it. The screen stays awake while it runs; undo toasts are hidden meanwhile. In the phone app a prayer step before its time is not skipped silently: the player stays on it with the reason above «تم» (keeping the screen awake waits for the owner's approval of `expo-keep-awake`).
- **Share your day** (Fabulous): after all five prayers of today, «شارك يومك» appears in the fifth-prayer confirmation and under the prayer dots in «الآن». A sheet shows the card drawn on the device (square 1080² or story 1080×1920): indigo sky, a gold sunrise mark and «بكور», five gold checks named in reading order, «أتممت صلواتي الخمس اليوم», the Hijri and Gregorian date, and — only if the person ticks it — today's finished adhkar/wird by name. Never a name, a city, prayer times or tasks. «شارك» uses the phone's share sheet; «احفظ الصورة» downloads it. Settings has a switch to hide the button for good.
- **Menus** (`ActionMenu`): one component for every «…» menu; Escape returns focus to its button, arrow keys move between items.
- **Bottom sheet**: grip, title, "ماذا ستفعل؟" field (focused), duration chips that fit the gap, start–end preview, one primary button. Closes on Escape or a tap outside.
- **Status / lock bar**: when the day cannot be edited, a fixed bar at the bottom says why and offers Retry.
- **Toasts**: one line, an undo action where the change can be undone (5–7 s).

## Motion

- **Completion moment** (Things 3): at the tap the check fills and pops (320ms), a 1.5px line strikes the title from the line's start — right in Arabic, left in English (260ms) — then the card settles to muted (320ms, after the strike). The ribbon's day ring and bar fill (420ms); the ring turns in the reading direction. Already-done blocks show the strike without motion.
- **After a prayer** the confirmation reads «تقبّل الله · {prayer}»; after the fifth, «أتممت الصلوات الخمس اليوم · تقبّل الله». Both keep the undo button.
- Haptics (Android) and a soft chime for prayers only, both switchable in Settings.
- Animate `transform` and `opacity` only; no `transition: all`.
- Bottom sheet slides up 240ms; backdrop fades 180ms.
- Everything respects `prefers-reduced-motion: reduce`.

## Do's and Don'ts

### Do
- Keep prayers fixed and visible; plan everything else around them.
- Show the reason whenever something is disabled.
- Write times and numbers with `dir="ltr"` inside Arabic.
- Use the night value of every token.
- Keep one primary (gold) action per screen.

### Don't
- Don't move, shorten or hide a prayer to fit a task. (The person's own mosque minutes and Jumu'ah are not "fitting a task": they are where the prayer really is.)
- Don't leave free time as empty space; don't stretch an empty hour to its minutes.
- Don't use violet, neon or AI-style gradients; don't add glow or glass.
- Don't block the whole screen while a save runs: show the change at once and save in the background.
- Don't invent content (fake reviews, figures, users).
