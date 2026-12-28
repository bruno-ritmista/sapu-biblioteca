# YouTube settings: check them and set them

The library's sync only brings videos and playlists into the table. How they are set up on YouTube (visibility, embedding, ...) stays as it is there. Two scripts on your computer take care of that, so you don't have to click through YouTube Studio:

| Script | What it does |
|---|---|
| `scripts/youtube-check.mjs` | Compares every video and playlist of the channel with the rules below and writes what is wrong into a report. Never changes anything on YouTube. |
| `scripts/youtube-set.mjs` | Brings all or selected videos and playlists in line with the rules. Shows every change and asks before it writes. |

## One-time setup

The scripts log in to YouTube as the channel. For that they need a project in Google Cloud. It is free.

1. In the browser, sign in to Google with the **channel's account** only. A private window is the easiest way.
2. Open `https://console.cloud.google.com/auth/overview/personal` (**Personal mode**). Follow the page: it creates a project and a login client in one go. As the type of the client, choose **Desktop app**. Personal means: only the account that created the project can log in, and the login doesn't end after 7 days. You can't change this later.
3. Google shows a **client ID** and a **client secret**. Keep the page open: Google shows the secret only once.
4. In the repo folder on your computer, open the file `.env`, or create it (git ignores it, never commit it). Add these two lines with your values:

   ```
   YT_CLIENT_ID=the client ID
   YT_CLIENT_SECRET=the client secret
   ```

   If your editor asks for an encoding, save the file as **UTF-8**, not "UTF-8 with BOM": otherwise the scripts don't find the first line.
5. Back in Google Cloud, check at the top that the new project is selected. Search for **YouTube Data API v3**, open it and press **Enable**.
6. In a terminal in the repo folder, run:

   ```
   node scripts/youtube-login.mjs
   ```

   The browser opens. Choose the channel's account and allow the access. You have 5 minutes.
7. Go back to the terminal. It shows the name of the channel and asks whether to save the login. If it is the right channel, type `y`: the script adds the login to `.env` as `YT_REFRESH_TOKEN`. Anything else saves nothing.

   Wrong channel? If the right one belongs to the same Google account, run the script again and choose it. If it belongs to another Google account, start again at step 1 with that account and replace the two lines from step 4 in `.env`. Only the account that created the project can log in.

**If Google refuses the login with `client_user_mismatch`:** first check that you chose the account that created the project. If you did, Personal mode doesn't work for this channel. This can happen if the channel is a brand account. Then use a second project:

1. Create a new project with the type **External**. Set its publishing status to **In production** *before* you log in for the first time. Otherwise the login ends after 7 days.
2. In the new project, open **Clients**, **Create client** and choose the type **Desktop app**. Google shows the new client ID and secret, the secret only once.
3. In `.env`, replace the two old lines `YT_CLIENT_ID` and `YT_CLIENT_SECRET` with the new values.
4. Do steps 5 to 7 above with the new project. It needs the YouTube API too.

When you log in, Google warns that the app is not verified. That is expected, because it is your own app: click **Advanced**, then the link that goes on to the app.

**Keep `.env` secret.** Anyone who has it can change the channel's videos and playlists. If it got into the wrong hands, open `https://myaccount.google.com/permissions` with the channel's account and remove the access of your project. The old login then stops working. Run `node scripts/youtube-login.mjs` again to get a new one.

**If you don't use the scripts for 6 months**, the login expires: run `node scripts/youtube-login.mjs` again. Google also deletes a login client that nobody used for 6 months. It sends an email before. If that happened, open your project in Google Cloud: **Clients**, **Create client**, type **Desktop app**. In `.env`, replace the two old lines `YT_CLIENT_ID` and `YT_CLIENT_SECRET` with the new values. Then do steps 5 to 7 again (the YouTube API is probably still enabled).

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
- **At most 150 changes to videos and playlists per run, and only one such big run a day.** Each changed video or playlist costs 50 of the 10,000 units YouTube allows per day. Reading costs a few units too. Once they are gone, the scripts fail until the next day (the limit resets at midnight Pacific time, 9:00 in Germany). The hourly sync has its own units, so the scripts can't stop it. If more than 150 are left, run the same command again the next day.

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
