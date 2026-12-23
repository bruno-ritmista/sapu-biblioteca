# Sapucaiu Biblioteca

The learning library of the samba band Sapucaiu no Samba: a single web page that lists the band's YouTube playlists (setlists and arrangements) and plays them in the page. For arrangements it also shows the conductor's hand sign and a link to the music notes.

Members open it inside the band's events app, at [app.sapucaiu.de/bibliothek/](https://app.sapucaiu.de/bibliothek/). The page is in German. A copy is also published at [bruno-ritmista.github.io/sapu-biblioteca/](https://bruno-ritmista.github.io/sapu-biblioteca/).

## How it works

There is no server and no build step. The page is static HTML, CSS and JavaScript, and its playlist list is fixed whenever the workflow runs:

1. The playlists live on the band's YouTube channel. A tag in each playlist's description picks its section.
2. A Google Apps Script, running under the channel's account, returns the playlist list as JSON.
3. The GitHub Actions workflow fetches that JSON, checks it, and publishes the page to GitHub Pages (the github.io copy). It runs by hand, or on a push to `main` that changes `site/`.
4. The workflow also publishes the page, without its data, as the release asset `site.tar.gz`. The events app ([Sapucaiu-no-Samba/sapucaiu](https://github.com/Sapucaiu-no-Samba/sapucaiu)) unpacks it into `/bibliothek/` when it deploys, and loads the playlist data from the github.io copy.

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
