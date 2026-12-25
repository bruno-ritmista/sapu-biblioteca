# Handover: Playwright tests, increment 1 (a trial)

Status: **implemented 2026-12-20** on branch `automate-page-validation` (not yet committed or merged). Created 2026-12-20. See section 10 for what was built, the results and the deviations.

## 1. Goal

A **first trial** to find out whether browser tests work for this page at all, before investing in a full matrix. One browser, one environment, a few well-chosen tests. If the trial is useful, a later increment adds more browsers and phones (section 8).

Replaces part of the manual check ("publish locally, look on the PC"). The manual Android check over Wi-Fi (`scripts/preview.sh --wifi`) stays.

## 2. Scope

**In**: the library page `site/index.html`: search, section filter, cards, the player embed, notes links, the hand sign, the header links to the events app.

**Out**: the events app (other repo, live database), the real YouTube player, Apps Script, the existing `scripts/` checks, other browsers and phone emulation, screenshot comparison.

**Environment**: desktop **Chromium** only, run on the developer PC. CI is optional in this increment (section 6).

## 3. Setup

| File | Content |
|---|---|
| `package.json` | `"private": true`, one devDependency `@playwright/test`, script `"test:e2e": "playwright test"`. Commit `package-lock.json`. |
| `playwright.config.js` | `testDir: 'tests/e2e'`, one project (`chromium`), `webServer` = `python -m http.server 8765 --bind 127.0.0.1 -d site`, `baseURL: http://127.0.0.1:8765/`, `reuseExistingServer: true`, `trace: 'retain-on-failure'`. |
| `tests/e2e/library.spec.js` | The tests of section 5. |
| `tests/e2e/fixtures.js` | Made-up playlists and arrangements table, and a helper `openLibrary(page, options)` that installs the routes of section 4 and opens the page. |
| `.gitignore` | add `node_modules/`, `test-results/`, `playwright-report/`. |

Run: `npm ci`, `npx playwright install chromium` (about 1 GB on disk), then `npm run test:e2e`. `npx playwright test --ui` shows the browser while debugging.

## 4. Test data and isolation

`site/data/playlists.json` is gitignored and written by the workflow, so tests never depend on it. Each test answers these requests itself with `page.route`:

- `**/data/playlists.json` → fixture list (or 404, `[]`, invalid JSON for failure tests).
- `**/arrangements.md` → fixture table (or 404).
- `https://www.youtube-nocookie.com/**` → an empty HTML page. **No test contacts YouTube.**
- Notes links (`https://docs.google.com/**` and the PDF host of the fixture) → a stub page, so clicking Notes never reaches Google.
- `https://app.sapucaiu.de/**` → a stub page, so the events link never reaches the live app.

The repo is public: fixtures use made-up titles and ids (`PLtest001`, ...), never real playlists.

Fixture content:

- 3 setlists with different `published` dates, one with `count: 1`.
- Arrangements (since #33 split into Breaks, Desenhos and Shows+Solos, each with its own sign and notes cases): one with sign and notes, one with only notes, one with a sign file that does not exist, one with an `http://` (not https) notes link, one with umlauts and mixed case in the title, one with a title of 200+ characters.
- 1 `other`.
- A setlist whose title equals an arrangement row's title.
- Titles that contain regex or HTML characters, e.g. `Break (a+b) .* [x]` and `<b>bold</b> & "quotes"`.
- For the sign image reuse a file that exists in `site/assets/signs/` (e.g. `Oxum.png`), so no new binary is committed.

## 5. Test cases

Assert the German texts as written in `site/index.html` (`Nichts gefunden.`, `Die Liste konnte nicht geladen werden.`, `Handzeichen`, `Noten`, `Video`/`Videos`). Prefer `getByRole` / `getByLabel('Suchen')` / `getByLabel('Bereich')` over CSS selectors.

### Requested

> Since #24 the section filter is gone and the search starts at the 3rd character: #30 changed tests 1, 2, 3, 6, 8 and split 21 into 21a/21b to match. `docs/testing.md` lists what is tested now.

**A. Search (the search box)**

1. Empty box shows every playlist; typing one character already filters.
2. Short term (1 to 2 characters), mid-word substring, and a full title all match.
3. Case-insensitive; umlaut term (`ä`, `ö`) matches the umlaut title.
4. Leading and trailing spaces are ignored (`"  show  "`); a space inside the term is kept.
5. Very long term (500 characters): no match, shows `Nichts gefunden.`, page stays usable. A term equal to the 200+ character title still matches.
6. Regex and HTML characters are literal text: `(`, `.*`, `[`, `<b>` filter normally and nothing is injected (no `<b>` element appears in the list, the title renders as text).
7. No match shows `Nichts gefunden.`; clearing the box brings the list back; sections with no hit are hidden.
8. Search combined with the section filter (dropdown): both apply; changing one keeps the other.

**B. Cards**

9. Open and close one card; closed cards have no iframe at all.
10. Open several cards one after another: only the last stays open (opening one closes the others). Rapid open/close of the same card ends in a consistent state (no leftover iframe).
11. Search while a card is open: the list is rebuilt, the result is consistent (no orphaned player, no stuck sound). **Check what the page does today and write the test to match; if it surprises, report it rather than silently encoding it.**

**C. "Starting and stopping the YouTube video"**

The player is a plain `<iframe>` that exists only while the card is open. What can be tested without contacting YouTube:

12. Open: an iframe appears with `src` starting `https://www.youtube-nocookie.com/embed/videoseries?list=` plus the playlist id, `allowfullscreen` set, `allow` contains `autoplay`.
13. Close: the iframe is removed (this is what stops the sound). Reopen: a fresh iframe (video starts over).
14. A request to `youtube-nocookie.com` happens only after the first open, never on page load (the data-saving promise in `docs/usage.md`).

Not testable here: that the video really plays or stops inside YouTube's player. That stays a manual check.

**D. Notes**

15. Arrangement with notes: `Noten` button appears after the card is opened (inside the card), the link is `https://`, `target=_blank`, `rel=noopener`.
16. Clicking it opens a new tab (`context.waitForEvent('page')`) at the notes URL (stubbed); the library tab is unchanged and the card is still open.
17. An `http://` or `javascript:` notes value shows no button; a card without notes has none.

### Found by inspecting the repo (proposed for this increment)

Each is cheap and covers behaviour the code comments call out as deliberate.

18. **Order**: setlists newest first, Breaks, Desenhos, Shows+Solos and Andere A-Z in German collation. (`index.html` sort in the fetch chain.)
19. **Subtitles**: `1 Video` vs `N Videos`; arrangement subtitle `2 Videos, Handzeichen, Noten`; setlist cards never get extras even if the title matches a row.
20. **Hand sign**: the image `src` is set only on first open (closed cards cost no data); a missing file leaves no broken `<img>`.
21. **Section filter**: dropdown lists only sections that have playlists; choosing one shows only that section.
22. **Load failures**: `playlists.json` as 404, `[]` and invalid JSON each show `Die Liste konnte nicht geladen werden.`; a missing `arrangements.md` still renders the list, without extras.
23. **Header and events link**: logo and "Alle Veranstaltungen" go to `https://app.sapucaiu.de/` (assert the stubbed request URL); the "Bibliothek" tab is `aria-current="page"`.
24. **Name chip**: hidden without a stored name; with `localStorage['sapucaiu:memberName']` set it shows the name and links to `https://app.sapucaiu.de/#name`; with `localStorage.getItem` throwing (the blocked-storage case in the code), the page still renders.

That is 24 small checks; many are one or two lines and can share a test. If the trial must stay smaller, drop 18 to 24 first and keep A to D.

## 6. CI (optional for the trial)

Run it on the PC first. If it works, add `.github/workflows/e2e.yml`: `on: pull_request` for `site/**`, `tests/**`, `playwright.config.js`, `package*.json`; `permissions: contents: read`; checkout, `setup-node` (22, npm cache), `npm ci`, `npx playwright install --with-deps chromium`, `npm run test:e2e`, upload `playwright-report/` on failure. It needs no secrets, so it must **not** copy the owner-only restriction of `pages.yml`. Keep it separate from `pages.yml`, and do not make it a required check until it has been green for a while.

## 7. Done when

- `npm run test:e2e` passes on the PC in Chromium.
- Teeth check, each once then reverted: (a) remove `target = '_blank'` in `link()`: test 15 fails; (b) remove `f.remove()` in the toggle handler: tests 9 and 13 fail; (c) reverse the setlist sort: test 18 fails.
- Short section "Testing the page in a browser" in `docs/usage.md` (commands from section 3). It is public: no personal details.
- A written verdict in the pull request: did the trial find anything, how long does a run take, how often was a test flaky, is it worth extending.

## 8. After the trial (not now)

More browsers (Firefox, WebKit) and phone profiles (Pixel, iPhone); events-to-library direction (needs the events app with a stubbed Supabase); screenshot comparison; the same checks against the deployed `/bibliothek/` as a read-only smoke test.

## 9. Things to know before starting

- **Open branches change `site/index.html`**: `claude/plan-18-search-suggestions` (search suggestions, so the search box may get a dropdown) and `claude/plan-20-compact-list` (compact list, so card markup and `arrangements.md` change). The search tests (A) and card tests (B) will need updating if either merges first. Write the tests against `main`, merge order decides who adjusts; prefer role and label locators to survive both.
- The library code has no test hooks and needs none: everything above works from the outside with routes.
- `python` must be on the PATH (it is on this PC and used by `scripts/preview.sh`). If not, use `npx serve site`.

## 10. Implementation status (2026-12-20)

**Built**: `package.json` (+ lock, `@playwright/test` 1.66.1 pinned), `playwright.config.js`, `tests/e2e/fixtures.js`, `tests/e2e/library.spec.js`, `.gitignore` entries, `docs/testing.md` (setup, running, effect on other projects) with a short pointer section in `docs/usage.md`. `site/index.html` is unchanged.

**Coverage**: all 24 planned checks, in 24 Playwright tests (some planned checks share a test, failure test 22 runs three variants).

**Validation**

| Check | Result |
|---|---|
| `npm run test:e2e` on the PC, desktop Chromium | 24 passed, about 30 s |
| Flakiness: `--repeat-each=3` | 72 of 72 passed, no retries |
| Teeth (a): `target = '_blank'` removed from `link()` | test 15+16 failed, as intended |
| Teeth (b): `f.remove()` removed from the toggle handler | tests 9+12+13 and 10 failed, as intended |
| Teeth (c): setlist sort reversed | test 18 failed, as intended |
| `site/index.html` after the teeth checks | restored, `git status` clean for it |

**Deviations from the plan**

- **Port 8766, not 8765**: `scripts/preview.sh` (and `.claude/launch.json` on `main`) use 8765; a running preview would otherwise collide. `reuseExistingServer` is `false` so the tests never run against the preview by mistake (the preview serves the events app at `/`, not the library).
- **Server log silenced** (`stderr: 'ignore'` in the config): `python -m http.server` logs every request to stderr, which drowned the test output. A server that fails to start still shows as a webServer timeout.
- **Test 11 records the current behaviour**, as the plan asked: typing in the search box rebuilds every card, so an open card **closes** and its player is removed, even when the term still matches that card. No player keeps playing in the background, which is good, but a member who searches while watching loses the video. Not changed here; decide whether that is wanted.
- **Test 19 records a quirk**: an arrangement whose sign file does not exist still says "Handzeichen" in its subtitle, because the page cannot know before loading the image. `scripts/check-arrangements.js` already fails a pull request for a missing sign file, so this only shows if that check is skipped.
- **Test 9 checks "starts over"** by counting player loads (a second request to `youtube-nocookie.com` on reopen) in addition to the iframe coming back. Playing and stopping inside YouTube's player is still manual, as planned.
- **CI (section 6) not added**: the plan made it optional for the trial. The tests are ready for it; the workflow is about 15 lines.
- **Extra fixture rows**: `Break Skript` (`javascript:` notes) and a setlist with 6 videos were added to make tests 17 and 19 concrete. All titles and ids are made up.

**Verdict for the trial**: it works. Setup took one `npm install` and a browser download of about 1 GB on disk; the suite is fast and stable on this PC, and it does fail when the page breaks. Next steps worth considering, in order: the PR workflow (section 6), then a phone profile (`Pixel 7`, `iPhone 14`) with a no-sideways-scroll check, then the other browsers (section 8). The tests of A and B need updating when `claude/plan-18-search-suggestions` or `claude/plan-20-compact-list` merges.
