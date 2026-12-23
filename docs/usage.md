# Usage: tags, settings and how to update the page

The page lists the channel's YouTube **playlists** in five sections: **Auftritte Setlists**, **Breaks**, **Desenhos**, **Shows + Solos** and **Andere**. Breaks, Desenhos and Shows + Solos together are called **arrangements** below. It reads playlists only. Video titles, tags and descriptions are never used.

Members open it inside the events app, at **app.sapucaiu.de/bibliothek/**. The workflow here also publishes a copy at bruno-ritmista.github.io/sapu-biblioteca/: the events app takes its playlist data from there, so that copy must stay online.

The list is fixed at the moment you run the workflow. After you change a playlist on YouTube, the page stays as it was until you update it (see "How to update the page").

## Tags

Tags go in the **playlist description** on YouTube (Studio, Playlists, open the playlist, Description). They are not case-sensitive and can be anywhere in the text. A tag must be complete: `#show` counts, `#showcase` does not.

| Tag in description | Section on the page | Order |
|---|---|---|
| `#setlist` | **Auftritte Setlists** | newest first |
| `#break` | **Breaks** | A-Z |
| `#desenho` | **Desenhos** | A-Z |
| `#show` or `#solo` | **Shows + Solos** | A-Z |
| no tag, or only unknown tags | **Andere** | A-Z |

If a description has tags for several sections, the highest priority wins:

1. Auftritte Setlists
2. Breaks
3. Desenhos
4. Shows + Solos
5. Andere

Example: `#show #setlist` goes to Auftritte Setlists.

## What the page shows for each playlist

Each playlist is one row in a list (called "card" in the rest of this page and in the code).

- **Title**: the playlist title, shortened automatically so more rows fit on a phone. Years get 2 digits (`2026` becomes `26`), and "Break" is dropped right after "School Year - ": `Grande Rio 2026 - Break Mangue` shows as `Grande Rio 26 - Mangue`. For arrangements you can write your own short title instead (see "Hand signs and notes"). The search box finds both the shown and the full title (see "Search"), and sorting uses the full title.
- **Icons** at the right show what the row holds: **videos**, **hand sign**, **notes**. Only what exists gets an icon. They are not buttons: tapping anywhere on the row opens it.
- Clicking any card expands it and shows the playlist in a YouTube player inside the page (next/previous and the video list are in the player itself). Nothing loads from YouTube until a card is opened; closing the card stops the video. A video whose owner disabled embedding shows "Watch on YouTube" instead.
- **Breaks**, **Desenhos** and **Shows + Solos** cards also show, below the player, a **Notes** button (the music sheets, PDF or Google Sheets) and the conductor's **hand sign** (image). Anything not set up for that arrangement is simply left out (see "Hand signs and notes").

Only **public and unlisted** playlists are listed. Private playlists never appear. Thumbnails and dates are not shown.

## Search

The search box starts filtering at the 3rd character; with fewer, the page shows everything. Upper/lower case does not matter. It shows a playlist if the text

- appears anywhere in its **title** (as shown, or the full playlist title), or
- is the start of its **section's name**, or of a word in it: `des` shows all Desenhos, plus any other playlist with "des" in its title. Auftritte Setlists opens with `auf` or `set`, Shows + Solos with `sho` or `sol`.

The box suggests the names of the sections that have playlists (Auftritte Setlists, Breaks, Desenhos, Shows + Solos, Andere). Picking one is the same as typing it. How the suggestions look depends on the browser, and some show them only after typing starts. Clear the box to see everything again.

## Settings: where each one lives

| Setting | Where | Notes |
|---|---|---|
| Which playlists are listed | Apps Script (`apps-script/playlists-endpoint.js`), running under the **channel's Google account** | Only that login can see the channel's unlisted playlists. |
| Apps Script address (`/exec` URL) | GitHub secret `PLAYLISTS_URL` (repo Settings, Secrets and variables, Actions) | Not in the repo. Change it there if you redeploy the script as a new deployment. |
| Sharing check of the notes files | Apps Script (`apps-script/notes-sharing-endpoint.js`), running under the **Google account that owns the notes** (not the channel account), read-only Drive access | Setup steps are at the top of the file. |
| Notes Apps Script address (`/exec` URL) | GitHub secret `NOTES_SHARING_URL` | Not in the repo. |
| Publishing | Repo Settings, Pages, Source = **GitHub Actions** | The github.io copy. |
| Publishing in the events app | Release **site-bundle**, file `site.tar.gz` (written by the workflow on `main`) | The events app's deploy (Sapucaiu-no-Samba/sapucaiu) unpacks it into `/bibliothek/`. It holds `site/` without `data/`, because the release is public; the playlist data comes from the github.io copy. The workflow's last job, **deploy-app**, starts that deploy. |
| Token that starts the events app's deploy | GitHub secret `APP_DEPLOY_TOKEN` | Expires: see "Renewing the events app token". |
| Who can run the workflow | Only the repo owner (set in `.github/workflows/pages.yml`) | |
| Search engines | `<meta name="robots" content="noindex">` in `site/index.html` | The page is not listed in search results, but anyone with the link can open it. |
| Look, texts, fonts | `site/index.html` and `site/assets/` | Copied from the Sapucaiu events app, with the author's agreement. |
| Hand signs and notes links | `site/arrangements.md` and `site/assets/signs/` | Committed, so public. See "Hand signs and notes". |
| Playlist data | `site/data/playlists.json` | Created by the workflow on every run. Never commit it or put it in the release: it holds the playlist links (it is in `.gitignore`, and the workflow fails if it is in `site.tar.gz`). |

## How to update the page

Do this after you create, rename or delete a playlist, add or remove videos, or change a tag in a description.

1. Make the change on YouTube.
2. Open the repo on GitHub (website or GitHub mobile app), tab **Actions**.
3. Pick **Deploy page** in the list on the left.
4. Tap **Run workflow**, choose branch `main`, tap the green **Run workflow** button.
5. Wait until the whole run shows a green tick (four jobs: **check**, **deploy**, **publish** and **deploy-app**). This takes a minute, or up to about 12 when **deploy-app** has to wait until github.io stops serving the old playlists from its cache. The github.io copy is now up to date.
6. The last job, **deploy-app**, has started **Deploy to GitHub Pages** in the events app's repo (Sapucaiu-no-Samba/sapucaiu, tab **Actions**). When that run shows a green tick too, reload app.sapucaiu.de/bibliothek/.

A push to `main` that changes anything inside `site/` also runs the workflow, so steps 2 to 4 are not needed.

## Renewing the events app token

`APP_DEPLOY_TOKEN` lets the workflow start the events app's deploy. It is a fine-grained GitHub token that can only manage workflow runs in that one repo; it cannot read or change its secrets or change its code. When it expires:

1. GitHub, your profile's **Settings**, **Developer settings**, **Personal access tokens**, **Fine-grained tokens**. Open the token and **Regenerate** it, or generate a new one:
   - Resource owner: **Sapucaiu-no-Samba** (not your own account)
   - Repository access: **Only select repositories**, `sapucaiu`
   - Permissions, Repositories: **Actions: Read and write**, nothing else
   - Expiration: the longest allowed. Put the date in your calendar.
2. If the token shows as pending, an owner of the organization must approve it first (organization Settings, Personal access tokens, Pending requests).
3. In this repo: Settings, Secrets and variables, Actions, put the new token in `APP_DEPLOY_TOKEN`.

Never use a classic token instead: it would give write access to every repo you can reach.

## Checking a change with the real playlists before it goes live

Testing on your computer uses made-up playlists. To test a change with the real ones, without publishing it:

- Open a pull request from your branch. The workflow runs on it by itself (for changes in `site/`, `scripts/` or the workflow), or
- run the workflow as above, but choose your branch instead of `main`.

A green tick means the page works with the real data. Only `main` is published, so nothing goes online. The run log shows counts and problems only, never the playlists (the repo is public).

Every run does these checks, in this order:

| Check | Pull request or other branch | `main` |
|---|---|---|
| **Fetch playlists**: the Apps Script answer is a non-empty, well-formed list | fails | fails, nothing is published |
| **Check arrangements index**: the `arrangements.md` table (see "Hand signs and notes") | fails on an error | warns only, page is published |
| **Test the check scripts**: the unit tests in `scripts/*.test.mjs` | fails | fails, nothing is published |
| **Check notes links**: every Notes link is `https://`, opens, and Google files are shared **Anyone with the link: Viewer** | fails | warns only, page is published |
| **Check page renders**: the page, opened in a hidden browser, shows one card per playlist | fails | fails, nothing is published |

On `main` a failed table or notes check shows as a warning on the run page: a bad row only loses its sign or notes, so the page still goes online. Fix it, then push again.

## Testing the page in a browser

Browser tests in `tests/e2e/` open the page in a hidden Chromium and click through it with made-up playlists. Run them with `npm run test:e2e` before you push a change to `site/`. Setup, commands and troubleshooting: `docs/testing.md`.

## Hand signs and notes

Arrangement extras live in the repo, not on YouTube:

- `site/arrangements.md` is a table with one row per arrangement:

  ```
  | Arrangement | Sign | Notes | Short title |
  |---|---|---|---|
  | Break Finger Mund-Ecke (Viradouro 2001) | viradouro-2001.png | https://docs.google.com/spreadsheets/d/... | Finger Mund-Ecke |
  | Mocidade Bateria Show Biber | | https://example.com/biber.pdf |
  ```

  **Arrangement** is the playlist title exactly as on YouTube (upper/lower case ignored). **Sign** is the image file name, exactly as the file is named: here upper/lower case **does** matter (`Oxum.png` is not `oxum.png`). **Notes** is an `https://` link to a Google Sheets document or a PDF, shared as **Anyone with the link: Viewer**. Never use Editor: the link is public, so anyone could change the notes. **Short title** is optional: if filled in, the page shows it exactly as written; if it is empty or left out, the page shortens the playlist title itself. Leave a cell empty to show nothing for it.
- Hand-sign images go in `site/assets/signs/` (PNG, JPG or SVG). Shrink photos to at most 800px on the longest side (about 300 KB) first: members open them on mobile data.

To add or change one: drop the image into `site/assets/signs/`, edit `site/arrangements.md` (the GitHub website or mobile app works), and push to `main`. The push runs the workflow, so the github.io copy and the events app update by themselves.

**The YouTube playlists decide what is shown.** A row whose name matches no arrangement playlist is ignored. An arrangement playlist without a row still gets a card, with only the player. **If you rename a playlist on YouTube, rename its row too**, or the arrangement loses its sign and notes. Use titles, never playlist ids or links: this file is public.

`scripts/check-arrangements.js` checks the table (run it locally with `node scripts/check-arrangements.js`):

| Problem | Level |
|---|---|
| Row without the first `\|`, row without 3 or 4 cells (deleted `\|`, `\|` in a name), empty Arrangement | **error** |
| Sign that is not a file in `site/assets/signs/` (upper/lower case counts) | **error** |
| Notes that do not start with `https://`, or contain a space (deleted `\|` before the Short title) | **error** |
| Same Arrangement in two rows (only the last one is used) | warning |
| Arrangement that matches no arrangement playlist | warning |

`scripts/check-notes.mjs` checks the Notes links (malformed, not reachable, or Google file shared as Commenter or Editor). The Google sharing is read through the notes Apps Script (`NOTES_SHARING_URL`), which runs under the account that owns the notes, so notes files must be openable by that account.

When each check fails or only warns: see "Checking a change with the real playlists before it goes live".

If `arrangements.md` is missing or broken, the page still works, just without signs, notes and your own short titles.

## If the Apps Script code changes

Editing a file in `apps-script/` in the repo does **not** change the running script. Copy the new code into its Apps Script project (`playlists-endpoint.js`: channel account; `notes-sharing-endpoint.js`: notes account), then **Deploy, Manage deployments, New version**. Without a new version the old code keeps running. Then run the workflow.

## When something looks wrong

| Symptom | Likely cause and fix |
|---|---|
| Page is missing a new playlist | The workflow was not run after the change, or the playlist is private. |
| A playlist is in the wrong section | The tag is missing, misspelled or incomplete (`#showcase` is not `#show`), or a higher-priority tag is also in the description. Fix it, then run the workflow. |
| A playlist is missing | It may be private. Set it to unlisted or public, then run the workflow. |
| The run fails at "Fetch playlists" | `PLAYLISTS_URL` is missing or wrong, or Apps Script returned an empty or non-JSON answer. Nothing is published in this case, so the old page stays online. Check the secret and open the `/exec` address in a private window: it should show JSON. |
| The run fails at "Check page renders" | The page shows fewer cards than there are playlists with the real data, or the error "could not be loaded". A change in `site/index.html` does not cope with the real data. Nothing is published. Fix it on a branch and check it there first (see "Checking a change with the real playlists"). |
| The run fails at "deploy" | Pages source is not set to "GitHub Actions". |
| The run fails at "deploy-app", step "Wait until github.io serves the new playlists" | github.io still served the old playlists after 15 minutes. The events app still shows its old library. Start **Deploy page** again. |
| The run fails at "deploy-app", step "Start the events app's deploy" | `APP_DEPLOY_TOKEN` is missing, expired or not approved. The github.io copy is already updated, the events app still shows its old library. Renew the token (see "Renewing the events app token"), then **Re-run failed jobs**. Or run **Deploy to GitHub Pages** in the events app's repo by hand. |
| The run does not start | Only the repo owner can start it. |
| The run fails at "Test the check scripts" | A change in `scripts/` broke a check script. Nothing is published. Run `node --test scripts/*.test.mjs` on your computer to see which test fails. |
| "Check notes links" fails | The run page lists each bad link. In Google Drive: Share, General access, "Anyone with the link", role **Viewer**. "notes Apps Script gave no sharing info": check the `NOTES_SHARING_URL` secret and that `apps-script/notes-sharing-endpoint.js` is deployed. |
| Apps Script shows an authorization error | The channel account must keep its access and may need to approve the script again. Open the script and run it once. |

## Privacy

Anyone who has the page link can see the playlists, and playlist links are inside the published page. Former members keep access. This is accepted. To really cut access to a video, it has to be re-uploaded, because each unlisted video's own link stays valid.

The notes links and hand-sign images are in this public repo, so anyone can find them, even without the page link. Removing a link from `site/arrangements.md` does not hide it: it stays in the git history. To cut access to notes, change or stop the sharing in Google Drive.

Opening a card loads the YouTube player (youtube-nocookie.com), even before play is pressed. The visitor's browser then contacts Google servers, which get the visitor's IP address, and YouTube stores data in the browser (local storage). The nocookie player only sets fewer cookies; it does not keep visitor data away from Google. Closed cards load nothing from YouTube.
