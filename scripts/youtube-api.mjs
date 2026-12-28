// The YouTube Data API for scripts/youtube-check.mjs, youtube-set.mjs and youtube-login.mjs, as the channel's account.
// Needs YT_CLIENT_ID, YT_CLIENT_SECRET and YT_REFRESH_TOKEN in .env: see "One-time setup" in docs/youtube-settings.md.

// Returns the values of these variables, throws if one is missing.
export function env(...names) {
  try { process.loadEnvFile('.env'); } catch {}  // the variables may also come from the environment
  const missing = names.filter(n => !process.env[n]);
  if (missing.length) throw new Error(`Missing in .env: ${missing.join(', ')} (see docs/youtube-settings.md, "One-time setup").`);
  return names.map(n => process.env[n]);
}

const read = res => res.json().catch(() => null);  // null: no JSON

// Returns Google's answer: access_token (works for an hour) and, after a login, refresh_token.
export async function requestToken(params, fetch) {
  const [client_id, client_secret] = env('YT_CLIENT_ID', 'YT_CLIENT_SECRET');
  const res = await fetch('https://oauth2.googleapis.com/token', {method: 'POST', body: new URLSearchParams({client_id, client_secret, ...params})});
  const out = await read(res);
  if (out?.error === 'invalid_grant') throw new Error('The YouTube login has expired or was revoked. Log in again: node scripts/youtube-login.mjs');
  if (!res.ok || !out?.access_token)
    throw new Error(`The login at Google failed: ${[`HTTP ${res.status}`, out?.error, out?.error_description].filter(Boolean).join(', ')}`);
  return out;
}

const request = (access, path, params, fetch, init) => fetch(`https://www.googleapis.com/youtube/v3/${path}?${new URLSearchParams(params)}`,
  {...init, headers: {Authorization: `Bearer ${access}`, 'Content-Type': 'application/json'}});

const problem = (res, out) => `HTTP ${res.status}: ${out?.error?.message ?? 'no readable answer'}`;

// Every page of a list call. Any failed page throws: a part of the list would look like the whole.
export async function listAll(access, path, params, fetch) {
  const items = [];
  let pageToken;
  do {
    const res = await request(access, path, {...params, maxResults: 50, ...(pageToken && {pageToken})}, fetch);
    const page = await read(res);
    if (!res.ok || !page) throw new Error(`Reading from YouTube failed (${path}): ${problem(res, page)}`);
    items.push(...page.items ?? []);
    pageToken = page.nextPageToken;
  } while (pageToken);
  return items;
}

// The channel of the account that logged in
export async function ownChannel(access, part, fetch) {
  const [channel] = await listAll(access, 'channels', {part, mine: true}, fetch);
  if (!channel) throw new Error('This Google account has no YouTube channel. Logged in with the wrong account? Log in again: node scripts/youtube-login.mjs');
  return channel;
}

const VIDEO = 'snippet,status,paidProductPlacementDetails,localizations';
const PLAYLIST = 'snippet,status,contentDetails,localizations';

// {action: 'dump'} -> {videos: [Video], playlists: [Playlist + items: [{videoId, title, privacyStatus}]]}
// {action: 'dump', only: {videos: [id], playlists: [id]}} -> the same for these ids, with empty items: costs far less quota
// {action: 'update', videos: [{id, part, resource}], playlists: [...]} -> {videos: [{id, ok, error}], playlists: [...]}
// An update YouTube refuses is ok: false. One without any answer throws: it may have been written all the same.
export async function youtube(body, fetch = globalThis.fetch) {
  const [refresh_token] = env('YT_REFRESH_TOKEN', 'YT_CLIENT_ID', 'YT_CLIENT_SECRET');
  const {access_token: access} = await requestToken({refresh_token, grant_type: 'refresh_token'}, fetch);
  if (body.action === 'update') {
    const update = async (path, updates) => {
      const out = [];
      for (const {id, part, resource} of updates) {
        const res = await request(access, path, {part}, fetch, {method: 'PUT', body: JSON.stringify(resource)});
        const answer = await read(res);
        out.push(res.ok ? {id, ok: true} : {id, ok: false, error: problem(res, answer)});
      }
      return out;
    };
    return {videos: await update('videos', body.videos), playlists: await update('playlists', body.playlists)};
  }

  const list = (path, params) => listAll(access, path, params, fetch);
  const byId = async (path, part, ids) => {
    const out = [];
    for (let i = 0; i < ids.length; i += 50) out.push(...await list(path, {part, id: ids.slice(i, i + 50).join(',')}));
    return out;
  };

  if (body.only) return {
    videos: await byId('videos', VIDEO, body.only.videos),
    playlists: (await byId('playlists', PLAYLIST, body.only.playlists)).map(p => ({...p, items: []})),
  };

  // the uploads playlist lists private and unlisted uploads too, because the owner is signed in
  const channel = await ownChannel(access, 'contentDetails', fetch);
  const uploads = await list('playlistItems', {part: 'contentDetails', playlistId: channel.contentDetails.relatedPlaylists.uploads});
  const playlists = await list('playlists', {part: PLAYLIST, mine: true});
  for (const p of playlists)
    // deleted videos come back titled "Deleted video" without a privacy status
    p.items = (await list('playlistItems', {part: 'snippet,status', playlistId: p.id}))
      .map(i => ({videoId: i.snippet.resourceId.videoId, title: i.snippet.title, privacyStatus: i.status?.privacyStatus}));
  return {videos: await byId('videos', VIDEO, uploads.map(i => i.contentDetails.videoId)), playlists};
}
