# Plan: compact list rows instead of cards

Issue: #20 "Reduce wasted area of cards".
Parent: #16 "Reduce screen area needed for library". The sibling plan for #18/#19 (search box with
suggestions) is on branch `claude/plan-18-search-suggestions`, in `docs/plans/18-search-suggestions.md`.

This plan records **what** to build and **why**, as agreed with the owner during triage.
It deliberately leaves the **how** (code structure, functions, exact CSS values) to the implementer.
Numbers below come from mock-ups measured in a headless browser with the 17 real arrangement titles
and fake data. They are guidance, not targets to hit exactly.

## Problem

On a phone each closed card is 69px tall (one-line title) or 90px (two-line title). Once scrolled, an
iPhone 13 (390 × 664) shows only about **5 cards**. The space goes to:

- padding inside the card and gaps between cards,
- a separate subtitle line ("2 Videos, Handzeichen, Noten"),
- long titles that wrap to a second line (7 of the 17 arrangement titles today).

## Goal

More library items per screen, while staying readable and easy to tap.

- **Phone first.** Most members open the library on a phone.
- **One UI.** Desktop gets the same design. No separate phone/desktop layouts.

Expected result: about **10 items** visible when scrolled on an iPhone 13 (today 5), and about
**23** on the first screen at 1280 × 800 (today 14).

## Decisions

### 1. A list instead of cards

Items become plain rows instead of separate boxes:

- no box background, a thin divider between rows,
- less vertical padding (around 8px) than today,
- every row still at least **44px** tall, and the whole row stays tappable,
- tapping a row still opens it in place, as today (player, hand sign, notes),
- an **opened row** gets a light background (the current card surface colour, with slightly rounded
  corners) so it's clear which one is open and its content doesn't merge with the next rows,
- desktop keeps several columns automatically, as the grid does today. Phones get one column.

*Why:* the owner allowed the page to look tighter than app.sapucaiu.de (smaller gaps and padding).
When asked for something more compact than cards, they chose the list.

| Variant (iPhone 13, scrolled) | Item height, 1 / 2 lines | Visible |
|---|---|---|
| Today | 69 / 90px | 5 |
| Tight cards, icons on a line under the title | 58 / 79px | 7 |
| List, icons on a line under the title | 57 / 78px | 8 |
| **List, icons at the right (chosen)** | **45 / 58px** | **10** |
| List, icons at right, titles cut with "…" | 45px | 12 (rejected, see 3) |

### 2. Icons instead of the subtitle line

The subtitle line goes. Up to **three small icons** sit at the **right end of the row**, before the
open/close arrow:

- **videos**: the card has a playlist,
- **hand sign**: the arrangement has a hand-sign image,
- **notes**: the arrangement has notes.

Each icon appears only if that item exists. The video **count** is no longer shown.

- The icons are **indicators only**, not separate buttons. Tapping anywhere on the row opens it.
- Screen readers must still get the information: e.g. a German text (Videos / Handzeichen / Noten)
  that's visually hidden, with the icons themselves hidden from screen readers.
- The icons need a fixed space at the right, so a long title wraps instead of squeezing them.
- The notes icon already exists in the page. Videos and hand sign need new icons in the same style.

*Why:* the subtitle line was a whole extra line per card. Members only need to know **that** there are
videos, not how many. The videos icon is kept, even though every card has a playlist today, because the owner is
considering cards with a hand sign or notes but no playlist (see "Out of scope"). Write the condition
so it would work for such cards, e.g. "has videos" rather than "always".

### 3. Long titles wrap; they are never cut off

*Why:* cutting with "…" fits the most rows, but hides the end of the name, which is often what tells two
breaks apart ("Grande Rio 26 - Caran…").

### 4. Shorter titles, automatically

Shown titles are shortened by default:

- **4-digit years become 2 digits**: "2026" → "26". Only real years (19xx / 20xx).
- **"Break " is dropped only right after "School Year - "**: "Grande Rio 2026 - Break Mangue" →
  "Grande Rio 26 - Mangue". A title like "Break Finger Mund-Ecke (Viradouro 2001)" keeps its "Break"
  (its year still becomes "01").

This applies to every kind of card. In practice the "Break" rule only affects arrangement titles.

*Why:* fewer two-line titles is the main remaining lever. Measured on the 17 arrangement titles
(at today's title size, before the icons take width at the right): 7 wrap today, 6 with 2-digit years
only, 3 with the "Break" rule as well. The owner chose the narrower "Break" rule so that titles where
"Break" is part of the name stay intact.

### 5. Optional hand-written short title, in `site/arrangements.md`

A new, **optional 4th column** in `site/arrangements.md` holds a short title for an arrangement. If it's
filled in, the card shows it **exactly as written** instead of the automatic version. If it's empty,
the automatic shortening applies.

- The YouTube playlist title stays the key that links a row to its playlist, as today.
- Existing rows with 3 cells must stay valid: owners shouldn't have to edit every row.
- `scripts/check-arrangements.js` currently rejects rows that don't have exactly 3 cells. It must
  accept the 4th column. The page and the scripts share the same parsing rules and comments saying to
  keep them in step; keep it that way.

*Why:* the owner wants control over titles without renaming YouTube playlists. A column next to the
hand sign and notes keeps everything in one file. It would also work for future cards without a
playlist, which have no YouTube description. Setlists and "Andere" are not covered; that's accepted.

### 6. Search, sorting and accessibility keep the full title

- **Search** matches the shown title **and** the full YouTube title, so searching "2026" or "Break"
  still finds a card that displays "26" or no "Break". This must fit the #18 plan, which changes
  how search works (section names, suggestions, 3-character minimum). Whichever of the two is
  implemented second adapts to the other.
- **Sorting** (A–Z for arrangements and "Andere") stays on the full YouTube title, so the order doesn't change.
- **Player and image descriptions** for screen readers (e.g. the video frame's title, the hand-sign
  image's alt text) keep the full title.

### 7. Things that stay as they are

- Title font and size.
- The open/close arrow.
- Section headings and the space between sections. They could save more space later, but they're not
  part of this change.

## Design details to take care of

None of these need a decision from the owner, but they're easy to miss:

- **Hover:** today the card border changes colour on hover. Rows have no border, so use a light
  background tint instead.
- **Alignment:** the open row's content and the closed row's title should start at the same left edge.
- **Desktop columns:** rows next to each other can have different heights. Don't make them stretch to
  match: otherwise opening one row would also stretch its neighbours. Drawing each divider as part of its own
  row avoids dividers floating at odd positions.
- **Tap target:** at least 44px per row in every case.

## Out of scope

- **Cards with a hand sign or notes but no playlist.** That's a future feature and needs its own issue
  (related to #5). Today `arrangements.md` rows without a matching playlist are ignored. This plan only
  makes sure the icons work when any of the three is missing.
- Short titles for setlists and "Andere" (only arrangements get the 4th column).
- The header (shared with the events app) and the search/filter row (that's the #18 plan).
- #13 (refreshing the list stops the playing video).

## Things to update alongside

- `site/arrangements.md`: table header and the explanation at the top (the new column).
- `scripts/check-arrangements.js`: accept the optional 4th column; update its error message.
- `docs/usage.md`: "What the page shows for each playlist" (no video count, icons, shortened titles)
  and "Hand signs and notes" (the short-title column).

## How to check it's done

- iPhone 13 width (390px): closed rows are about 45px (one-line title) / 58px (two-line title), never
  under 44px. About 10 rows visible when scrolled.
- Narrowest phone (320px): icons and arrow still fit; titles wrap, the icons don't get squeezed.
- Desktop (1280 × 800): several columns, noticeably more items than today (≈23 vs 14).
- "Grande Rio 2026 - Break Mangue" shows as "Grande Rio 26 - Mangue";
  "Break Finger Mund-Ecke (Viradouro 2001)" keeps "Break" and shows "01".
- A row with a short title in `arrangements.md` shows exactly that title.
- `arrangements.md` rows with 3 cells and with 4 cells both pass the checks (`scripts/check-arrangements.js`,
  `scripts/check-notes.mjs` and its tests).
- Searching "2026" or "Break" still finds the matching arrangements.
- Icons appear only for what exists; a screen reader announces the title plus what the row contains.
- Opening a row shows the player, hand sign and notes as today, on a light background. It's clear
  which row is open.
- The real-data preview (`scripts/preview.sh`, see #14) looks right with real setlist and "Andere"
  titles too. They weren't available during triage.

## Implementation status (2026-12-20)

**Implemented, all decisions 1-7.** Not yet merged or published. Changed: `site/index.html`,
`site/arrangements.md` (header and explanation only, no short titles filled in),
`scripts/check-arrangements.js`, `scripts/check-notes.test.mjs`, `docs/usage.md`.
`scripts/check-notes.mjs` needed no change: it reads the first three cells and ignores the rest.

### Checked

With the real playlists (23) in a desktop browser set to each screen size:

| Check | Result |
|---|---|
| 390 × 664 | rows 45px / 58px, tap area at least 44px, **11** whole rows visible when scrolled to the arrangements |
| 320px wide | titles wrap, icons keep their size, no sideways scrolling |
| 1280 × 800 | 3 columns, **21** whole rows on the first screen; opening a row doesn't stretch its neighbours |
| Titles | "Grande Rio 26 - Mangue", "Break Finger Mund-Ecke (Viradouro 01)"; a short title from the table shows exactly as written |
| Search | "2026", "26" and "Break" find the matching rows |
| Open row | player, notes and hand sign on the light background, same left edge as the title; opening another row closes it |
| Icons | only for what exists, also for a test row without a playlist; the hidden text reads e.g. "Videos, Handzeichen, Noten" |
| Scripts | 3 and 4 cells pass, 2 and 5 cells fail; unit tests pass; the workflow's "Check page renders" count matches (23 of 23) |

Not checked: a real phone, a real screen reader, the page inside the events app (`scripts/preview.sh`; the
same real data was used, but only the library page was served), and the sharing of the notes links
(runs in the pull request).

### Deviations and additions

- **21 instead of ≈23 rows on the first desktop screen.** The estimate came from mock-ups with fake data.
- **Rows reach about 9px outside the page column** on both sides, so titles line up with the section
  headings while the open row's background still has padding.
- **Hover tint only for devices with a mouse.** On a phone it would stay on the row tapped last. It uses the
  orange tint the header already uses, so a hovered row doesn't look like an open one.
- **New error in `check-arrangements.js`: a Notes cell containing a space.** With 3 cells now valid, deleting
  the `|` between Notes and Short title would otherwise go unnoticed and break the link.

### Merged with #18 (search suggestions) and the browser tests

#18 (#24) and the Playwright tests (#21) reached `main` first, so this branch adapted (decision 6): a row
is found by its section name (as in #18), its shown title or its full title. The filter dropdown is gone.

Browser tests (`npm run test:e2e`): test 19 now checks the icons and their screen-reader words instead of
the subtitle line, and test 22 too. New test 25 covers the shortened titles, the Short title column (3 and 4
cells mixed) and search by full title; it fails when the page shows the full titles again.
**27 of 27 pass** after merging `main` again (#29, #30): main's short-year test (#23) now expects the 2-digit year the list shows. Gaps only checked by hand: #31.
