# Offline Wikipedia pack

`wikipedia-top-v1.json.gz` is a short list of Wikipedia article intros. Nimble downloads it once, on your tap, and answers from it when there is no network.

It holds the opening sentences of up to about 50,000 English Wikipedia articles (the vital articles first, then the most viewed over the last two years), plus a link to each article. It is rebuilt monthly by `scripts/build-offline-pack.mjs`. One run cannot fetch them all, so it takes new articles first, then the oldest, and keeps the rest from the last pack. `index.json` next to it says when it was built and how big it is.

## Topic packs

The builder also writes `wikipedia-science-v1.json.gz`, `wikipedia-history-v1.json.gz` and `wikipedia-geography-v1.json.gz`. Each has the same format as the full pack and holds only its entries that are on Wikipedia's Vital Articles lists for that subject. Science includes mathematics. `index.json` lists their size and count under `topics`. They first appear after the next full rebuild. The iPhone, Mac and Android apps then offer the listed topics under Offline answers in Settings, and keep one pack at a time.

## Format

Gzipped plain JSON. Any client can read it: decompress, then parse.

```
{
  "version": 1,
  "builtAt": "2026-10-12",
  "source": "Wikipedia, CC BY-SA 4.0",
  "pageviews": "2026-09 plus 730 daily lists",
  "count": 50000,
  "entries": [
    { "t": "title", "d": "short description", "e": "first sentences", "u": "article link", "a": ["aliases"], "f": "day fetched", "i": "thumbnail URL, optional" }
  ]
}
```

- `t` title, `d` the Wikipedia short description, `e` the opening sentences, whole sentences up to 1,000 characters, `u` the canonical article URL. Lookup picks the sentence or two that answer the question.
- `a` lowercase aliases: the title without parentheses, and the "the X" form.
- `f` the day the entry was fetched. The pack's `builtAt` is the oldest of these.
- `i` a thumbnail URL as text. Images are not stored in the pack.

## License

The text comes from Wikipedia and is licensed CC BY-SA 4.0 by the Wikipedia contributors. Each entry links to its article (`u`), and that link is the attribution. Anything you show from the pack must keep that credit and the same license.

## What it cannot answer

- Live facts: today's prices, scores, weather, news.
- Anything outside the articles in the pack. If it is not in the pack, Nimble says so and does not guess.
- Facts further down a long article than about 1,000 characters.

Math, unit conversions and graphs need no pack. They are computed on the device and always work offline.
