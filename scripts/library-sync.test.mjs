// node --test scripts/library-sync.test.mjs (from the repo root)
// Runs apps-script/library-sync.js with made-up Google services.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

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

function run({videosFail, lastBackup = null} = {}) {
  const sent = [], files = [], props = {SUPABASE_URL: 'https://db.test', SUPABASE_KEY: 'key', SYNC_TOKEN: 'token', LAST_BACKUP: lastBackup};
  const pages = {  // two pages each
    lists: [[list('PL1', 'unlisted', 2), list('PL2', 'private', 2)], [list('PL3', 'public', 1), list('PL4', 'public', 0)]],
    videos: [[video('v1', 'unlisted'), video('v2', 'private')], [video('v3', 'public'), video('v4', 'privacyStatusUnspecified')]],
  };
  const page = (all, token) => ({items: all[token || 0], nextPageToken: token ? undefined : 1});
  const ctx = {
    YouTube: {
      Playlists: {list: (_, o) => page(pages.lists, o.pageToken)},
      Channels: {list: () => ({items: [{contentDetails: {relatedPlaylists: {uploads: 'UU'}}}]})},
      PlaylistItems: {list: (_, o) => {
        assert.equal(o.playlistId, 'UU');
        if (videosFail && o.pageToken) throw new Error('quota');
        return page(pages.videos, o.pageToken);
      }},
    },
    LockService: {getScriptLock: () => ({waitLock() {}, releaseLock() {}})},
    PropertiesService: {getScriptProperties: () => ({getProperty: k => props[k], setProperty: (k, v) => { props[k] = v; }})},
    UrlFetchApp: {fetch: (url, o) => {
      sent.push({url, key: o.headers.apikey, ...JSON.parse(o.payload)});
      return {getContentText: () => JSON.stringify(rows)};
    }},
    DriveApp: {getFoldersByName: () => ({hasNext: () => false}), createFolder: () => ({createFile: (...f) => files.push(f)})},
  };
  vm.runInNewContext(fs.readFileSync('apps-script/library-sync.js', 'utf8'), ctx);
  return {go: ctx.librarySync, sent, files};
}

test('sends every public and unlisted video and playlist, from all pages', () => {
  const {go, sent} = run();
  assert.equal(go(), '4 on YouTube, 2 drafts waiting, 1 published but missing on YouTube');
  assert.deepEqual(sent, [{url: 'https://db.test/rest/v1/rpc/library_sync', key: 'key', p_token: 'token', p_items: [
    {id: 'PL1', kind: 'playlist', title: 'T PL1', published: 'added'}, {id: 'PL3', kind: 'playlist', title: 'T PL3', published: 'added'},
    {id: 'v1', kind: 'video', title: 'T v1', published: 'published'}, {id: 'v3', kind: 'video', title: 'T v3', published: 'published'},
  ]}]);
});

test('a YouTube error halfway sends nothing: a partial list would mark the rest as missing', () => {
  const {go, sent} = run({videosFail: true});
  assert.throws(go, /quota/);
  assert.deepEqual(sent, []);
});

test('backs up once a week', () => {
  const first = run();
  first.go(); first.go();
  assert.equal(first.files.length, 1);
  assert.equal(JSON.parse(first.files[0][1]).length, rows.length);
  const days = n => String(Date.now() - n * 24 * 60 * 60 * 1000);
  for (const [ago, count] of [[6, 0], [8, 1]]) {
    const r = run({lastBackup: days(ago)});
    r.go();
    assert.equal(r.files.length, count);
  }
});
