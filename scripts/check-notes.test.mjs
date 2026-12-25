// node --test scripts/check-notes.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { check } from './check-notes.mjs';

// the id doubles as the expected verdict: bad-... must be reported, ok-... must not
const entries = [
  ['ok-drive', 'https://drive.google.com/file/d/AAAAAAAAAAAA/view?usp=drive_link'],
  ['bad-editor', 'https://docs.google.com/spreadsheets/d/BBBBBBBBBBBB/edit#gid=1'],
  ['bad-commenter', 'https://drive.google.com/open?id=CCCCCCCCCCCC'],
  ['bad-private', 'https://drive.google.com/file/d/DDDDDDDDDDDD/view'],
  ['bad-missing', 'https://drive.google.com/file/d/EEEEEEEEEEEE/view'],
  ['bad-http', 'http://example.com/f.pdf'],
  ['bad-folder', 'https://drive.google.com/drive/folders'],
  ['ok-pdf', 'https://example.com/ok.pdf'],
  ['bad-gone', 'https://example.com/gone.pdf'],
  ['ok-none', null],
  ['ok-cleared', ''],
  ['ok-same-file', 'https://drive.google.com/file/d/AAAAAAAAAAAA/view'],
  ['bad-usercontent', 'https://drive.usercontent.google.com/download?id=LLLLLLLLLLLL'],
  ['bad-picture', 'https://lh3.googleusercontent.com/somepicture'],
  ['bad-id', 'https://drive.google.com/open?id=abc%23x'],
  // [id, notes link, audio link, lyrics link]
  ['ok-audio', null, 'https://drive.google.com/file/d/AAAAAAAAAAAA/view'],
  ['bad-audio', null, 'https://drive.google.com/file/d/FFFFFFFFFFFF/view'],
  ['bad-audio-only', 'https://drive.google.com/file/d/AAAAAAAAAAAA/view', 'https://drive.google.com/file/d/GGGGGGGGGGGG/view'],
  ['ok-lyrics', null, null, 'https://drive.google.com/file/d/AAAAAAAAAAAA/view'],
  ['bad-lyrics', null, null, 'https://drive.google.com/file/d/HHHHHHHHHHHH/view'],
  ['bad-lyrics-only', 'https://drive.google.com/file/d/AAAAAAAAAAAA/view', null, 'https://drive.google.com/file/d/IIIIIIIIIIII/view'],
].map(([id, notes_url, audio_url = null, lyrics_url = null]) => ({id, notes_url, audio_url, lyrics_url}));
const sharing = {
  AAAAAAAAAAAA: {access: 'ANYONE_WITH_LINK', permission: 'VIEW'},
  BBBBBBBBBBBB: {access: 'ANYONE_WITH_LINK', permission: 'EDIT'},
  CCCCCCCCCCCC: {access: 'ANYONE', permission: 'COMMENT'},
  DDDDDDDDDDDD: {access: 'PRIVATE', permission: 'NONE'},
  EEEEEEEEEEEE: {error: 'no such file'},
  FFFFFFFFFFFF: {access: 'PRIVATE', permission: 'NONE'},
  GGGGGGGGGGGG: {access: 'ANYONE_WITH_LINK', permission: 'EDIT'},
  HHHHHHHHHHHH: {access: 'PRIVATE', permission: 'NONE'},
  IIIIIIIIIIII: {access: 'ANYONE_WITH_LINK', permission: 'EDIT'},
  LLLLLLLLLLLL: {access: 'PRIVATE', permission: 'NONE'},
};
const fakeFetch = async url => url.startsWith('https://endpoint/')
  ? {ok: true, status: 200, json: async () => sharing}
  : {ok: !url.endsWith('gone.pdf'), status: url.endsWith('gone.pdf') ? 404 : 200};  // Google sign-in pages are 200

test('flags every bad link and only those', async () => {
  const errors = await check(entries, 'https://endpoint/exec', fakeFetch);
  assert.deepEqual(errors.map(e => e.match(/entry (\S+)$/)[1]).sort(), entries.map(e => e.id).filter(i => i.startsWith('bad')).sort());
  assert.ok(!/google|example/.test(errors.join().replaceAll('Google', '')), 'no links in the public log');
  assert.deepEqual(errors.filter(e => e.endsWith('bad-audio-only')), ['shared as EDIT, must be Viewer only: audio of entry bad-audio-only']);
  assert.deepEqual(errors.filter(e => e.endsWith('bad-lyrics-only')), ['shared as EDIT, must be Viewer only: lyrics of entry bad-lyrics-only']);
  assert.ok(errors.some(e => e.endsWith('lyrics of entry bad-lyrics')));
  assert.ok(errors.some(e => e.endsWith('notes of entry bad-editor')));
});

test('fails without endpoint when there are Google links', async () => {
  assert.match((await check(entries, '', fakeFetch)).at(-1), /NOTES_SHARING_URL/);
});

test('fails when the endpoint answers the playlist list (wrong script deployed)', async () => {
  const old = async () => ({ok: true, status: 200, json: async () => []});
  assert.match((await check(entries, 'https://endpoint/exec', old)).at(-1), /no sharing info/);
});

test('fails with its own message when the endpoint cannot be reached', async () => {
  const down = async url => { if (url.startsWith('https://endpoint/')) throw new TypeError('fetch failed'); return {ok: true}; };
  assert.match((await check(entries, 'https://endpoint/exec', down)).at(-1), /no sharing info \(no answer\)/);
});

test('keeps the endpoint query and encodes the ids', async () => {
  let asked;
  const spy = async url => { asked = new URL(url); return {ok: true, status: 200, json: async () => sharing}; };
  await check(entries, 'https://endpoint/exec?v=1', spy);
  assert.equal(asked.searchParams.get('v'), '1');
  assert.equal(asked.searchParams.get('ids').split(',').length, 10);
});

test('asks for more than 100 files in several requests', async () => {
  const many = Array.from({length: 101}, (_, i) => ({id: 'ok-' + i, notes_url: `https://drive.google.com/file/d/file-number-${i}/view`}));
  // like the endpoint: only the first 100 ids get an answer
  const capped = async url => ({ok: true, status: 200, json: async () => Object.fromEntries(
    new URL(url).searchParams.get('ids').split(',').slice(0, 100).map(id => [id, {access: 'ANYONE_WITH_LINK', permission: 'VIEW'}]))});
  assert.deepEqual(await check(many, 'https://endpoint/exec', capped), []);
});
