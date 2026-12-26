// Brings all or selected videos and playlists in line with scripts/youtube-rules.json
// (see docs/youtube-settings.md): lists every change, asks once, writes, then checks again.
// Exit code 0: the selection follows the rules this script can set, 1: something failed or is left, 2: could not run.
import readline from 'node:readline/promises';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { bridge, buildUpdate, check, excluded, loadRules, settingName, show } from './youtube-check.mjs';

const USAGE = `Usage (repo root), exactly one of:
  node scripts/youtube-set.mjs --all
  node scripts/youtube-set.mjs --ids=ID1,ID2                       video and playlist IDs
  node scripts/youtube-set.mjs --from=2026-12-25 [--to=2026-12-25]  created on YouTube in this time, both days included`;

// Midnight in the PC's time zone, `plus` days later. new Date(2026, 1, 30) would silently become March 2.
function localDay(text, plus = 0) {
  const [, y, m, d] = /^(\d{4})-(\d\d)-(\d\d)$/.exec(text) ?? [];
  const date = new Date(y, m - 1, d);
  if (date.getMonth() !== m - 1 || date.getDate() !== +d) throw new Error(`Not a date: ${text} (expected e.g. 2026-12-25)`);
  return new Date(y, m - 1, +d + plus);
}

// Returns {all}, {ids} or {from, before}; throws if there is not exactly one kind of selection.
export function parseSelection(args) {
  const {all, ids, from, to} = parseArgs({args, options: {
    all: {type: 'boolean'}, ids: {type: 'string'}, from: {type: 'string'}, to: {type: 'string'},
  }}).values;
  if ([all, ids, from ?? to].filter(v => v !== undefined).length !== 1) throw new Error('Select with exactly one of --all, --ids or --from.');
  if (all) return {all};
  if (ids !== undefined) {
    const list = ids.split(',').map(s => s.trim()).filter(Boolean);
    if (!list.length) throw new Error('--ids is empty.');
    return {ids: list};
  }
  if (from === undefined) throw new Error('--to needs --from.');
  const sel = {from: localDay(from), before: to === undefined ? new Date() : localDay(to, 1)};
  if (sel.from >= sel.before) throw new Error(to === undefined ? '--from is in the future.' : '--from is after --to.');
  return sel;
}

export function selectItems({videos, playlists}, {all, ids, from, before}) {
  const items = [...videos, ...playlists];
  if (all) return items;
  if (ids) {
    const unknown = ids.filter(id => !items.some(i => i.id === id));
    if (unknown.length) throw new Error(`Not on the channel: ${unknown.join(', ')}. Nothing was changed.`);
    return items.filter(i => ids.includes(i.id));
  }
  return items.filter(i => { const t = new Date(i.snippet.publishedAt); return t >= from && t < before; });
}

const line = f => `${f.item.snippet.title}  ${settingName(f.field)}: ${show(f.actual)}`;

async function main(selection) {
  const rules = loadRules(), dump = await bridge({action: 'dump'}), ids = new Set();
  for (const i of selectItems(dump, selection))
    if (excluded(i, rules.exclude)) console.log(`Skipped (${rules.exclude}): ${i.snippet.title}`);
    else ids.add(i.id);
  const deviations = d => check(d, rules).findings.filter(f => ids.has(f.item.id));

  const before = deviations(dump), fixes = before.filter(f => 'value' in f);
  console.log(`${ids.size} videos and playlists selected.`);
  if (!fixes.length) {
    console.log('Nothing to change.');
    for (const f of before) console.log(`by hand: ${line(f)}, should be ${f.expected}`);
    return;
  }
  const updates = {videos: [], playlists: []}, titles = new Map();
  for (const [item, group] of Map.groupBy(fixes, f => f.item)) {
    updates[group[0].type + 's'].push(buildUpdate(group[0].type, item, group, rules[group[0].type]));
    titles.set(item.id, item.snippet.title);
    for (const f of group) console.log(`${line(f)} -> ${show(f.value)}`);
  }
  if (updates.videos.length) for (const [field, r] of Object.entries(rules.video))
    if (r?.fix === 'along') console.log(`Also set on each of these videos: ${settingName(field)}: ${show(r.value)}`);
  console.log();
  const rl = readline.createInterface({input: process.stdin, output: process.stdout});
  const yes = /^y(es)?$/i.test((await rl.question(`Apply these ${fixes.length} changes to ${titles.size} videos and playlists? [y/N] `)).trim());
  rl.close();
  if (!yes) { console.log('Nothing was changed.'); process.exitCode = 1; return; }

  const res = await bridge({action: 'update', ...updates});
  const failed = [...res.videos, ...res.playlists].filter(r => !r.ok);
  // before reading again: if that fails, it is still known what was written
  console.log(`\n${titles.size - failed.length} of ${titles.size} updated.`);
  for (const r of failed) console.log(`failed: ${titles.get(r.id)} (${r.id}): ${r.error}`);
  // YouTube returns the old values for a while after an update (37 seconds seen): read until they are gone
  console.log('Checking again, this can take a minute and a half ...');
  const failedIds = new Set(failed.map(r => r.id)), end = Date.now() + 90_000;
  let left;
  do {
    await new Promise(r => setTimeout(r, 5000));
    left = deviations(await bridge({action: 'dump'}));
  } while (left.some(f => 'value' in f && !failedIds.has(f.item.id)) && Date.now() < end);
  for (const f of left) console.log(`${'value' in f ? 'still wrong' : 'by hand'}: ${line(f)}, should be ${f.expected}`);
  if (failed.length || left.some(f => 'value' in f)) process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  let selection;
  try { selection = parseSelection(process.argv.slice(2)); }
  catch (e) { console.error(`${e.message}\n\n${USAGE}`); process.exitCode = 2; }
  // exitCode, not process.exit(): exiting while fetch sockets close trips a libuv assertion on Windows
  if (selection) await main(selection).catch(e => { console.error(e.message); process.exitCode = 2; });
}
