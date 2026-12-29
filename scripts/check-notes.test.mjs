// node --test scripts/check-notes.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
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
// what the Drive API answers to somebody who only has a key, by the file's role
const KEY = 'made-up-key';
const answer = (status, body) => ({ok: status === 200, status, json: async () => body});
const can = (canComment, canEdit) => answer(200, {capabilities: {canComment, canEdit}});
const viewer = can(false, false), commenter = can(true, false), editor = can(true, true);
const notFound = id => answer(404, {error: {code: 404, message: `File not found: ${id}.`, errors: [{reason: 'notFound', message: `File not found: ${id}.`}]}});
const files = {AAAAAAAAAAAA: viewer, BBBBBBBBBBBB: editor, CCCCCCCCCCCC: commenter, GGGGGGGGGGGG: editor, IIIIIIIIIIII: editor};  // others: private or deleted
const API = 'https://www.googleapis.com/drive/v3/files/';
const fileId = url => new URL(url).pathname.split('/').pop();
// drive: what the Drive API answers for a file id
const fakeFetch = (drive = id => files[id] ?? notFound(id)) => async (url, options) => url.startsWith(API)
  ? drive(fileId(url), url, options)
  : answer(url.endsWith('gone.pdf') ? 404 : 200);  // Google sign-in pages are 200

test('flags every bad link and only those', async () => {
  const errors = await check(entries, KEY, fakeFetch());
  assert.deepEqual(errors.map(e => e.match(/entry (\S+)$/)?.[1]).sort(), entries.map(e => e.id).filter(i => i.startsWith('bad')).sort());
  assert.ok(!/google|example|made-up-key|[A-Z]{12}/.test(errors.join().replaceAll('Google', '')), 'no links, file ids or key in the public log');
  assert.deepEqual(errors.filter(e => e.endsWith('bad-audio-only')), ['shared as EDIT, must be Viewer only: audio of entry bad-audio-only']);
  assert.deepEqual(errors.filter(e => e.endsWith('bad-lyrics-only')), ['shared as EDIT, must be Viewer only: lyrics of entry bad-lyrics-only']);
  assert.deepEqual(errors.filter(e => e.endsWith('bad-commenter')), ['shared as COMMENT, must be Viewer only: notes of entry bad-commenter']);
  assert.deepEqual(errors.filter(e => e.endsWith('bad-private')), ['not reachable (private or deleted, needs "Anyone with the link"): notes of entry bad-private']);
  assert.ok(errors.some(e => e.endsWith('lyrics of entry bad-lyrics')));
  assert.ok(errors.some(e => e.endsWith('notes of entry bad-editor')));
});

test('asks for each file once, with the key only in the header', async () => {
  const asked = [];
  await check(entries, KEY, fakeFetch((id, url, {headers}) => { asked.push({id, url, headers}); return viewer; }));
  assert.ok(asked.every(a => a.headers['X-Goog-Api-Key'] === KEY && !a.url.includes(KEY)));
  assert.deepEqual(asked.map(a => a.id).sort(), ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'L'].map(c => c.repeat(12)));
});

test('asks for both rights, also of files in shared drives', async () => {
  let asked;
  await check(entries, KEY, fakeFetch((id, url) => { asked = new URL(url).searchParams; return viewer; }));
  assert.equal(asked.get('fields'), 'capabilities(canEdit,canComment)');
  assert.equal(asked.get('supportsAllDrives'), 'true');  // without it, files in a shared drive answer 404
});

test('without a key: its own message, keeps earlier errors, blames no entry', async () => {
  const two = [{id: 'e0', notes_url: 'http://example.com/f.pdf'}, {id: 'e1', notes_url: 'https://drive.google.com/file/d/BBBBBBBBBBBB/view'}];
  assert.deepEqual(await check(two, '', fakeFetch()),
    ['malformed (must be an https:// link): notes of entry e0', 'DRIVE_API_KEY is not set: cannot check Google sharing']);
});

// A problem with the key or with Google says nothing about an entry, and must never pass as fine
const refused = (status, reason, detail) => answer(status, {error: {code: status, message: 'About AAAAAAAAAAAA, made-up-key',
  errors: [{reason}], details: detail && [{reason: detail}]}});
for (const [name, drive, message] of [
  ['a wrong key', () => refused(400, 'badRequest', 'API_KEY_INVALID'), 'HTTP 400, API_KEY_INVALID'],
  ['a refused key', () => refused(403, 'forbidden'), 'HTTP 403, forbidden'],
  ['a reason that is no short code', () => refused(403, 'About AAAAAAAAAAAA'), 'HTTP 403'],
  ['no answer', () => { throw new TypeError('fetch failed'); }, 'no answer'],
  ['a server error', () => ({ok: false, status: 500, json: async () => JSON.parse('<html>')}), 'HTTP 500'],
  ['an unreadable answer', () => ({ok: true, status: 200, json: async () => JSON.parse('<html>')}), 'HTTP 200'],
  ['an empty answer', () => answer(200, {}), 'HTTP 200'],
  ['an answer without canComment', () => answer(200, {capabilities: {canEdit: false}}), 'HTTP 200'],
  ['an answer without canEdit', () => answer(200, {capabilities: {canComment: false}}), 'HTTP 200'],
]) test(`${name}: its own message, blames no entry`, async () => {
  const three = ['CCCCCCCCCCCC', 'AAAAAAAAAAAA', 'BBBBBBBBBBBB'].map((id, i) => ({id: 'e' + i, notes_url: `https://drive.google.com/file/d/${id}/view`}));
  // only the second file gets the bad answer: what was found before stays, the third is not asked
  assert.deepEqual(await check(three, KEY, fakeFetch(id => id === 'AAAAAAAAAAAA' ? drive() : files[id])),
    ['shared as COMMENT, must be Viewer only: notes of entry e0', `Google Drive gave no sharing info (${message})`]);
});

test('passes on the resourcekey of a link, but only a well-formed one', async () => {
  const sent = {};
  const drive = fakeFetch((id, url, {headers}) => { sent[id] = headers['X-Goog-Drive-Resource-Keys']; return viewer; });
  const links = ['AAAAAAAAAAAA/view?usp=sharing&resourcekey=0-aB_c&x=1', 'BBBBBBBBBBBB/view?resourcekey=0-a%0Ab,x/y', 'CCCCCCCCCCCC/view'];
  assert.deepEqual(await check(links.map((l, id) => ({id, notes_url: 'https://drive.google.com/file/d/' + l})), KEY, drive), []);
  assert.deepEqual(sent, {AAAAAAAAAAAA: 'AAAAAAAAAAAA/0-aB_c', BBBBBBBBBBBB: undefined, CCCCCCCCCCCC: undefined});
});

test('the script itself ends with exit code 1 on errors', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'check-notes-'));
  t.after(() => fs.rmSync(dir, {recursive: true}));
  const file = path.join(dir, 'entries.json');
  fs.writeFileSync(file, JSON.stringify([{id: 'e0', notes_url: 'https://drive.google.com/file/d/AAAAAAAAAAAA/view'}]));
  const script = fileURLToPath(new URL('./check-notes.mjs', import.meta.url));
  const run = spawnSync(process.execPath, [script, file], {env: {}, encoding: 'utf8'});  // no key: asks nobody
  assert.equal(run.stdout, '::error::Link check: DRIVE_API_KEY is not set: cannot check Google sharing\n');
  assert.equal(run.status, 1);
});
