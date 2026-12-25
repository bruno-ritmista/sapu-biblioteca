# Usage: the library's table, settings and how to update the page

Everything the page lists comes from **one table**, `library_entries`, in a Supabase database. You edit it in the browser like a spreadsheet, and a change is live as soon as someone reloads the page. No workflow run, no commit.

Members open the page inside the events app, at **app.sapucaiu.de/bibliothek/**. A copy is also published at bruno-ritmista.github.io/sapu-biblioteca/.

New videos and playlists on the YouTube channel arrive in the table by themselves, as drafts that members can't see. You fill in the details once and publish them.

## Opening the table

supabase.com, **Sign in**, open the library's project, **Table Editor** in the menu on the left, table **library_entries**. Double-click a cell to change it.

To find something, use **Filter** above the table, e.g. `status` equals `draft` for everything that still waits for you.

## The columns

One row is one **entry**: a YouTube playlist, a single video, or an arrangement that has no video yet.

You fill in these:

| Column | What goes in | Empty means |
|---|---|---|
| `status` | `draft`: waits for you, members can't see it. `published`: on the page. `hidden`: you decided not to show it | |
| `type` | The section: `setlist` (Auftritte Setlists), `break` (Breaks), `desenho` (Desenhos), `show` (Shows + Solos), `other` (Andere) | can't be published |
| `school` | The samba school, picked from the table `library_schools` | no school |
| `year` | e.g. `2026` | no year |
| `instruments` | Only for videos made for specific instruments, as a list: `["Tamborim"]` or `["Surdo 1a","Surdo 2a"]`. Allowed: Tamborim, Caixa, Repinique, Surdo 1a, Surdo 2a, Surdo 3a, Agogô, Chocalho, Cuíca, Timbal, Leiten | `[]`: the whole bateria |
| `display_name` | Your own, shorter name. Shown exactly as written | the YouTube title, shortened by the page |
| `display_name_en`, `display_name_pt` | English and Brazilian Portuguese name. The search finds them; the page doesn't show them yet | no translation |
| `sign` | File name of the hand-sign image, exactly as in the storage (`Oxum.png` is not `oxum.png`) | no hand sign |
| `notes_url` | Link to the notes (Google Sheets or PDF), starting with `https://`, shared as **Anyone with the link: Viewer**. Never Editor: anyone could change the notes | no Notes button |
| `audio_url` | Link to one MP3 in Google Drive, shared as **Anyone with the link: Viewer**. It looks like `https://drive.google.com/file/d/.../view`. How to get it: "Add an MP3" below | no audio player |

These come from YouTube. Don't edit them, the next sync overwrites them: `youtube_kind`, `youtube_title`, `youtube_published`, `on_youtube` (false: the last sync did not find it; the page ignores this). `youtube_id` is what connects a row to its video; only touch it to add a video later or to remove one that is gone (both below).

`youtube_kind` tells you what a row is on YouTube. To see only playlists, for example, filter by `youtube_kind` equals `playlist`. After you change a `youtube_id` by hand, it is only right again after the next sync.

| `youtube_kind` | Meaning |
|---|---|
| `video`, `playlist` | The last sync found the `youtube_id` on the channel as this |
| `unknown` | There is a `youtube_id`, but the last sync did not find it: a wrong id, or a video or playlist that was deleted or made private, or a playlist without videos |
| `none` | No `youtube_id` |

The table refuses what the page couldn't show: an entry without any name, a published entry without a type, a published entry with no video, sign, notes or audio, an unknown instrument, a notes link that isn't `https://`, an audio link that isn't a Google Drive file link (a folder's link doesn't work either). It then shows an error and keeps the old value. Fix the cell and save again.

## Everyday tasks

**Publish a new video or playlist.** Upload it on YouTube as public or unlisted. It appears in the table as a draft within an hour. Set `type` and whatever else fits, then set `status` to `published`.

**Get it right away.** Open your bookmarked refresh address (the Apps Script address with `?sync=1` at the end), on the phone or PC. It answers with a line like "64 on YouTube, 3 drafts waiting, 0 published but missing on YouTube". Then reload the table. Keep this address to yourself.

**Not for the page?** Set `status` to `hidden`. Don't delete the row: the next sync would bring it back as a draft.

**Change or translate a name.** Fill in `display_name`, `display_name_en` or `display_name_pt`. Renaming the video on YouTube is safe too: the entry keeps all its details.

**Take something off the page.** Set `status` to `hidden`. Set it back to `published` any time.

**A video is missing on YouTube.** When a sync doesn't find a video or playlist, it only sets `on_youtube` to false. The entry stays on the page until you decide. To see these entries, filter by `on_youtube` equals `false` and `status` equals `published` (rows without a `youtube_id` are already dealt with). Then check on YouTube:

- **It is still there** (public or unlisted): do nothing. The next sync that finds it sets `on_youtube` back to true.
- **It is really gone**: set `status` to `hidden`. Or, to keep the hand sign, notes and audio on the page, set `youtube_id` to NULL: only the video player goes. Should the video come back later, it arrives as a new draft.

Until then, a video that is really gone shows YouTube's "Video unavailable" in the player. So when you delete a video or make it private yourself, hide its entry too.

**An arrangement without a video.** **Insert**, **Insert row**. Fill in `display_name`, `type`, and a `sign`, `notes_url` or `audio_url`, set `status` to `published`, save. Leave all `youtube_...` columns as they are. With only a name it can be saved as a draft, as a reminder, but not published.

**Its video arrives later.** The sync creates a separate draft for the video. Move its id over, in this order, because an id can exist only once:

1. In the new draft, copy the `youtube_id`.
2. Delete that draft row (tick it, **Delete**).
3. Paste the id into `youtube_id` of the existing entry.

The next sync fills in the title and date. If the paste is refused because the id already exists, a sync has recreated the draft in between: delete it again and repeat step 3.

**Replace a one-video playlist by the video itself.** Copy the details over to the video's row, publish it, then set the playlist to `hidden`.

**Add or rename a school.** Open the table **library_schools**. New school: insert a row. Rename: change the name there, and it changes on all its entries.

**Add a hand sign.** Shrink the image to at most 800px on the longest side (about 300 KB) first: members open it on mobile data. Name it with plain letters, digits and `-` only (no umlauts, accents or spaces). Then **Storage** in the menu on the left, bucket **signs**, **Upload file**. Type the file name into `sign`. Keep the original on your PC: the images are not in the backup.

**Add an MP3.** The file stays in Google Drive, the page only links to it. One MP3 per entry, with or without a video.

1. In Google Drive, right-click the MP3, **Share**, **Share**. Under **General access** choose **Anyone with the link**, role **Viewer**.
2. Press **Copy link**, then **Done**.
3. Paste the link into `audio_url` of the entry.
4. Open the entry on the page in a private browser window and press play. If it asks you to sign in, the sharing from step 1 is missing.

To replace the recording, paste the new file's link. To remove it, clear the cell.

## What the page shows for each entry

Each entry is one row in a list (called "card" in the rest of this page and in the code).

- **Title**: `display_name`, or the YouTube title, shortened automatically so more rows fit on a phone. Years get 2 digits (`2026` becomes `26`), and "Break" is dropped right after "School Year - ": `Grande Rio 2026 - Break Mangue` shows as `Grande Rio 26 - Mangue`.
- **Order**: setlists newest first (without a date: last), all other sections A-Z by the full YouTube title.
- **Icons** at the right show what the row holds: **videos**, **audio** (headphones), **hand sign**, **notes**. They are not buttons: tapping anywhere on the row opens it.
- Opening a card shows the YouTube player, the **audio player** (Google Drive's own, cut down to a slim bar with play, waveform and time; tap the waveform to jump), the **Notes** button and the **hand sign**, in this order, whichever the entry has. Nothing loads from YouTube or Google Drive until a card is opened; closing the card, or opening another one, stops the video and the audio. With both in one card, starting one doesn't pause the other. A video whose owner disabled embedding shows "Watch on YouTube" instead.

If a video is deleted or made private on YouTube, its entry stays on the page until you hide it or remove its `youtube_id`: see "A video is missing on YouTube" above.

## Search

The search box starts filtering at the 3rd character (or at two digits, a short year); with fewer, the page shows everything. Upper/lower case does not matter.

With several words, **every** word must match, in any order: `mangueira tamborim` shows only entries that match both. A word matches if it

- appears anywhere in the title (as shown, or the full YouTube title), the English or Portuguese name, the school, the year or an instrument, or
- is the start of the **section's name**, or of a word in it: `des` shows all Desenhos, `sol` all Shows + Solos.

The box suggests the sections, schools and instruments in use. Picking one replaces the whole text, so combinations are typed. How the suggestions look depends on the browser. Clear the box to see everything again.

## Backup

Once a week the sync saves the whole table as a file in the channel account's Google Drive, folder **Library backups** (`library-2026-12-23.json`). To get back a single value, open the file and look it up.

To restore everything, open **SQL Editor** in Supabase, paste the text below, replace `PASTE THE FILE HERE` with the whole content of the file, and press **Run**. This **replaces all entries** by those in the file. If anything goes wrong, nothing is changed.

```sql
begin;
create temp table backup on commit drop as select $backup$
PASTE THE FILE HERE
$backup$::jsonb as rows;
insert into library_schools (name)
  select distinct r->>'school' from backup, jsonb_array_elements(rows) r where r->>'school' is not null
  on conflict do nothing;
delete from library_entries where true;
insert into library_entries select e.* from backup, jsonb_populate_recordset(null::library_entries, rows) e;
commit;
```

## Settings: where each one lives

| Setting | Where | Notes |
|---|---|---|
| Content | Supabase project, table `library_entries` | Structure and access rules: `supabase/library.sql` |
| Hand-sign images | Supabase project, Storage, bucket `signs` | Public: anyone with an image's address can open it. |
| Database address and publishable key | `SUPABASE_URL` and `SUPABASE_KEY` in `site/index.html` | Made to be public: the key only reads published entries. The project's **secret** key must never be put anywhere here. |
| YouTube sync, manual refresh, backup | Apps Script (`apps-script/library-sync.js`), running under the **channel's Google account**, every hour | Only that login can see the channel's unlisted videos. Setup steps are at the top of the file. |
| Address, key and sync token for the script | Script Properties of that Apps Script project | The token is secret. The database only knows its hash. |
| Playlist list for the events app's deploy | Apps Script (`apps-script/playlists-endpoint.js`), address in the GitHub secret `PLAYLISTS_URL` | The page doesn't use it any more, but the events app's deploy leaves the library out if `data/playlists.json` is missing from the github.io copy. |
| Sharing check of the notes and audio files | Apps Script (`apps-script/notes-sharing-endpoint.js`), running under the **Google account that owns the notes** (not the channel account), read-only Drive access | It must be able to open every notes and audio file, also those owned by other accounts. Setup steps are at the top of the file. Its address is in the GitHub secret `NOTES_SHARING_URL`. |
| YouTube settings check (local only) | `scripts/youtube-rules.json`, Apps Script `apps-script/admin-endpoint.js` (same project as the sync), Script Property `ADMIN_TOKEN`, local `.env` | See "Checking YouTube settings". The token and `.env` are never committed. |
| Publishing | Repo Settings, Pages, Source = **GitHub Actions** | The github.io copy. |
| Publishing in the events app | Release **site-bundle**, file `site.tar.gz` (written by the workflow on `main`) | The events app's deploy (Sapucaiu-no-Samba/sapucaiu) unpacks it into `/bibliothek/`. It holds `site/` without `data/`, because the release is public; the playlist data comes from the github.io copy. The workflow's last job, **deploy-app**, starts that deploy. |
| Token that starts the events app's deploy | GitHub secret `APP_DEPLOY_TOKEN` | Expires: see "Renewing the events app token". |
| Who can run the workflow | Only the repo owner (set in `.github/workflows/pages.yml`) | |
| Search engines | `<meta name="robots" content="noindex">` in `site/index.html` | The page is not listed in search results, but anyone with the link can open it. |
| Look, texts, fonts | `site/index.html` and `site/assets/` | Copied from the Sapucaiu events app, with the author's agreement. |

## How to update the page

Only for changes to the page itself (`site/`). Content changes in the table need none of this.

1. Push or merge the change to `main`. The workflow **Deploy page** then starts by itself. To start it by hand: repo on GitHub, tab **Actions**, **Deploy page**, **Run workflow**, branch `main`.
2. Wait until the whole run shows a green tick (four jobs: **check**, **deploy**, **publish** and **deploy-app**). This takes a minute, or up to about 12 when **deploy-app** has to wait until github.io stops serving the old playlist list from its cache. The github.io copy is now up to date.
3. The last job, **deploy-app**, has started **Deploy to GitHub Pages** in the events app's repo (Sapucaiu-no-Samba/sapucaiu, tab **Actions**). When that run shows a green tick too, reload app.sapucaiu.de/bibliothek/.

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

## Checking a change with the real content before it goes live

Testing on your computer uses made-up entries. To test a change with the real ones, without publishing it:

- Open a pull request from your branch. The workflow runs on it by itself (for changes in `site/`, `scripts/` or the workflow), or
- run the workflow by hand, but choose your branch instead of `main`.

A green tick means the page works with the real data. Only `main` is published, so nothing goes online. The run log shows counts and problems only, never titles or links (the repo is public).

Every run does these checks, in this order:

| Check | Pull request or other branch | `main` |
|---|---|---|
| **Fetch playlists**: the Apps Script answer is a non-empty, well-formed list | fails | fails, nothing is published |
| **Fetch published entries**: the database answers with at least one entry | fails | fails, nothing is published |
| **Test the check scripts**: the unit tests in `scripts/*.test.mjs` | fails | fails, nothing is published |
| **Check notes and audio links**: every published notes and audio link is `https://`, opens, and Google files are shared **Anyone with the link: Viewer** | fails | warns only, page is published |
| **Check page renders**: the page, opened in a hidden browser, shows one card per published entry | fails | fails, nothing is published |

A notes or audio link that is shared wrongly is only found by the next run, not when you add it to the table.

## Testing the page in a browser

Browser tests in `tests/e2e/` open the page in a hidden Chromium and click through it with made-up entries. Run them with `npm run test:e2e` before you push a change to `site/`. Setup, commands and troubleshooting: `docs/testing.md`.

## Checking YouTube settings

The sync only brings videos and playlists into the table; how they are set up on YouTube (visibility, embedding, ...) stays as it is there. One command on your computer checks every video and playlist of the channel and can fix most settings for you, instead of clicking through YouTube Studio.

### One-time setup

1. In the **playlists** Apps Script project (channel account), add a file `admin-endpoint.js` with the code from `apps-script/admin-endpoint.js`.
2. Project Settings, **Script properties**, add `ADMIN_TOKEN` with a long random string (e.g. from a password manager). Anyone with this token and the `/exec` address can change the channel's video settings: keep it secret.
3. Deploy, Manage deployments, **edit the existing deployment**, Version: **New version**, Deploy. Do not create a new deployment: the `/exec` address must stay the same.
4. In the repo folder on your computer, create a file `.env` (it is in `.gitignore`, never commit it):

   ```
   YT_BRIDGE_URL=https://script.google.com/macros/s/.../exec
   YT_BRIDGE_TOKEN=the same string as ADMIN_TOKEN
   ```

   `YT_BRIDGE_URL` is the same address as the `PLAYLISTS_URL` secret.

### Running it

Needs Node.js 24, nothing to install. From the repo folder:

- `node scripts/youtube-check.mjs` lists everything that is wrong, by video or playlist title, and changes nothing. Exit code 0: all fine, 1: something is wrong, 2: could not check (setup, token, Apps Script).
- `node scripts/youtube-check.mjs --fix` also lists every change it would make (`old -> new`), asks once `y/N`, writes them, then checks again. Items marked `[report only]` must be fixed by hand in YouTube Studio.

The output shows titles only, no ids or links, so it is safe to paste. Each fix costs YouTube quota (50 of 10,000 units a day per video), enough for about 200 videos a day.

### Skipping a video or playlist

Put `#public` in its description: it is then ignored by every check. Use it for videos and playlists that are not part of the library. The sync doesn't read it: they still arrive in the table as drafts, set them to `hidden`. The hashtag is set as `exclude` in `scripts/youtube-rules.json`.

### The rules

The rules live in `scripts/youtube-rules.json` (public: never put ids or links in it).

| Item | Setting | Must be | `--fix` |
|---|---|---|---|
| Video | Visibility | Unlisted or Private, never Public | sets Unlisted |
| Video | Made for kids | No | yes |
| Video | Allow embedding | On | yes |
| Video | Show view count (stats) | Off | yes |
| Video | Video language, audio language | not set | clears them |
| Video | Recording location | set, any value | report only |
| Video | Recording date | set | report only |
| Video | Description | has at least one hashtag | report only |
| Playlist | Visibility | Unlisted or Private | sets Unlisted |
| Playlist | Description | has a kind tag `#setlist`, `#break`, `#desenho`, `#show` or `#solo`. It only goes into the playlist list for the events app's deploy; the section on the page comes from `type` in the table | report only |

Also checked, report only:

- **Orphan video**: an unlisted video in no public or unlisted playlist. Members only find it if it has its own published entry; if it does, ignore this.
- **Dead video in a playlist**: a public or unlisted playlist holds a private or deleted video. Members see "Video unavailable" in the player.
- **Same title twice**: two public or unlisted playlists with the same title (case ignored). They are hard to tell apart in the table, and on the page unless they have a `display_name`.

Not checked, because YouTube does not allow changing them from a script: comments on/off, age restriction, paid promotion.

To change a rule, edit `scripts/youtube-rules.json`. A value can be: a fixed value (`true`, `"unlisted"`, `--fix` sets it), a list (`["unlisted", "private"]`, one of them, `--fix` sets the first), `null` (must be empty, `--fix` clears it), `"*"` (must not be empty, report only) or `{"regex": "..."}` (must match, report only).

## If the Apps Script code changes

Editing a file in `apps-script/` in the repo does **not** change the running script. Copy the new code into its Apps Script project (`library-sync.js`, `playlists-endpoint.js` and `admin-endpoint.js`: the same project, channel account; `notes-sharing-endpoint.js`: notes account), then **Deploy, Manage deployments, New version**. Without a new version the web address keeps running the old code (only the hourly run uses the new code right away).

## When something looks wrong

| Symptom | Likely cause and fix |
|---|---|
| "Die Liste konnte nicht geladen werden." | No internet, a Supabase outage, or the project is paused. Supabase pauses free projects that nobody uses for a week; the hourly sync normally prevents that. Open the project on supabase.com and press **Restore** or **Resume**. Then check why the sync stopped (next row). |
| New videos don't arrive in the table | Open the refresh address. If it shows an error: open the script in Apps Script with the channel account, **Executions** shows why it failed. "Authorization" errors: run `librarySync` once by hand and approve the access. "invalid token": `SYNC_TOKEN` in the Script Properties doesn't match the database. Google also emails the channel account when an hourly run fails. |
| A new video still doesn't arrive | It is private on YouTube (also: scheduled), or the playlist is empty. |
| An entry is not on the page | `status` is not `published`. |
| A player shows "Video unavailable" | The video is deleted or private on YouTube. See "A video is missing on YouTube". |
| The audio player asks to sign in or shows an error | The MP3 isn't shared with **Anyone with the link**, or was deleted in Google Drive. See "Add an MP3". |
| The audio player looks cut off or shifted | Google changed its player's layout. In `site/index.html`, adjust the two numbers described in the comment above `iframe.audio`. |
| The hand sign is missing on the page | The name in `sign` is not exactly the file name in the bucket `signs` (upper/lower case counts). |
| The table refuses a change | Read the error: it names the rule, see "The columns". |
| The run fails at "Fetch playlists" | `PLAYLISTS_URL` is missing or wrong, or Apps Script returned an empty or non-JSON answer. Nothing is published in this case, so the old page stays online. |
| The run fails at "Fetch published entries" | The project is paused or down, or the address or key in `site/index.html` is wrong. |
| The run fails at "Check page renders" | A change in `site/index.html` does not cope with the real data. Nothing is published. Fix it on a branch and check it there first. |
| The run fails at "deploy" | Pages source is not set to "GitHub Actions". |
| The run fails at "deploy-app", step "Wait until github.io serves the new playlists" | github.io still served the old playlists after 15 minutes. The events app still shows its old library. Start **Deploy page** again. |
| The run fails at "deploy-app", step "Start the events app's deploy" | `APP_DEPLOY_TOKEN` is missing, expired or not approved. The github.io copy is already updated, the events app still shows its old library. Renew the token (see "Renewing the events app token"), then **Re-run failed jobs**. Or run **Deploy to GitHub Pages** in the events app's repo by hand. |
| The run does not start | Only the repo owner can start it. |
| The run fails at "Test the check scripts" | A change in `scripts/` or `apps-script/library-sync.js` broke a test. Run `node --test scripts/*.test.mjs` on your computer to see which one fails. |
| "Check notes and audio links" fails | The run page lists the id of each entry with a bad link, and whether it is the notes or the audio. In the Table Editor: **Filter**, `id` equals that id. Then in Google Drive: Share, General access, "Anyone with the link", role **Viewer**. "notes Apps Script gave no sharing info": check the `NOTES_SHARING_URL` secret and that `apps-script/notes-sharing-endpoint.js` is deployed. |

## Privacy

Anyone can read the published entries, with their YouTube, notes and audio links: the page and this repo contain the database's address and public key. Drafts and hidden entries can't be read, and nothing can be changed that way. Former members keep access. This is accepted. To really cut access to a video, it has to be re-uploaded, because each unlisted video's own link stays valid.

To cut access to notes or an MP3, change or stop the sharing in Google Drive. Notes links and hand signs from before the database are still in this repo's public git history.

Opening a card loads the YouTube player (youtube-nocookie.com), even before play is pressed. The visitor's browser then contacts Google servers, which get the visitor's IP address, and YouTube stores data in the browser (local storage). The nocookie player only sets fewer cookies; it does not keep visitor data away from Google. Opening a card with audio loads Google Drive's player in the same way: Google gets the visitor's IP address and can set cookies. Closed cards load nothing from YouTube or Google Drive. The list itself and the hand signs come from Supabase, which gets the visitor's IP address too.
