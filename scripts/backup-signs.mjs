// Copies the hand-sign images from the Supabase bucket "signs" to backups/signs/ (issue #59). Exit 1, and nothing
// changed, if the bucket can't be listed or any image can't be copied completely.
//  - new or replaced in the bucket: copied (git history keeps the earlier version)
//  - deleted in the bucket: the copy stays
//  - renamed in the bucket (same content, or only upper/lower case differs): kept once, under the new name
// Run by .github/workflows/backup-signs.yml, which commits the result.
// Usage, in the repo folder: node scripts/backup-signs.mjs
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const LIMIT = 1000;
// The names come from outside and become paths, also in a checkout on Windows
const UNSAFE = /^$|[\/\\:*?"<>|\x00-\x1f\x7f]|^\.|[. ]$/;

// Returns the counts {bucket, added, replaced, renamed}.
export async function backupSigns({url, key, dir, fetchFn = fetch}) {
  const res = await fetchFn(`${url}/storage/v1/object/list/signs`, {
    method: 'POST',
    headers: {apikey: key, 'Content-Type': 'application/json'},
    body: JSON.stringify({prefix: '', limit: LIMIT}),
  });
  if (!res.ok) throw new Error(`the bucket can't be listed (HTTP ${res.status})`);
  const list = await res.json();
  if (!Array.isArray(list)) throw new Error('the answer is not a list of images');
  // Supabase answers a forbidden list with an empty one, not with an error
  if (!list.length) throw new Error('the list of images is empty. Is the policy for the bucket "signs" missing? See supabase/library.sql');
  if (list.length >= LIMIT) throw new Error(`${LIMIT} images or more: the list may be cut off`);

  // Everything into memory first (about 2 MB), so that a failure leaves the folder as it was
  const images = new Map(), lower = new Map();  // lower: lower-case name -> name, as Windows sees the names
  for (const {name, id, metadata} of list) {
    const shown = JSON.stringify(name);  // escaped: a line break in a name must not start a new line in the log
    if (!id) throw new Error(`${shown} is a folder: move its images directly into the bucket`);
    if (UNSAFE.test(name)) throw new Error(`${shown} is not a safe file name: rename it in the bucket`);
    const twin = lower.get(name.toLowerCase());
    if (twin) throw new Error(`${JSON.stringify(twin)} and ${shown} differ only in upper/lower case: rename or delete one in the bucket`);
    lower.set(name.toLowerCase(), name);
    const image = await fetchFn(`${url}/storage/v1/object/public/signs/${encodeURIComponent(name)}`);
    if (!image.ok) throw new Error(`${shown} can't be downloaded (HTTP ${image.status})`);
    const content = Buffer.from(await image.arrayBuffer());
    if (content.length !== metadata?.size) throw new Error(`the download of ${shown} is incomplete`);
    images.set(name, content);
  }

  fs.mkdirSync(dir, {recursive: true});
  const before = new Map(fs.readdirSync(dir).map(name => [name, fs.readFileSync(path.join(dir, name))]));
  const counts = {bucket: images.size, added: 0, replaced: 0, renamed: 0};
  // Old names go first: on Windows, a.png and A.png are the same file
  for (const [name, content] of before) {
    if (images.has(name)) continue;
    if (!lower.has(name.toLowerCase()) && ![...images.values()].some(image => image.equals(content))) continue;
    fs.rmSync(path.join(dir, name));
    counts.renamed++;
  }
  for (const [name, content] of images) {
    if (before.get(name)?.equals(content)) continue;
    fs.writeFileSync(path.join(dir, name), content);
    counts[before.has(name) ? 'replaced' : 'added']++;
  }
  return counts;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const page = fs.readFileSync('site/index.html', 'utf8');
  const get = name => page.match(new RegExp(`^const ${name} = '(.*)';`, 'm'))[1];
  try {
    const c = await backupSigns({url: get('SUPABASE_URL'), key: get('SUPABASE_KEY'), dir: 'backups/signs'});
    // a renamed image is also counted as new
    console.log(`${c.bucket} images in the bucket: ${c.added} new, ${c.replaced} replaced, ${c.renamed} old names removed`);
  } catch (e) {
    console.log(`::error::Backup of the hand signs: ${e.message}`);
    process.exitCode = 1;
  }
}
