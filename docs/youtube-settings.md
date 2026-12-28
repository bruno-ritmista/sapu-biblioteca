# YouTube settings: check them and set them

The library's sync only brings videos and playlists into the table. How they are set up on YouTube (visibility, embedding, ...) stays as it is there. Two scripts on your computer take care of that, so you don't have to click through YouTube Studio:

| Script | What it does |
|---|---|
| `scripts/youtube-check.mjs` | Compares every video and playlist of the channel with the rules below and writes what is wrong into a report. Never changes anything on YouTube. |
| `scripts/youtube-set.mjs` | Brings all or selected videos and playlists in line with the rules. Shows every change and asks before it writes. |

## One-time setup

1. Open the **playlists** Apps Script project (channel account). Add a file `admin-endpoint.js` with the code from `apps-script/admin-endpoint.js`.
2. Project Settings, **Script properties**: add `ADMIN_TOKEN` with a long random string (e.g. from a password manager). Anyone with this token and the `/exec` address can change the channel's video settings: keep it secret.
3. Allow the project to change YouTube, not only to read it. Without this the check works, but every change is refused with a permission error.
   - Project Settings: tick **Show "appsscript.json" manifest file in editor**. In that file, add this line after the `"dependencies"` block:

     ```
     "oauthScopes": ["https://www.googleapis.com/auth/youtube", "https://www.googleapis.com/auth/script.external_request", "https://www.googleapis.com/auth/drive"],
     ```

     The last two are for the sync (database and backup).
   - Add a file with this function, choose it above the code and press **Run**. Google asks for access: use the channel account and tick every box. Then delete the file.

     ```js
     function askForAccess() { ScriptApp.requireAllScopes(ScriptApp.AuthMode.FULL); }
     ```
4. **Deploy**, **Manage deployments**, **edit the existing deployment**, Version: **New version**, **Deploy**. Do not create a new deployment: the `/exec` address must stay the same. For a few minutes Google may still answer with the old version ("no JSON"): try again.
5. In the repo folder on your computer, create a file `.env` (git ignores it, never commit it):

   ```
   YT_BRIDGE_URL=https://script.google.com/macros/s/.../exec
   YT_BRIDGE_TOKEN=the same string as ADMIN_TOKEN
   ```

   `YT_BRIDGE_URL` is the project's web app address: in Apps Script, **Deploy**, **Manage deployments**, copy the **Web app** URL. It ends in `/exec`.

The scripts need Node.js 24 and nothing else. Run them from the repo folder.

## Checking

```
node scripts/youtube-check.mjs
```

It always checks all videos and playlists. The terminal shows how much was found and where the report is: a new file in the folder `reports/` for each run, e.g. `youtube-check-2026-12-25-183000.md`.

The report lists each video and playlist that breaks a rule, with its link, what the setting is, what it should be, and whether the set script can fix it. Its last line is a ready-made command that fixes everything fixable. Copy it, and remove the IDs you don't want to change.

**Don't share the report.** It contains the links of unlisted videos, and anyone with such a link can watch the video. Git ignores the folder.

## Setting

Choose what to change in exactly one of these ways:

| Command | Selects |
|---|---|
| `node scripts/youtube-set.mjs --all` | everything |
| `node scripts/youtube-set.mjs --ids=ID1,ID2` | these videos and playlists. An ID that is not on the channel stops the script before anything is changed |
| `node scripts/youtube-set.mjs --from=2026-12-24 --to=2026-12-25` | everything created on YouTube on these days, both included. Without `--to`: until now |

- The script lists every change (`old -> new`) and asks once. Only `y` writes; anything else changes nothing.
- It writes 20 at a time and shows how far it is. If YouTube refuses one video, the others are still changed. If the connection breaks, it stops and names the videos that may or may not have been changed.
- It then reads the changed ones again and lists what is still wrong. YouTube needs up to a minute to show a change, so this takes a moment.
- Changed something in YouTube Studio? Wait two minutes before you run the set script, or before you type `y` if it is already asking. It reads each video again just before it writes, but YouTube may still give it the old title or description, and it would write that back. If a video needs different changes than the ones you confirmed, it is skipped.
- Selecting a playlist changes the playlist itself, not the videos in it.
- It only applies the rules below. For any other value, use YouTube Studio.
- **At most 150 changes to videos and playlists per run, and only one such big run a day.** Each changed video or playlist costs 50 of the 10,000 units YouTube allows per day. The hourly sync uses the same units: once they are gone, the sync fails until the next day (the limit resets at midnight Pacific time, 9:00 in Germany). If more than 150 are left, run the same command again the next day.

## Skipping a video or playlist

Put `#public` in its description: both scripts then ignore it. Use it for videos and playlists that are not part of the library. The sync doesn't read it: they still arrive in the table as drafts, set them to `hidden`.

## The rules

Videos:

| Setting | Must be | Set script | Name in the rules file |
|---|---|---|---|
| Visibility | Unlisted or Private, never Public | sets Unlisted | `status.privacyStatus` |
| Made for kids | No | yes | `status.selfDeclaredMadeForKids` |
| Embedding | allowed | yes | `status.embeddable` |
| Extended statistics | off. Views and likes stay visible either way | yes | `status.publicStatsViewable` |
| Licence | Standard YouTube licence | yes | `status.license` |
| Scheduled publishing | none | no, by hand. It doesn't change a scheduled video at all, because that could drop the date | `status.publishAt` |
| Altered or AI content | No. YouTube accepts this setting but never tells its value, so the report can't check it | sets it on every video it changes for another reason | `status.containsSyntheticMedia` |
| Category | Music (`10`) | no, by hand: see "Audio language and category" | `snippet.categoryId` |
| Audio language | not set, or "Not applicable" (`zxx`) | no, by hand: a script can't set either | `snippet.defaultAudioLanguage` |
| Paid promotion | No. "Not set" is reported too | yes | `paidProductPlacementDetails.hasPaidProductPlacement` |

Playlists:

| Setting | Must be | Set script | Name in the rules file |
|---|---|---|---|
| Visibility | Unlisted or Private | sets Unlisted | `status.privacyStatus` |
| Podcast | No | yes | `status.podcastStatus` |

Also checked, to fix by hand:

- **Orphan video**: an unlisted video in no public or unlisted playlist. Members only find it if it has its own published entry; if it does, ignore this.
- **Dead video in a playlist**: a public or unlisted playlist holds a private or deleted video. Members see "Video unavailable" in the player.
- **Same title twice**: two public or unlisted playlists with the same title (upper and lower case ignored). They are hard to tell apart in the table, and on the page unless they have a `display_name`.

**No rule on purpose**, so set these as you like:

- Videos: title, title language, description, tags, translations, recording date.
- Playlists: title, title language, description, translations.

**A script can't see or set these**, only YouTube Studio can: comments on or off, age restriction, location, and the next three. They should be **off** on every video:

| Setting | All existing videos |
|---|---|
| Automatic chapters | many at once, see below |
| Featured places | one by one, in the video's details under **Show more** |
| Automatic concepts | one by one, in the video's details under **Show more** |

For new videos, look in YouTube Studio under **Settings**, **Upload defaults**, **Advanced settings**. Whatever you switch off there is off on every new upload. Automatic chapters are there; check whether the other two are as well.

## Changing many videos at once by hand

In YouTube Studio, **Content**: tick the videos, **Edit**, choose the setting, enter the value, **Update videos**. This works for automatic chapters and category, among others.

## Changing a rule

Edit `scripts/youtube-rules.json`. The file is public: never put IDs or links in it. A rule can be:

| Rule | Meaning | Set script |
|---|---|---|
| `true`, `"youtube"` | exactly this value | sets it |
| `null` | not set | clears it |
| `["unlisted", "private"]` | one of these; `null` in the list means "not set" is fine too | sets the first |
| `{"value": "10", "fix": "no"}` | like the value alone | leaves it, only the report shows it |
| `{"value": false, "fix": "along"}` | for a setting YouTube never tells: "not set" is fine | sets it on every video it changes for another reason |

`exclude` in the same file is the hashtag from "Skipping a video or playlist".

### Audio language and category

When a script changes a video's category, it must name an audio language too, or YouTube sets English (US). YouTube refuses "Not applicable" from a script. So as long as no video should have a real audio language, both are changed by hand in YouTube Studio.

To let the set script do both, choose a language for all videos and change these two rules together: `"snippet.categoryId": "10"` and, for Portuguese, `"snippet.defaultAudioLanguage": "pt-BR"`.
