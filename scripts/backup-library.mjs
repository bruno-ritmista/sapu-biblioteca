// Saves the library's tables (entries of every status, news, schools) encrypted to backups/library.json.gpg (issue #62).
// Exit 1, and the last backup stays, if the answer is not complete or can't be encrypted.
//  - encrypted for backups/library-public-key.asc: only the owner's private key opens it, and that is not at GitHub
//  - nothing changed since the last backup: writes nothing
// The repo and the run log are public. So the readable text never goes into a file, and messages hold only counts and
// the HTTP status: never titles, links, ids or anything else from the answer.
// Run by .github/workflows/backup-signs.yml, which commits the result.
// Usage, in the repo folder, with the token in the environment variable LIBRARY_BACKUP_TOKEN: node scripts/backup-library.mjs
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { pathToFileURL } from 'node:url';

// Returns the counts {entries, drafts, hidden, news, schools} and saved: false if nothing had changed.
export async function backupLibrary({url, key, token, dir, fetchFn = fetch}) {
  if (!token) throw new Error('LIBRARY_BACKUP_TOKEN is not set');
  const [publicKey, backup, fingerprintFile] = ['library-public-key.asc', 'library.json.gpg', 'library.fingerprint'].map(name => path.join(dir, name));
  const res = await fetchFn(`${url}/rest/v1/rpc/library_backup`, {
    method: 'POST',
    headers: {apikey: key, 'Content-Type': 'application/json'},
    body: JSON.stringify({p_token: token}),
  });
  if (!res.ok) throw new Error(`the database refused the request (HTTP ${res.status}). Is the token wrong, or the function library_backup missing? See supabase/library.sql`);
  let data;
  try { data = await res.json(); }
  catch { throw new Error('the answer is not complete JSON'); }  // without the original message: it quotes the answer
  for (const name of ['entries', 'news', 'schools'])
    if (!Array.isArray(data?.[name])) throw new Error(`the answer has no list "${name}"`);
  for (const name of ['entries', 'schools'])
    if (!data[name].length) throw new Error(`the list "${name}" is empty`);
  const text = JSON.stringify(data, null, 1);
  const number = status => data.entries.filter(entry => entry.status === status).length;
  const counts = {entries: data.entries.length, drafts: number('draft'), hidden: number('hidden'), news: data.news.length, schools: data.schools.length};

  // gpg's output differs every time, so this tells whether something changed: the content, or the key it is for.
  // Keyed with the token: with a plain hash, anyone could check guesses about the content
  const fingerprint = createHmac('sha256', token).update(fs.readFileSync(publicKey)).update(text).digest('hex');
  if (fs.existsSync(backup) && fs.existsSync(fingerprintFile) && fs.readFileSync(fingerprintFile, 'utf8').trim() === fingerprint)
    return {...counts, saved: false};

  const gpg = spawnSync('gpg', ['--batch', '--quiet', '--trust-model', 'always', '--recipient-file', publicKey, '--encrypt'],
    {input: text, maxBuffer: Infinity});
  // gpg's own message names only the key
  if (gpg.status !== 0 || !gpg.stdout.length) throw new Error(`gpg could not encrypt: ${gpg.error?.code ?? String(gpg.stderr).trim().replace(/\s+/g, ' ')}`);
  fs.writeFileSync(backup, gpg.stdout);
  fs.writeFileSync(fingerprintFile, fingerprint + '\n');  // last: if it is missing or old, the next run saves again
  return {...counts, saved: true};
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const page = fs.readFileSync('site/index.html', 'utf8');
  const get = name => page.match(new RegExp(`^const ${name} = '(.*)';`, 'm'))[1];
  try {
    const c = await backupLibrary({url: get('SUPABASE_URL'), key: get('SUPABASE_KEY'), token: process.env.LIBRARY_BACKUP_TOKEN, dir: 'backups'});
    console.log(`${c.entries} entries (${c.drafts} drafts, ${c.hidden} hidden), ${c.news} news, ${c.schools} schools: ${c.saved ? 'saved' : 'unchanged since the last backup'}`);
  } catch (e) {
    console.log(`::error::Backup of the library's tables: ${e.message}`);
    process.exitCode = 1;
  }
}
