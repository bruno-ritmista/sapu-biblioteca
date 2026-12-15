# Usage: tags, settings and how to update the page

The page lists the channel's YouTube **playlists** in two sections, **Setlists** and **Arrangements**. It reads playlists only. Video titles, tags and descriptions are never used.

The list is fixed at the moment you run the workflow. After you change a playlist on YouTube, the page stays as it was until you update it (see "How to update the page").

## Tags

Tags go in the **playlist description** on YouTube (Studio, Playlists, open the playlist, Description). They are not case-sensitive and can be anywhere in the text. A tag must be complete: `#show` counts, `#showcase` does not.

| Tag in description | Section on the page | Order |
|---|---|---|
| `#setlist` | **Setlists** | newest first |
| `#break`, `#desenho` or `#show` | **Arrangements** | A-Z |
| no tag, or only unknown tags | **Andere** | A-Z |

If a description has tags for several sections, the highest priority wins:

1. Setlists
2. Arrangements
3. Andere

Example: `#show #setlist` goes to Setlists.

## What the page shows for each playlist

- **Title**: the playlist title. The search box filters on it.
- **Video count**: updates when you add or remove videos and run the workflow.
- Clicking the card opens the playlist on YouTube in a new tab.

Only **public and unlisted** playlists are listed. Private playlists never appear. Thumbnails and dates are not shown.

## Settings: where each one lives

| Setting | Where | Notes |
|---|---|---|
| Which playlists are listed | Apps Script (`apps-script/Code.gs`), running under the **channel's Google account** | Only that login can see the channel's unlisted playlists. |
| Apps Script address (`/exec` URL) | GitHub secret `PLAYLISTS_URL` (repo Settings, Secrets and variables, Actions) | Not in the repo. Change it there if you redeploy the script as a new deployment. |
| Publishing | Repo Settings, Pages, Source = **GitHub Actions** | |
| Who can run the workflow | Only the repo owner (set in `.github/workflows/pages.yml`) | |
| Search engines | `<meta name="robots" content="noindex">` in `site/index.html` | The page is not listed in search results, but anyone with the link can open it. |
| Look, texts, fonts | `site/index.html` and `site/assets/` | Copied from the Sapucaiu events app, with the author's agreement. |
| Playlist data | `site/data/playlists.json` | Created by the workflow on every run. Never commit it: it holds the playlist links (it is in `.gitignore`). |

## How to update the page

Do this after you create, rename or delete a playlist, add or remove videos, or change a tag in a description.

1. Make the change on YouTube.
2. Open the repo on GitHub (website or GitHub mobile app), tab **Actions**.
3. Pick **Deploy page** in the list on the left.
4. Tap **Run workflow**, choose branch `main`, tap the green **Run workflow** button.
5. Wait about a minute until the run shows a green tick, then reload the page.

A push to `main` that changes anything inside `site/` also runs the workflow, so editing the page itself needs no extra step.

## If the Apps Script code changes

Editing `apps-script/Code.gs` in the repo does **not** change the running script. Copy the new code into the Apps Script project, then **Deploy, Manage deployments, New version**. Without a new version the old code keeps running. Then run the workflow.

## When something looks wrong

| Symptom | Likely cause and fix |
|---|---|
| Page is missing a new playlist | The workflow was not run after the change, or the playlist is private. |
| A playlist is in the wrong section | The tag is missing, misspelled or incomplete (`#showcase` is not `#show`), or a higher-priority tag is also in the description. Fix it, then run the workflow. |
| A playlist is missing | It may be private. Set it to unlisted or public, then run the workflow. |
| The run fails at "Fetch playlists" | `PLAYLISTS_URL` is missing or wrong, or Apps Script returned an empty or non-JSON answer. Nothing is published in this case, so the old page stays online. Check the secret and open the `/exec` address in a private window: it should show JSON. |
| The run fails at "deploy" | Pages source is not set to "GitHub Actions". |
| The run does not start | Only the repo owner can start it. |
| Apps Script shows an authorization error | The channel account must keep its access and may need to approve the script again. Open the script and run it once. |

## Privacy

Anyone who has the page link can see the playlists, and playlist links are inside the published page. Former members keep access. This is accepted. To really cut access to a video, it has to be re-uploaded, because each unlisted video's own link stays valid.
