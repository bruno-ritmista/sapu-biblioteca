# Sapu-Biblioteca

Sapu-Biblioteca is the learning library of Sapucaiu no Samba: a web page that lists the group's musical arrangement videos, mestre's hand sign, music notes and gig setlists.

Members open it inside the group's app, at [app.sapucaiu.de/bibliothek/](https://app.sapucaiu.de/bibliothek/). A copy is also published at [bruno-ritmista.github.io/sapu-biblioteca/](https://bruno-ritmista.github.io/sapu-biblioteca/).

## How it works

There is no build step. The page is static HTML, CSS and JavaScript, and reads its content from a database each time it is opened:

1. The videos and playlists live on the group's YouTube channel.
2. Every hour, a GitHub Actions workflow sends the list of videos and playlists to a Supabase database. New ones become drafts.
3. The maintainer adds details (section, school, hand sign, notes, ...) in the database's table view and publishes them. They are on the page at once.
4. Only for changes to the page itself: another workflow checks it and publishes it to GitHub Pages (the github.io copy). It runs on a push to `main` that changes `site/`, or by hand.
5. That workflow also publishes the page as the release asset `site.tar.gz`. The group's app ([Sapucaiu-no-Samba/sapucaiu](https://github.com/Sapucaiu-no-Samba/sapucaiu)) unpacks it into `/bibliothek/` when it deploys, so after a change to the page it must be deployed again: see "How to update the page" in [docs/usage.md](docs/usage.md).

## What is where

| Path | What it is |
|---|---|
| `site/index.html` | The whole page |
| `supabase/library.sql` | The database: tables, rules and who may read what |
| `site/assets/` | Fonts and logo |
| `backups/` | The backup: copies of the hand-sign images (`signs/`), and the database's tables as an encrypted file (`library.json.gpg`). Filled by a workflow, not by hand. |
| `apps-script/` | The Apps Script that checks the notes sharing. A copy only: the running version lives in Google Apps Script. |
| `scripts/` | Data checks run by the workflow, the YouTube sync (`library-sync.mjs`), the backup of the hand signs (`backup-signs.mjs`) and of the tables (`backup-library.mjs`), two scripts run by hand that check and set the YouTube settings (`youtube-check.mjs`, `youtube-set.mjs`), the access to YouTube for the sync and these two (`youtube-api.mjs`, and `youtube-login.mjs`, run by hand), and a local preview (`preview.sh`) |
| `tests/e2e/` | Browser tests with made-up entries |
| `.github/workflows/pages.yml` | The workflow that checks and publishes the page |
| `.github/workflows/sync.yml` | The workflow that brings new videos and playlists into the database every hour |
| `.github/workflows/backup-signs.yml` | The workflow that backs up the tables and the hand signs every day |

## Read next

- [docs/usage.md](docs/usage.md): how to edit the library's table, settings and secrets, how to update the page, backup, troubleshooting, privacy.
- [docs/youtube-settings.md](docs/youtube-settings.md): how to check and set the settings of the videos and playlists on YouTube.
- [docs/testing.md](docs/testing.md): how to set up and run the browser tests.
- [CONTRIBUTING.md](CONTRIBUTING.md): how changes are made, from issue to pull request.
