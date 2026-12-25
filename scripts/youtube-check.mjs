// Checks every video and playlist on the channel against scripts/youtube-rules.json
// (see "Checking YouTube settings" in docs/usage.md). Exit 1 if anything is wrong.
// --fix: lists every fixable change, asks once, writes them, then checks again.
// YouTube is reached through apps-script/admin-endpoint.js, which runs as the channel account.
// The report shows titles only, never ids or links, so it can be pasted anywhere.
// Usage (repo root, .env with YT_BRIDGE_URL and YT_BRIDGE_TOKEN): node scripts/youtube-check.mjs [--fix]
import fs from 'node:fs';
import readline from 'node:readline/promises';
import { pathToFileURL } from 'node:url';

const get = (o, path) => path.split('.').reduce((v, k) => v?.[k], o);
const empty = v => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length);

// Rule value forms: scalar = must equal (fix sets it), array = one of (fix sets the first),
// null = must be unset (fix clears it), "*" = must be set, {regex, flags} = must match.
// Returns findings {field, actual, expected}; fixable ones also carry `value` (null = clear).
export function checkItem(item, rules) {
  const out = [];
  for (const [field, rule] of Object.entries(rules)) {
    const actual = get(item, field);
    let f;
    if (rule === null) { if (!empty(actual)) f = {expected: 'unset', value: null}; }
    else if (rule === '*') { if (empty(actual)) f = {expected: 'not empty'}; }
    else if (Array.isArray(rule)) { if (!rule.includes(actual)) f = {expected: rule.join(' or '), value: rule[0]}; }
    else if (typeof rule === 'object') {
      if (!new RegExp(rule.regex, rule.flags).test(actual ?? '')) f = {expected: `matches /${rule.regex}/${rule.flags ?? ''}`};
    }
    else if (actual !== rule) f = {expected: JSON.stringify(rule), value: rule};
    if (f) out.push({field, actual, ...f});
  }
  return out;
}

// exclude is a hashtag (#\w+): "#public" must not match "#publicity"
export const excluded = (item, tag) => new RegExp(`${tag}(?!\\w)`, 'i').test(item.snippet?.description ?? '');

const listed = p => p.status?.privacyStatus !== 'private';  // what the library can show: public and unlisted

// Report-only checks across items. Returns findings {type, item, field, actual, expected}.
export function crossChecks({videos, playlists}) {
  const out = [], shown = playlists.filter(listed);
  const inShown = new Set(shown.flatMap(p => p.items.map(i => i.videoId)));
  for (const v of videos)
    if (v.status?.privacyStatus === 'unlisted' && !inShown.has(v.id))
      out.push({type: 'video', item: v, field: 'playlists', actual: 'none', expected: 'in a public or unlisted playlist, or published as its own library entry'});
  for (const p of shown)
    for (const i of p.items)
      if (!['public', 'unlisted'].includes(i.privacyStatus))
        out.push({type: 'playlist', item: p, field: 'video', actual: `"${i.title}" is ${i.privacyStatus ?? 'deleted'}`, expected: 'members see "Video unavailable"'});
  const byTitle = Map.groupBy(shown, p => p.snippet.title.trim().toLowerCase());
  for (const same of byTitle.values())
    if (same.length > 1)
      out.push({type: 'playlist', item: same[0], field: 'title', actual: `used by ${same.length} playlists`, expected: 'unique: same titles are hard to tell apart in the library'});
  return out;
}

// All findings for a dump: excluded items are dropped first, so no rule sees them.
export function check(dump, rules) {
  const keep = {
    videos: dump.videos.filter(v => !excluded(v, rules.exclude)),
    playlists: dump.playlists.filter(p => !excluded(p, rules.exclude)),
  };
  return [
    ...keep.videos.flatMap(v => checkItem(v, rules.video).map(f => ({type: 'video', item: v, ...f}))),
    ...keep.playlists.flatMap(p => checkItem(p, rules.playlist).map(f => ({type: 'playlist', item: p, ...f}))),
    ...crossChecks(keep),
  ];
}

// An update replaces the whole part: every writable field left out is cleared. So each changed
// part is sent in full, copied from the dumped item; a cleared field is left out on purpose.
const WRITABLE = {
  video: {
    status: ['privacyStatus', 'embeddable', 'license', 'publicStatsViewable', 'selfDeclaredMadeForKids', 'containsSyntheticMedia', 'publishAt'],
    snippet: ['title', 'description', 'tags', 'categoryId', 'defaultLanguage', 'defaultAudioLanguage'],
  },
  playlist: {status: ['privacyStatus'], snippet: ['title', 'description', 'defaultLanguage']},
};
export function buildUpdate(type, item, findings) {
  const fixes = findings.filter(f => 'value' in f);
  if (!fixes.length) return null;
  const resource = {id: item.id}, parts = [...new Set(fixes.map(f => f.field.split('.')[0]))];
  for (const part of parts) {
    // a part not listed here would lose its other fields: refuse rather than wipe them
    if (!WRITABLE[type][part]) throw new Error(`cannot fix ${type} ${part}: add its writable fields to WRITABLE first`);
    resource[part] = Object.fromEntries(WRITABLE[type][part].filter(k => item[part]?.[k] != null).map(k => [k, item[part][k]]));
  }
  for (const {field, value} of fixes) {
    const [part, key] = field.split('.');
    if (value === null) delete resource[part][key]; else resource[part][key] = value;
  }
  return {id: item.id, part: parts.join(','), resource};
}

const show = v => v === undefined || v === null ? '(unset)' : typeof v === 'string' ? v.replace(/\s+/g, ' ').slice(0, 80) || '(empty)' : JSON.stringify(v);
const label = f => `${f.type.padEnd(8)}  ${f.item.snippet?.title ?? '(no title)'}`;

function report(findings) {
  for (const [, group] of Map.groupBy(findings, f => f.item)) {
    console.log(label(group[0]));
    for (const f of group) console.log(`    ${f.field}: ${show(f.actual)} (expected ${f.expected})${'value' in f ? '' : '  [report only]'}`);
  }
  const fixable = findings.filter(f => 'value' in f).length;
  console.log(findings.length
    ? `\n${findings.length} findings on ${new Set(findings.map(f => f.item)).size} items, ${fixable} fixable${fixable ? ' (run with --fix)' : ''}.`
    : 'All videos and playlists follow the rules.');
}

async function main() {
  try { process.loadEnvFile('.env'); } catch {}  // the variables may also come from the environment
  const {YT_BRIDGE_URL: url, YT_BRIDGE_TOKEN: token} = process.env;
  if (!url || !token) throw new Error('Set YT_BRIDGE_URL and YT_BRIDGE_TOKEN in .env (see docs/usage.md, "Checking YouTube settings").');
  // Apps Script answers a POST with a 302; fetch follows it as a GET, which returns the result
  const bridge = async body => {
    const res = await fetch(url, {method: 'POST', body: JSON.stringify({token, ...body})});
    const out = await res.json().catch(() => null);
    if (!res.ok || !out || out.error) throw new Error(`Apps Script ${body.action} failed: ${out?.error ?? 'HTTP ' + res.status + ', no JSON (deployed as a new version?)'}`);
    return out;
  };
  const rules = JSON.parse(fs.readFileSync(new URL('youtube-rules.json', import.meta.url), 'utf8'));

  let findings = check(await bridge({action: 'dump'}), rules);
  report(findings);
  if (process.argv.includes('--fix')) {
    const updates = {videos: [], playlists: []};
    for (const [item, group] of Map.groupBy(findings, f => f.item)) {
      const u = buildUpdate(group[0].type, item, group);
      if (!u) continue;
      updates[group[0].type + 's'].push(u);
      for (const f of group) if ('value' in f) console.log(`fix ${label(f)}  ${f.field}: ${show(f.actual)} -> ${show(f.value)}`);
    }
    const n = updates.videos.length + updates.playlists.length;
    if (!n) console.log('\nNothing to fix automatically.');
    else {
      const rl = readline.createInterface({input: process.stdin, output: process.stdout});
      const yes = /^y(es)?$/i.test((await rl.question(`\nApply these changes to ${n} items? [y/N] `)).trim());
      rl.close();
      if (yes) {
        const res = await bridge({action: 'update', ...updates});
        const failed = [...res.videos, ...res.playlists].filter(r => !r.ok);
        for (const r of failed) console.log(`failed ${r.id}: ${r.error}`);
        console.log(`${n - failed.length} of ${n} items updated. Checking again:\n`);
        findings = check(await bridge({action: 'dump'}), rules);
        report(findings);
      }
    }
  }
  if (findings.length) process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href)
  // exitCode, not process.exit(): exiting while fetch sockets close trips a libuv assertion on Windows
  await main().catch(e => { console.error(e.message); process.exitCode = 2; });  // 2: could not check, 1: findings
