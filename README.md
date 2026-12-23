# Sapu-Biblioteca

Sapu-Biblioteca is the learning library of Sapucaiu no Samba: a web page that lists the group's musical arrangement videos, mestre's hand sign, music notes and gig setlists.

Members open it inside the group's app, at [app.sapucaiu.de/bibliothek/](https://app.sapucaiu.de/bibliothek/). A copy is also published at [bruno-ritmista.github.io/sapu-biblioteca/](https://bruno-ritmista.github.io/sapu-biblioteca/).

## How it works

There is no server and no build step. The page is static HTML, CSS and JavaScript, and its playlist list is fixed whenever the workflow runs:

1. The videos and playlists live on the group's YouTube channel. Tags in each playlist's description determine in which page section the playlists will appear.
2. A Google Apps Script returns the playlist list as JSON.
3. A GitHub Actions workflow fetches that JSON, checks it, and publishes the page to GitHub Pages (the github.io copy). This workflow is run by hand, or on a push to `main` that changes `site/`.
4. The workflow also publishes the page, without its data, as the release asset `site.tar.gz`. The group's app ([Sapucaiu-no-Samba/sapucaiu](https://github.com/Sapucaiu-no-Samba/sapucaiu)) unpacks it into `/bibliothek/` when it deploys, and copies the playlist data from the github.io copy. After a playlist change, the group's app must therefore be deployed again: see "How to update the page" in [docs/usage.md](docs/usage.md).

## What is where

| Path | What it is |
|---|---|
| `site/index.html` | The whole page |
| `site/arrangements.md` | Hand signs, notes links and short titles, one row per arrangement |
| `site/assets/` | Fonts, logo and hand-sign images |
| `apps-script/` | The Apps Scripts that serve the playlist list and check the notes sharing. Copies only: the running versions live in Google Apps Script. |
| `scripts/` | Data checks run by the workflow, and a local preview (`preview.sh`) |
| `tests/e2e/` | Browser tests with made-up playlists |
| `.github/workflows/pages.yml` | The workflow that checks and publishes the page |

## Read next

- [docs/usage.md](docs/usage.md): tags, settings and secrets, how to update the page, hand signs and notes, troubleshooting, privacy.
- [docs/testing.md](docs/testing.md): how to set up and run the browser tests.
- [CONTRIBUTING.md](CONTRIBUTING.md): how changes are made, from issue to pull request.
