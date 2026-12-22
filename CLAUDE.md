# Bakoor (بكور)

Arabic-first, right-to-left day planner built around the five prayers. React + Vite PWA on Appwrite (Sites for hosting, the phone app's project for accounts; Base44 dropped 2026-12-13).

## Design

- **`DESIGN.md` is the design source of truth** (colours, type, spacing, timeline rules, components). Read it before any UI change and keep it updated when a token or rule changes. It follows the DESIGN.md format from VoltAgent/awesome-design-md, written from this project's own CSS (`src/brand-polish.css` wins over the older token files).
- Never change prayers' placement to fit a task; never leave free time as blank timeline space (see DESIGN.md, Layout).

## Project skills (`.claude/skills/`)

| Skill | Use it for | Not for |
|---|---|---|
| `web-design-guidelines` | Reviewing UI code (accessibility, focus, forms, motion, touch, RTL/i18n) — run on changed components before shipping UI work | Generating designs |
| `design-taste-frontend` (taste-skill) | A **marketing / landing page** for Bakoor (a public site that explains the app) | The app screens in `src/components` — those follow `DESIGN.md` |
| `image-to-code` | Building a page from a screenshot or mockup the user provides | Inventing designs: this environment cannot generate images, so it works only from images the user supplies |

Notes:
- `web-design-guidelines`: its "Title Case" copy rule does not apply to Arabic; keep the rest.
- `design-taste-frontend` installs a Stop hook while it is active and runs headless Chrome checks; it needs Node 22+. Use it only inside its own folder for a landing page (e.g. `site/`), not on the app.
- **Playwright CLI** (`playwright-cli`, skill `playwright-cli`) is installed **globally** (not in `package.json`: this project's `node_modules` was installed with pnpm, and npm cannot modify it). It uses Microsoft Edge (`.playwright/cli.config.json`). Use it to check UI changes at phone size, e.g. `playwright-cli -s=bakoor open --mobile "http://localhost:4174/?demo=1"`, then `find`, `snapshot`, `screenshot --filename=…`, `close`. Use `?demo=1` or `?showcase=1`: never sign in to a real account from it.

## Checks

- Unit tests: `node --test tests/*.test.mjs` (Node.js 26 LTS is installed and on PATH; open a new terminal if `node` is not found).
- Packages: this project uses **pnpm** (`pnpm-lock.yaml`); do not run `npm install` here.
- Build: `node node_modules/vite/bin/vite.js build`.
- Deploy only with the owner's explicit approval.

## Mobile app (`mobile/`, plan in `docs/native-app-plan.md`)

- Expo (SDK 58) with Prebuild (CNG): `android/` and `ios/` are generated, git-ignored, never edited by hand; native settings go in `app.json` / config plugins.
- Packages in `mobile/` use **npm** and `npx expo install <pkg>` (its own `package-lock.json`); the website's root stays pnpm. Add a package only if the plan's size list (§3.2) allows it.
- Shared logic is `../src/lib`, imported as `@/lib/...` (`mobile/jsconfig.json`, `mobile/metro.config.js`); keep it free of browser APIs and covered by `tests/*.test.mjs`.
- Checks: `npx expo-doctor`, and `npx expo export --platform android` (bundles without a device). Store builds go through EAS (the owner's Expo account). Since 2026-12-22 this machine also has Java 17, the Android SDK and an emulator (`bakoor35`) in `%USERPROFILE%\Android`, for local test builds and the Maestro flows (see `mobile/.maestro/README.md`).
- Screen tests: Maestro flows in `mobile/.maestro` (demo only; how to run in its README). They find controls by `testID`; keep those ids when editing a screen (`tests/maestroFlows.test.mjs` checks them).
- Backend for the app: Appwrite (decided 2026-12-04). Prayer times: a month at a time in MMKV (`src/lib/prayerMonth.js`, `mobile/src/prayerTimes.js`).
