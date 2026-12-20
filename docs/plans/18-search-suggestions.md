# Plan: one search box with suggestions instead of filter + search

Issues: #18 "Search bar could be smaller" and #19 "Smaller filter button" (absorbed by #18).
Parent: #16 "Reduce screen area needed for library".

**Status (2026-12-20): implemented, manual check of the native suggestion list still open.** See [Implementation progress](#implementation-progress).

This plan records **what** to build and **why**, as agreed with the owner during triage.
It deliberately leaves the **how** (code structure, functions, exact CSS) to the implementer.

## Problem

On a phone the library spends a large part of the first screen on things that are not library items.
On an iPhone 13 (390 × 664) the filter dropdown and the search box don't fit side by side, so they wrap onto
two rows: about 97px plus an 18px gap. With the pinned header (123px) the first card starts at about y=293,
almost half-way down the screen. A card is about 70–90px tall, so every row saved is roughly one more card.

## Goal

Spend as little screen as possible on non-library controls, so members see and scroll through more items.

- **Phone first.** Most members open the library on a phone, and that's where the problem is.
- **One UI.** Desktop gets the same solution. No separate phone/desktop layouts to maintain.

## Decisions

### 1. Remove the filter dropdown; keep only the search box

The search box sits alone on one 44px row. On phones that saves about 53px compared with today.

*Why:* other options were weighed and dropped:

| Option | Outcome | Reason |
|---|---|---|
| Filter + narrower search side by side on one row | considered, then superseded | Saves the same 53px, but the search box ends up narrow (≈127–197px on phones) |
| Search and filter as icons that expand, in their own row | rejected | Same row height as today's single row: no space gained, only a different look |
| Move search/filter into the pinned header | rejected | The header is shared with the events half of the app; library controls must not appear there |
| Shrink or auto-hide the header | out of scope | Same reason: the header must stay in step with app.sapucaiu.de |
| **One search box with fixed suggestions that replace the filter** | **chosen** | One row, full-width search, and the filter choices stay reachable |

### 2. The search box offers a few fixed suggestions

When the user focuses the search box, it suggests the section names that the filter offered:
**Setlists, Arrangements, Andere**. Picking one fills that word into the box, and from then on it behaves
exactly as if the user had typed it.

- Offer only sections that actually have entries after the data has loaded. Today's filter already drops
  options for empty sections; keep that behaviour. If only one section exists, offer no suggestions.
- No "Alle" suggestion: an empty box already means "show everything".
- Nothing else: no search history, and no suggestions derived from card titles or data.

*Why:* the owner wants search and filtering to stay discoverable as two separate ideas, and was worried that
members wouldn't find Setlists/Arrangements on their own. Suggestions in the search box keep those choices
visible without a second control. The owner explicitly wants this **as simple as possible**.

### 3. What the search matches

A card is shown when the query (trimmed, case-insensitive):

- appears **anywhere in the card's title** (as today), **or**
- is the **start of its section's name** (Setlists / Arrangements / Andere).

So picking "Setlists" shows all setlists, and typing "arr" shows all arrangements as well as any titles
containing "arr". The owner accepted this side effect: no separate, strict category filter.

*Why prefix for section names:* this stops section names from matching by accident on fragments inside the
word, while still letting a partly typed section name work. The section names are the headings already shown
on the page, so there's no need for a second list of labels.

Known, accepted edge: "Andere" is an ordinary German word ("other"), so searching it also finds titles that
contain it. Harmless.

### 4. Search starts at 3 characters

With fewer than 3 characters (after trimming), the page behaves as if the box were empty: it shows
everything and doesn't re-filter. From the 3rd character on, it filters.

*Why:* a single letter like "r" would otherwise match nearly everything. It also means the first keystrokes
don't rebuild the card list. That matters because rebuilding closes open cards and stops a playing video
(see #13). Avoid rebuilding when the applied query hasn't actually changed, e.g. typing the 1st and 2nd
character. Going back from 3 characters to 2 must still bring back the full list once.

Trade-off accepted: a title can no longer be found by a 1–2 character term alone.
Exception (#23): exactly two digits filter, so a short year like "25" finds titles with "2025".

### 5. First increment uses the browser's built-in suggestion list (`<datalist>`)

*Why:* the least code. The owner chose it as a first step, knowing its limits (below). A custom list is
recorded as a future improvement.

### 6. Clearing the search: browser's own clear button

To get back to everything, users clear the box with the native clear (×) of a search field or the delete key.
No custom clear button in this increment.

*Why:* iPhone Safari and Chrome already show a native ×, and most members use those. Firefox doesn't show one;
accepted for now.

### 7. Small defaults (owner did not object)

- On desktop the search box keeps a sensible maximum width (today 300px) rather than stretching across the page.
- The placeholder hints at the suggestions, e.g. `Suchen … (z. B. Setlists)`. This partly offsets the
  datalist's weak discoverability. The exact wording is up to the implementer, in German like the rest of the page.

## Out of scope

- The header (shared with the events app).
- Icon-only controls, a pinned/sticky toolbar.
- Card size and spacing: that's #20, triaged separately.
- Fixing #13 (rebuilding cards stops the playing video). This change must not make it worse; see decision 4.

## Known limits of this first increment

These are general platform facts, **not yet checked on a real phone**. Please check on an actual iPhone if possible:

- **iOS Safari** may show the datalist suggestions as chips above the keyboard rather than as a list under the box.
- **Desktop Safari and Firefox** may only show suggestions once the user types or presses ↓.
- **Firefox for Android** may show no suggestions at all. Search still works.
- **Firefox** shows no native clear (×) on search fields.
- After a suggestion is picked, the built-in list typically only offers the other suggestions again once the box is emptied.

## Future improvements (not now)

- **Custom suggestion list**, shown as soon as the box is tapped. It would look and behave the same on every
  device, match the page style, and the suggestions couldn't be missed. It costs somewhat more effort and
  detail work: open/close on focus and blur (tap ordering), Esc, arrow keys, and screen-reader support
  (combobox semantics).
- **Custom clear (×) button**, if Firefox users or discoverability turn out to need it.

## Related issues

- **#19**: absorbed by this plan; can be closed when this ships.
- **#13** (searching/filtering stops the playing video and closes open cards): independent fix. Picking a
  suggestion triggers the same refresh as typing, so it's no worse than today, and the 3-character rule helps a little.
- **#15** (extend search to tags): adds one more thing to match against, on top of title and section name. No conflict.

## Things to update alongside

- `docs/usage.md` says "The search box filters on it" (the title). Describe the new behaviour: title or
  section name, from 3 characters, with suggestions.
- Comments in `site/index.html` that refer to the filter (e.g. the one saying a section id doubles as the
  "option value").

## How to check it's done

- On phone widths (320, 360, 390px) the controls above the first section are a single 44px row.
  The real-data preview (`scripts/preview.sh`, see #14) shows the effect with real titles.
- The filter dropdown is gone; desktop looks the same as phone, apart from width.
- Focusing the search box offers only the sections that have entries; picking "Setlists" shows only setlists.
- Typing 1–2 characters changes nothing; the 3rd character filters; deleting back to 2 shows everything again.
- "arr" shows all arrangements plus any titles containing "arr".
- Clearing the box shows everything.
- With real data, check that searching "Andere" doesn't produce surprising results.

## Implementation progress

Done in `site/index.html` and `docs/usage.md`:

- [x] Filter dropdown removed, search box alone on one 44px row (decision 1)
- [x] Suggestions from the section headings, only for sections with entries, none if only one section has entries (decision 2)
- [x] Match on title (anywhere) or section name (start) (decision 3)
- [x] Filtering from 3 characters; cards are rebuilt only when the applied query changes (decision 4)
- [x] `<datalist>`, native clear button, placeholder `Suchen … (z. B. Setlists)` (decisions 5 to 7)
- [x] `docs/usage.md` (new section "Search") and the comments in `site/index.html`

### Deviations and additions

- **Maximum width 400px instead of 300px.** At 300px the box would not fill the row on a phone (358px available at
  390px), but decision 1 wants a full-width search. 400px fills the row on phones and still limits it on desktop, without a
  separate phone rule.
- **`autocomplete="off"`** on the search box, so browsers don't mix in earlier searches (decision 2: no search history).

### Checked

In desktop Chrome, with the 23 real playlists unless noted:

| Check | Result |
|---|---|
| Phone widths 320, 360, 390, 430px | one 44px row; first card at y=240 instead of 293 (53px saved) |
| Desktop, 1280px | same layout, box 400px wide |
| Suggestions offered | Setlists, Arrangements, Andere; made-up data: empty section left out, single section gives none |
| "Setlists" / "arr" / "Andere" in the box | 2 setlists / 17 arrangements / 4 others, nothing else |
| "arr" with a setlist titled "Carro …" (made-up data) | arrangements plus that setlist |
| Typing 1 and 2 characters | cards are not rebuilt, an open card stays open with its player |
| 3rd character, then back to 2 | filters, then everything is back |
| Clearing the box, no match, data missing | everything is back, "Nichts gefunden.", error message |
| "Andere" with real data | no title contains it, so no surprises |
| One card per playlist (the check in `pages.yml`), `scripts/*.test.mjs` | 23 of 23, pass |

### Still to check by hand

- [ ] **Picking a suggestion from the browser's own list.** The automated browser could not operate the native list. Only its
  contents, and the result of having the section name in the box, were checked.
- [ ] iPhone (Safari), and Android if possible: how the suggestions appear, and the native clear (×). See "Known limits".
