# Changelog

## [Unreleased]

- feat(macos): a "Listen: Samantha" switch in Settings reads answers in the Mac's own Samantha voice, on the device with no network, for English
- fix(ios): clearing History, or deleting the question the widget shows, takes it off the home and lock screen widget too
- fix(ios, macos): a question with "&" or "+" in it, like "AT&T" or "C++", is looked up whole instead of being cut short
- fix(macos): the last answer no longer stays on screen under the question about AI, as if it answered the new question
- fix(ios, macos): coming back to the app offline or in Private mode keeps the live answer on screen instead of replacing it with an error
- fix(ios, macos): a new graph starts at the normal view instead of where the last one was dragged or zoomed
- fix(ios): History no longer gets stuck in Edit, with no tabs, when it is cleared on the Mac while you are editing
- feat: the capital of almost any country with no network or in Private mode, even without the offline pack, on web, iPhone, Mac, Android, Windows and Linux
- feat: the offline pack can grow to about 50,000 articles over its next monthly rebuilds, up from 28,000, and looking something up in it takes less memory in the apps and less work on the web
- feat(android, desktop): Arabic and Hebrew, with the screens laid out right to left. Each question and answer follows the direction of its own text
- feat(web, worker): optional accounts at nimble.jaybulb.com/account: register, sign in, sign out and delete. No email asked, and questions are never linked to one. The privacy policy says what an account keeps
- feat(watch): social studies, geography, history, law, economics, First Peoples, citizenship and driving test questions are answered on Apple Watch by itself, with no iPhone in range and no internet
- feat(watch): algebra, science and other course questions get the iPhone's own answer on Apple Watch when the iPhone is in range, even with no internet
- fix(ios, macos, android, desktop): a very long number followed by "hundred", "thousand" or "million" in a sum no longer crashes the app
- fix(ios, macos, android, desktop): a sum with thousands of brackets, minus signs or powers in a row no longer overflows the calculator, which could close the app
- test: 147 of the 154 exam questions in all 15 languages, `npm run exam:languages`
- feat(web, worker): make a free API key, or revoke one, at nimble.jaybulb.com/keys. No account needed
- fix(kotlin): when the free AI is out, "when was the printing press invented" on Android, Windows and Linux needs a Wikipedia sentence that says "invented" as well as a year, and a sentence is no longer cut after "U.S.", like the web
- fix(kotlin): Android, Windows and Linux wait 15 seconds for an AI answer, like iPhone, Mac and web, instead of giving up after 8
- fix(kotlin): "define" questions on Android, Windows and Linux are answered by a dictionary, like the web, instead of the AI or a loose Wikipedia match
- fix(kotlin): when DuckDuckGo has a sourced number, Android, Windows and Linux show it instead of the AI's own number, like iPhone, Mac and web
- fix(kotlin): when two AI models disagree, Android, Windows and Linux check both answers against all of DuckDuckGo's text, like iPhone, Mac and web, instead of only its first sentence
- fix(kotlin): an answer on Android, Windows and Linux is no longer cut off after "U.S." or "Dr.", like the web
- test(kotlin): the live question exam asks each question on its own, like the web exam, instead of sending the last three answers along
- test(kotlin): the live question exam runs on the engine Android, Windows and Linux share, with the same questions and pass bar as the web
- fix(worker): a question in another language is answered in that language, and an answer written only in Chinese, Japanese, Korean, Russian, Hindi or Punjabi letters is no longer thrown away
- feat(web): 32 languages, up from 15. New: Arabic and Hebrew, with the page laid out right to left, Ukrainian, Swedish, Danish, Finnish, Czech, Slovak, Romanian, Hungarian, Greek, Bulgarian, Croatian, Indonesian, Vietnamese, Thai and Bengali
- perf(worker): a question Wikipedia has no match for is no longer searched twice, which saves the 400 ms pause and the second search
- fix(ios): What's New sums up what the versions so far bought you, with the right counts (15 languages, 14,000 offline articles)
- feat(ios): a 3 second opening animation, the lightbulb coming on. A tap skips it
- fix(ios): Ask on an empty field asks the example question it shows, like the web app
- fix(ios): tapping a History row or a widget opens the Ask tab, where the answer is; deleting every row brings the tab bar back
- fix(ios): Clear on the Ask screen checks with you before it deletes your history, and Clear and the question rows are easier to tap
- fix(macos): the menu bar window asks about AI instead of doing nothing, and History makes way for a new question
- fix(ios, macos): Tell me more no longer sticks on "Thinking…" after the question changes, and New question cancels the spoken answer
- fix(ios): math, units and other offline answers show at once on a first launch, instead of waiting behind the question about AI
- fix(ios, macos): asking or starting over while the mic is on turns it off, so a question is never asked twice
- fix(macos): Clear checks with you before it deletes your history, like the iPhone

## [10.3.0] - 2026-12-18

- feat(ios, macos): Nimble Pro, $1.99 a month or $14.99 a year after 3 free days: AI answers with no daily limit. Free is 20 AI answers a day; everything else stays free
- feat(ios, macos): anyone who had Nimble before 10.3 keeps everything, with no limit and nothing to buy
- feat: one mascot, the lightbulb. The Bulb/Fen picker is gone on web, iPhone and Mac
- feat: offline answers download by default on Wi-Fi in the installed apps (14,000 articles, about 3 MB); remove them in Settings and they stay removed
- feat(macos): the accent picker sits at the bottom of Settings, like iPhone
- ci: the Swift tests run on every change to the Apple apps, and a run GitHub never gave a Mac to is retried

## [10.2.1] - 2026-11-14

- feat(ios): version row in Settings

## [10.2.0] - 2026-11-07

- feat(ios): Apple's accessibility audit finds zero issues, at the default text size and the largest
- feat: math shows its steps for equations and derivatives, offline
- feat: widgets get an Ask box and a Question of the day
- feat(linux): an .rpm and a Flatpak beside the .deb

## [10.1.0] - 2026-11-01

- feat: graphs pan, zoom and trace on every surface

## [10.0.0] - 2026-10-20

- feat: $0.99 on the App Store, the web stays free
- feat: a 14,000-article offline pack, rebuilt monthly
- feat: BC Pre-Calculus 12 at A+ offline

5.5 to 9.10 are in the [GitHub releases](https://github.com/nulljosh/nimble/releases) and docs/VERSIONS.md.

## [5.4.0] - 2026-10-11

- feat: mascot picker in Settings, Flit the hummingbird or Fen the fennec, on web, iPhone and Mac
- feat: app icon rebuilt in Icon Composer, a tapered glass bulb with a soft glow
- feat: 5.4.0 App Store listing text and a simulator screenshot script

## [5.3.0] - 2026-10-11

- feat: search history syncs between iPhone and Mac through iCloud (question text and time only)
- feat: Flit on the landing (wing beat, bob, blink), the web app and native empty states, the 404 and the README; Flit hums in the answer card while an answer loads on web, iPhone and Mac
- feat: dictionary answers show the first two senses so the everyday meaning is on screen
- fix: every link moved to jaybulb.com; landing badge follows the newest GitHub release and each download takes the newest release that carries its file

## [5.2.0] - 2026-10-11

- feat: the question exam lives in the repo (`npm run exam`, 95 live questions) and runs nightly in CI, opening an issue on any miss
- feat(kotlin): Android, Windows and Linux get the website lookup and skip Wikipedia list articles, parity with web and Swift
- feat(ios): Dynamic Type scaling on the new cards and the field; VoiceOver reads each card as one element, Share and source are labelled
- feat: Flit, Nimble's hummingbird mascot (docs/mascot)
- fix(ios): the AI consent card drops the keyboard so Allow is reachable; dark mode reviewed on iPhone and Mac

## [5.1.0] - 2026-10-11

- feat: ask about a website ("what's primitive.dev?") and get its own description, scraped
  from the page (title, meta description, headline, first paragraph) instead of a Wikipedia guess
- feat: Samantha, a local engine (oMLX on this Mac) with live Wikipedia grounding; on the Mac
  app she answers first when running, with the free engine as fallback
- feat(ios, macos): the web app's look (cream, hairline cards, yellow Ask)
- fix: models no longer echo "As of today, <date>"; web proxy timeout 6s to 15s; Wikipedia list
  articles skipped as answers; grounding retries once; site questions skip the AI consent card
- fix: Claude engine default is claude-opus-5-5

- feat(macos): in-app updates — daily background check against GitHub Releases, manual
  "Check for Updates" in Preferences, the gear context menu and the app menu, and an
  "Update to vX" button in the bottom bar when one is found
- feat(macos): `scripts/release-macos.sh` — Developer ID signing, notarization and
  stapling, so downloads stop needing "Open Anyway" under Privacy & Security
- fix(macos): removed the empty bar above the search field (titlebar strip the window
  kept reserving); the gear button now opens Preferences instead of doing nothing
- fix(ios): paint the theme background into the status-bar area — the app was rendering a
  black strip across the top
- feat(web): landing page gained the iPhone screenshot in a device frame; footer "love"
  is now a thumping red heart

## [v1.0.0] — 2026-07-29

- Reset versioning to 1.0 across macOS/iOS/web as the first real cross-platform release
- Web app redesigned to fill the full viewport instead of a small centered box; dropped drop-shadows/extra borders
- Icon and architecture diagram refreshed
- README trimmed; roadmap moved to `roadmap.md`
- Landing page (`docs/index.html`) links updated to the live web app + GitHub release

## [v1.3.0] — 2026-06-21

- feat: Wikidata direct-answer layer for factual questions
- docs: clarify math bypasses Wikipedia; live-officeholder queries out of scope

## [v0.0.1] — 2026-05-23

- 5644eea3 chore: snow leopard pass (lingo-macos)
- 30356f32 chore: snow leopard pass (lingo-ios)
- 812023a2 chore: snow leopard pass (lingo)
- 814315fd chore: snow leopard pass (life-ios)
- 3873e7d8 chore: snow leopard pass (life)
- ddb14c30 chore: snow leopard pass (supabase)
- 770494b4 chore: snow leopard pass (brief)
- b125116d chore: snow leopard pass (charters-ios)
- ffbcd682 chore: snow leopard pass (bhaddie)
- bac38d7c chore: snow leopard pass (wiretext-macos)
- cc57d718 chore: snow leopard pass (wiretext)
- cab9f3a1 chore(tally): reset to v1.0.0, trim changelog
- d3443a9c docs(tally): bump to v3.7.0, document blob migration fix
- c51f8c9b fix(tally): restore blob legacy path fallback + broaden payment amount regex
- a005081a fix(brief): A+ gap — CASE-0002 bleed fixes, white theme, dead code cleanup, v6
- 296a94bc feat(brief): CASE-0002 web + macOS toolbar label + Supabase journal removed
- dff5e333 docs: fix stale README descriptions for life and lingo
- 9ad0176c feat(brief): sync scenarios + comparables with updated projections
- 2cf7e386 feat(brief): add lawyer contact details + biometric cooldown
- fe1e0d4b auto: daily sync 2026-05-21
- 84c14eb1 fix(brief): mark Paul Kent + DLA declined, add Harding & Chantler referrals
- ce567408 chore: update school submodule (ignore .vercel)
- 8383ed60 feat(charters): apply portfolio vibe — geist font, monochrome palette
- 6efb4385 feat(charters): apple liquid glass ui + ios data complete (15 countries)
- 711ac100 fix(charters): simplify vercel.json, remove unnecessary rewrites
- 5fb76a70 feat(charters): v1.1.0 — compare mode, 4 new countries, iOS app
- d17c2ad0 fix(brief): replace magic link with password auth, two-step login flow
- 169a7bd4 fix(life-ios): repair broken section→chart mappings, bridge to A+
- de9d33d3 feat(life): add conscience/MDMA/LSD/Concerta content, expand sexuality
- 0424b205 auto: daily sync 2026-05-19
- 4a0afdcd auto: daily sync 2026-05-19
- 7aaea101 fix(tally): avatar validation + settings fallback + messages refresh on login
- 8a0656e3 fix: avatar fallback, YTD accuracy, upcoming schedule amounts, iOS PWD timeline
- 4651a541 feat(brief): add Face ID unlock + CASE-0002 two-case support
- 975c291f fix: empty systemImage string in case picker Menu — use conditional Label instead
- 13f38449 fix: case picker visible in all tabs, checklist + limitation banner branch on activeCase
- dc84c2ad feat: add CASE-0002 Trommel v. Trommel — iOS + macOS case switching
- 59e00c7c feat(charters): constitutional rights reference app
- f96f726c fix(brief): full father statement + lawyer updates (CW email, AF voicemail+phone, KL address+phone) + 30s call script
- 3db85b6c feat(brief): v3 script - full render + Supabase auth/sync, DOM-only (no innerHTML)
- 6293dbb8 auto: daily sync 2026-05-17
- da26039b docs: add Supabase auth migration to brief iOS/macOS roadmap
- 11ff09e4 chore: update epiphany submodule
- a6e6d4bc fix: unique avatar blob URL per upload to bust CDN cache
- 563e54dc fix: remove expired blob migration fallback to halve list ops
- 57f7e456 fix: cors isOriginAllowed returns true for no-origin same-origin requests; add parseSignInLink regression test for BC Self-Serve span pattern
- 243ae7f7 auto: daily sync 2026-05-16
- b302fad3 fix: move grapher icon.svg to public/ for Vite static serving
- 33e93273 feat(brief): journal edit/delete, clean dead code, A+ pass (iOS + macOS)
- 5f57e56d fix(brief): remove theme toggle, follow system automatically
- a64bd159 feat(bhaddie): rename to Pulse, reframe concept, wire real data
- 3b8a979c fix: surface real login error from server instead of generic session expired message
- 7a8e41d4 feat(brief): auto system theme + lawyer status cycling (iOS + macOS)
- f7a565c3 fix: raise login rate limit to 20/15min, add 429 error case on iOS
- f2a1fb30 fix: silence try? warnings, opt into new Supabase session behavior; update docs
- c5d1cd59 fix: resolve Swift 6 data race errors in Brief Store
- 6e392b2e fix(brief): typed Encodable upserts + Foundation import for iOS/macOS
- cc1d1810 feat(brief): Supabase auth + DB sync for iOS and macOS
- 106bf21f auto: daily sync 2026-05-15
- 70613933 feat(tally): PWD_DENIED/PWD_DENIED_DATE/PWD_RESUBMITTED env var overrides
- 704f137c fix: npm audit fix — resolve high severity deps
- 73e3f43e fix: npm audit fix — resolve high severity deps
- 84fe5195 security: add Content-Security-Policy header
- 9a9ef381 security: add Content-Security-Policy header
- 198cc396 security: CSP header + rate limiting on write endpoints
- de5f5e19 auto: daily sync 2026-05-15
- 44174f6b fix(tally): avatar cache-bust, notification sync across platforms
- 6efcc08e feat(brief): sync ios/macos — CRCC fix, checklist items 14-16, email-first strategy, canonical CaseData.json; macos symlinks ios CaseData.swift
- 58cd8e55 docs: add brief-ios + school, fix life desc, Monica → Epiphany, remove fuse
- 4de7ba8d feat: add brief/macos native app, restructure brief as cross-platform
- fa83dcf3 chore(tally): add seed-pwd-status.js + seed joshuatrommel denied
- 42587160 feat(tally): v3.6.0 — settings tab, per-user PWD status, upgraded avatar
- 3e308902 feat(brief-ios): add Wang v. AG Canada to comparable cases table in MoneyTabView
- 68ad014d feat: dark launch screen with scales icon (LaunchBG + LaunchLogo)
- df0ab1b3 refactor: simplify brief-ios — extract SectionCard, drop dead ComparableCase + Priority.none, fix risk() color, new scales icon
- 4ee83f85 feat: add AppIcon.png (1024x1024) to asset catalog
- cecc4158 fix: UIRequiresFullScreen to suppress orientation warning
- 008b941c fix: remove invalid @Observable local type hacks (Swift 6)
- 9a29a704 fix: ShapeStyle extension + Ground init arg order
- 881161db feat: Brief iOS native app v1.0.0
- 40fddf75 chore: remove fuse, drop claude-usage, expand roost/spark vision
- ef119f9c fix: Langley Hospital (not Lions Gate)
- 3d95a626 feat(life): integrate 2019-2024 personal history across web + iOS
- eb03eabf auto: daily sync 2026-05-11
- 073cf0b3 feat: cross-platform message read state sync (v3.5.0)
- 2e35507f fix: stable message IDs, per-message read, landing CSS cleanup
- bd604b95 feat: messages read state fix, iOS MessagesView redesign, avatar disk cache
- e9d4370f auto: daily sync 2026-05-10
- 60f22306 feat(dose): refresh portfolio vibe — Plus Jakarta Sans headings, warm dark palette #161514/#edebe8
- 66454a91 feat(nimble): add version display to macOS Settings + bump script
- 6c660ebe chore: bump version to v1.2.0
- d79892e6 chore: bump version to v3.1.0
- 0fc14860 feat(dose): auto dark/light mode + iOS build fix
- eaea09eb feat(nimble): vigorous NL query understanding + fix instant answer priority
- aae4ac8a fix: tally login.html redesign (dark mode, tailwind)
- 7a9380fe chore: gitignore node_modules, remove from tracking
- 62f1d771 chore: gitignore node_modules, remove from tracking
- 0dacca4f docs: v2.0.0 changelog, JWT rotation
- a55e48b9 docs: v1.2.0, note ICS encryption
- 3d0c9556 docs: v2.1.0, Supabase auth
- 16301718 chore: bump cadence submodule (untrack xcodeproj)
- a811c7ee chore: bump cadence + epiphany submodule pointers
- 08b1204b fix: add GENERATE_INFOPLIST_FILE to wiretext-ios (resolve code signing)
- 8153728a fix: add GENERATE_INFOPLIST_FILE to resolve code signing build error
- 8e30b0b5 feat: swap localStorage auth for Supabase (email+password)
- 90f04ea2 chore: bump cadence submodule (project.yml iOS/macOS build fix)
- a81a3556 feat: encrypt ICS URLs in localStorage with AES-GCM
- a44e69cf chore: bump cadence submodule to 9a3cf58 (per-repo breakdown)
- ba990ccb style(school): vibe-clone tally aesthetic into school dashboard
- 8c5919e8 fix(school): remove stale warning, refresh retrieved_at
- 9a36e083 Revert "chore: remove school section entirely"
- dffe0276 chore: remove school section entirely
- 5a2f1fd6 fix(school): hide A&P 12, drop science quiz tab
- d2212a70 auto: daily sync 2026-05-09
- 83dede39 auto: daily sync 2026-05-08
- 31a74708 refactor(school): remove dead code, fix shortName for blended course, DRY swift fetch+average
- 571b6b82 feat: add spring blended Pre-Calc 12 (OU 198889), fix course names
- 5f25b785 fix(ios): dark login screen + tally marks icon
- 93e056d4 chore(ios): force-add LaunchIcon.png (PNG gitignored by pattern)
- b3078c77 feat(ios): splash screen with tally marks + fix v2.4.1 version in project.yml
- 23243567 fix(ios): regenerate app icon PNGs at proper 1024x1024 scale
- 3d7ba1fc feat(nimble-ios): v1.2.0 — crash fix, design handoff, history, shimmer
- 4ea3f500 feat(dose): add daily routine checklist
- b0d51c8b feat: live search debounce + in-app SFSafariViewController browsing
- c2984f3d fix: guard DDG URL construction in ResultDetailView
- 59769dbc fix(ios): update app icon to orange tally design, bump README to v2.4.0
- e9281d82 feat: flat redesign with clickable result detail views
- 5de3bc1d fix(ios): sync login + splash style with rest of app
- e520c753 fix(web): match login page to landing page theme (Space Grotesk, parchment palette, orange accent)
- e569ac5c auto: daily sync 2026-05-07
- 9256b38c auto: daily sync 2026-05-06
- 10fa1cf6 feat(school): add structured math enrollment (Mon/Wed 3:30-6:30, 6 wks → UVic)
- f77fc2f8 feat: node-graph avatar + iOS home parity
- 194110a4 refactor: simplify + fix review findings from UI overhaul
- 76fcb4b6 feat: iOS UI overhaul + landing page redesign + notification sync
- 73add0e0 auto: daily sync 2026-05-05
- d6ffc1b8 fix: pass reportMonths/pinSet/showPinSheet props to Screen — crash on render
- b677fa27 feat: redesign icon with bold tally groups + bump to v3.2.2
- b3018d16 fix: CORS delegate blocks direct navigation (no Origin header = 500)
- 42094aff docs: bump to v3.2.1
- 2a354035 docs: remove PIN value from changelog
- f06336f2 feat: PIN stored per-user in encrypted Blob profile
- 87509397 docs: bump to v3.2.0, document messages sync + status tab changes
- b5316177 fix: messages sync + report status + account info in status tab
- 3aad55b3 auto: daily sync 2026-05-04
- 7f0f8171 fix: refresh school grades data (was 562h stale)
- 39129164 feat: add grapher — Desmos-style graphing calculator
- 35273319 feat: refresh D2L grades 2026-05-04
- 8bf301d8 feat(nimble): implement prototype design across macOS, iOS, web
- 0ef831a0 auto: daily sync 2026-05-03
- 682e0310 refactor(wiretext): simplify inspector + toolbar UI
- 22a3d415 auto: daily sync 2026-05-03
- 8e920752 chore: delete hallucinated claude-usage + claude-usage-ios projects
- 0382fbe7 feat: pixel art avatars, landing page parity, monthly report PIN prompt, SKN profile blob
- f8b68acd fix: convert notifications to DOM methods, remove dead esc() helper
- 1ff49b56 fix: security hardening across dose, roost, tally, nimble, epiphany
- 72ef9ed7 auto: daily sync 2026-05-02
- 333916b0 feat: sync nyc macOS with Apple Liquid Glass redesign (v0.4.0)
- 764f2fd6 feat: Apple Liquid Glass redesign — nyc-web v2.2.0 + nyc-ios v0.4.0
- 43dfc0bc feat: v1.1.0 — Geist font, iCal/Google Calendar integration, Settings tab
- 7f108a2d chore: update epiphany submodule pointer
- e703c5cc fix: merge comment-counts into comments to stay under Vercel 12-function limit
- 21d3e9e7 fix: PWD step 3 (medical done), dedupe messages, clear badge on view
- 91c514e5 auto: daily sync 2026-05-01
- 7214f437 fix: remove centering flex from root, app fills full viewport width
- fd346422 fix: match body background to app theme, no white side bleed
- 8efedcd7 fix: constrain Screen shell to 430px max-width on desktop
- 4e9b2c7b fix(tally): remove phone-frame shell, fix all hardcoded amounts
- 7b174ddd docs: add tally to apps monorepo README
- 42d29a02 fix(tally): stale pay date, messages spam, docs bump to v3.1.0
- dbfef629 feat(tally): apply new design — Space Grotesk, parchment palette, clrs.cc orange, desktop layout
- 66dfb91d auto: daily sync 2026-04-30
- 8980e238 chore: update cadence ref — per-repo breakdown + Swift fix
- 0202802b auto: daily sync 2026-04-30
- 3537335e auto: daily sync 2026-04-29
- 8a14b73d fix: add unpkg.com to CSP script-src
- 15cd0e52 fix: resolve blank white page on /app after login
- 7fd5c397 docs: add avatar_url migration step to README
- 5a1b33ae feat: pixel art avatar generator
- bc28a60a feat(claude-usage): add budget progress bars and $X/$Y display
- e5aa4078 feat: add Concerta to dose substances list
- f3e7475e feat: replace dashboard with new 4-tab React UI from design handoff
- 8306acd5 auto: daily sync 2026-04-28
- b3c9ef86 docs: bump CLAUDE.md -- full app list overhaul
- c1bfcb90 life-ios: sync boundaries door removal paragraph
- f8c32b97 life: add door removal at 16 to boundaries section
- 6660f23f chore: remove dead-weight scaffolds
- 6d7817c4 chore: bump cadence ref (iOS/macOS API fix)
- dcbe7a77 docs: fix icon tag, note live deploy
- 78b9528f feat(tally): add sparkline bars to CRA payments list
- 940f52b4 feat: Easy/Medium/Hard difficulty selector
- db9fb075 docs(life): integrate therapy session notes -- religion, autism stats, GI, housing, worldview
- 59f66bcd docs: update roadmaps — nyc-web difficulty/a11y, spark AI builds, dose wellness
- 5bbfde50 auto: daily sync 2026-04-25
- 612ee34e chore: update submodule pointers, dose lock, roost gitignore
- 04a428d1 feat(dose): add health profile page with conditions, pending tests, substances
- 6b1f40e7 vibe: apply portfolio design to spark
- 1e4c081d vibe: apply portfolio design to roost
- a045697c refactor: extract shortDate/shortTime/longDate utils in dose
- 9b5e126a perf: O(n) → O(1) favorite lookups via Set; add vercel.json with security headers
- 5b6d4eb9 security: add security headers + harden .gitignore across all apps
- af56d9da refactor(tally): extract renderTracker() + TimelineCard to eliminate duplication
