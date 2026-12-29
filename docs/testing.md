# Browser tests: setup and how to run them

The library page (`site/index.html`) has automated browser tests. They open the page in a hidden Chromium, click through it like a member would, and check what appears. They replace part of the manual check on the PC. They do **not** replace a look on a real phone (`scripts/preview.sh --wifi`).

The tests run on your computer only. The GitHub workflow does not run them (yet).

## What is tested

| Area | Examples |
|---|---|
| Search box | nothing filters below 3 characters, short and long terms, mid-word, upper/lower case, umlauts, several words (all must match), `(`, `.*`, `<b>` as plain text, "Nichts gefunden." |
| Section search | the start of a section name (`des`) shows the whole section plus title matches; the box suggests only sections with entries (none if there is only one), then the schools and instruments in use; picking a suggestion is the same as typing it |
| Cards | open, close, several in a row (only one stays open), search while a card is open |
| Player | the YouTube player appears only while a card is open, is removed when it closes, loads again on reopen, nothing is loaded from YouTube before the first open; a single video or a playlist; none for an entry without a video |
| Audio | the Google Drive player sits below the video and above the notes, comes first without a video, appears only while a card is open; nothing is loaded from Google Drive before; any other link gives no player and no icon |
| Notes | the Noten button opens a new tab; `http:` or `javascript:` links get no button |
| Lyrics | the Liedtext button sits after the Noten button and opens its own link in a new tab, with the video player still in the card; any link that isn't `https://` gives no button and no icon; both buttons fit on one line at 320px |
| Hand signs | the image loads only when the card is opened; a missing file shows nothing broken |
| Section titles | the number of entries listed, also during a search and after clearing it; no numbers in the suggestions |
| Order and row icons | the order of the sections; setlists newest first, others A-Z; icons and screen-reader words "Videos, Audio, Handzeichen, Noten, Liedtext" |
| Row layout | rows at least 44px tall; at 390px and 320px wide no sideways scrolling, a long title wraps and the icons keep their size; on desktop, opening a row leaves its neighbours' height unchanged |
| Titles | 2-digit years, "Break" dropped after "School Year - ", a 4-digit number that is not a year kept, the display name (empty: shortened automatically), search, player and hand-sign text keep the full title |
| News | starts open above the search box, plain text, a search leaves it alone; stays closed until a new item, not after an edit or a deletion; hidden without news or when it can't be loaded, the library still works; starts open when the browser blocks storage |
| Errors | database answer missing, empty or broken |
| Header | links to the events app, the name chip, a browser that blocks site data |

Not tested: whether the video or audio really plays inside YouTube's or Google Drive's player, the events app, other browsers and phones. Those stay manual for now.

The notes, audio and lyrics links checker, the backup of the hand signs and of the table, the YouTube settings scripts and the YouTube sync with its login (`library-sync.test.mjs`, with made-up answers from Google and the database) have their own tests: `node --test scripts/*.test.mjs`. The publishing workflow runs those of the links checker and the sync, the backup workflow runs its own (`backup-signs.test.mjs`, `backup-library.test.mjs`). That of the table needs `gpg`: on Windows, use Git Bash. Those of the YouTube settings scripts (`youtube-check.test.mjs`, `youtube-api.test.mjs`, `youtube-login.test.mjs`) run in no workflow: run them yourself after changing the scripts.

## How it works

| Piece | Where | What it does |
|---|---|---|
| Playwright | `package.json` (version pinned), installed into `node_modules/` | The test tool. It starts the browser and runs the tests. |
| Chromium for Playwright | `%LOCALAPPDATA%\ms-playwright\` | A browser build that Playwright controls. Separate from your normal Chrome, which it never touches. |
| Local web server | started by the tests: `python -m http.server` on port **8766**, serving `site/` | Serves the page while the tests run, stops afterwards. Python's own module: nothing to install. |
| Settings | `playwright.config.js` | Port, browser, where the tests are. |
| Tests | `tests/e2e/library.spec.js` | One `test(...)` per check, numbered like the plan in `docs/playwright-tests-increment-1.md`. |
| Test data | `tests/e2e/fixtures.js` | Made-up rows of the database table. |

The tests never use the real entries, and they never contact the database, YouTube, Google or app.sapucaiu.de: the tests answer those requests themselves with a stub page. So they need no internet once installed.

Port 8766, not 8765: `scripts/preview.sh` uses 8765, so the preview and the tests can run at the same time.

## Install: once, not every time

You need **Node.js 20 or newer** (`node -v`) and **Python** (`python --version`; already used by `scripts/preview.sh`).

| Step | Command (in the repo folder) | How often | Size |
|---|---|---|---|
| Playwright | `npm ci` | once per folder: each git worktree has its own `node_modules/`. Again after `package.json` changes. | about 20 MB |
| Browser | `npx playwright install chromium` | once per computer, per Playwright version. Again only after the Playwright version in `package.json` changes. | about 1 GB |

Running the tests installs nothing and downloads nothing.

## Run

| What | Command |
|---|---|
| All tests | `npm run test:e2e` (about 30 seconds) |
| Some tests, by name | `npx playwright test -g "search"` |
| Watch it step by step | `npx playwright test --ui` |
| See the browser window | `npx playwright test --headed` |
| Check for flaky tests | `npx playwright test --repeat-each=3` |
| Details of the last run | `npx playwright show-report` |

A passing run ends with `52 passed`. When a test fails, the output names the test and what it expected. `npx playwright show-report` shows a step-by-step trace with a picture of the page at each step.

Results go to `test-results/` and `playwright-report/`. Both are gitignored and overwritten on each run.

## Changing the tests

- **The page changed on purpose** (new text, new layout): update the test that fails, in the same pull request. Never change a test only to make it pass without understanding why it failed.
- **New feature**: add a `test(...)` in `library.spec.js`. Use `openLibrary(page)` from `fixtures.js`, which serves the made-up data and stubs outside sites. Find elements by what a member sees (`getByRole`, `getByLabel('Suchen')`, `getByText`), not by CSS classes, so a style change doesn't break the test.
- **New test data**: add it to `fixtures.js`. Made-up titles and ids only (`PLtest...`): the repo is public.
- **Check that a new test can fail**: break the page briefly (for example delete a line in `site/index.html`), run the test, see it fail, then undo with `git checkout -- site/index.html`.

## Effect on other projects on this computer

The setup is local to this repo, except for the browser download:

- **Nothing is installed globally.** No `npm install -g`, no change to Node, Python, PATH or your normal Chrome. Other projects keep their own Node packages and their own Python `.venv`.
- **It is not part of a Python `.venv`.** Playwright here is a Node package in this repo's `node_modules/`. Python is used only for its built-in web server, which needs no packages.
- **The browser folder `%LOCALAPPDATA%\ms-playwright\` is shared** by every Playwright installation on the computer (Node or Python). Each version gets its own subfolder (for example `chromium-1260`), so a project with another Playwright version downloads its own browser next to this one and keeps using it. Neither overwrites the other.
- **Automatic cleanup**: Playwright records which project uses which browser version (in `ms-playwright\.links\`). When `npx playwright install` runs and a browser version is no longer used by any project still on disk, it deletes that version. This only removes browsers nobody needs. If another project then needs one again, its own `playwright install` downloads it again.
- **Full isolation**, if ever needed: set `PLAYWRIGHT_BROWSERS_PATH=0` when installing and running. The browser then goes into this repo's `node_modules/` instead of the shared folder, at the cost of 1 GB per folder.

## Remove it

Delete `node_modules/` in this repo. To free the browser space as well, run `npx playwright uninstall` here first: it removes the browser versions that no other project uses. Avoid `npx playwright uninstall --all`, which removes the browsers of every project.

## When something goes wrong

| Message | Fix |
|---|---|
| `Executable doesn't exist at ...ms-playwright...` | Run `npx playwright install chromium`. Happens after a Playwright version change. |
| `Cannot find module '@playwright/test'` | Run `npm ci` in this folder (needed once per worktree). |
| `http://127.0.0.1:8766/ is already used` | Another test run or program is on port 8766. Close it, or change the port in `playwright.config.js` (`baseURL`, `command` and `url`). |
| `Timed out waiting ... from config.webServer` | The web server didn't start. Check `python --version` works in the same terminal. |
| A test fails only sometimes | Run with `--repeat-each=5` and look at the trace. Wait for what the page shows (`await expect(...)`), never add fixed sleeps. |
