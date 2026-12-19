# Nimble Money

How Nimble makes money. The company plan is `REVENUE.md` in the Code root; the ledger is `GTM.md`.

## Price and rail

Free to download on iPhone and Mac (ASC 6807858746, store name Nimble Answers). From 10.3.0, Nimble Pro is $1.99 a month or $14.99 a year after 3 free days, sold through the App Store. Apple keeps 15%, so a year pays about $12.74. The web app at nimble.jaybulb.com stays free and has no Pro: it has no accounts. The Mac copy from GitHub or Homebrew has no store to buy from, so nothing in it is locked. The code is open source under Apache 2.0.

Plans: group 22724521, `com.nulljosh.nimble.ios.pro.yearly` and `.monthly`. The code is `Sources/Models/AppPro.swift` (the same file in every app) and `NimblePro.swift`.

## What is actually sold

AI answers with no daily limit. The free app gives 20 a day. Math, units, graphs, live cards, offline answers, Private mode, the widgets, Siri and a person's own AI key have no limit and stay free, because they cost nothing to run.

Anyone who had Nimble before 10.3 keeps everything. The App Store says which version someone first got (`ProPlan.hadItBefore`).

## Who pays and why

Someone who asks Nimble more than 20 things a day that need AI. They pay because each of those answers costs money to make.

## Cost to serve

Workers AI answers the questions (Qwen3, with Gemma for time-sensitive ones and Llama for clashes). A guard stops Workers AI at 8,500 estimated neurons a day. Past the guard, Groq answers while its free caps last, if the `GROQ_KEY` secret is set. Known answers are cached, so a repeat costs nothing. Claude, OpenAI and Ollama run only when a person brings their own key, and that call goes from their device to the vendor, not through us. The worst case is the 8,500-neuron daily guard plus Groq's own caps. No dollar figure is set.

## Where we are

- 2026-10-18: the price was decided and went live at $0.99, with $0.84 proceeds per sale.
- 2026-10-18: the benchmark scored 154 of 154, and the score is public on /stats.
- 2026-10-20: version 10.0.0 was tagged.
- 2026-11-25: the apps went free.
- 2026-12-18: Nimble Pro built for 10.3.0.
- Revenue: no verified number (the App Store Connect key cannot read sales yet).

## Role in the company plan

Catalogue. GTM.md lists it as an open source catalogue app. It serves Stage 0 as a free app with a small Pro plan, whose code you can also read for free. Under Stage 2 it earns a place on the grid or is retired.

## Next

Ship 10.3.0, then watch how many people reach 20 AI answers in a day, and the neuron count on /stats against the 8,500 guard.

## Million, billion, trillion

**A million.** Nimble is the answer box people keep in the menu bar, with the code open for anyone to check.

**A billion.** Nimble is the answer layer on every Jaybulb device, working offline wherever it can.

**A trillion.** Nimble is how a question gets answered on any device, and the answer service is the one thing the company runs for it.

## Change it

Plan prices: `asc subscriptions pricing prices set` on each plan, and the same price in `UITests/Nimble.storekit`. The daily limit is `FreeAI.perDay`. Only with Joshua's yes in chat.

Anyone who got Nimble before 10.3 keeps everything in it free.

*ASC 6807858746. Verified 2026-11-02.*
