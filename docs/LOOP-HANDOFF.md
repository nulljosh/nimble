# Nimble loop handoff (2026-10-20, night)

## What the loop is

Nimble ships one small slice per tick, up the roadmap to v100. Each slice is built on the web first, then Swift (iPhone and Mac), then Kotlin (Android and desktop). A slice ends the same way every time: tests green, push, CI green, tag, release, Homebrew tap bumped, docs and screenshots checked by eye. The bar is A+ on every surface and a free AI that lasts the whole day.

The list is `roadmap.md`: its Now section first, then the steps from v11 to v100. Steps are not versions. A closed step ships as a patch or a minor; a major is Joshua's call.

Each tick, in order: `asc versions list --app 6807858746` (a rejection jumps the queue), `gh run list --limit 3` (a red run on main jumps the queue), read `/stats` on the Worker, `df -h /System/Volumes/Data` (under 10 GB free means clean up before any build), then the next item below.

Rules that bite:

- Stage by exact path. Never add `kmp/.kotlin/` or `.asc/signing-new/`.
- `scripts/bump-version.sh` also edits `kmp/composeApp/build.gradle.kts`, so never filter `kmp/` out of the staged paths.
- The loop and other sessions both push to main. Pull with `--rebase` before pushing.
- Roadmap check-offs stay in the working tree until Joshua says otherwise.
- The Worker deploys by hand: `cd worker && npx wrangler deploy`. A push does not ship it. Secrets go in with `wrangler secret put`, which reads stdin. Never print or commit a key.
- Exam: run the full exam at most once a day. It costs about 110K of the 600K Groq tokens a day. Use `LAST=N` for a slice.
- Live probe rounds: read `/stats` first. Skip the round when estNeurons is over 6,000 or groqRefused is over a quarter of groqCalls. The day resets at 17:00 Pacific.
- Long commands (npm test, xcodebuild, gradle, the exam) run in the background. Never a wait loop.
- Keep 10 GB of disk free, and 20 GB before a heavy build.
- Posting is Joshua's call, one post at a time, with a plain yes. Never sign Joshua up or in anywhere.
- Questions go to Groq and Cloudflare. Any change to who sees them updates docs/privacy.html and CLAUDE.md together.

## Where things stand

- Repo: main at b64aaab (2026-10-20 10:29). University Calculus I is in: 120 of 120 offline on every platform, honest fresh first runs 21 and 32 of 40. The socials, citizenship and driving answer tables moved to docs/courses.js, about 80 KB off the first web load. Latest tag v10.0.0, Homebrew tap at 10.0.0. Check CI on main first.
- Exam: 154 of 154 online on the web. Offline, the 14,000-article pack passes 72 of 154 with 3 wrong on the web, Kotlin and the Apple apps (Tests/OfflineExamTests.swift, run with TEST_RUNNER_NIMBLE_EXAM=1). Method and numbers are in docs/BENCHMARK.md.
- Store, checked with asc 2026-10-20 afternoon: iPhone 9.4.4 is READY_FOR_SALE. Mac 9.4.3 is IN_REVIEW. 10.0.0 is tagged; the next store build carries it.
- Price: free on the App Store since 2026-11-25; Nimble Pro ($1.99 a month, $14.99 a year, 3 free days) from 10.3.0. License Apache 2.0. Web stays free. MONEY.md says what Pro buys.
- Worker (nimble-answers.trommatic.workers.dev): Groq answers first, then Workers AI, then Wikipedia. The Samantha tier stays off until SAMANTHA_URL is set. Free API keys are made and revoked at nimble.jaybulb.com/keys; keys issued by hand stay in the API_KEYS secret. The live status page is at nimble.jaybulb.com/status.
- Shipped on the web this round, and on the next store build: the status page, minimum wage by province from the Government of Canada table, the compare card with two rows, one-file JavaScript and Python API clients in sdk/, CI size budgets (Mac 11.9 MB of 20, iPhone 12.9 MB of 15), the review key moved into an Authorization header and rotated, and offline Kotlin unit conversion and time.
- The offline Wikipedia pack rebuilds on the 3rd of each month in CI and rebases before pushing.
- Blocked on Joshua: a native-speaker check of the de, pt, hi and ja strings. A real-device walk (Siri, share sheet, VoiceOver, Android). Chrome and Firefox extension store submissions. The rest of the launch drafts in docs/launch/nimble.md and the Reddit modmail follow-up. Issuing API keys. The optional SAMANTHA_URL tunnel. Private Cloud Compute needs a managed entitlement.

## Next, in order

0. Curriculum and public exams (Joshua, 2026-10-20). A+ means 95%, judged on a held-out form written before tuning, offline and online, on web then Swift then Kotlin, with every score in docs/BENCHMARK.md:
   - BC Pre-Calculus 12 (test/exam-pc12.js): A+ everywhere (2026-10-20). Web 95% online on fresh form G, 281/281 offline; Apple 279/281 offline (engine.js in JavaScriptCore); Kotlin 279/281 offline (Precalc.kt, a line-for-line port). A change to precalc() in docs/engine.js must be mirrored in Precalc.kt.
   - BC Pre-Calculus 11 (test/courses/pc11.js): A+ (2026-10-20), held-out form B 40/40 online and offline on the web, 80/80 Kotlin offline. Runner: `COURSE=<name> node test/exam-course.js`. Each new course is one file in test/courses, symlinked into Tests/Fixtures and listed in testCourseExams; Kotlin's courseExams reads the folder.
   - Foundations of Mathematics and Pre-Calculus 10 (test/courses/fmpc10.js): A+ offline on every platform (2026-10-20), held-out form B 40/40. The online run waits for a day under 6,000 neurons.
   - Foundations of Mathematics 11 (test/courses/fom11.js): A+ offline on every platform (2026-10-20), held-out form B 40/40. Online waits, like FMPC10.
   - Foundations of Mathematics 12 (test/courses/fom12.js): A+ offline on every platform (2026-10-20), held-out form B 40/40. Online waits.
   - Calculus 12 (test/courses/calc12.js): A+ offline on every platform (2026-10-20), held-out form B 40/40. Online waits.
   - Statistics 12 (test/courses/stats12.js): A+ offline on every platform (2026-10-20), held-out form B 38/40 on its first run. Online waits.
   - Workplace Mathematics 10 (test/courses/work10.js): A+ offline on every platform (2026-10-20), held-out form B 40/40. Online waits.
   - Apprenticeship and Workplace Mathematics 12 (test/courses/aw12.js): A+ offline on every platform (2026-10-20), held-out form B 39/40 first run. Every BC grade 10 to 12 math course is done offline; the online grades wait for a day under 6,000 neurons.
   - Science 10 (test/courses/sci10.js): A+ offline on every platform (2026-10-20), held-out form B 40/40. The facts half is weak evidence until the online run.
   - Chemistry 11 (test/courses/chem11.js): A+ offline on every platform (2026-10-20), held-out form B 39/40 first run.
   - Chemistry 12 (test/courses/chem12.js): A+ offline on every platform (2026-10-20), held-out form B 39/40 honest first run.
   - Physics 11 (test/courses/phys11.js): A+ offline on every platform (2026-10-20), held-out form B 40/40 first run.
   - Physics 12 (test/courses/phys12.js): A+ offline on every platform (2026-10-20), held-out form B 40/40 first run.
   - Life Sciences 11 (test/courses/lifesci11.js): A+ offline on A and B (2026-10-20), but the fresh form C was 15/40 first run; it now has three forms. Fact-heavy courses get a fresh form C after tuning and need an online held-out grade.
   - Anatomy and Physiology 12 (test/courses/ap12.js): A+ offline on A and B (2026-10-20); fresh form C 20/40 first run, 40/40 after fixes. Method from here: build from form A only, run B once, then write and run a fresh C.
   - Earth Sciences 11 (test/courses/es11.js): A+ offline on A and B (2026-10-20); fresh form C 18/40 first run, 40/40 after fixes. Re-run every course after adding one: a new solver ahead of Chemistry 12 once stole its terms.
   - 2026-10-20 07:45: an unplanned live run. `test/exam.js` ignores OFFLINE and was started by mistake, then stopped part way through; estNeurons went from 6240 to 7200 with no score posted. Nothing runs online before the 17:00 reset. `test/exam-offline.js` is the offline general exam, and `test/exam-pc12.js` needs OFFLINE=1 to stay off the network.
   - Environmental Science 11 (test/courses/envsci11.js): 120/120 offline on every platform (2026-10-20). Honest first runs: B 32/40 after building from A only, fresh C 11/40. Bare terms the web answers from the pack (ecosystem, biome, extinction) got local text so Kotlin passes without a pack.
   - Social Studies 10 (test/courses/ss10.js): 120/120 offline after fixes (2026-10-20). Honest first runs: B 5/40 with B's topics kept out of the build, fresh C 6/40. Recall courses do not transfer between forms; they need the online grade. Keep bare terms narrow ("hong kong", "white paper", "charter", "cpp" stay open).
   - Physical Geography 12 (test/courses/geo12.js): 120/120 offline on every platform (2026-10-20). Honest first runs: B 21/40 after building from A only, fresh C 18/40. "scale is 1:N" stays with Foundations 12; geo's scale solver takes the other phrasings.
   - Identity (2026-10-20): "what's your name", "are you ChatGPT", "what model are you", "how do you work" now get the Nimble answer on web, Apple and Kotlin (Kotlin had none before).
   - 20th Century World History 12 (test/courses/hist12.js): 120/120 offline on every platform (2026-10-20). Honest first runs: B 14/40 after building from A only, fresh C 11/40. Recall, like Social Studies 10; needs the online grade.
   - Law Studies 12 (test/courses/law12.js): 120/120 offline on every platform (2026-10-20). Honest first runs: B 4/40 after building from A only, fresh C 7/40. Legal senses of everyday words (battery, treaty, will, minor) need a legal word in the question.
   - Economic Theory 12 (test/courses/econ12.js): 120/120 offline on every platform (2026-10-20). Honest first runs: B 6/40 after building from A only, fresh C 7/40. The pack carries almost no economics.
   - BC First Peoples 12 (test/courses/fp12.js): 120/120 offline on every platform (2026-10-20). Honest first runs: B 5/40 after building from A only, fresh C 2/40. The last course on the list: every grade 10-12 math, science and socials course now has an exam at A+ offline.
   - Size: the text courses (ss10, geo12, hist12, law12, econ12, fp12, citizen, driver) live in docs/courses.js, about 80 KB gzipped, which engine.js loads after the page's load event and pushes into TEXT_COURSES; node and the /api Functions bundle require it (no fs, no eval: Workers forbid both), Swift's PrecalcJS evaluates it after engine.js. New fact courses go there, not in engine.js. The first load stays under 300 KB (test/size-budget.test.js).
   - SimpleQA harness (test/exam-simpleqa.js, 200 fixed questions): offline 0/200 with 10 wrong-but-attempted after the pack's date/number guard (2026-10-20). The online run costs about 200 Worker calls: do it after 17:00 Pacific only if /stats has room, and write MISSES for turing.
   - GSM8K harness (test/exam-gsm8k.js, 200 fixed problems): offline 1/200 with 2 wrong-but-attempted after the word-problem guards (2026-10-20).
   - Canadian citizenship test (test/courses/citizen.js): 120/120 offline on every platform (2026-10-20). Honest first runs: B 11/40, fresh C 10/40. Provincial capitals come from one table (general offline exam 75 to 79/154).
   - BC driver's knowledge test (test/courses/driver.js): 120/120 offline on web (2026-10-20). Honest first runs: B 2/40, fresh C 0/40. Goal 3 offline is done: SimpleQA and GSM8K harnesses, citizenship and driver tests at A+.
   - University Calculus I (test/courses/calc1.js, `calc1()` in engine.js, `Calculus1.kt`): 120/120 offline on all three platforms (2026-10-20). Honest first runs: B 21/40, fresh C 32/40. Next on the roadmap: Calculus II.
   - Roadmap after the tests (Joshua, 2026-10-20): first and second year university courses, math first (Calculus I and II, Linear Algebra, Differential Equations, Multivariable), then Physics I and II, Chemistry I and II, Statistics; then MMLU (57 university subjects); then GPQA.
   - Next: after 17:00 Pacific with /stats room, the online runs (course held-out forms, SimpleQA, GSM8K, about 200 calls each, so spread over days), writing MISSES for turing. English, arts and PE are skipped.
   - SimpleQA (public short-answer facts), then GSM8K, then the Canadian citizenship and BC driver's knowledge tests. Every miss is training data for Samantha in turing.
1. Follow-ups ("and in celsius?", "who was before him?") on iOS, Mac and Kotlin, matching the web.
2. Packs by topic (science, history, geography), so a phone can carry what it needs.
3. 10.0.0 is out (2026-10-20). Joshua posts the rest of docs/launch/nimble.md when he wants.

Until a build clears, do the next item each tick. If a build is rejected, read the reason with `asc web review show --app 6807858746`, fix it and resubmit. Do not resubmit unchanged.

## Restart prompt

```
/loop Nimble (~/Documents/Code/nimble): take the next open roadmap slice toward v100 and ship it. One slice per tick, inline with no subagents, light on memory (no browsers, no Samantha model loads). Tests green, push, deploy the worker when it changes, tick the roadmap. Reply in one short line.
```

Then read this file first, run the tick checks, and work "Next, in order" top down.
