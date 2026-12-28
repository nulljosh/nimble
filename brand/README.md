# Nimble brand kit

Nimble is a yellow bulb on black, a mascot called Nim, and one plain sentence of voice: ask a question, get one sentence back. Everything is flat. Yellow and black carry the look, white holds the page, and Nimble Sans sets every word. The live version of this kit is at [nimble.jaybulb.com/brand](https://nimble.jaybulb.com/brand).

| Token | Value | Use |
|---|---|---|
| `--yellow` | #ffca30 | Brand yellow. The icon bulb, the hero block, the social image |
| `--yellow-deep` | #8a6412 | Gold for text and links on white |
| `--black` | #000 | Icon tile, ink on yellow |
| `--white` | #fff | Ink on black |
| `--bg` | #ffffff | White page |
| `--text` | #1d1d1f | Body ink |
| `--text-mid` | #3c3c43 | Secondary copy |
| `--line` | #e5e5ea | Hairlines and dividers |
| `--flit-belly` | #ffe27a | Flit's belly highlight |
| `--flit-cheek` | #e07a3f | Flit's cheek |
| `--flit-wing` | #a67c1e | Flit's wing and beak |
| `--flit-glint` | #fff8e1 | Flit's eye glint |

Source of truth: `docs/tokens.css`. The values above are the ones it resolves to today.

Files: `nimble-icon-1024.png` (app icon), `wordmark.svg` (outlined Nimble Sans, tracked at -0.02em), `nim.svg` (plus `nim-wave`, `nim-think`, `nim-cheer`, `nim-doze` in `docs/mascot/`, drawn by `scripts/nim-poses.py`), `github-social-1280x640.png` (repo social preview: the app icon beside the wordmark, no mascot), `og-1200x630.png` (link preview, same lockup).

The app icon is Apple-rendered artwork and the only exception to the flat rule. Every other file here is flat.

This folder is the source. The site serves copies at `docs/brand/` (plus `docs/og-1200x630.png`, the og:image), copied by hand in 5.13.1 with no build step. When a file here changes, copy it there too. The README stays here only.
