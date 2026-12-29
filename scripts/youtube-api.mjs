// Reads from YouTube with a login made by scripts/youtube-login.mjs. Only youtube(), at the end, can change something there.
// Every error stops the caller. Its text can end up in a public log: only the HTTP status and Google's
// own code and message, never the rest of the answer.

// what: who is asked, for the error text
export async function request(what, url, options, fetchFn = fetch) {
  try {
    return await fetchFn(url, options);
  } catch (e) {  // its own text only says "fetch failed", or quotes a header with the token in it
    throw new Error(`${what}: no answer (${e.cause?.code ?? e.name})`);
  }
}

const json = res => res.json().catch(() => null);  // its own error would quote the answer

function problem(what, res, body) {
  // the login answers {error: code, error_description}, YouTube {error: {code, message, errors: [{reason}]}}
  const e = body?.error, own = body ? [e?.errors?.[0]?.reason ?? e, body.error_description ?? e?.message] : ["the answer can't be read"];
  return [`${what}: HTTP ${res.status}`, ...own.filter(t => typeof t === 'string')].join(', ');
}

async function ask(what, url, options, fetchFn) {
  const res = await request(what, url, options, fetchFn), body = await json(res);
  if (res.ok && body) return body;
  throw new Error(problem(what, res, body));
}

// One request to Google's login: params as in https://developers.google.com/identity/protocols/oauth2/native-app
export async function requestToken(params, fetchFn = fetch) {
  const what = 'The Google login';
  const body = await ask(what, 'https://oauth2.googleapis.com/token', {method: 'POST', body: new URLSearchParams(params)}, fetchFn);
  if (!body.access_token) throw new Error(`${what}: the answer has no access token`);
  return body;
}

const address = (resource, params) => `https://www.googleapis.com/youtube/v3/${resource}?${new URLSearchParams(params)}`;
const read = (resource, params, accessToken, fetchFn) =>
  ask(`YouTube (${resource})`, address(resource, params), {headers: {Authorization: `Bearer ${accessToken}`}}, fetchFn);

// The channel the login belongs to
export async function ownChannel(part, accessToken, fetchFn = fetch) {
  const {items} = await read('channels', {part, mine: true}, accessToken, fetchFn);
  if (!items?.[0]) throw new Error('This login has no YouTube channel: log in again with the channel account');
  return items[0];
}

// Every item of a list, from all its pages. gaps: a page may be empty or have no list
export async function readAll(resource, params, accessToken, fetchFn = fetch, gaps = false) {
  const all = [];
  let pageToken;
  do {
    const page = await read(resource, {...params, maxResults: 50, ...pageToken && {pageToken}}, accessToken, fetchFn);
    if (!gaps && !Array.isArray(page.items)) throw new Error(`YouTube (${resource}): the answer has no list of items`);
    if (!gaps && pageToken && !page.items.length) throw new Error(`YouTube (${resource}): an announced page is empty`);
    if (gaps && pageToken && page.nextPageToken === pageToken) throw new Error(`YouTube (${resource}): the same page again and again`);
    all.push(...page.items ?? []);
    pageToken = page.nextPageToken;
  } while (pageToken);
  return all;
}

const VIDEO = 'snippet,status,paidProductPlacementDetails,localizations';
const PLAYLIST = 'snippet,status,contentDetails,localizations';

// For the settings scripts, with the login in .env:
// {action: 'dump'} -> {videos: [Video], playlists: [Playlist + items: [{videoId, title, privacyStatus}]]}
// {action: 'dump', only: {videos: [id], playlists: [id]}} -> the same for these ids, with empty items: costs far less quota
// {action: 'update', videos: [{id, part, resource}], playlists: [...]} -> {videos: [{id, ok, error}], playlists: [...]}
// An update YouTube refuses is ok: false. One without any answer throws: it may have been written all the same.
export async function youtube(body, fetchFn = fetch) {
  try { process.loadEnvFile('.env'); } catch {}  // the variables may also come from the environment
  const {YT_CLIENT_ID: client_id, YT_CLIENT_SECRET: client_secret, YT_REFRESH_TOKEN: refresh_token} = process.env;
  if (!client_id || !client_secret || !refresh_token)
    throw new Error('Set YT_CLIENT_ID, YT_CLIENT_SECRET and YT_REFRESH_TOKEN in .env (see "One-time setup" in docs/youtube-settings.md).');
  const {access_token: login} = await requestToken({client_id, client_secret, refresh_token, grant_type: 'refresh_token'}, fetchFn).catch(e => {
    throw /invalid_grant|unauthorized_client/.test(e.message) ? new Error(`${e.message}\nLog in again: node scripts/youtube-login.mjs write`) : e;
  });

  if (body.action === 'update') {
    const update = async (resource, updates) => {
      const out = [], what = `YouTube (${resource})`;
      for (const {id, part, resource: item} of updates) {
        const res = await request(what, address(resource, {part}), {method: 'PUT', body: JSON.stringify(item),
          headers: {Authorization: `Bearer ${login}`, 'Content-Type': 'application/json'}}, fetchFn);
        const answer = await json(res);
        out.push(res.ok ? {id, ok: true} : {id, ok: false, error: problem(what, res, answer)});
      }
      return out;
    };
    return {videos: await update('videos', body.videos), playlists: await update('playlists', body.playlists)};
  }

  const list = (resource, params) => readAll(resource, params, login, fetchFn);
  const byId = async (resource, part, ids) => {
    const out = [];
    for (let i = 0; i < ids.length; i += 50) out.push(...await list(resource, {part, id: ids.slice(i, i + 50).join(',')}));
    return out;
  };
  if (body.only) return {
    videos: await byId('videos', VIDEO, body.only.videos),
    playlists: (await byId('playlists', PLAYLIST, body.only.playlists)).map(p => ({...p, items: []})),
  };

  // the uploads playlist lists private and unlisted uploads too, because the owner is signed in
  const {uploads} = (await ownChannel('contentDetails', login, fetchFn)).contentDetails.relatedPlaylists;
  const ids = (await list('playlistItems', {part: 'contentDetails', playlistId: uploads})).map(i => i.contentDetails.videoId);
  const playlists = await list('playlists', {part: PLAYLIST, mine: true});
  for (const p of playlists)
    // deleted videos come back titled "Deleted video" without a privacy status
    // gaps are fine here: one odd playlist must not stop both scripts, and its items are only reported, never changed
    p.items = (await readAll('playlistItems', {part: 'snippet,status', playlistId: p.id}, login, fetchFn, true))
      .map(i => ({videoId: i.snippet.resourceId.videoId, title: i.snippet.title, privacyStatus: i.status?.privacyStatus}));
  return {videos: await byId('videos', VIDEO, ids), playlists};
}
