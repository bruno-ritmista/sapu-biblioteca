// node --test scripts/backup-signs.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { backupSigns } from './backup-signs.mjs';

const url = 'https://db.example', key = 'public-key';

// Answers like Supabase for a bucket {file name: content}. Without the right key the list is empty, not an error.
function fakeBucket(images, extra = []) {
  return async (address, {method = 'GET', headers = {}} = {}) => {
    if (address === `${url}/storage/v1/object/list/signs` && method === 'POST') {
      const list = Object.entries(images).map(([name, content]) => ({name, id: 'id of ' + name, metadata: {size: content.length}}));
      return Response.json(headers.apikey === key ? [...list, ...extra] : []);
    }
    const name = decodeURIComponent(address.replace(`${url}/storage/v1/object/public/signs/`, ''));
    return name in images ? new Response(images[name]) : Response.json({error: 'not_found'}, {status: 400});
  };
}

// A backup folder holding these files, removed after the test
function folder(t, files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'backup-signs-'));
  t.after(() => fs.rmSync(dir, {recursive: true}));
  for (const [name, content] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), content);
  return dir;
}
const read = dir => Object.fromEntries(fs.readdirSync(dir).map(name => [name, fs.readFileSync(path.join(dir, name), 'utf8')]));

test('copies a new image, also into a folder that does not exist yet', async t => {
  const dir = path.join(folder(t, {}), 'backups', 'signs');
  await backupSigns({url, key, dir, fetchFn: fakeBucket({'Oxum.png': 'oxum', 'Two words.png': 'two'})});
  assert.deepEqual(read(dir), {'Oxum.png': 'oxum', 'Two words.png': 'two'});
});

test('updates a replaced image', async t => {
  const dir = folder(t, {'Oxum.png': 'old'});
  await backupSigns({url, key, dir, fetchFn: fakeBucket({'Oxum.png': 'new'})});
  assert.deepEqual(read(dir), {'Oxum.png': 'new'});
});

test('keeps an image that was deleted in the bucket', async t => {
  const dir = folder(t, {'Oxum.png': 'oxum', 'Gone.png': 'gone'});
  await backupSigns({url, key, dir, fetchFn: fakeBucket({'Oxum.png': 'oxum'})});
  assert.deepEqual(read(dir), {'Oxum.png': 'oxum', 'Gone.png': 'gone'});
});

test('keeps a renamed image once, under the new name', async t => {
  const dir = folder(t, {'Alegria.png': 'alegria', 'laroye.png': 'laroye'});
  await backupSigns({url, key, dir, fetchFn: fakeBucket({'Alegria-Oxum.png': 'alegria', 'Laroye.png': 'laroye'})});
  assert.deepEqual(read(dir), {'Alegria-Oxum.png': 'alegria', 'Laroye.png': 'laroye'});
});

// A checkout on Windows holds only one of two such names
test('removes an old name that differs only in upper/lower case, also if the image changed', async t => {
  const dir = folder(t, {'oxum.png': 'old'});
  await backupSigns({url, key, dir, fetchFn: fakeBucket({'Oxum.png': 'new'})});
  assert.deepEqual(read(dir), {'Oxum.png': 'new'});
});

test('succeeds and changes nothing when no image changed', async t => {
  const files = {'Oxum.png': 'oxum', 'Laroye.png': 'laroye'}, dir = folder(t, files);
  await backupSigns({url, key, dir, fetchFn: fakeBucket(files)});
  assert.deepEqual(read(dir), files);
});

// Every bucket also holds a new and a renamed image: they must not reach the folder either
const images = {'New.png': 'new', 'Alegria-Oxum.png': 'alegria'};
const good = fakeBucket(images);
const failing = {
  'the list is empty': [fakeBucket({}), /supabase\/library\.sql/],
  'the list is refused': [async () => Response.json({message: 'no'}, {status: 403}), /HTTP 403/],
  'a download fails': [async (a, o) => a.endsWith('New.png') ? new Response('', {status: 500}) : good(a, o), /New\.png.*HTTP 500/],
  'a download is incomplete': [async (a, o) => a.endsWith('New.png') ? new Response('ne') : good(a, o), /New\.png.*incomplete/],
  'the bucket has a folder': [fakeBucket(images, [{name: 'sub', id: null, metadata: null}]), /sub.*folder/],
  'a name is unsafe': [fakeBucket({...images, '../x.png': 'x'}), /\.\.\/x\.png.*file name/],
  'two names differ only in upper/lower case': [fakeBucket({...images, 'new.png': 'other'}), /New\.png.*new\.png.*upper\/lower case/],
};
for (const [reason, [fetchFn, message]] of Object.entries(failing))
  test(`fails and leaves the folder untouched when ${reason}`, async t => {
    const dir = folder(t, {'Alegria.png': 'alegria'});
    await assert.rejects(backupSigns({url, key, dir, fetchFn}), message);
    assert.deepEqual(read(dir), {'Alegria.png': 'alegria'});
    assert.ok(!fs.existsSync(path.join(dir, '..', 'x.png')));
  });
