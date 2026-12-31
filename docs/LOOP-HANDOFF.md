# Nimble loop handoff (2026-12-31, night)

## What the loop is

Nimble's loop shipped one small slice per tick, up the roadmap toward v100. Each slice was built on the web first, then Swift (iPhone and Mac), then Kotlin (Android and desktop), with tests green, CI green, a tag, a release and the docs checked by eye.

The loop has finished. Its last job was a UI and UX pass on the website, using Joshua's other sites as the reference, run until the page graded A+. No loop is live. Restart it only when Joshua asks.

## Where things stand

- Repo: main at c2a5bb3 (2026-12-31 02:09). Tests run on the latest commit was still queued when last checked, so check `gh run list --limit 3` before claiming CI is green.
- Local: `npm test` gave 491 pass, 0 fail, 2 skipped.
- Store, checked with App Store Connect on 2026-12-31: iPhone 10.3.0 and Mac 10.2.0 are both READY_FOR_SALE.
- Website: nimble.jaybulb.com is live. The real web app runs in the hero, the headline and the demo share one row on wide screens, and the match-cut trailer, feature cards, install cards, scores, quotes, six FAQs and a footer you can ask are all in place. It fits 320px phones, and dark mode is fixed. Deployed by hand with wrangler because GitHub's runners were queued.
- Downloads: the Windows and Android buttons had led to releases with no installers. The .msi and .apk CI built from the v10.2.0 commit are attached to that release now. `.github/workflows/native-release.yml` attaches both on every published release. Its shell step was only dry-run locally, so it is proven only on the next real release.
- Offline pack: 27,112 articles, about 6 MB.
- Open: most of the landing page's smaller text is still English only. The headline and buttons are translated in German, Arabic and Russian.
- Blocked on Joshua: a native-speaker check of the de, pt, hi and ja strings, a real-device walk (Siri, share sheet, VoiceOver, Android), Chrome and Firefox extension submissions, and the rest of the launch drafts in docs/launch/nimble.md.

## Next, in order

1. Check `gh run list --limit 3` for the latest commit. Fix anything red on main first.
2. Translate the landing page's smaller text into the languages the headline already has.
3. Confirm the native-release workflow attaches both installers on the next real release. Fix it if it does not.
4. Top open row in `roadmap.md`.

Until a build clears, do the next item each tick. If a build is rejected, read the reason with `asc web review show --app 6807858746`, fix it and resubmit. Do not resubmit unchanged.

## Restart prompt

```
/loop Nimble (~/Documents/Code/nimble): take the next open item in docs/LOOP-HANDOFF.md and ship it. One slice per tick, inline with no subagents, light on memory (no browsers, no Samantha model loads). Tests green, push, deploy the worker when it changes, tick the roadmap. Reply in one short line.
```

Then read this file first, run the tick checks, and work "Next, in order" top down.
