// node --test scripts/youtube-api.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { youtube } from './youtube-api.mjs';

// set before any call: a real .env in this folder never replaces them
Object.assign(process.env, {YT_CLIENT_ID: 'test-client', YT_CLIENT_SECRET: 'test-secret', YT_REFRESH_TOKEN: 'test-refresh'});

const many = (n, make) => Array.from({length: n}, (_, i) => make(i));
const json = (body, status = 200) => new Response(JSON.stringify(body), {status, headers: {'Content-Type': 'application/json'}});
const refused = (status, message) => json({error: {code: status, message}}, status);

// Stands in for Google: pages of maxResults (5 if not asked for), at most 50 ids, an unknown id is left out.
// before(request) may answer first, or throw.
const google = ({videos = [], playlists = [], items = {}}, before = () => {}) => {
  const requests = [], lists = {videos, playlists};
  const fetch = async (address, {method = 'GET', headers = {}, body} = {}) => {
    const url = new URL(address), q = Object.fromEntries(url.searchParams), name = url.pathname.split('/').at(-1);
    const request = {method, name, q, body: body instanceof URLSearchParams ? Object.fromEntries(body) : body && JSON.parse(body)};
    requests.push(request);
    const first = before(request);
    if (first) return first;
    if (url.href === 'https://oauth2.googleapis.com/token') return json({access_token: 'test-access', expires_in: 3599});
    assert.ok(url.href.startsWith('https://www.googleapis.com/youtube/v3/'));
    if (headers.Authorization !== 'Bearer test-access') return refused(401, 'Invalid Credentials');
    if (method === 'PUT') return json(request.body);
    if (name === 'channels') return json({items: [{contentDetails: {relatedPlaylists: {uploads: 'UU'}}}]});
    let found = name === 'playlistItems' ? items[q.playlistId] : lists[name];
    if (q.id) {
      const ids = q.id.split(',');
      if (ids.length > 50) return refused(400, 'too many ids');
      found = found.filter(i => ids.includes(i.id));
    }
    const start = +(q.pageToken ?? 0), end = start + +(q.maxResults ?? 5);
    return json({items: found.slice(start, end), ...(end < found.length && {nextPageToken: String(end)})});
  };
  return {fetch, requests, of: (name, method = 'GET') => requests.filter(r => r.name === name && r.method === method)};
};
const video = id => ({id, snippet: {title: `Video ${id}`}, status: {privacyStatus: 'unlisted'}});
const list = id => ({id, snippet: {title: `List ${id}`}, status: {privacyStatus: 'unlisted'}});
const entry = (videoId, title, status) => ({snippet: {title, resourceId: {videoId}}, contentDetails: {videoId}, ...(status && {status})});

test('dump: every page of videos, playlists and playlist items, at most 50 ids per request', async () => {
  const videos = many(120, i => video(`v${i}`)), playlists = many(60, i => list(`p${i}`));
  const items = Object.fromEntries(playlists.map(p => [p.id, []]));
  items.UU = videos.map(v => entry(v.id, v.snippet.title));
  items.p1 = [...many(70, i => entry(`v${i}`, `Video v${i}`, {privacyStatus: 'private'})), entry('gone', 'Deleted video')];
  const g = google({videos, playlists, items}), dump = await youtube({action: 'dump'}, g.fetch);
  assert.deepEqual(dump.videos, videos);
  assert.deepEqual(dump.playlists.map(p => p.id), playlists.map(p => p.id));
  const {items: of1, ...p1} = dump.playlists[1];
  assert.deepEqual(p1, playlists[1]);
  assert.equal(of1.length, 71);
  assert.deepEqual(of1[0], {videoId: 'v0', title: 'Video v0', privacyStatus: 'private'});
  assert.equal(of1[70].title, 'Deleted video');
  assert.equal(of1[70].privacyStatus, undefined);
  assert.deepEqual(g.of('videos').map(r => r.q.id.split(',').length), [50, 50, 20]);
  assert.equal(g.of('videos')[0].q.part, 'snippet,status,paidProductPlacementDetails,localizations');
  assert.equal(g.of('playlists')[0].q.part, 'snippet,status,contentDetails,localizations');
  assert.deepEqual(g.of('token', 'POST').map(r => r.body),
    [{client_id: 'test-client', client_secret: 'test-secret', refresh_token: 'test-refresh', grant_type: 'refresh_token'}]);
});

test('dump with only: reads just these ids, with empty items', async () => {
  const g = google({videos: many(80, i => video(`v${i}`)), playlists: many(80, i => list(`p${i}`))});
  const ids = many(60, i => `v${i + 10}`);
  const dump = await youtube({action: 'dump', only: {videos: ids, playlists: many(60, i => `p${i}`)}}, g.fetch);
  assert.deepEqual(dump.videos.map(v => v.id), ids);
  assert.equal(dump.playlists.length, 60);
  assert.deepEqual(dump.playlists[0], {...list('p0'), items: []});
  assert.deepEqual(g.requests.map(r => r.name), ['token', 'videos', 'videos', 'playlists', 'playlists']);
});

const change = (id, part = 'status') => ({id, part, resource: {id, status: {privacyStatus: 'unlisted', embeddable: true}}});

test('update: sends the part and the resource unchanged', async () => {
  const g = google({}), v = change('v1', 'status,paidProductPlacementDetails'), p = change('p1');
  assert.deepEqual(await youtube({action: 'update', videos: [v], playlists: [p]}, g.fetch),
    {videos: [{id: 'v1', ok: true}], playlists: [{id: 'p1', ok: true}]});
  assert.deepEqual(g.requests.slice(1), [
    {method: 'PUT', name: 'videos', q: {part: 'status,paidProductPlacementDetails'}, body: v.resource},
    {method: 'PUT', name: 'playlists', q: {part: 'status'}, body: p.resource},
  ]);
});

test('update: one refused by YouTube comes back with its message, the others are still sent', async () => {
  const g = google({}, r => r.body?.id === 'v2' && refused(403, 'The request is not <b>allowed</b>.'));
  const res = await youtube({action: 'update', videos: ['v1', 'v2', 'v3'].map(id => change(id)), playlists: [change('p1')]}, g.fetch);
  assert.deepEqual(res, {
    videos: [{id: 'v1', ok: true}, {id: 'v2', ok: false, error: 'HTTP 403: The request is not <b>allowed</b>.'}, {id: 'v3', ok: true}],
    playlists: [{id: 'p1', ok: true}],
  });
});

test('update: one without an answer throws', async () => {
  const g = google({}, r => { if (r.body?.id === 'v2') throw new TypeError('fetch failed'); });
  await assert.rejects(youtube({action: 'update', videos: ['v1', 'v2', 'v3'].map(id => change(id)), playlists: []}, g.fetch), /fetch failed/);
  assert.equal(g.of('videos', 'PUT').length, 2);
});

const channelOf = n => { const videos = many(n, i => video(`v${i}`)); return {videos, items: {UU: videos.map(v => entry(v.id, v.snippet.title))}}; };
const secrets = /test-(secret|refresh|access)/;
const failure = async (before, body = {action: 'dump'}) => {
  const e = await youtube(body, google(channelOf(120), before).fetch).then(() => assert.fail('no error'), e => e);
  assert.doesNotMatch(e.message, secrets);
  return e.message;
};

test('dump: a page that fails throws, never a part of the list', async () => {
  const page2 = answer => r => r.name === 'playlistItems' && r.q.pageToken === '50' && answer();
  assert.match(await failure(page2(() => refused(403, 'Quota exceeded.'))), /playlistItems.*HTTP 403: Quota exceeded\./);
  assert.match(await failure(page2(() => new Response('<html>', {status: 502}))), /playlistItems.*HTTP 502/);
  assert.match(await failure(page2(() => new Response('<html>'))), /playlistItems.*HTTP 200/);
  assert.match(await failure(page2(() => { throw new TypeError('fetch failed'); })), /fetch failed/);
});

test('dump: a login without a channel gives a clear message', async () => {
  assert.match(await failure(r => r.name === 'channels' && json({})), /no YouTube channel.*youtube-login\.mjs/);
});

test('an expired login says to log in again, any other refused login says why', async () => {
  const token = (...answer) => r => r.name === 'token' && json(...answer);
  assert.match(await failure(token({error: 'invalid_grant', error_description: 'Token has been expired or revoked.'}, 400)),
    /expired or was revoked.*node scripts\/youtube-login\.mjs/);
  assert.match(await failure(token({error: 'invalid_client', error_description: 'The OAuth client was not found.'}, 401)), /invalid_client.*not found/);
  assert.match(await failure(r => r.name === 'token' && new Response('<html>', {status: 503})), /HTTP 503/);
});

test('a missing variable is named, with the place in the docs', async () => {
  const saved = process.env.YT_REFRESH_TOKEN, folder = process.cwd();
  delete process.env.YT_REFRESH_TOKEN;
  process.chdir(import.meta.dirname);  // a folder without .env
  try { assert.match(await failure(), /YT_REFRESH_TOKEN.*docs\/youtube-settings\.md, "One-time setup"/); }
  finally { process.chdir(folder); process.env.YT_REFRESH_TOKEN = saved; }
});
