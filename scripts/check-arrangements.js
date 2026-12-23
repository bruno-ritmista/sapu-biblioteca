// Checks site/arrangements.md (see "Hand signs and notes" in docs/usage.md).
// error:   the page would drop the row or show it wrong (exit code 1).
// warning: probably a mistake, the page still works.
// The name check needs site/data/playlists.json (fetched by the workflows); skipped without it.
// Parses the table the same way as site/index.html: keep both in step.
// Run from the repo root: node scripts/check-arrangements.js [file], default site/arrangements.md
const fs = require('fs');
const MD = process.argv[2] || 'site/arrangements.md', SIGNS = 'site/assets/signs';
let errors = 0;
const say = (level, line, msg) => {
  if (level === 'error') errors++;
  console.log(`::${level} file=${MD},line=${line}::${msg}`);
};

const signs = fs.readdirSync(SIGNS);  // exact names: upper/lower case counts, also on Windows
let titles = null;
try {
  titles = new Set(JSON.parse(fs.readFileSync('site/data/playlists.json', 'utf8'))
    .filter(p => ['break', 'desenho', 'show'].includes(p.kind)).map(p => p.title.trim().toLowerCase()));
} catch {
  console.log('::notice::No site/data/playlists.json: names not checked against the YouTube playlists');
}

const seen = new Map();
fs.readFileSync(MD, 'utf8').split('\n').forEach((l, i) => {
  const n = i + 1;
  if (!l.trim().startsWith('|')) {
    // `|` in backticks is prose (the intro), any other `|` is most likely a row missing its first `|`
    if (l.replace(/`[^`]*`/g, '').includes('|'))
      say('error', n, 'Line contains "|" but does not start with "|": the page ignores it. Start every table row with "|".');
    return;
  }
  if (/^[\s|:-]+$/.test(l)) return;  // the --- line
  const cells = l.trim().replace(/\|$/, '').split('|').slice(1).map(c => c.trim());
  if (cells.length !== 3 && cells.length !== 4)
    return say('error', n, `Row has ${cells.length} cells, needs 3 or 4 (Arrangement | Sign | Notes | optional Short title). Leave a cell empty, never delete its "|"; names must not contain "|".`);
  const [name, sign, notes] = cells;
  if (name.toLowerCase() === 'arrangement') return;  // header row
  if (!name) return say('error', n, 'Arrangement is empty: the page ignores this row.');
  if (sign && !signs.includes(sign))
    say('error', n, `Sign "${sign}" is not a file in ${SIGNS}/ (upper/lower case must match).`);
  if (notes && !/^https:\/\//i.test(notes))
    say('error', n, `Notes "${notes}" does not start with https://: the page shows no Notes button.`);
  else if (/\s/.test(notes))  // a deleted "|" leaves 3 cells, which is valid: catch it here
    say('error', n, `Notes "${notes}" contains a space: not a link. Is the "|" before the Short title missing?`);
  const key = name.toLowerCase();
  if (seen.has(key)) say('warning', n, `"${name}" is also on line ${seen.get(key)}: the page uses only this last row.`);
  seen.set(key, n);
  if (titles && !titles.has(key))
    say('warning', n, `No arrangement playlist named "${name}": the page ignores this row. Check the spelling and the playlist's #break, #desenho, #show or #solo tag.`);
});
process.exit(errors ? 1 : 0);
