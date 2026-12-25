# Architecture

Nimble is an instant-answer search engine. Type a query; get the answer in milliseconds with the source. Deployed as a macOS HUD and menu bar app, iOS app, and web app. Local math evaluation (no network), factual questions answered by AI or DuckDuckGo, definitions from Wikipedia. Theme system and user-selectable AI engine (Nimble proxy, Claude, OpenAI, or Ollama).

## How it runs

macOS app: `Sources/NimbleApp.swift` registers a global hotkey (⌥Space) to show a borderless HUD window at the top-center of the screen. User types a query; `AppState.performQuery()` classifies it via `QueryEngine.classifyQuery()` (math, factual, definition, or unknown), runs the appropriate handler, and populates `state.result`. `SearchView.swift` watches `state.result` and renders the answer via `ResultView.swift` (specific views for math, definitions, color output, unit conversion, and graphs). Settings (`SettingsView.swift`) persist to `~/.Nimble/Preferences.json`, including theme and AI engine choice. The menu bar icon opens the HUD with a click.

iOS app: `Sources/iOS/NimbleApp.swift` wraps the search in a NavigationStack. No global hotkey; users tap to open. Preferences stored in UserDefaults. Includes a what's-new sheet on version bump.

Web app: `docs/index.html` (HTML + `docs/engine.js`) runs the same QueryEngine logic in JavaScript. Calls `docs/engine.js`'s own `tryMath()`, `tryConvert()`, `tryGraph()`, then falls through to an answer proxy for factual queries.

Answer pipeline:
1. **Math**: local `QueryEngine.evaluateMath()` (hand-written lexer + parser, replaces NSExpression which silently dropped trailing input)
2. **Conversion**: local unit table + math (e.g., "5 miles in km")
3. **Graphing**: sample y over x in [-10, 10] with the math parser, on device
4. **Factual/definition**: DuckDuckGo Instant Answer API, fallback to Wikipedia search
5. **AI fallback**: user's chosen engine (Nimble proxy on Workers AI, Claude, OpenAI, or Ollama)

## Files

| File | What it owns |
|---|---|
| `Sources/NimbleApp.swift` | Shared app root: @main entry, window registration, global hotkey setup (macOS), app state initialization |
| `Sources/iOS/NimbleApp.swift` | iOS app entry: window group, share button, what's-new sheet |
| `Sources/Models/QueryEngine.swift` | Query classification (math/factual/definition), DuckDuckGo + Wikipedia API calls, math evaluation |
| `Sources/Models/QueryEngine+Compute.swift` | Math evaluation: unit conversion, offline graph sampling |
| `Sources/Models/AppState.swift` | Observable state: query, result, theme, AI engine, preferences load/save, placeholder rotation |
| `Sources/Models/AIEngine.swift` | AI engine enum (nimble, claude, openai, ollama) with display names and request formatting |
| `Sources/Models/Preferences.swift` | Preferences struct: theme, math/math-update toggles, launch on startup (macOS), update check interval |
| `Sources/Models/QueryResult.swift` | Result enum: none, loading, math, text, definition, color, convert, graph |
| `Sources/Models/QueryEngine+Cards.swift` | Weather, currency, local time and etymology cards: pattern matching and API calls for factual queries |
| `Sources/Models/SearchHistory.swift` | Local search history persistence: newest first, deduped, last 50 entries, JSON file in Application Support |
| `Sources/Models/Turns.swift` | TurnBuffer for follow-up memory: tracks last three Q/A pairs in memory for contextual follow-ups like "in celsius?" |
| `Sources/Views/SearchView.swift` | macOS search UI: text input, result display, accessibility focus management |
| `Sources/Views/ResultView.swift` | Result rendering: math, text with source link, definitions, colors, conversions, graphs |
| `Sources/Views/ContextMenuView.swift` | Right-click menu: theme picker, AI engine selector, settings link |
| `Sources/Views/ShareCard.swift` | The answer as a 1200x630 yellow PNG card via ImageRenderer; iOS share button, Mac "Share" menu item |
| `Sources/Views/SettingsView.swift` | macOS settings: theme picker, math toggle, launch on startup, automatic updates, update check now button |
| `Sources/Views/AIEngineSettings.swift` | Reusable AI engine picker + key/model input fields (used by macOS settings and iOS preferences) |
| `Sources/Views/ThemePickerView.swift` | Theme circle button: toggles settings visibility on click |
| `Sources/Views/VisualEffectView.swift` | macOS HUD glass background wrapping NSVisualEffectView |
| `Sources/macOS/GlobalHotkey.swift` | Carbon RegisterEventHotKey wrapper for ⌥Space system-wide hotkey |
| `Sources/macOS/QuickAskView.swift` | Menu bar window: search field, the answer at 360pt, Open Nimble / Settings / Quit; shares the HUD's AppState |
| `Sources/Models/Voice.swift` | The mic: SFSpeechRecognizer + AVAudioEngine, words stream into the field, the question runs after 1.5 s of quiet or a second tap; reads permission without prompting, a denied one hides the button |
| `Sources/Views/MicButton.swift` | Mic button at the trailing edge of the iOS field, the Mac HUD and the menu bar field; theme colour while listening |
| `Sources/Models/SharedAnswer.swift` | Last question and answer in the `group.com.nulljosh.nimble` app group, written by iOS after each answer, read by the widget |
| `Widget/NimbleWidget.swift` | iOS home screen widget, small and medium: last answer, tap opens `nimble://ask` with the field focused |
| `Sources/iOS/SearchView.swift` | iOS search UI: large search bar, results below in a scroll view, nav stack for context |
| `Sources/iOS/PreferencesView.swift` | iOS settings list: theme, AI engine, math toggle, about links |
| `Sources/iOS/WhatsNewSheet.swift` | Modal sheet on version bump: title, bullet features, dismiss |
| `docs/index.html` | Landing page: hero, mockup (device frame), "try it" demo, features, privacy link, GitHub link |
| `docs/engine.js` | JavaScript port of QueryEngine: tryMath, tryConvert, tryGraph, fallback to answer proxy; `listenLabel` words for the web mic |
| `docs/sw.js` | Service worker: network first, cached shell when offline; precaches `i18n.js` and every locale |
| `docs/i18n.js` | Web i18n runtime: picks the language (`?lang=`, saved choice, browser), swaps `data-i18n` text and `data-i18n-aria-label`/`title`/`placeholder` attributes, sets `<html lang>`, exposes `I18N.t` for dynamic strings |
| `docs/locales/*.json` | Per-language strings, 32 languages. The 15 in `_meta.locales` are generated, never hand edited; the 15 in `_meta.webLocales` are edited here, and the generator reads them for the apps; `ar` and `he` come from `i18n/rtl.json` |
| `docs/account.html` | Optional account: register, sign in, sign out, delete. Stretches the password in the browser and calls the Worker's `/account` routes |
| `docs/privacy.html` | Privacy policy: no account needed, what an optional one keeps, no tracking |
| `docs/splash.html` | Static splash screen (used by early PWA or app opening) |
| `docs/tokens.css` | Nimble design tokens: imports shared Jaybulb palette, adds theme aliases |
| `docs/devices.css` | CSS for device frames in mockups (iphone, android, windows, mac windows) |
| `Tests/` | QueryEngine (30 tests: arithmetic, functions, edge cases), Preferences (4 tests), AIConfig (2 tests) |
| `Package.swift` | Swift Package manifest: macOS/iOS targets, SwiftTUI for TUI variant |
| `worker/worker.js` | Cloudflare Worker answer proxy: asks Groq's free models first, then Workers AI (Qwen3, with Gemma and Llama on time-sensitive or clashing answers); caches answers and keeps the day's counts in a Durable Object |
| `kmp/composeApp/src/*/` | Android/desktop Kotlin Multiplatform: common SearchScreen, platform-specific entry points |
| `kmp/shared/src/commonMain/.../Cards.kt` | Etymology, weather, local time and currency cards: the four gates, pure card builders, and `CardClient` (Ktor, Open-Meteo, Frankfurter with the open.er-api fallback, wordroot); same wording as `engine.js` and `QueryEngine+Cards.swift` |
| `kmp/shared/src/{jvmMain,androidMain}/.../ZonedClock.kt` | `zonedClock` actuals: wall time and day in a geocoded zone through java.time |
| `kmp/shared/src/commonTest/.../CardsTest.kt` | The four gates and every card builder from canned JSON, no network |
| `kmp/composeApp/src/commonMain/.../CardResult.kt` | The card layout: 34sp number, unit in the accent colour, quiet line, source |
| `kmp/composeApp/src/commonMain/.../Voice.kt` | `Voice` hook and the 20dp stroke `MicButton`; desktop passes no Voice so it shows no mic |
| `kmp/composeApp/src/androidMain/.../AndroidVoice.kt` | `rememberVoice`: system speech dialog through `RecognizerIntent`, first result fills the field and runs |
| `tui/` (Swift TUI variant, not deployed) | Terminal UI using SwiftTUI |
| `tui/main.swift` | CLI entry: fetches from `/api/sample` endpoint, renders results as text cards |
| `.github/workflows/` | CI/CD: build + test on push, release on tags |
| `functions/api/[[route]].js` | Cloudflare Functions API endpoint: `/sample` route returns cached sample queries, `/ask` routes to answer tools |
| `functions/lib/tools.js` | Shared answer tools definition: query classification, math eval, conversions, graphs; called by both API routes and MCP |
| `Tests/PreferencesTests.swift` | Preferences persistence (load/save), theme colors, AI config |
| `Tests/QueryEngineTests.swift` | Query evaluation: 150+ cases (arithmetic, trig, functions, edge cases) |
| `Tests/QuickAskTests.swift` | App group round trip for the widget, plus an ImageRenderer snapshot of the menu bar quick ask |
| `test/engine.test.js` | Node tests for JavaScript QueryEngine: math evaluation, unit conversion, currency parsing, graph expression parsing, first-sentence extraction, safe JSON fetching (offline by default, LIVE=1 for real API) |
| `i18n/strings.json` | The master of every UI string, keyed by the English literal, translated for the 15 languages in `_meta.locales`; a new string also needs a line in each `_meta.webLocales` file in `docs/locales/` |
| `Resources/Localizable.xcstrings` | Generated String Catalog both app targets build; `Text("literal")` resolves against it |
| `i18n/rtl.json` | Arabic and Hebrew for the web and every app; the generator writes `ar.json`, `he.json`, the String Catalog and `I18nTable.kt` from it. `i18n.js` mirrors the page, SwiftUI mirrors the Apple apps, `LanguageDirection.kt` mirrors Android and desktop |
| `i18n/kotlin-more.json` | The 15 `webLocales`, `ar` and `he` for the strings in `i18n/kotlin.json` |
| `scripts/i18n-gen.mjs` | Zero-dependency generator: `i18n/strings.json` to `docs/locales/*.json` and `Resources/Localizable.xcstrings` |
| `test/i18n.test.js` | Every locale has every master key with real text, markup keys exist, the offline shell caches the locales |
| `scripts/build-site.sh` | Site assembly: copies `docs/` to `dist/` for static deployment (no bundler) |
| `scripts/bump-version.sh` | Version bump utility: updates MARKETING_VERSION in project.yml and version badges in README/CLAUDE across macOS, iOS, and web app repos |
| `scripts/release-macos.sh` | macOS release build: archives, Developer ID-signs, notarizes with Apple, staples the ticket, and zips for GitHub release (gatekeeper-opens-on-first-launch) |
| `vite.config.js` | Vite config for web app builds (if applicable) |
| `worker/wrangler.jsonc` | Cloudflare Worker config for the answer proxy |
| `project.yml` | Project configuration (if using xcodegen) |

## Query classification

`QueryEngine.classifyQuery()` returns a QueryType enum (math, factual, definition, or unknown). Logic:
- If the query starts with digits, operators, or math functions (sin, sqrt, etc), it's math
- If it contains "what is", "who is", "define", etc, it's a definition request
- If it ends with a question mark or contains question words, it's factual
- Otherwise, try math first; if that fails, fall through to factual

Math evaluation uses a hand-written lexer + recursive-descent parser (replacing NSExpression which silently ignored trailing input like "2+2x" reporting 4 instead of failing). Supports: basic arithmetic, 40+ trig/log functions, unit conversion.

## AI engine selection

Four engines available:
- **Nimble** (default): Cloudflare Worker, Groq and Workers AI, free, no API key needed
- **Claude/OpenAI/Ollama**: user provides API key or local URL; stays on device, never sent to Nimble's servers

Engine choice saved in Preferences and survives app restart. Missing API key = silent fallback to Nimble proxy.

## Gotchas

- macOS window has no title bar (`.fullSizeContentView` + no `.titled` style mask). Restoring `.titled` will break the flush layout.
- math parsing intentionally rejects "2+2x" with an error instead of silently interpreting "2+2" like NSExpression. This strictness is a feature, not a bug.
- Update checking runs on launch but throttles to 24-hour intervals (stored in Preferences).
- Query results are held in-memory; closing the app forgets them. This is intentional (no logging).
