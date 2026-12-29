// node --test scripts/youtube-api.test.mjs
// youtube(), for the settings scripts. The shared parts (login, all pages, errors) are tested in library-sync.test.mjs.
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
  for (const {q} of g.of('playlists')) assert.deepEqual([q.part, q.mine], ['snippet,status,contentDetails,localizations', 'true']);
  for (const {q} of g.of('playlistItems')) assert.equal(q.part, q.playlistId === 'UU' ? 'contentDetails' : 'snippet,status');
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
    videos: [{id: 'v1', ok: true}, {id: 'v2', ok: false, error: 'YouTube (videos): HTTP 403, The request is not <b>allowed</b>.'}, {id: 'v3', ok: true}],
    playlists: [{id: 'p1', ok: true}],
  });
});

test('update: one without an answer throws', async () => {
  const g = google({}, r => { if (r.body?.id === 'v2') throw new TypeError('fetch failed'); });
  await assert.rejects(youtube({action: 'update', videos: ['v1', 'v2', 'v3'].map(id => change(id)), playlists: []}, g.fetch), /YouTube \(videos\): no answer/);
  assert.equal(g.of('videos', 'PUT').length, 2);
});

const failure = async before => {
  const videos = many(120, i => video(`v${i}`));
  const g = google({videos, items: {UU: videos.map(v => entry(v.id, v.snippet.title))}}, before);
  const e = await youtube({action: 'dump'}, g.fetch).then(() => assert.fail('no error'), e => e);
  assert.doesNotMatch(e.message, /test-(secret|refresh|access)/);
  return e.message;
};

test('dump: a failed request for some of the videos throws, never a part of the list', async () => {
  assert.match(await failure(r => r.name === 'videos' && r.q.id.startsWith('v50,') && refused(403, 'Quota exceeded.')), /YouTube \(videos\): HTTP 403, Quota exceeded\./);
});

// An empty page, one without a list, then the rest
const GAPS = {'': {items: [entry('v0', 'first', {privacyStatus: 'public'})], nextPageToken: 'A'}, A: {items: [], nextPageToken: 'B'},
  B: {nextPageToken: 'C'}, C: {items: [entry('v1', 'last', {privacyStatus: 'public'})]}};

test("dump: gaps in one playlist's items are fine, an error there is not", async () => {
  const of = answer => google({videos: [video('v0')], playlists: [list('p1')], items: {UU: [entry('v0', 'first')]}}, r => r.q.playlistId === 'p1' && answer(r.q.pageToken ?? ''));
  const {playlists} = await youtube({action: 'dump'}, of(page => json(GAPS[page])).fetch);
  assert.deepEqual(playlists[0].items.map(i => i.title), ['first', 'last']);
  for (const [bad, message] of [[() => refused(403, 'Quota exceeded.'), /HTTP 403/], [() => new Response('<html>'), /can't be read/]])
    await assert.rejects(youtube({action: 'dump'}, of(page => page === 'C' ? bad() : json(GAPS[page])).fetch), message);
  let asked = 0;  // the same page again and again would use up the day's units
  await assert.rejects(youtube({action: 'dump'}, of(() => ++asked > 5 ? refused(403, 'Quota exceeded.') : json({items: [], nextPageToken: 'A'})).fetch), /same page/);
});

test('dump: gaps anywhere else throw, never a part of the list', async () => {
  for (const page of [{items: []}, {}]) {
    assert.match(await failure(r => r.q.playlistId === 'UU' && r.q.pageToken === '50' && json(page)), /YouTube \(playlistItems\)/);
    assert.match(await failure(r => r.name === 'playlists' && json(r.q.pageToken ? page : {items: [], nextPageToken: 'A'})), /YouTube \(playlists\)/);
  }
  assert.match(await failure(r => r.name === 'videos' && json({})), /YouTube \(videos\)/);
});

// unauthorized_client: .env has a new client, but still the login of the old one
for (const error of ['invalid_grant', 'unauthorized_client']) test(`a login that no longer works says how to log in again: ${error}`, async () => {
  assert.match(await failure(r => r.name === 'token' && json({error, error_description: 'Some reason.'}, 400)),
    new RegExp(`${error}[^]*node scripts/youtube-login\\.mjs write`));
});

test('a missing variable gives the place in the docs', async () => {
  const saved = process.env.YT_REFRESH_TOKEN, folder = process.cwd();
  delete process.env.YT_REFRESH_TOKEN;
  process.chdir(import.meta.dirname);  // a folder without .env
  try { assert.match(await failure(), /YT_REFRESH_TOKEN in \.env \(see "One-time setup" in docs\/youtube-settings\.md\)/); }
  finally { process.chdir(folder); process.env.YT_REFRESH_TOKEN = saved; }
});
