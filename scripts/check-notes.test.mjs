// node --test scripts/check-notes.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { check } from './check-notes.mjs';

const md = `| Arrangement | Sign | Notes |
|---|---|---|
| A | | https://drive.google.com/file/d/AAAAAAAAAAAA/view?usp=drive_link | Short A |
| B | | https://docs.google.com/spreadsheets/d/BBBBBBBBBBBB/edit#gid=1 |
| C | | https://drive.google.com/open?id=CCCCCCCCCCCC |
| D | | https://drive.google.com/file/d/DDDDDDDDDDDD/view |
| E | | https://drive.google.com/file/d/EEEEEEEEEEEE/view |
| F | | http://example.com/f.pdf | |
| G | | https://drive.google.com/drive/folders |
| H | | https://example.com/ok.pdf |
| I | | https://example.com/gone.pdf |
| J | x.png | | Short J |
| K | | https://drive.google.com/file/d/AAAAAAAAAAAA/view |
| L | | https://drive.usercontent.google.com/download?id=LLLLLLLLLLLL |
| M | | https://lh3.googleusercontent.com/somepicture |
| N | | https://drive.google.com/open?id=abc%23x |
`;
const sharing = {
  AAAAAAAAAAAA: {access: 'ANYONE_WITH_LINK', permission: 'VIEW'},
  BBBBBBBBBBBB: {access: 'ANYONE_WITH_LINK', permission: 'EDIT'},
  CCCCCCCCCCCC: {access: 'ANYONE', permission: 'COMMENT'},
  DDDDDDDDDDDD: {access: 'PRIVATE', permission: 'NONE'},
  EEEEEEEEEEEE: {error: 'no such file'},
  LLLLLLLLLLLL: {access: 'PRIVATE', permission: 'NONE'},
};
const fakeFetch = async url => url.startsWith('https://endpoint/')
  ? {ok: true, status: 200, json: async () => sharing}
  : {ok: !url.endsWith('gone.pdf'), status: url.endsWith('gone.pdf') ? 404 : 200};  // Google sign-in pages are 200

test('flags every bad link and only those', async () => {
  const errors = await check(md, 'https://endpoint/exec', fakeFetch);
  const bad = l => errors.some(e => e.includes(l));
  for (const l of ['BBBB', 'CCCC', 'DDDD', 'EEEE', 'f.pdf', 'folders', 'gone.pdf', 'LLLL', 'somepicture', 'abc%23x']) assert.ok(bad(l), l);
  for (const l of ['AAAA', 'ok.pdf']) assert.ok(!bad(l), l);
  assert.equal(errors.length, 10);
});

test('fails without endpoint when there are Google links', async () => {
  assert.match((await check(md, '', fakeFetch)).at(-1), /NOTES_SHARING_URL/);
});

test('fails when the endpoint answers the playlist list (wrong script deployed)', async () => {
  const old = async () => ({ok: true, status: 200, json: async () => []});
  assert.match((await check(md, 'https://endpoint/exec', old)).at(-1), /no sharing info/);
});

test('fails with its own message when the endpoint cannot be reached', async () => {
  const down = async url => { if (url.startsWith('https://endpoint/')) throw new TypeError('fetch failed'); return {ok: true}; };
  assert.match((await check(md, 'https://endpoint/exec', down)).at(-1), /no sharing info \(no answer\)/);
});

test('keeps the endpoint query and encodes the ids', async () => {
  let asked;
  const spy = async url => { asked = new URL(url); return {ok: true, status: 200, json: async () => sharing}; };
  await check(md, 'https://endpoint/exec?v=1', spy);
  assert.equal(asked.searchParams.get('v'), '1');
  assert.equal(asked.searchParams.get('ids').split(',').length, 6);
});
