// Brings all or selected videos and playlists in line with scripts/youtube-rules.json
// (see docs/youtube-settings.md): lists every change, asks once, writes, then checks again.
// Exit code 0: the selection follows the rules this script can set, 1: something failed or is left, 2: could not run.
import readline from 'node:readline/promises';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { youtube } from './youtube-api.mjs';
import { buildUpdate, check, excluded, loadRules, settingName, show } from './youtube-check.mjs';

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

// YouTube allows 10,000 units a day, an update costs 50: 150 leave room for reading and for a few more by hand
const MAX_PER_RUN = 150;
const BATCH = 20;  // each batch is built from a new read: a small one leaves little time between reading and writing

const fixable = (dump, rules) => check(dump, rules).findings.filter(f => 'value' in f);
// Below, a group is all fixable findings of one item. Reads only the groups' items.
const read = (groups, call) => {
  const ids = type => groups.filter(([f]) => f.type === type).map(([f]) => f.item.id);
  return call({action: 'dump', only: {videos: ids('video'), playlists: ids('playlist')}});
};
const wanted = group => JSON.stringify(group.map(f => [f.field, f.value]));

// Writes the confirmed groups in batches, each built from a new read: what was read before the prompt
// may be old, and an update would write the old title and description back. Never throws.
// Returns {sent: groups that are or may be written, ok: every group was written}.
export async function applyFixes(groups, rules, call = youtube) {
  const sent = [];
  let done = 0;
  for (let i = 0; i < groups.length; i += BATCH) {
    const batch = groups.slice(i, i + BATCH), updates = {videos: [], playlists: []}, sending = [];
    let writing = false;
    try {
      const now = Map.groupBy(fixable(await read(batch, call), rules), f => f.item.id);
      for (const group of batch) {
        const {type, item} = group[0], fresh = now.get(item.id) ?? [];
        if (wanted(fresh) !== wanted(group)) { console.log(`skipped, changed on YouTube in the meantime: ${item.snippet.title} (${item.id})`); continue; }
        updates[type + 's'].push(buildUpdate(type, fresh[0].item, fresh, rules[type]));
        sending.push(group);
      }
      if (!sending.length) continue;
      writing = true;
      const res = await call({action: 'update', ...updates});
      const failed = new Map([...res.videos, ...res.playlists].filter(r => !r.ok).map(r => [r.id, r.error]));
      for (const group of sending) {
        const {item} = group[0];
        if (failed.has(item.id)) console.log(`failed: ${item.snippet.title} (${item.id}): ${failed.get(item.id)}`);
        else { sent.push(group); done++; }
      }
      console.log(`${done} of ${groups.length} updated.`);
    } catch (e) {
      console.log(`Stopped after ${done} of ${groups.length}: ${e.message}`);
      if (writing) {
        sent.push(...sending);
        console.log('These may have been changed all the same:');
        for (const [{item}] of sending) console.log(`  ${item.snippet.title} (${item.id})`);
      }
      break;
    }
  }
  return {sent, ok: done === groups.length};
}

// YouTube returns the old values for a while after an update (37 seconds seen): reads until they are gone.
// Never throws: one failed read is no reason to stop. Returns whether everything is right.
export async function verify(groups, rules, call = youtube, every = 5000, limit = 90_000) {
  const ids = new Set(groups.map(([f]) => f.item.id)), end = Date.now() + limit;
  let left, error;
  do {
    await new Promise(r => setTimeout(r, every));
    try { left = fixable(await read(groups, call), rules).filter(f => ids.has(f.item.id)); }
    catch (e) { error = e; }
  } while ((!left || left.length) && Date.now() < end);
  if (!left) console.log(`Could not check the result: ${error.message}\nRun the check script later.`);
  else for (const f of left) console.log(`still wrong: ${line(f)}, should be ${f.expected}`);
  return left?.length === 0;
}

async function main(selection) {
  const rules = loadRules(), dump = await youtube({action: 'dump'}), ids = new Set();
  for (const i of selectItems(dump, selection))
    if (excluded(i, rules.exclude)) console.log(`Skipped (${rules.exclude}): ${i.snippet.title}`);
    else ids.add(i.id);
  const found = check(dump, rules).findings.filter(f => ids.has(f.item.id));

  console.log(`${ids.size} videos and playlists selected.`);
  for (const f of found) if (!('value' in f)) console.log(`by hand: ${line(f)}, should be ${f.expected}`);
  const all = [...Map.groupBy(found.filter(f => 'value' in f), f => f.item.id).values()], groups = all.slice(0, MAX_PER_RUN);
  if (!groups.length) { console.log('Nothing to change.'); return; }
  for (const group of groups) {
    const {type, item} = group[0];
    buildUpdate(type, item, group, rules[type]);  // throws if the rules ask for something it can't send: before anything is written
    for (const f of group) console.log(`${line(f)} -> ${show(f.value)}`);
  }
  if (groups.some(([f]) => f.type === 'video')) for (const [field, r] of Object.entries(rules.video))
    if (r?.fix === 'along') console.log(`Also set on each of these videos: ${settingName(field)}: ${show(r.value)}`);
  const later = all.length - groups.length;
  if (later) console.log(`\nOnly ${MAX_PER_RUN} per run, because of YouTube's daily limit. For the other ${later}, run the same command again tomorrow.`);
  console.log();
  const rl = readline.createInterface({input: process.stdin, output: process.stdout});
  const yes = /^y(es)?$/i.test((await rl.question(`Apply these ${groups.flat().length} changes to ${groups.length} videos and playlists? [y/N] `)).trim());
  rl.close();
  if (!yes) { console.log('Nothing was changed.'); process.exitCode = 1; return; }

  console.log();
  const {sent, ok} = await applyFixes(groups, rules);
  if (sent.length) console.log('Checking again, this can take a minute and a half ...');
  const right = !sent.length || await verify(sent, rules);
  if (!ok || !right || later) process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  let selection;
  try { selection = parseSelection(process.argv.slice(2)); }
  catch (e) { console.error(`${e.message}\n\n${USAGE}`); process.exitCode = 2; }
  // exitCode, not process.exit(): exiting while fetch sockets close trips a libuv assertion on Windows
  if (selection) await main(selection).catch(e => { console.error(e.message); process.exitCode = 2; });
}
