// node --test scripts/backup-library.test.mjs   (needs gpg: on Windows, run it in Git Bash)
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { backupLibrary } from './backup-library.mjs';

const url = 'https://db.example', key = 'public-key', token = 'backup-token';
const data = {
  entries: [
    {id: 'id-1', status: 'published', youtube_title: 'Testschule 2026 - Break Agogô'},
    {id: 'id-2', status: 'draft', youtube_title: 'Secret draft'},
    {id: 'id-3', status: 'hidden', youtube_title: 'Secret hidden'},
  ],
  news: [{id: 1, text: 'Made-up news'}],
  schools: [{name: 'Testschule'}],
};

// Throwaway keys. The script itself gets an empty keyring, as on GitHub: never the keyring of whoever runs the tests
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'backup-library-'));
// The gpg of Git Bash knows C:\x only as /c/x
const home = name => {
  fs.mkdirSync(path.join(tmp, name), {mode: 0o700});
  return path.join(tmp, name).replace(/^([A-Z]):/i, (_, drive) => '/' + drive.toLowerCase()).replaceAll('\\', '/');
};
const env = {...process.env, GNUPGHOME: home('keys')};
process.env.GNUPGHOME = home('empty');
const gpg = (args, input) => execFileSync('gpg', ['--batch', '--quiet', ...args], {env, input, stdio: ['pipe', 'pipe', 'ignore']});
const newKey = name => {
  gpg(['--passphrase', '', '--quick-generate-key', name, 'default', 'default', 'never']);
  return gpg(['--armor', '--export', name]);
};
after(() => {
  execFileSync('gpgconf', ['--kill', 'gpg-agent'], {env});
  fs.rmSync(tmp, {recursive: true, maxRetries: 5});
});
const publicKey = newKey('first'), otherKey = newKey('second');

// Answers like Supabase: the function's result, or an error for a wrong token
const database = answer => async (address, {method, headers, body}) =>
  address === `${url}/rest/v1/rpc/library_backup` && method === 'POST' && headers.apikey === key && JSON.parse(body).p_token === token
    ? Response.json(answer)
    : Response.json({code: 'P0001', message: 'invalid token'}, {status: 400});

let folders = 0;
function folder() {
  const dir = path.join(tmp, `backups-${folders++}`);
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, 'library-public-key.asc'), publicKey);
  return dir;
}
const read = dir => Object.fromEntries(fs.readdirSync(dir).map(name => [name, fs.readFileSync(path.join(dir, name), 'latin1')]));
const open = dir => JSON.parse(gpg(['--decrypt'], fs.readFileSync(path.join(dir, 'library.json.gpg'))));

test('saves everything encrypted, and the private key opens it again', async () => {
  const dir = folder();
  await backupLibrary({url, key, token, dir, fetchFn: database(data)});
  assert.deepEqual(open(dir), data);
  assert.deepEqual(Object.keys(read(dir)).sort(), ['library-public-key.asc', 'library.fingerprint', 'library.json.gpg']);
  for (const content of Object.values(read(dir))) assert.doesNotMatch(content, /Secret|Testschule|Made-up/);
});

test('writes nothing when nothing changed', async () => {
  const dir = folder(), run = () => backupLibrary({url, key, token, dir, fetchFn: database(data)});
  assert.equal((await run()).saved, true);
  const before = read(dir);
  assert.equal((await run()).saved, false);
  assert.deepEqual(read(dir), before);
});

const changes = {
  'an entry changed': () => ({...data, entries: data.entries.with(1, {...data.entries[1], status: 'published'})}),
  'the news changed': () => ({...data, news: []}),  // and no news at all is fine
  'a school was added': () => ({...data, schools: [...data.schools, {name: 'Neue Schule'}]}),
  'the public key changed': dir => { fs.writeFileSync(path.join(dir, 'library-public-key.asc'), otherKey); return data; },
  'the encrypted file is missing': dir => { fs.rmSync(path.join(dir, 'library.json.gpg')); return data; },
};
for (const [reason, change] of Object.entries(changes))
  test(`saves again when ${reason}`, async () => {
    const dir = folder();
    await backupLibrary({url, key, token, dir, fetchFn: database(data)});
    const before = read(dir)['library.json.gpg'], now = change(dir);
    assert.equal((await backupLibrary({url, key, token, dir, fetchFn: database(now)})).saved, true);
    assert.notEqual(read(dir)['library.json.gpg'], before);
    assert.deepEqual(open(dir), now);
  });

// Every answer also holds a new entry: it must not reach the files either, and nothing from it the public log
const more = {...data, entries: [...data.entries, {id: 'id-4', status: 'draft', youtube_title: 'Secret new'}]};
const answer = (text, status = 200) => async () => new Response(text, {status});
const failing = {
  'the token is wrong': [{token: 'wrong'}, /HTTP 400.*token/],
  'the token is missing': [{token: undefined}, /LIBRARY_BACKUP_TOKEN/],
  'the request is refused': [{fetchFn: answer(JSON.stringify({message: 'Secret', details: 'Secret', hint: 'id-4'}), 500)}, /HTTP 500/],
  'the answer is cut off': [{fetchFn: answer(JSON.stringify(more).slice(0, -30))}, /not complete/],
  'the answer is not JSON': [{fetchFn: answer('Secret')}, /not complete/],
  'the answer is empty': [{fetchFn: answer('null')}, /"entries"/],
  'the entries are missing': [{fetchFn: database({...more, entries: undefined})}, /"entries"/],
  'the news are missing': [{fetchFn: database({...more, news: undefined})}, /"news"/],
  'the schools are missing': [{fetchFn: database({...more, schools: undefined})}, /"schools"/],
  'a list is something else': [{fetchFn: database({...more, news: 'Secret'})}, /"news"/],
  'there are no entries': [{fetchFn: database({...more, entries: []})}, /"entries"/],
  'there are no schools': [{fetchFn: database({...more, schools: []})}, /"schools"/],
  'the public key is unusable': [{publicKey: 'not a key'}, /gpg/],
};
for (const [reason, [{publicKey: badKey, ...options}, message]] of Object.entries(failing))
  test(`fails and keeps the last backup when ${reason}`, async () => {
    const dir = folder();
    await backupLibrary({url, key, token, dir, fetchFn: database(data)});
    if (badKey) fs.writeFileSync(path.join(dir, 'library-public-key.asc'), badKey);
    const before = read(dir);
    await assert.rejects(backupLibrary({url, key, token, dir, fetchFn: database(more), ...options}), e => {
      assert.match(e.message, message);
      assert.doesNotMatch(e.message, /Secret|Testschule|Made-up|id-\d/);
      return true;
    });
    assert.deepEqual(read(dir), before);
  });
