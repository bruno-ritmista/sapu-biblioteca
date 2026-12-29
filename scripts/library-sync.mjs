// Sends the channel's videos and playlists to the library's database (function library_sync in supabase/library.sql).
// New ones arrive in the table as drafts. Missing ones are only marked (on_youtube = false) and stay on the
// page until the maintainer hides them. It never changes anything on YouTube: its login can only read.
// Run by .github/workflows/sync.yml. Setup: "Setting up the YouTube sync" in docs/usage.md.
// The workflow's log is public: counts only, never a title, an id or a link, also not in an error.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { ownChannel, readAll, request, requestToken } from './youtube-api.mjs';

// Returns the counts as one line of text.
export async function librarySync({url, key, env, fetchFn = fetch}) {
  const missing = ['YT_CLIENT_ID', 'YT_CLIENT_SECRET', 'YT_REFRESH_TOKEN', 'SYNC_TOKEN'].filter(name => !env[name]);
  if (missing.length) throw new Error(`Not set: ${missing.join(', ')}. See "Setting up the YouTube sync" in docs/usage.md`);

  // any YouTube error stops here, before the database: a partial list would mark the rest as missing
  const {access_token: login} = await requestToken({client_id: env.YT_CLIENT_ID, client_secret: env.YT_CLIENT_SECRET,
    refresh_token: env.YT_REFRESH_TOKEN, grant_type: 'refresh_token'}, fetchFn);
  const visible = i => ['public', 'unlisted'].includes(i.status?.privacyStatus);
  const part = 'snippet,contentDetails,status';
  const allPlaylists = await readAll('playlists', {part, mine: true}, login, fetchFn);
  const {uploads} = (await ownChannel('contentDetails', login, fetchFn)).contentDetails.relatedPlaylists;
  const allVideos = await readAll('playlistItems', {part, playlistId: uploads}, login, fetchFn);
  // left out below, they would count as missing
  if (allPlaylists.some(p => p.status?.privacyStatus == null || p.contentDetails?.itemCount == null))
    throw new Error('YouTube gave a playlist without its visibility or number of videos');
  // a deleted video never has a visibility: it must not stop every sync from now on
  if (allVideos.some(v => v.status?.privacyStatus == null && v.snippet?.title !== 'Deleted video'))
    throw new Error('YouTube gave a video without its visibility');

  const playlists = allPlaylists
    .filter(p => visible(p) && p.contentDetails.itemCount)
    .map(p => ({id: p.id, kind: 'playlist', title: p.snippet.title, published: p.snippet.publishedAt}));
  const videos = allVideos
    .filter(visible)
    .map(v => ({id: v.contentDetails.videoId, kind: 'video', title: v.snippet.title,
      published: v.contentDetails.videoPublishedAt || v.snippet.publishedAt}));
  // the channel always has both: none means that something went wrong
  if (!playlists.length) throw new Error('YouTube gave no playlists');
  if (!videos.length) throw new Error('YouTube gave no videos');
  const items = [...playlists, ...videos];

  const res = await request('The database', `${url}/rest/v1/rpc/library_sync`, {
    method: 'POST',
    headers: {apikey: key, 'Content-Type': 'application/json'},
    body: JSON.stringify({p_token: env.SYNC_TOKEN, p_items: items}),
  }, fetchFn);
  const rows = await res.json().catch(() => null);  // its own error would quote the answer
  // only these two: details and hint can hold a whole row of the table
  if (!res.ok) throw new Error([`The database refused the list: HTTP ${res.status}`, rows?.code, rows?.message].filter(Boolean).join(', '));
  if (!Array.isArray(rows)) throw new Error("The database's answer is not a list");
  return `${items.length} on YouTube, ${rows.filter(r => r.status === 'draft').length} drafts waiting, `
    + `${rows.filter(r => r.status === 'published' && r.youtube_id && !r.on_youtube).length} published but missing on YouTube`;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const page = fs.readFileSync('site/index.html', 'utf8');
    const get = name => page.match(new RegExp(`^const ${name} = '(.*)';`, 'm'))[1];
    const line = await librarySync({url: get('SUPABASE_URL'), key: get('SUPABASE_KEY'), env: process.env});
    console.log(line);
    if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, line + '\n');
  } catch (e) {
    // on one line: a line break in the text could start a new workflow command
    console.log(`::error::YouTube sync: ${e.message.replace(/\s+/g, ' ')}`);
    process.exitCode = 1;
  }
}
