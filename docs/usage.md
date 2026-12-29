# Usage: the library's table, settings and how to update the page

The entries on the page come from the table `library_entries` in a Supabase database, the news above the search box from a second, small table, `library_news`. You edit both in the browser like a spreadsheet, and a change is live as soon as someone reloads the page. No workflow run, no commit.

Members open the page inside the events app, at **app.sapucaiu.de/bibliothek/**. A copy is also published at bruno-ritmista.github.io/sapu-biblioteca/.

New videos and playlists on the YouTube channel arrive in the table by themselves, as drafts that members can't see. What the title says (section, school, year, instruments) is already filled in. You check it, add the rest and publish them.

## Opening the table

supabase.com, **Sign in**, open the library's project, **Table Editor** in the menu on the left, table **library_entries**. Double-click a cell to change it.

To find something, use **Filter** above the table, e.g. `status` equals `draft` for everything that still waits for you.

## The columns

One row is one **entry**: a YouTube playlist, a single video, or an arrangement that has no video yet.

You fill in these. For a new video or playlist, `type`, `school`, `year` and `instruments` are already filled in if its YouTube title says them: see "What is read from the title" below.

| Column | What goes in | Empty means |
|---|---|---|
| `status` | `draft`: waits for you, members can't see it. `published`: on the page. `hidden`: you decided not to show it | |
| `type` | The section: `setlist` (Auftritte Setlists), `break` (Breaks), `desenho` (Desenhos), `samba_enredo` (Samba Lieder), `show` (Shows + Solos), `other` (Andere) | can't be published |
| `school` | The samba school, picked from the table `library_schools` | no school |
| `year` | e.g. `2026` | no year |
| `instruments` | Only for videos made for specific instruments, as a list: `["Tamborim"]` or `["Surdo 1a","Surdo 2a"]`. Allowed: Tamborim, Caixa, Repinique, Surdo 1a, Surdo 2a, Surdo 3a, Agogô, Chocalho, Cuíca, Timbal, Leiten | `[]`: the whole bateria |
| `display_name` | Your own, shorter name. Shown exactly as written | the YouTube title, shortened by the page |
| `display_name_en`, `display_name_pt` | English and Brazilian Portuguese name. The search finds them; the page doesn't show them yet | no translation |
| `sign` | File name of the hand-sign image, exactly as in the storage (`Oxum.png` is not `oxum.png`). **Not on a samba enredo's own entry** (`samba_enredo`): hand signs belong to its breaks | no hand sign |
| `notes_url` | Link to the notes (Google Sheets or PDF), starting with `https://`, shared as **Anyone with the link: Viewer**. Never Editor: anyone could change the notes | no Notes button |
| `audio_url` | Link to one MP3 in Google Drive, shared as **Anyone with the link: Viewer**. It looks like `https://drive.google.com/file/d/.../view`. How to get it: "Add an MP3" below | no audio player |
| `lyrics_url` | Link to the lyrics of a samba enredo (a PDF in Google Drive), starting with `https://`, shared as **Anyone with the link: Viewer**. **Only on the samba enredo's own entry (`type` is `samba_enredo`), not on its breaks.** How to get it: "Add lyrics" below | no Liedtext button |

The other columns come from YouTube. Don't edit them, the next sync overwrites them: `youtube_kind`, `youtube_title`, `youtube_published`, `on_youtube` (false: the last sync did not find it; the page ignores this). `youtube_id` is what connects a row to its video; only touch it to add a video later or to remove one that is gone (both below).

`youtube_kind` tells you what a row is on YouTube. To see only playlists, for example, filter by `youtube_kind` equals `playlist`. After you change a `youtube_id` by hand, it is only right again after the next sync.

| `youtube_kind` | Meaning |
|---|---|
| `video`, `playlist` | The last sync found the `youtube_id` on the channel as this |
| `unknown` | There is a `youtube_id`, but the last sync did not find it: a wrong id, or a video or playlist that was deleted or made private, or a playlist without videos |
| `none` | No `youtube_id` |

The table refuses what the page couldn't show: an entry without any name, a published entry without a type, a published entry with no video, sign, notes, audio or lyrics, an unknown instrument, a notes or lyrics link that isn't `https://`, an audio link that isn't a Google Drive file link (a folder's link doesn't work either). It then shows an error and keeps the old value. Fix the cell and save again.

### What is read from the title

This happens once, when the sync adds the entry. Afterwards the four columns are yours: the sync never changes them again, also not if you clear a cell or rename the video on YouTube. To have a title read again there is no button: change the cells by hand.

Upper/lower case, accents and hyphens don't matter, but only whole words count. Everything after `@` is ignored: that is the event, not the samba. A cell stays empty if the title says nothing about it.

| Column | What is recognised |
|---|---|
| `type` | The first of these that fits: "Setlist" gives `setlist`, "Desenho" gives `desenho`, "Break" or "Intro" gives `break`, "Show" or "Solo" gives `show`. Also in the plural. `samba_enredo` and `other` are never filled in: set them by hand |
| `school` | A name from the table `library_schools`. "Sapu" counts as Sapucaiu no Samba. Two different schools: stays empty |
| `year` | A year with 4 digits, from 1950 to 2099. Two different years: stays empty |
| `instruments` | The instruments from the list above, also in the plural. "Surdo" gives the ones named (`1a`, `2a`, `3a`), or all three if none is named. **Not after `+` or "with"**: there the instrument only joins the bateria. If a video is for several instruments, write a comma between them, not `+` |

Examples:

| Title | `type` | `school` | `year` | `instruments` |
|---|---|---|---|---|
| Grande Rio 2017 - Desenhos Cuíca, Chocalho | `desenho` | Grande Rio | 2017 | Chocalho, Cuíca |
| Mangueira 2019 - Break Vento + Agogô | `break` | Mangueira | 2019 | |
| Break Nebel @ Testfest Dresden 2019 | `break` | | | |
| Salgueiro 2016 - Regenbogen | | Salgueiro | 2016 | |

## Everyday tasks

**Publish a new video or playlist.** Upload it on YouTube as public or unlisted. It appears in the table as a draft within an hour. Check what was filled in from the title, add `type` if it is empty and whatever else fits, then set `status` to `published`.

**Add a samba enredo.** On YouTube, make one playlist with all breaks and desenhos of the samba. It arrives as a draft like any other, with school and year if the title says them. Set `type` to `samba_enredo` (it is never filled in for you), add `notes_url`, `audio_url` and `lyrics_url` if you have them, then publish. Leave `sign` empty: hand signs belong to the breaks. Nothing stops you from adding one, and the page would show it. The breaks and desenhos keep their own entries. If the playlist already has an entry in another section, only change its `type`, and clear `sign` if there is one.

**Get it right away.** Start the sync by hand:

- **PC or phone, in the browser**: repo on GitHub, tab **Actions**, **Sync YouTube**, **Run workflow**, branch `main`.
- **GitHub app on the phone**: open the repo, **Actions**, **Sync YouTube**, **Run workflow**.
- **Terminal**, in the repo folder: `gh workflow run sync.yml`.

It takes about a minute. The run's page then shows a line like "64 on YouTube, 3 drafts waiting, 0 published but missing on YouTube". Reload the table.

**Not for the page?** Set `status` to `hidden`. Don't delete the row: the next sync would bring it back as a draft.

**Change or translate a name.** Fill in `display_name`, `display_name_en` or `display_name_pt`. Renaming the video on YouTube is safe too: the entry keeps all its details.

**Take something off the page.** Set `status` to `hidden`. Set it back to `published` any time.

**A video is missing on YouTube.** When a sync doesn't find a video or playlist, it only sets `on_youtube` to false. The entry stays on the page until you decide. To see these entries, filter by `on_youtube` equals `false` and `status` equals `published` (rows without a `youtube_id` are already dealt with). Then check on YouTube:

- **It is still there** (public or unlisted): do nothing. The next sync that finds it sets `on_youtube` back to true.
- **It is really gone**: set `status` to `hidden`. Or, to keep the hand sign, notes, audio and lyrics on the page, set `youtube_id` to NULL: only the video player goes. Should the video come back later, it arrives as a new draft.

Until then, a video that is really gone shows YouTube's "Video unavailable" in the player. So when you delete a video or make it private yourself, hide its entry too.

**An arrangement without a video.** **Insert**, **Insert row**. Fill in `display_name`, `type`, and a `sign`, `notes_url`, `audio_url` or `lyrics_url`, set `status` to `published`, save. Leave all `youtube_...` columns as they are. With only a name it can be saved as a draft, as a reminder, but not published.

**Its video arrives later.** The sync creates a separate draft for the video. Move its id over, in this order, because an id can exist only once:

1. In the new draft, copy the `youtube_id`.
2. Delete that draft row (tick it, **Delete**).
3. Paste the id into `youtube_id` of the existing entry.

The next sync fills in the title and date. If the paste is refused because the id already exists, a sync has recreated the draft in between: delete it again and repeat step 3.

**Replace a one-video playlist by the video itself.** Copy the details over to the video's row, publish it, then set the playlist to `hidden`.

**Add or rename a school.** Open the table **library_schools**. New school: insert a row, best **before** its first video arrives, because only entries added afterwards get it from their title. Rename: change the name there, and it changes on all its entries. Write the name as in your YouTube titles, otherwise it isn't recognised there.

**Add a hand sign.** Shrink the image to at most 800px on the longest side (about 300 KB) first: members open it on mobile data. Name it with plain letters, digits and `-` only (no umlauts, accents or spaces). Then **Storage** in the menu on the left, bucket **signs**, **Upload file**. Type the file name into `sign`. Upload it directly into the bucket, not into a folder: a folder stops the backup. Within a day the image is copied to this repo and is public there, with its name, even if you delete it later: see "Backup".

**Add an MP3.** The file stays in Google Drive, the page only links to it. One MP3 per entry, with or without a video.

1. In Google Drive, right-click the MP3, **Share**, **Share**. Under **General access** choose **Anyone with the link**, role **Viewer**.
2. Press **Copy link**, then **Done**.
3. Paste the link into `audio_url` of the entry.
4. Open the entry on the page in a private browser window and press play. If it asks you to sign in, the sharing from step 1 is missing.

To replace the recording, paste the new file's link. To remove it, clear the cell.

**Add lyrics.** The PDF stays in Google Drive, the page only links to it. One PDF per samba enredo, on the samba enredo's own entry, the one with `type` = `samba_enredo`. Its breaks have entries of their own and get no lyrics: nothing stops you from adding them there, so check the entry's name first.

1. In Google Drive, right-click the PDF, **Share**, **Share**. Under **General access** choose **Anyone with the link**, role **Viewer**.
2. Press **Copy link**, then **Done**.
3. Paste the link into `lyrics_url` of the entry.
4. Open the entry on the page in a private browser window and press **Liedtext**. If it asks you to sign in, the sharing from step 1 is missing.

To replace the lyrics, paste the new file's link. To remove them, clear the cell.

## News

The section "Neuigkeiten" above the search box shows the table **library_news**: one row per item, the newest on top. There is no limit: the list is as long as you leave it. On a phone, every item pushes the search box further down.

**Add an item.** Open the table **library_news**, **Insert**, **Insert row**. Fill in only `text`, leave `id` as it is, save. Write in German, one or two short sentences. It is plain text: links and formatting don't work. For a change to the page, the pull request contains a text to copy. Add it only when the change is live.

**Change an item.** Double-click its `text`.

**Remove an item.** Delete the row (tick it, **Delete**). There is no undo. Without any rows, the page doesn't show the section.

**Change the order.** Swap the texts of the rows. Don't change an `id`: the page uses it to tell what is new.

The section starts open. If a member closes it, it stays closed on that device until you add a new row. Changing or deleting a row doesn't open it again.

## What the page shows for each entry

Each entry is one row in a list (called "card" in the rest of this page and in the code).

- **Title**: `display_name`, or the YouTube title, shortened automatically so more rows fit on a phone. Years get 2 digits (`2026` becomes `26`), and "Break" is dropped right after "School Year - ": `Grande Rio 2026 - Break Mangue` shows as `Grande Rio 26 - Mangue`.
- **Order**: setlists newest first (without a date: last), all other sections A-Z by the full YouTube title. The number after a section's title, e.g. "Breaks (4)", is how many entries it lists; during a search, only those found.
- **Icons** at the right show what the row holds: **videos**, **audio** (headphones), **hand sign**, **notes** (music note), **lyrics** (microphone). They are not buttons: tapping anywhere on the row opens it.
- Opening a card shows the YouTube player, the **audio player** (Google Drive's own, cut down to a slim bar with play, waveform and time; tap the waveform to jump), the **Notes** button, the **Liedtext** button (lyrics) and the **hand sign**, in this order, whichever the entry has. Both buttons open a new tab, and the card stays open. Nothing loads from YouTube or Google Drive until a card is opened; closing the card, or opening another one, stops the video and the audio. With both in one card, starting one doesn't pause the other. A video whose owner disabled embedding shows "Watch on YouTube" instead.

If a video is deleted or made private on YouTube, its entry stays on the page until you hide it or remove its `youtube_id`: see "A video is missing on YouTube" above.

## Search

The search box starts filtering at the 3rd character (or at two digits, a short year); with fewer, the page shows everything. Upper/lower case does not matter.

With several words, **every** word must match, in any order: `mangueira tamborim` shows only entries that match both. A word matches if it

- appears anywhere in the title (as shown, or the full YouTube title), the English or Portuguese name, the school, the year or an instrument, or
- is the start of the **section's name**, or of a word in it: `des` shows all Desenhos, `sol` all Shows + Solos, `lieder` all Samba Lieder. `samba` also finds every entry with "samba" in its title or school, e.g. all of Sapucaiu no Samba.

The box suggests the sections, schools and instruments in use. Picking one replaces the whole text, so combinations are typed. How the suggestions look depends on the browser. Clear the box to see everything again.

## Backup

Once a day the workflow **Back up library** saves the table and the hand-sign images in this repo, in the folder `backups/`. Both go into one commit, and only if something changed since the last one. To make a backup right away: repo on GitHub, tab **Actions**, **Back up library**, **Run workflow**, branch `main`.

If one of the two can't be saved, the other one still is. The run then fails, and its last backup stays as it was. You get a mail from Healthchecks.io only when no run has succeeded for 2 days, never because there was nothing new to save: see "When something looks wrong".

### The table

The file `backups/library.json.gpg` holds all entries (also drafts and hidden ones), the news and the list of schools. This repo is public, so the file is encrypted: anyone can download it, but only your private key opens it. Earlier versions are in the file's **History** on GitHub.

`backups/library.fingerprint` only tells the workflow whether something changed. Nothing can be read from it.

Backups from before this one are readable files in the channel account's Google Drive, folder **Library backups** (e.g. `library-2026-12-23.json`). They hold only the entries, without the news and the schools, and no new ones are added.

#### Open a backup

In **Git Bash**, which brings `gpg`, in the folder of this repo:

1. Get the newest version: `git pull`. For an earlier one, open `backups/library.json.gpg` on GitHub, **History**, pick the version, download the file, and use its path in step 3.
2. Get the private key from your password manager into a file **outside this repo**. First run `notepad ~/library-key.asc`, only then copy the key (copying a command replaces it in the clipboard), paste it into Notepad, save and close. Then `gpg --import ~/library-key.asc`. This may already ask for the key's passphrase.

   If it says `no valid OpenPGP data found`, the password manager has put the key on one line. This puts the line breaks back. Then import again:

   ```sh
   sed -i 's/ /\n/g; s/\nPGP\nPRIVATE\nKEY\nBLOCK/ PGP PRIVATE KEY BLOCK/g' ~/library-key.asc && echo >> ~/library-key.asc
   ```

3. `gpg -o ~/library.json -d backups/library.json.gpg`. It asks for the key's passphrase, also in your password manager.
4. Open `library.json` in a text editor. To get back a single value, look it up there and type it into the table. To get back everything: next section.
5. Afterwards delete both files and the key on this computer: `rm ~/library.json ~/library-key.asc` and `gpg --delete-secret-and-public-key "library backup"`. gpg asks several times before it deletes a key: confirm each time.

Always with `-o` and a path outside the repo, as in step 3: the readable file must never be committed.

#### Restore everything

This **replaces all entries and all news** by those in the file. What was added or changed since that backup is gone. Schools are only added, never removed. If an error stops the restore, nothing is changed.

Open **SQL Editor** in Supabase, paste the text below, replace `PASTE THE FILE HERE` with the whole content of `library.json`, and press **Run**. A file from Google Drive works too: it has no news, so the news stay as they are.

If Supabase asks first, because the text deletes rows or makes a table without Row Level Security: both are meant to be. Press **Run without RLS**, or **Run query** if that is what it shows. Not **Run and enable RLS**: this adds a line after the end of the restore, which fails with `relation "backup" does not exist`. If you see this error, the restore itself is done all the same: check the table, don't run it again.

```sql
begin;
create temp table backup on commit drop as
  select case jsonb_typeof(f) when 'array' then jsonb_build_object('entries', f) else f end as f  -- a plain list: a file from Google Drive
  from (select $backup$
PASTE THE FILE HERE
$backup$::jsonb as f) pasted;
do $$ begin
  if coalesce((select jsonb_array_length(f->'entries') from backup), 0) = 0 then raise exception 'no entries in the file'; end if;
end $$;
insert into library_schools (name)
  select r->>'name' from backup, jsonb_array_elements(f->'schools') r
  union select r->>'school' from backup, jsonb_array_elements(f->'entries') r where r->>'school' is not null
  on conflict do nothing;
delete from library_entries where true;
insert into library_entries select e.* from backup, jsonb_populate_recordset(null::library_entries, f->'entries') e;
delete from library_news where (select f ? 'news' from backup);
insert into library_news select n.* from backup, jsonb_populate_recordset(null::library_news, f->'news') n;
-- the next news item must get a higher id than any before, or members would not see it
select setval(s, greatest(nextval(s), (select max(id) from library_news))) from pg_get_serial_sequence('library_news', 'id') s;
commit;
```

In a new Supabase project, run `supabase/library.sql` first.

#### The keys

The backup has a pair of keys. The **public key**, `backups/library-public-key.asc`, can only encrypt: the workflow uses it, and anyone may see it. The **private key** opens the backups. It and its passphrase are only in your password manager, never at GitHub and never in a chat or a mail.

- **Private key or passphrase lost**: nobody can open the backups any more, also not the old ones. Make new keys at once.
- **Both in the wrong hands**: whoever has them can read every backup made with this key, also the old ones, because this repo's history is public. New keys protect only the backups from then on.

To make new keys, in **Git Bash** in the folder of this repo:

1. `gpg -k "library backup"` must find nothing (`error reading key: No public key`). If it shows an old key, the next steps would mix up the two, and the backup would still be made for the old one. So delete it first:
   - Check that its private key and passphrase are in your password manager: the backups made with it need them.
   - `gpg --delete-secret-and-public-key FINGERPRINT`, with the 40 characters it shows below `pub`. gpg asks several times. Repeat until `gpg -k "library backup"` finds nothing.
2. `gpg --quick-generate-key "library backup" default default never`. It asks for a new passphrase: a long one of letters (no umlauts), digits and hyphens. Save it in your password manager, but type it here instead of pasting it.
3. Test the passphrase while the key is still here. The first line makes gpg forget it, so that it asks again:

   ```sh
   gpgconf --kill gpg-agent
   echo "It works" | gpg --trust-model always -r "library backup" -e | gpg -d
   ```

   If it doesn't print `It works`, delete this key as in step 1 and start again.
4. Export both keys, the private one outside this repo:

   ```sh
   gpg --armor --export "library backup" > backups/library-public-key.asc
   gpg --armor --export-secret-keys "library backup" > ~/library-key.asc
   notepad ~/library-key.asc
   ```

   Save the whole text from Notepad in your password manager, in a field with several lines such as Notes, not in a password field: that puts everything on one line. Keep the old private key and passphrase there too: the backups made with them need them.
5. Delete the private key on this computer: `rm ~/library-key.asc`, `gpg --delete-secret-and-public-key "library backup"` and `gpgconf --kill gpg-agent`
6. Test the copy in your password manager, before any backup depends on it. Import it as in step 2 of "Open a backup", then:

   ```sh
   echo "It works" | gpg --trust-model always --recipient-file backups/library-public-key.asc -e | gpg -d
   ```

   If it prints `It works`, repeat step 5. If not, don't commit the public key: start again.
7. Commit and push `backups/library-public-key.asc`, only this file. It must begin with `-----BEGIN PGP PUBLIC KEY BLOCK-----`.
8. **Run workflow**: a new public key always leads to a new backup.

### The hand-sign images

The same workflow copies all images from the bucket **signs** to the folder `backups/signs/` in this repo. So a new image has a copy within a day.

| In the bucket, an image is | In `backups/signs/` |
|---|---|
| replaced | It is replaced too. The earlier version stays in the file's **History** on GitHub |
| deleted | The copy stays |
| renamed | It is kept once, under the new name. If only upper/lower case changed, the old name goes even if the image is a different one: its earlier version stays in the folder's **History** |

If anything goes wrong (an image can't be downloaded, the list is empty, there is a folder in the bucket, two names differ only in upper/lower case), the run fails and changes no image.

**Restore one image.** Open it in `backups/signs/` on GitHub and download it. For an earlier version, open the file's **History** first and pick the version. Then, in the bucket **signs**: if there still is an image with this name, choose **Replace file** in that image's menu. Otherwise upload it under the same name. **Upload file** doesn't overwrite: it would save a second image, `Oxum (1).png`.

**Restore all images.**

1. Repo on GitHub, **Code**, **Download ZIP**. Unpack it and check that the images are in `backups/signs/`.
2. Download the images that are still in the bucket **signs** to your PC, into another folder: the newest ones may not be in the backup yet. Only then delete them in the bucket. If the bucket is gone, create it with this name as a **public** bucket.
3. Upload the content of `backups/signs/` to the bucket.
4. Only in a new Supabase project where you haven't run the whole `supabase/library.sql`: run its policy "hand signs can be listed by anyone" in the **SQL Editor**. Without it, the next backup fails. If it answers "already exists", the policy is there and all is fine.

## Settings: where each one lives

| Setting | Where | Notes |
|---|---|---|
| Content | Supabase project, table `library_entries` | Structure and access rules: `supabase/library.sql` |
| What is read from a new video's title | Supabase project, function `library_from_title` | Rules: `supabase/library.sql`. After changing them, run `supabase/library-from-title.check.sql` in the **SQL Editor**: no rows means all fine. |
| News | Supabase project, table `library_news` | |
| Hand-sign images | Supabase project, Storage, bucket `signs` | Public: anyone can list and open the images. Nobody can upload, change or delete them with the public key. Access rule: `supabase/library.sql`. |
| Backup of the table and the hand-sign images | `.github/workflows/backup-signs.yml` (**Back up library**), every day, into `backups/` | Address and public key of the database: from `site/index.html`. The images need nothing else. |
| Token to read the whole table for the backup | GitHub secret `LIBRARY_BACKUP_TOKEN`. The database only knows its hash, in the table `library_backup_secret` | It can only read, but also drafts and hidden entries. To replace it: see "Replacing the backup token". |
| Keys of the table's backup | Public: `backups/library-public-key.asc`. Private, with its passphrase: only in your password manager | See "The keys". |
| Mail when that backup stops | Healthchecks.io, one check: period 1 day, grace time 1 day. Its address is in the GitHub secret `BACKUP_SIGN_HEALTHCHECK_URL` | Keep the address secret: whoever knows it can fake a successful backup. Log in at least once a year: unused accounts are deleted, after a warning by mail. |
| Database address and publishable key | `SUPABASE_URL` and `SUPABASE_KEY` in `site/index.html` | Made to be public: the key only reads published entries and the news. The project's **secret** key must never be put anywhere here. |
| YouTube sync | `.github/workflows/sync.yml`, every hour and by hand | Runs `scripts/library-sync.mjs`. Setup: "Setting up the YouTube sync" below. |
| Login and token for the sync | GitHub **environment** `library-sync` (repo Settings, Environments), only for the branch `main`. Secrets: `YT_CLIENT_ID`, `YT_CLIENT_SECRET`, `YT_REFRESH_TOKEN` (the login), `SYNC_TOKEN`, `LIBRARY_SYNC_HEALTHCHECK_URL` | The login belongs to the **channel's Google account**, because only that one sees the unlisted videos. It can only read. `SYNC_TOKEN` lets the sync write to the table; the database only knows its hash. |
| Google Cloud project for the logins and the Drive key | console.cloud.google.com, channel account | The sync and the YouTube settings scripts both use it. They share its 10,000 YouTube units per day. The key of the sharing check (below) is there too. |
| Mail when the sync stops | Healthchecks.io, one check: period 1 hour, grace time 1 day. Its address is in the secret `LIBRARY_SYNC_HEALTHCHECK_URL` | Keep the address secret: whoever knows it can fake a successful sync. |
| Sharing check of the notes, audio and lyrics files | GitHub secret `DRIVE_API_KEY`: an API key from the Google Cloud project above, only for the **Google Drive API** | It belongs to no login: it only sees files shared with **Anyone with the link**. Someone who has the key can use up its quota, but can't read anything that they couldn't open with the link. New key: in the project, **APIs & Services**, **Library**, enable **Google Drive API**. Then **Credentials**, **Create credentials**, **API key**, and under **API restrictions** choose only **Google Drive API**. In the repo folder, run `gh secret set DRIVE_API_KEY` and paste it. Then delete the old key. |
| YouTube settings scripts (local only) | `scripts/youtube-rules.json`, local `.env` | See [youtube-settings.md](youtube-settings.md). `.env` holds their own login, which can change videos. It is never committed. |
| Publishing | Repo Settings, Pages, Source = **GitHub Actions** | The github.io copy. |
| Publishing in the events app | Release **site-bundle**, file `site.tar.gz` (written by the workflow on `main`) | The events app's deploy (Sapucaiu-no-Samba/sapucaiu) unpacks it into `/bibliothek/`. It holds everything in `site/`. The workflow's last job, **deploy-app**, starts that deploy. |
| Token that starts the events app's deploy | GitHub secret `APP_DEPLOY_TOKEN` | Expires: see "Renewing the events app token". |
| Who can run the workflow | Only the repo owner (set in `.github/workflows/pages.yml`) | |
| Search engines | `<meta name="robots" content="noindex">` in `site/index.html` | The page is not listed in search results, but anyone with the link can open it. |
| Look, texts, fonts | `site/index.html` and `site/assets/` | Copied from the Sapucaiu events app, with the author's agreement. |

## How to update the page

Only for changes to the page itself (`site/`). Content changes in the table need none of this.

1. Push or merge the change to `main`. The workflow **Deploy page** then starts by itself. To start it by hand: repo on GitHub, tab **Actions**, **Deploy page**, **Run workflow**, branch `main`.
2. Wait until the whole run shows a green tick (four jobs: **check**, **deploy**, **publish** and **deploy-app**). This takes a minute. The github.io copy is now up to date.
3. The last job, **deploy-app**, has started **Deploy to GitHub Pages** in the events app's repo (Sapucaiu-no-Samba/sapucaiu, tab **Actions**). When that run shows a green tick too, reload app.sapucaiu.de/bibliothek/.

## Setting up the YouTube sync

The sync needs a login to YouTube, a token for the database and an address at Healthchecks.io. All of them are secrets in the GitHub environment `library-sync`. Do the steps in this order. To renew only one of them, see the end of this section. Run all commands in the repo folder: `gh secret set` finds the right repo by it.

1. **GitHub environment.** Repo Settings, **Environments**, **New environment**, name `library-sync`. Under **Deployment branches and tags** choose **Selected branches and tags** and add only `main`. If `library-sync` already exists (GitHub creates it by itself, without this rule, when the workflow runs first), open it and set the rule too.
2. **Google Cloud project.** Open console.cloud.google.com with the channel account and create a project.
   - **APIs & Services**, **Library**: enable **YouTube Data API v3**.
   - **Google Auth Platform** (the consent screen): audience **External**. Under **Branding**, first add `github.com` as an authorized domain, then this repo's address as the home page and the section "Privacy" of this file as the privacy policy: without them, Google doesn't let you publish. No logo, it would trigger a review. Then under **Audience** press **Publish app**, so that it says **In production**. Do this **before** the login: in "Testing", a login expires after 7 days. Google doesn't have to verify the app.
   - **Clients**, **Create client**, type **Desktop app**. Copy the client ID and the client secret now: Google may not show the secret again.
3. **Client in `.env`.** In the repo folder on your computer, add to the file `.env` (git ignores it, never commit it):

   ```
   YT_CLIENT_ID=...
   YT_CLIENT_SECRET=...
   ```

   If your editor asks for an encoding, choose **UTF-8**, not "UTF-8 with BOM": otherwise the scripts don't find the first line.
4. **Login.** In the repo folder, run the command below. It needs Node.js 24 and the GitHub command line tool `gh`, logged in.

   ```
   node scripts/youtube-login.mjs read
   ```

   The browser opens. Choose the channel account. Google warns that it hasn't verified the app: **Advanced**, then continue. The terminal then shows the channel's name. Only answer `y` if it is the library's channel: with another one, the sync would mark all entries as missing on YouTube. The script then stores the client and the login in the environment. It never shows the login.
5. **Sync token.** Make a long random string, e.g. with a password manager. Run `gh secret set SYNC_TOKEN --env library-sync` and paste it when asked. In Supabase, open the **SQL Editor** and run this with the same string:

   ```sql
   insert into library_sync_secret values (encode(sha256(convert_to('THE TOKEN', 'UTF8')), 'hex'));
   ```
6. **Healthchecks.io.** Create a check with period 1 hour and grace time 1 day. GitHub starts hourly runs late or skips some, so a shorter time gives false alarms. Run `gh secret set LIBRARY_SYNC_HEALTHCHECK_URL --env library-sync` and paste the check's ping address.
7. Start the sync by hand (see "Get it right away") and check that the run is green.

**Renew the login** (the sync fails with `invalid_grant`): step 4 again. It needs the client in `.env`. On another computer, or if `.env` is gone, first do step 3, with the client ID and secret from **Clients** in step 2 (create a new client if you no longer have the secret). A login ends if nobody uses it for 6 months, or if its access is removed in the Google account. Removing it also ends the login of the [YouTube settings scripts](youtube-settings.md).

**Renew the sync token** (it got lost, or someone else may know it): step 5 again with a new string, then start the sync by hand. If the run is green, remove the old token:

```sql
delete from library_sync_secret where token_hash <> encode(sha256(convert_to('THE NEW TOKEN', 'UTF8')), 'hex');
```

Careful: with a typo, or with `THE NEW TOKEN` left in, this deletes **all** tokens, and the sync then fails with `invalid token`. Step 5 repairs it.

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

## Replacing the backup token

If `LIBRARY_BACKUP_TOKEN` may have leaked, replace it. In **Git Bash**, in the folder of this repo:

1. This makes a new token, saves it at GitHub without showing it, and prints only its hash. No hash: it was not saved, and the old token still works.

   ```sh
   token=$(openssl rand -hex 32) && printf %s "$token" | gh secret set LIBRARY_BACKUP_TOKEN && printf %s "$token" | sha256sum | cut -c1-64; unset token
   ```

2. In Supabase, **SQL Editor**, with the hash from step 1. The old token stops working at once:

   ```sql
   begin;
   delete from library_backup_secret where true;
   insert into library_backup_secret values ('PASTE THE HASH HERE');
   commit;
   ```

3. **Actions**, **Back up library**, **Run workflow**. A new token always leads to a new backup.

## Checking a change with the real content before it goes live

Testing on your computer uses made-up entries. To test a change with the real ones, without publishing it:

- Open a pull request from your branch. The workflow runs on it by itself (for changes in `site/`, `scripts/` or the workflow), or
- run the workflow by hand, but choose your branch instead of `main`.

A green tick means the page works with the real data. Only `main` is published, so nothing goes online. The run log shows counts and problems only, never titles or links (the repo is public).

Every run does these checks, in this order:

| Check | Pull request or other branch | `main` |
|---|---|---|
| **Fetch published entries**: the database answers with at least one entry | fails | fails, nothing is published |
| **Test the check scripts**: the unit tests of the links checker, the sync and its login | fails | fails, nothing is published |
| **Check notes, audio and lyrics links**: every published notes, audio and lyrics link is `https://`, opens, and Google files are shared **Anyone with the link: Viewer** | fails | warns only, page is published |
| **Check page renders**: the page, opened in a hidden browser, shows one card per published entry | fails | fails, nothing is published |

A notes, audio or lyrics link that is shared wrongly is only found by the next run, not when you add it to the table.

## Testing the page in a browser

Browser tests in `tests/e2e/` open the page in a hidden Chromium and click through it with made-up entries. Run them with `npm run test:e2e` before you push a change to `site/`. Setup, commands and troubleshooting: `docs/testing.md`.

## YouTube settings

Two scripts on your computer check how the videos and playlists are set up on YouTube (visibility, embedding, ...) and correct them. Setup, commands and rules: [youtube-settings.md](youtube-settings.md).

## When something looks wrong

| Symptom | Likely cause and fix |
|---|---|
| "Die Liste konnte nicht geladen werden." | No internet, a Supabase outage, or the project is paused. Supabase pauses free projects that nobody uses for a week; the hourly sync normally prevents that. Open the project on supabase.com and press **Restore** or **Resume**. Then check why the sync stopped: see "New videos don't arrive in the table" below. |
| The section Neuigkeiten is missing | The table `library_news` is empty, or it couldn't be loaded: then reload the page. |
| New videos don't arrive in the table | Repo on GitHub, tab **Actions**, **Sync YouTube**. If the last run is green, start one by hand: GitHub starts hourly runs late or skips some. If it failed, open it and read the error (next row). |
| A run of **Sync YouTube** fails | An error from YouTube changes nothing in the table. `invalid_grant`: the login has expired, renew it. `invalid token`: `SYNC_TOKEN` doesn't match the database, renew it. "Not set": a secret is missing in the environment `library-sync`. For all three see "Setting up the YouTube sync". "Report success to Healthchecks.io": the sync itself worked; check the secret `LIBRARY_SYNC_HEALTHCHECK_URL`. `quotaExceeded`: the daily YouTube units are used up, for example by two big runs of the settings script. It works again the next day. Any other error from YouTube or the database, also "no answer": often the next run works again. If the same error stays for a day, the check may be too strict: open an issue. |
| A mail from Healthchecks.io says the library sync is down | No sync has succeeded for about a day. Repo on GitHub, tab **Actions**, **Sync YouTube**. The last run failed: see the row above. No runs since then: GitHub switches schedules off after 60 days without activity in a public repo. Press **Enable workflow**, then **Run workflow**. |
| A new video still doesn't arrive | It is private on YouTube (also: scheduled), or the playlist is empty. |
| An entry is not on the page | `status` is not `published`. |
| A player shows "Video unavailable" | The video is deleted or private on YouTube. See "A video is missing on YouTube". |
| The audio player asks to sign in or shows an error | The MP3 isn't shared with **Anyone with the link**, or was deleted in Google Drive. See "Add an MP3". |
| The audio player looks cut off or shifted | Google changed its player's layout. In `site/index.html`, adjust the two numbers described in the comment above `iframe.audio`. |
| The hand sign is missing on the page | The name in `sign` is not exactly the file name in the bucket `signs` (upper/lower case counts). |
| A mail from Healthchecks.io says the backup is down | No backup has succeeded for 2 days. Repo on GitHub, tab **Actions**, **Back up library**. The last run failed: open it. The failed step shows whether it is the images or the table. Read the error, fix it, then press **Run workflow**. No runs for days: GitHub switches schedules off after 60 days without activity in a public repo. Press **Enable workflow**, then **Run workflow**. |
| **Back up library** fails with "the database refused the request" | HTTP 400: the GitHub secret `LIBRARY_BACKUP_TOKEN` doesn't match the hash in the database, see "Replacing the backup token". HTTP 404: the function `library_backup` is missing, see `supabase/library.sql`. 5xx: Supabase is down or the project is paused. |
| The table refuses a change | Read the error: it names the rule, see "The columns". |
| The run fails at "Fetch published entries" | The project is paused or down, or the address or key in `site/index.html` is wrong. |
| The run fails at "Check page renders" | A change in `site/index.html` does not cope with the real data. Nothing is published. Fix it on a branch and check it there first. |
| The run fails at "deploy" | Pages source is not set to "GitHub Actions". |
| The run fails at "deploy-app", step "Start the events app's deploy" | `APP_DEPLOY_TOKEN` is missing, expired or not approved. The github.io copy is already updated, the events app still shows its old library. Renew the token (see "Renewing the events app token"), then **Re-run failed jobs**. Or run **Deploy to GitHub Pages** in the events app's repo by hand. |
| The run does not start | Only the repo owner can start it. |
| The run fails at "Test the check scripts" | A change in `scripts/check-notes.mjs`, `library-sync.mjs`, `youtube-api.mjs` or `youtube-login.mjs` broke a test. Run `node --test scripts/check-notes.test.mjs scripts/library-sync.test.mjs` on your computer to see which one fails. |
| "Check notes, audio and lyrics links" fails | The run page lists the id of each entry with a bad link, and whether it is the notes, the audio or the lyrics. In the Table Editor: **Filter**, `id` equals that id. Then in Google Drive: Share, General access, "Anyone with the link", role **Viewer**. "Google Drive gave no sharing info" or "`DRIVE_API_KEY` is not set": the links may be fine. "no answer", "HTTP 429", "HTTP 5…" or a rate limit ("rateLimitExceeded", "userRateLimitExceeded", "RATE_LIMIT_EXCEEDED"): run it again later. Any other "HTTP 400" or "HTTP 403", or if "no answer" stays: check the key, see "Sharing check" in "Settings: where each one lives". |

## Privacy

Anyone can read the published entries, with their YouTube, notes, audio and lyrics links: the page and this repo contain the database's address and public key. Drafts and hidden entries can't be read, and nothing can be changed that way. The backup of the table in this repo contains them too, but encrypted: only the owner's private key opens it. Its size, and when something changed, can be seen by anyone, and the workflow's log shows how many entries, drafts, news and schools there are. Anyone can read the news too, so put no personal details in there. Anyone can also list the file names in the bucket **signs**. Its images are copied to this public repo, also those of drafts and hidden entries, and they stay there after you delete them in the bucket. Former members keep access. This is accepted. To really cut access to a video, it has to be re-uploaded, because each unlisted video's own link stays valid.

The log of the hourly sync is public too. It shows only counts, never titles, ids or links. Its login can read the whole channel, also private videos, but can't change anything. The secrets are not in this repo.

To cut access to notes, an MP3 or lyrics, change or stop the sharing in Google Drive. Notes links and hand signs from before the database are still in this repo's public git history.

Opening a card loads the YouTube player (youtube-nocookie.com), even before play is pressed. The visitor's browser then contacts Google servers, which get the visitor's IP address, and YouTube stores data in the browser (local storage). The nocookie player only sets fewer cookies; it does not keep visitor data away from Google. Opening a card with audio loads Google Drive's player in the same way: Google gets the visitor's IP address and can set cookies. Closed cards load nothing from YouTube or Google Drive. The list itself and the hand signs come from Supabase, which gets the visitor's IP address too.
