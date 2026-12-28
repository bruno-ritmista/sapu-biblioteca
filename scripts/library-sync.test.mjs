// node --test scripts/library-sync.test.mjs (from the repo root)
// The YouTube sync and its login, with made-up answers from Google and the database.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { librarySync } from './library-sync.mjs';
import { login } from './youtube-login.mjs';

const item = (id, privacyStatus, more) => ({id, status: {privacyStatus}, snippet: {title: 'T ' + id, publishedAt: 'added'}, ...more});
const list = (id, status, itemCount) => item(id, status, {contentDetails: {itemCount}});
const video = (id, status) => item('row', status, {snippet: {title: 'T ' + id, publishedAt: 'added'}, contentDetails: {videoId: id, videoPublishedAt: 'published'}});

// the table as the database answers it: only the second row is published and missing
const rows = [
  {status: 'draft', youtube_id: 'v1', on_youtube: true},
  {status: 'published', youtube_id: 'gone1', on_youtube: false},
  {status: 'published', youtube_id: 'v3', on_youtube: true},
  {status: 'published', youtube_id: null, on_youtube: false},  // confirmed: the maintainer removed the id
  {status: 'hidden', youtube_id: 'gone2', on_youtube: false},  // confirmed: hidden
  {status: 'draft', youtube_id: 'gone3', on_youtube: false},
];

// What each address answers. Lists have two pages: the second one is asked for with pageToken=2.
const ANSWERS = {
  'oauth2.googleapis.com/token': {access_token: 'access', expires_in: 3599, token_type: 'Bearer'},
  'www.googleapis.com/youtube/v3/channels': {items: [{contentDetails: {relatedPlaylists: {uploads: 'UU'}}}]},
  'www.googleapis.com/youtube/v3/playlists': {items: [list('PL1', 'unlisted', 2), list('PL2', 'private', 2)], nextPageToken: '2'},
  'www.googleapis.com/youtube/v3/playlists 2': {items: [list('PL3', 'public', 1), list('PL4', 'public', 0)]},
  'www.googleapis.com/youtube/v3/playlistItems': {items: [video('v1', 'unlisted'), video('v2', 'private')], nextPageToken: '2'},
  'www.googleapis.com/youtube/v3/playlistItems 2': {items: [video('v3', 'public'), video('v4', 'privacyStatusUnspecified')]},
  'db.test/rest/v1/rpc/library_sync': rows,
};
const ENV = {YT_CLIENT_ID: 'client', YT_CLIENT_SECRET: 'secret', YT_REFRESH_TOKEN: 'refresh', SYNC_TOKEN: 'token'};

// changed: other answers, by the end of the address. A Response is given as it is, anything else as JSON.
function run(changed = {}, env = ENV) {
  const sent = [];
  const fetchFn = async (address, {headers, body} = {}) => {
    const {host, pathname, searchParams: q} = new URL(address);
    const key = host + pathname + (q.has('pageToken') ? ' ' + q.get('pageToken') : '');
    if (host === 'db.test') sent.push({key: headers.apikey, ...JSON.parse(body)});
    else if (host === 'www.googleapis.com') {
      assert.equal(headers.Authorization, 'Bearer access');
      if (pathname.endsWith('/playlistItems')) assert.equal(q.get('playlistId'), 'UU');
      else assert.equal(q.get('mine'), 'true');
    } else assert.deepEqual(Object.fromEntries(body), {client_id: 'client', client_secret: 'secret', refresh_token: 'refresh', grant_type: 'refresh_token'});
    const other = Object.keys(changed).find(k => key.endsWith('/' + k));
    const answer = other ? changed[other] : ANSWERS[key];
    return answer instanceof Response ? answer : Response.json(answer);
  };
  return {go: () => librarySync({url: 'https://db.test', key: 'key', env, fetchFn}), sent};
}

test('sends every public and unlisted video and playlist, from all pages', async () => {
  const {go, sent} = run();
  assert.equal(await go(), '4 on YouTube, 2 drafts waiting, 1 published but missing on YouTube');
  assert.deepEqual(sent, [{key: 'key', p_token: 'token', p_items: [
    {id: 'PL1', kind: 'playlist', title: 'T PL1', published: 'added'}, {id: 'PL3', kind: 'playlist', title: 'T PL3', published: 'added'},
    {id: 'v1', kind: 'video', title: 'T v1', published: 'published'}, {id: 'v3', kind: 'video', title: 'T v3', published: 'published'},
  ]}]);
});

// A partial list would mark the rest as missing
const GONE = {error: {code: 404, message: 'The playlist cannot be found.', errors: [{reason: 'playlistNotFound', message: 'x', domain: 'youtube.playlistItem'}]}};
for (const [name, changed, message] of [
  ['an error on the second page', {'playlistItems 2': Response.json(GONE, {status: 404})}, /^YouTube \(playlistItems\): HTTP 404, playlistNotFound, The playlist cannot be found\.$/],
  ['unreadable text with HTTP 200', {playlists: new Response('<html>T PL1')}, /^YouTube \(playlists\): HTTP 200, the answer can't be read$/],
  ['an answer without a list', {'playlists 2': {kind: 'youtube#playlistListResponse'}}, /^YouTube \(playlists\): the answer has no list of items$/],
  ['no videos', {playlistItems: {items: []}}, /no videos/],
  ['no playlists', {playlists: {items: []}}, /no playlists/],
  ['only private videos', {playlistItems: {items: [video('v2', 'private')]}}, /no videos/],
  ['a login without a channel', {channels: {kind: 'youtube#channelListResponse'}}, /no YouTube channel/],
  ['a refused login', {token: Response.json({error: 'invalid_grant', error_description: 'Token has been expired or revoked.'}, {status: 400})},
    /^The Google login: HTTP 400, invalid_grant, Token has been expired or revoked\.$/],
  ['a login answer without a token', {token: {}}, /^The Google login: the answer has no access token$/],
]) test(`leaves the database alone: ${name}`, async () => {
  const {go, sent} = run(changed);
  await assert.rejects(go(), {message});
  assert.deepEqual(sent, []);
});

test('names the missing settings before anything is asked', async () => {
  const {go, sent} = run({token: Response.error()}, {...ENV, YT_CLIENT_SECRET: '', SYNC_TOKEN: undefined});
  await assert.rejects(go(), {message: /^Not set: YT_CLIENT_SECRET, SYNC_TOKEN\b/});
  assert.deepEqual(sent, []);
});

const REFUSED = {code: 'P0001', message: 'invalid token', details: 'T PL1 (v1)', hint: 'T PL3'};
for (const [name, answer, message] of [
  ['refuses the call', Response.json(REFUSED, {status: 400}), 'The database refused the list: HTTP 400, P0001, invalid token'],
  ['breaks off with an error', new Response('T PL1 (v1)', {status: 502}), 'The database refused the list: HTTP 502'],
  ['answers with broken text', new Response('[{"youtube_title": "T PL1'), "The database's answer is not a list"],
  ['answers with something else', {youtube_title: 'T PL1'}, "The database's answer is not a list"],
]) test(`fails without titles or ids in the error if the database ${name}`, async () => {
  await assert.rejects(run({library_sync: answer}).go(), {message});
});

const READ = 'https://www.googleapis.com/auth/youtube.readonly';

// Logs in with a stand-in for the browser, which comes back to the script's own server, and for Google's
// token address. back: changes what Google adds to the way back.
async function logIn({scope = READ, back = {}} = {}) {
  const asked = [];
  let way, browser;
  const result = await login({
    clientId: 'client', clientSecret: 'secret',
    open: address => {
      way = Object.fromEntries(new URL(address).searchParams);
      browser = fetch(way.redirect_uri + '/favicon.ico').then(icon => {
        assert.equal(icon.status, 404);
        return fetch(way.redirect_uri + '/?' + new URLSearchParams({state: way.state, code: 'code', ...back}));
      });
    },
    fetchFn: async (_, {body}) => { asked.push(Object.fromEntries(body)); return Response.json({access_token: 'access', refresh_token: 'refresh', scope}); },
  }).catch(error => ({error}));
  return {...result, way, asked, page: await browser};
}

test('login: asks for reading only, and proves to be the one that asked', async () => {
  const {accessToken, refreshToken, way, asked, page} = await logIn();
  assert.deepEqual({accessToken, refreshToken}, {accessToken: 'access', refreshToken: 'refresh'});
  assert.equal(page.status, 200);
  assert.deepEqual([way.scope, way.access_type, way.prompt, way.code_challenge_method], [READ, 'offline', 'consent', 'S256']);
  const [{code_verifier, ...rest}] = asked;
  assert.deepEqual(rest, {client_id: 'client', client_secret: 'secret', code: 'code', grant_type: 'authorization_code', redirect_uri: way.redirect_uri});
  assert.equal(crypto.createHash('sha256').update(code_verifier).digest('base64url'), way.code_challenge);
});

test('login: an answer with a wrong state is refused', async () => {
  const {error, asked} = await logIn({back: {state: 'other'}});
  assert.match(error?.message ?? '', /state/);
  assert.deepEqual(asked, []);
});

test('login: a refusal in the browser gives a clear message', async () => {
  const {error, asked} = await logIn({back: {error: 'access_denied'}});
  assert.match(error?.message ?? '', /access_denied/);
  assert.deepEqual(asked, []);
});

for (const scope of [`${READ} https://www.googleapis.com/auth/youtube`, 'https://www.googleapis.com/auth/youtube', ''])
  test(`login: refused unless it can only read: "${scope}"`, async () => {
    const {error} = await logIn({scope});
    assert.match(error?.message ?? '', /only read/);
  });
