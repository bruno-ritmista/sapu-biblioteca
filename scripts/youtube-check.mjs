// Checks every video and playlist on the channel against scripts/youtube-rules.json and writes
// the deviations to reports/ (see docs/youtube-settings.md). Never changes anything on YouTube:
// that is scripts/youtube-set.mjs, which imports the functions below.
// YouTube is reached through apps-script/admin-endpoint.js, which runs as the channel account.
// Exit code 0: all fine, 1: deviations, 2: could not check.
// Usage (repo root, .env with YT_BRIDGE_URL and YT_BRIDGE_TOKEN): node scripts/youtube-check.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const get = (o, path) => path.split('.').reduce((v, k) => v?.[k], o);
export const show = v => v === undefined || v === null ? '(unset)' : String(v);

const NAMES = {
  'status.privacyStatus': 'Visibility',
  'status.selfDeclaredMadeForKids': 'Made for kids',
  'status.embeddable': 'Embedding',
  'status.publicStatsViewable': 'Extended statistics',
  'status.license': 'Licence',
  'status.publishAt': 'Scheduled publishing',
  'status.containsSyntheticMedia': 'Altered or AI content',
  'status.podcastStatus': 'Podcast',
  'snippet.categoryId': 'Category',
  'snippet.defaultLanguage': 'Title language',
  'snippet.defaultAudioLanguage': 'Audio language',
  'paidProductPlacementDetails.hasPaidProductPlacement': 'Paid promotion',
};
export const settingName = field => NAMES[field] ?? field;

// YouTube also returns `localizations` for an item that only has a title language: the entry for
// that language is the title itself, not a translation.
const translated = item => Object.keys(item.localizations ?? {}).some(l => l !== item.snippet?.defaultLanguage);

// Rule forms: a value = must equal (null = must be unset), an array = one of them (the fix sets the
// first), {value, fix: "no"} = report only, {value, fix: "along"} = YouTube takes it but never returns
// it, so unset is no deviation; it is sent along with every other update (see buildUpdate).
// Returns findings {field, actual, expected}; fixable ones also carry `value` (null = clear).
export function checkItem(item, rules) {
  const out = [];
  for (const [field, rule] of Object.entries(rules)) {
    const {value, fix} = rule?.fix ? rule : {value: rule};
    const allowed = [value].flat(), actual = get(item, field) ?? null;
    if (allowed.includes(actual) || (fix === 'along' && actual === null)) continue;
    const f = {field, actual, expected: allowed.map(show).join(' or ')};
    // Not fixable either: a language with translations (clearing it would delete them), and anything on a
    // scheduled video (an update could drop its publishing date, see WRITABLE)
    if (fix !== 'no' && !(field === 'snippet.defaultLanguage' && translated(item)) && !item.status?.publishAt) f.value = allowed[0];
    out.push(f);
  }
  return out;
}

// exclude is a hashtag (#\w+): "#public" must not match "#publicity"
export const excluded = (item, tag) => new RegExp(`${tag}(?!\\w)`, 'i').test(item.snippet?.description ?? '');

const listed = p => p.status?.privacyStatus !== 'private';  // what the library can show: public and unlisted

// Report-only checks across items. Returns findings {type, item, problem}.
export function crossChecks({videos, playlists}) {
  const out = [], shown = playlists.filter(listed);
  const inShown = new Set(shown.flatMap(p => p.items.map(i => i.videoId)));
  for (const v of videos)
    if (v.status?.privacyStatus === 'unlisted' && !inShown.has(v.id))
      out.push({type: 'video', item: v, problem: 'orphan: in no public or unlisted playlist. Fine if it has its own published library entry'});
  for (const p of shown)
    for (const i of p.items)
      if (!['public', 'unlisted'].includes(i.privacyStatus))
        out.push({type: 'playlist', item: p, problem: `dead video: "${i.title}" (${i.videoId}) is ${i.privacyStatus ?? 'deleted'}, members see "Video unavailable"`});
  const byTitle = Map.groupBy(shown, p => p.snippet.title.trim().toLowerCase());
  for (const same of byTitle.values())
    if (same.length > 1)
      out.push({type: 'playlist', item: same[0], problem: `same title as ${same.slice(1).map(p => p.id).join(', ')}: hard to tell apart in the library`});
  return out;
}

const alongFixes = rules => Object.entries(rules).filter(([, r]) => r?.fix === 'along').map(([field, r]) => ({field, value: r.value}));

// Excluded items are dropped first, so no rule and no cross-check sees them.
export function check(dump, rules) {
  const keep = items => items.filter(i => !excluded(i, rules.exclude));
  const videos = keep(dump.videos), playlists = keep(dump.playlists);
  return {
    videos, playlists,
    findings: [
      ...videos.flatMap(v => checkItem(v, rules.video).map(f => ({type: 'video', item: v, ...f}))),
      ...playlists.flatMap(p => checkItem(p, rules.playlist).map(f => ({type: 'playlist', item: p, ...f}))),
    ],
    cross: crossChecks({videos, playlists}),
    unchecked: alongFixes(rules.video).map(f => f.field),
  };
}

// An update replaces the whole part: most fields left out are cleared or reset. So each changed part
// is sent in full, copied from the dumped item. publishAt is never sent: a date in the
// past would publish the video at once. Leaving it out clears the date, so checkItem lets no scheduled video get here. recordingDetails is never sent
// either: an update would clear the recording location.
const WRITABLE = {
  video: {
    status: ['privacyStatus', 'embeddable', 'license', 'publicStatsViewable', 'selfDeclaredMadeForKids', 'containsSyntheticMedia'],
    snippet: ['title', 'description', 'tags', 'categoryId', 'defaultLanguage', 'defaultAudioLanguage'],
    paidProductPlacementDetails: ['hasPaidProductPlacement'],
  },
  playlist: {status: ['privacyStatus', 'podcastStatus'], snippet: ['title', 'description', 'defaultLanguage']},
};
// rules: those for this type
export function buildUpdate(type, item, findings, rules) {
  const fixes = findings.filter(f => 'value' in f);
  if (!fixes.length) return null;
  fixes.push(...alongFixes(rules));
  const parts = new Set(fixes.map(f => f.field.split('.')[0]));
  if (type === 'playlist') parts.add('snippet');  // every playlist update needs the title, and clears the description without it
  const resource = {id: item.id};
  for (const part of parts) {
    // a part not listed here would lose its other fields: refuse rather than wipe them
    if (!WRITABLE[type][part]) throw new Error(`cannot fix ${type} ${part}: add its writable fields to WRITABLE first`);
    resource[part] = Object.fromEntries(WRITABLE[type][part].filter(k => item[part]?.[k] != null).map(k => [k, item[part][k]]));
  }
  for (const {field, value} of fixes) {
    const [part, key] = field.split('.');
    if (value === null) delete resource[part][key]; else resource[part][key] = value;
  }
  if (type === 'video' && resource.snippet && !resource.snippet.defaultAudioLanguage)
    throw new Error('refusing a video update without an audio language: YouTube would set it to en-US');
  // Any playlist update without the translations deletes them. They need a title language; when that
  // is being cleared there are none (see checkItem).
  if (type === 'playlist' && Object.keys(item.localizations ?? {}).length && !fixes.some(f => f.field === 'snippet.defaultLanguage')) {
    parts.add('localizations');
    resource.localizations = item.localizations;
  }
  return {id: item.id, part: [...parts].join(','), resource};
}

const pad = n => String(n).padStart(2, '0');
const day = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
// Titles are free text: keep them from breaking the table, a heading or a link. No _ here: ids contain it and must stay copyable
const md = v => show(v).replace(/\s+/g, ' ').replace(/[\\|[\]<>`*]/g, '\\$&');
const link = (type, id) => `https://www.youtube.com/${type === 'video' ? 'watch?v=' : 'playlist?list='}${id}`;

export function reportMarkdown(dump, {videos, playlists, findings, cross, unchecked}, now) {
  const out = [
    '# YouTube settings report', '',
    'Contains the IDs of unlisted videos: do not share this file.', '',
    `- Date: ${day(now)} ${pad(now.getHours())}:${pad(now.getMinutes())}`,
    `- Checked: ${videos.length} videos, ${playlists.length} playlists`,
    `- Skipped (hashtag in the description): ${dump.videos.length - videos.length} videos, ${dump.playlists.length - playlists.length} playlists`,
    `- Deviations from the rules: ${findings.length}`,
    `- Further findings: ${cross.length}`,
    ...unchecked.map(f => `- Can't be checked, YouTube doesn't tell: ${settingName(f)}`), '',
  ];
  if (!findings.length) out.push('All videos and playlists follow the rules.', '');
  else out.push('## Deviations from the rules', '');
  for (const [item, group] of Map.groupBy(findings, f => f.item)) {
    const {type} = group[0];
    out.push(`### ${md(item.snippet.title)}`, '',
      `${type}, ID \`${item.id}\`, created ${day(new Date(item.snippet.publishedAt))}, <${link(type, item.id)}>`, '',
      '| Setting | Is | Should be | Set script can fix it |', '|---|---|---|---|',
      ...group.map(f => `| ${settingName(f.field)} | ${md(f.actual)} | ${md(f.expected)} | ${'value' in f ? 'yes' : 'no, by hand'} |`), '');
  }
  if (cross.length) out.push('## Further findings (to fix by hand)', '',
    ...cross.map(f => `- [${md(f.item.snippet.title)}](${link(f.type, f.item.id)}) (${f.type}, ID \`${f.item.id}\`): ${md(f.problem)}`), '');
  const ids = [...new Set(findings.filter(f => 'value' in f).map(f => f.item.id))];
  if (ids.length) out.push('## Everything the set script can fix', '', `    node scripts/youtube-set.mjs --ids=${ids.join(',')}`, '');
  return out.join('\n');
}

export const loadRules = () => JSON.parse(fs.readFileSync(new URL('youtube-rules.json', import.meta.url), 'utf8'));

export async function bridge(body) {
  try { process.loadEnvFile('.env'); } catch {}  // the variables may also come from the environment
  const {YT_BRIDGE_URL: url, YT_BRIDGE_TOKEN: token} = process.env;
  if (!url || !token) throw new Error('Set YT_BRIDGE_URL and YT_BRIDGE_TOKEN in .env (see docs/youtube-settings.md, "One-time setup").');
  // Apps Script answers a POST with a 302; fetch follows it as a GET, which returns the result
  const res = await fetch(url, {method: 'POST', body: JSON.stringify({token, ...body})});
  const out = await res.json().catch(() => null);
  if (!res.ok || !out || out.error) throw new Error(`Apps Script ${body.action} failed: ${out?.error ?? 'HTTP ' + res.status + ', no JSON (deployed as a new version?)'}`);
  return out;
}

async function main() {
  const dump = await bridge({action: 'dump'}), result = check(dump, loadRules()), now = new Date();
  const dir = fileURLToPath(new URL('../reports/', import.meta.url));
  const file = path.join(dir, `youtube-check-${day(now)}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.md`);
  fs.mkdirSync(dir, {recursive: true});
  fs.writeFileSync(file, reportMarkdown(dump, result, now), {flag: 'wx'});  // wx: never overwrite
  const {videos, playlists, findings, cross} = result;
  console.log(`Checked ${videos.length} videos and ${playlists.length} playlists: ${findings.length} deviations from the rules, ${cross.length} further findings.`);
  console.log(`Report: ${file}`);
  if (findings.length || cross.length) process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href)
  // exitCode, not process.exit(): exiting while fetch sockets close trips a libuv assertion on Windows
  await main().catch(e => { console.error(e.message); process.exitCode = 2; });
