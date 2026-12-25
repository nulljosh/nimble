# Nimble roadmap

Refreshed 2026-12-23 from App Store Connect. iPhone: 10.2.1 is live, and 10.3.0 has not been sent to Apple yet. Mac: 10.2.0 is live.

**Steps are not versions.** v11 to v100 below are steps on this list. The app's own number follows semver: a fix is a
patch, a feature is a minor, and a major is Joshua's call when the app works in a new way. Closing a step never bumps a
major. The number can't go back down either, since Apple only accepts one higher than the last it approved.

One slice per tick: web first, then Swift, then Kotlin. Tests green, push, CI green, tick the row here. The weekly exam
holds 99%. Free, with Nimble Pro for unlimited AI answers. No em dashes, no emojis, no purple or teal.

## Now: what people asked for (before any step below)

- [x] Liam Blaine's feedback (mail 2026-10-12): the accent colour saves, a used-up free AI says so, and a background article is labelled as background. Fixed in 5.18.1, live on iPhone since 9.4.4. #98
- [x] Remove the mascot picker (Bulb/Fen). One mascot, no choice. 2026-12-18, web live, in the next store build. #96
- [ ] Simplify Settings, fewer questions for the user. The accent picker is first in Settings on iPhone and Mac (#124), and the mascot picker is gone (2026-12-18). iPhone Preferences keeps only Private mode; Offline Math and Default Suggestions are off the iPhone screen and always on there. #94
- [x] Download offline answers by default; people can delete them in Settings. 2026-12-18: iPhone, Mac, Android and the installed web app, on Wi-Fi, never in Private mode. In the next store build. #97
- [ ] Thorough QA of the Mac and iOS apps. Two code reads fixed ten bugs (2026-12-22, see the changelog). Left: the walk on a real iPhone and Mac, which Joshua does. #99
- [x] Home screen: what can be improved? A code read (2026-12-22; the screenshot is not in the repo) found that Clear deleted all history on one tap, and that Clear and the question rows were too small to tap easily. Fixed on iPhone, in the next store build. #105
- [x] Take the primitive.dev example out of the App Store screenshots and the newest listing text in the repo. Both ask about wikipedia.org now, and the "Store screenshots" run under Actions takes the iPhone and iPad pictures. #93
- [ ] Look over the new screenshots and upload them to App Store Connect, which Joshua does. #90

## The road to v100

### v11-v20 Trust: every answer shows why

- [x] The exam grows to 1,000 questions and holds 99% on the free engine. 1,007 or 1,008 of 1,010 every week from 2026-11-08 to 2026-12-14. #55

### v21-v30 Live: the numbers people check every day

Closed.

### v31-v40 Offline: most questions need no network

- [ ] The offline pack grows from 14,000 to 50,000 articles under 15 MB. One CI run fits about 14,000 in its two hours, so this needs a split build. #57
- [ ] An on-device model clears 90% of the exam, then answers from the pack with no network. Apple's scored 87% alone on 2026-10-18 and 75% with a raw Wikipedia reference, so it stays the offline fallback. #26 #58
- [x] Offline exam scored on every platform. 72 of 154 with 3 wrong on web, Kotlin and Apple (2026-10-20); the runs and the title rule behind them are written up in docs/BENCHMARK.md. #59
- [ ] Raise the offline score past 72 of 154, and take the exam in real airplane mode on an iPhone rather than with the network stubbed out.
- [ ] Packs by topic (science, history, geography), so a phone carries what it needs. #60

### v41-v50 Follow-ups: a short conversation, kept on the device

Closed.

### v51-v60 Everywhere: Nimble wherever a question starts

- [ ] Windows, Android and Linux reach exam parity with iPhone and Mac. They can now take the live exam (docs/BENCHMARK.md). Left: run it and fix any miss. #30
- [ ] Apple Watch answers by voice with the same exam score as the phone. The offline pack is on the watch, and course questions are solved by the paired iPhone. Left: solving them with no iPhone in range. #66

### v61-v70 Voice: ask and hear it, hands free

- [x] Spoken answers in the device's voice on every surface, one tap to listen. #69
- [ ] Hands-free on Mac and iPhone: hold a key or the Action button, ask, hear the answer. #70
- [ ] Samantha's own voice as an option on the Mac, local, no network. #71
- [ ] Samantha answers first on the Mac without oMLX running, if the 9B or a distilled model clears 95% of the exam alone. Next: run `npm run exam:alone` on the Mac mini. #29

### v71-v80 Developers: the engine as a service

- [x] Self-serve API keys with a free tier, issued and revoked from a page. Free keys are made and revoked at `docs/keys.html`. Only the free tier is offered for now, so there is no $1 unlock (owner's answer, 2026-12-24). #72
- [ ] MCP server listed in the public registries with the four tools. #73

### v81-v90 Every language, every person

- [ ] The exam translated into all 15 UI languages, each at 95%. 147 of the 154 questions are in all 15 (`npm run exam:languages`). Left: deploy the Worker, score each language. #34 #74
- [ ] Right-to-left: Arabic and Hebrew UI, then answers. The interface is in both on the web, iPhone, Mac, Android and desktop. Left: score the answers in both with the translated exam. #75
- [ ] 30 UI languages. The web has 32, Arabic and Hebrew included. Left: the other 15 new ones on iPhone, Mac, Android and desktop. #76
- [ ] WCAG AAA on the web; VoiceOver and TalkBack walkthroughs recorded each release. #77

### v91-v99 Craft: fast, small, never crashes

- [ ] p95 under 1 s on the free engine, cache hit rate above 50%. Live Groq p95 was 1.5 s on 2026-10-19; a cached answer takes 0.10 s. #78
- [ ] Zero crashes over 30 days on every store build. #79
- [ ] Design pass on every screen against the web, the newest surface. #80

### v100 The century

- [ ] Exam at 99% on 1,000 questions in 15 languages, online and offline, on every platform. Release notes that read like a short history, a launch, and a What's New that fits on one screen. The short history (docs/VERSIONS.md) runs to 10.3 and What's New is seven lines. Left: the exam in 15 languages (#74), the offline score (#59), and the launch posts (#39). #81

## Open for contribution

Each bullet is one PR. Bugs, features, and UI/UX are mixed together, grab any one.

- **Bug:** iOS UI is behind the web app's polish. Sync it up (web is the newest surface).
- **Bug:** tests are thin and result filtering is loose. Tighten both.
- **Feature:** iOS app should mirror the website's full functionality, shopping included.
- **Platform:** Java version, only if a plain-Java/Swing or JavaFX UI over the engine is actually wanted (KMP desktop already ships a JVM binary).
- **Platform:** Electron version, would just wrap `web/`, which already installs as a PWA. Only real gain is a global hotkey on Linux/Windows.

## Blocked on Joshua

- **User accounts in the apps.** Live on the website since 2026-12-24 (`docs/account.html`): register, sign in, sign out, delete. Decide what an account should hold before the apps get it.
- **Launch posts.** Product Hunt text and release notes are in launch/. No Hacker News post (owner's decision, 2026-12-24). Posting timing is Joshua's call. #39

- **Apple Private Cloud Compute.** Apple's bigger cloud model is free for Small Business Program apps (iOS/macOS 27, `PrivateCloudComputeLanguageModel`). It needs the managed entitlement `com.apple.developer.private-cloud-compute`: request it at https://developer.apple.com/contact/request/private-cloud-compute/. Once granted: grade it on the exam, and if it clears 95% it becomes an answer tier on Apple builds (never in Private mode, since it leaves the device).

- **Custom domain.** `nimble.heyitsmejosh.com` is taken by the web app. Candidate: `nimbleapp.com`. Buy when ready.
- **Play Store.** Needs an Android keystore + $25 Play Console fee.
- **Microsoft Store.** Needs MSIX signing + $19 dev account.
- **Logo provenance decision.** maybulb.com ships their own app called Nimble with
  a titled "Bulby" mark; ours is original work in the same spirit, not a copy.
  Decide: keep the mark, rename, or get written permission.
- **Real auto-update (Sparkle).** Today's updater only checks and notifies. In-place
  updates need a signed appcast + helper process once Developer ID signing is set up.

## Decisions on the record

- **Nimble keeps its name, for good** (Joshua, 2026-12-18). It is never renamed to anything else; do not raise it again.
- **The App Store title is "Nimble Answers"** only because Apple refuses the bare name. Tried again on 2026-12-18 in Canadian,
  US and British English: "already being used" on a different account. The one way left is Apple's name claim, which needs
  trademark rights to Nimble. The name on the home screen is plain "Nimble". The bulb mark is original work, not a copy
  of Maybulb's file.

## Shipped

- **Offline mode (2026-10-01):** graphs sample on device via QueryEngine/Compute.swift and docs/engine.js, not Curvely API. iOS and macOS use NWPathMonitor for instant network detection, show "You're offline. Math, units and graphs still work." Web app gained docs/sw.js service worker. Cleanup: removed root icon.svg, unused entitlements, gitignored ASC logs. 38 Swift and 8 JS tests green. Commit 131f5a9.

- **iOS App Store link published (2026-09-24):** iOS 1.0.0 approved by App Review and went live on the App Store. README and landing page updated with App Store links for both iPhone and Mac using the same Universal Purchase ID (6807858746).

- **Wikipedia starts in parallel (2026-09-10):** `QueryEngine.query()` only
  started the Wikipedia fetch after the LLM came back empty, adding a real
  sequential hop on a cold LLM call. Now starts alongside `llm`/`ddg` via
  `async let`; request timeout raised 8s → 15s to match the worker's actual
  response time. PR: nulljosh/nimble#6.

- **Roadmap corrections (2026-09-10):** three listed gaps turned out to be
  already fixed or never real, no code changed, just removed the stale
  claims. Trailing-junk math ("2 + 2 banana") is already rejected by the
  hand-written `MathLexer`/`MathParser` that replaced `NSExpression` (the
  comment at `QueryEngine.swift:156` documents the switch; `nimble/CLAUDE.md`
  still says "NSExpression math eval" and needs the same correction). Unit
  conversion isn't dead code, `AppState.performQuery()` calls
  `queryEngine.convert(text)`, implemented in `QueryEngine+Compute.swift`.
  `dist/index.html` doesn't exist on disk (gitignored, regenerated by
  `scripts/build-site.sh`), so there's nothing stale to delete.

- **Neutral tiebreaker (2026-09-10):** `worker/worker.js` used to let Qwen
  arbitrate its own disagreement with Gemma. Now a third independent model
  (llama-3.3-70b) weighs in and majority wins; Qwen-synthesis only fires on a
  true 3-way split. PR: nulljosh/nimble#5.

- **Agreement check normalized (2026-09-10):** `worker/worker.js` compared
  model answers with exact string equality, making the synthesis fallback the
  common path instead of the rare one. Now normalizes (lowercase, strip
  punctuation, collapse whitespace) before comparing. PR: nulljosh/nimble#4.

- **Current-officeholder queries fixed (2026-09-10):** `worker/worker.js` now
  detects "who is the current/present X" and swaps in a system prompt that
  pushes Gemma/Qwen to commit to their best-known answer instead of hedging
  into UNKNOWN, which used to send the client to DDG/Wikipedia's static office
  page. PR: nulljosh/nimble#3.

- **Security (2026-08-17):** public answer proxy was unauthenticated and
  unthrottled. Added a per-IP 20 requests/minute limit in `wrangler.jsonc`, live.
- **Design system + landing/splash screen (2026-08-02):** pulled maybulb.com's
  real CSS (`#ffca30` yellow, black text, Avenir Next, flat pill-free buttons, 2px
  yellow dividers) into `docs/index.html`, added `docs/splash.html`. Not yet wired
  as an iOS LaunchScreen, web-only splash for now.
- **App Store launch (submitted 2026-09-02):** ASC record 6807858746 "Nimble
  Answers," one Universal Purchase record, bundle `com.nulljosh.nimble.ios` on
  both targets. iOS 1.0.0 and macOS 1.0.0 both went to WAITING_FOR_REVIEW.
  Signing needed manual profiles via `asc signing fetch --create-missing`
  (automatic signing can't mint them headlessly); macOS was rejected once for
  missing `com.apple.security.app-sandbox`, fixed via
  `Config/Nimble-macOS.entitlements`. iPad screenshot required because
  `TARGETED_DEVICE_FAMILY` is 1,2. Primary language en-CA.
- **macOS 1.0.0 rejection fix (2026-09-02):** rejected for 2.4.5(vii); updater
  removed, rebuilt, reuploaded.
- **UI polish (2026-08-28):** removed the pale translucent titlebar strip
  (dropped `.titled` from the window style mask, clipped content view to radius
  14). Re-enabled `MenuBarExtra`. Added global hotkey ⌥Space via Carbon
  `RegisterEventHotKey` (no Accessibility prompt). Moved Settings into the menu
  bar (Cmd-comma). Default theme changed orange → brand yellow `#FFCA30`. All 34
  tests pass.
- **Native Kotlin Multiplatform apps (2026-08-28):** real native Windows and
  Android builds (KMP + Compose Multiplatform, Skia rendering, no web view),
  ported the whole Swift `QueryEngine` to Kotlin including a hand-written
  expression parser (`Expr.kt`) replacing `NSExpression`. CI green on
  `nimble-windows-msi` (59MB) and `nimble-android-apk` (12MB).
  Toolchain notes: AGP 9 doesn't support KMP's application plugin, so the app
  module is pinned to AGP 8.x, which in turn needs Gradle <= 9.5.0 (9.6 dropped
  an API it needs). Compose pinned to 1.11.1 on compileSdk 36 (1.12 wants
  compileSdk 37, not yet fetchable). `brew install --cask temurin@17` silently
  installs nothing without sudo; used `openjdk@17` formula instead with
  `JAVA_HOME` set explicitly.
- **Source labeling fix (2026-08-28):** the answer's source label now names the
  models that actually ran ("Gemma + Qwen") instead of hardcoding "Gemma" for
  every branch.
- **Clickable results (2026-09-02):** source URL + web search fallback for AI
  answers, shipped across landing, macOS/iOS, and KMP.
- **TUI pilot (2026-09-05):** `nimble-tui` SwiftPM target using SwiftTUI
  (rensbreur/SwiftTUI). `swift build && ./.build/debug/nimble-tui "<query>"`
  renders the answer as a bordered terminal card, reusing the same
  `QueryEngine`/`QueryResult` as the macOS/iOS apps. Needs a real TTY. Extracted
  `QueryResult` into its own Foundation/CoreGraphics-only file so the TUI target
  doesn't need SwiftUI. Static render, not a REPL. First app in the fleet-wide
  TUI rollout; the extraction pattern should port cleanly to other Swift apps
  with a headless model layer.

## Ingested 2026-12-19
- [ ] (Note "Nimble") Simplify readme. Refresh screenshots.
- [ ] (Note "Nimble") More tests, but simplify and slim them down. Break up god tests and files.
