// node --test scripts/check-arrangements.test.mjs (from the repo root: the checker reads site/assets/signs)
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// runs the checker on `md`; returns the exit code and the line numbers it reported as errors
const run = md => {
  const file = join(mkdtempSync(join(tmpdir(), 'arr-')), 'arrangements.md');
  writeFileSync(file, md);
  const r = spawnSync(process.execPath, ['scripts/check-arrangements.js', file], { encoding: 'utf8' });
  return { status: r.status, errors: [...r.stdout.matchAll(/^::error file=.*?,line=(\d+)::/gm)].map(m => +m[1]) };
};

const valid = `| Arrangement | Sign | Notes | Short title |
|---|---|---|---|
| Three cells | Oxum.png | https://example.com/a.pdf |
| Four cells | | https://example.com/b.pdf | Short |
`;

test('3 or 4 cells pass', () => {
  assert.deepEqual(run(valid), { status: 0, errors: [] });
});

test('2 or 5 cells, and Notes with a space, are errors', () => {
  const md = valid
    + '| Two cells | Oxum.png |\n'                               // line 5
    + '| Five cells | | | Short | extra |\n'                     // line 6
    + '| Lost pipe | | https://example.com/c.pdf Short title |\n';  // line 7: "|" before the Short title deleted
  assert.deepEqual(run(md), { status: 1, errors: [5, 6, 7] });
});
