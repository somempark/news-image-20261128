# news-image-20261128

[![make.fun · news-image-20261128](https://make.fun/badge/news-image-20261128.svg)](https://make.fun/bounty/news-image-20261128?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261128)
[![rank](https://make.fun/badge/news-image-20261128/somempark/news-image-20261128/rank.svg)](https://make.fun/bounty/news-image-20261128/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261128)
[![reward](https://make.fun/badge/news-image-20261128/somempark/news-image-20261128/reward.svg)](https://make.fun/bounty/news-image-20261128?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261128)

A one-page newspaper front page summing up world news on
**Saturday 28 November 2026**, drawn entirely in code.

Entry for the make.fun bounty
[news-image-20261128](https://make.fun/bounty/news-image-20261128)
($100 prize).

## What it is

`main.ts` paints a 1024x1024 newspaper front page and writes it to
`out/entry.png`. Everything on the page is drawn from scratch with plain
pixels:

- a masthead naming the date, **SATURDAY 28 NOVEMBER 2026**
- a 2x3 grid of six stories, each with a headline, a one-line deck, and a
  small hand-drawn scene
- a footer ticker with three more headlines

The six stories:

1. **Kunar, Afghanistan** — explosives depot blast beside a school kills
   7 students.
2. **Taiwan local elections** — KMT holds Taipei and New Taipei; a
   nuclear-power referendum; China sends 33 warplanes and 8 warships.
3. **Saudi Arabia** intercepts a Houthi cruise missile aimed at Riyadh —
   the third weapon type in 72 hours.
4. **Record drone night** — Russia claims 1,246 Ukrainian drones downed;
   Kyiv proposes a Black Sea ceasefire.
5. **Victoria, Australia** — conservatives win a landslide, ending
   12 years of Labor; Jess Wilson to be premier.
6. **Kenya** — cult leader Paul Mackenzie guilty of manslaughter of
   123 Shakahola followers.

Ticker: Myanmar school airstrike kills 30; Germany passes a record
EUR 556bn budget; Palmeiras win the Copa Libertadores 1-0.

## How it works

- A 5x7 bitmap font renders all text (capitals, digits, punctuation).
- Scenes are flat vector-style shapes: boxes, lines, discs, triangles and
  starbursts — no external images.
- The PNG is encoded by hand: CRC32, chunk framing, filter-0 scanlines,
  and `zlib` deflate. No network access, no dependencies beyond the
  Node standard library.

## Run it

Requires Node 22:

```sh
node main.ts
```

Output: `out/entry.png` — exactly 1024x1024, under 1 MiB.

The program is deterministic: every run produces a byte-identical file.
