// node --test scripts/youtube-check.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkItem, check, crossChecks, buildUpdate, loadRules, reportMarkdown } from './youtube-check.mjs';
import { parseSelection, selectItems } from './youtube-set.mjs';

const rules = loadRules();

// a video that follows every rule
const good = (id, extra = {}) => ({
  id,
  snippet: {title: `Video ${id}`, description: 'Ensaio', tags: ['samba'], categoryId: '10',
    publishedAt: '2026-06-01T12:00:00Z', ...extra.snippet},
  status: {privacyStatus: 'unlisted', embeddable: true, publicStatsViewable: false, selfDeclaredMadeForKids: false,
    containsSyntheticMedia: false, license: 'youtube', uploadStatus: 'processed', madeForKids: false, ...extra.status},
  paidProductPlacementDetails: {hasPaidProductPlacement: false, ...extra.paid},
});
const playlist = (id, items = [], extra = {}) => ({
  id, snippet: {title: `List ${id}`, description: 'Desfile', publishedAt: '2026-06-01T12:00:00Z', ...extra.snippet},
  status: {privacyStatus: 'unlisted', ...extra.status}, items, ...(extra.localizations && {localizations: extra.localizations}),
});
const fields = findings => findings.map(f => f.field).sort();
// video text fields are report only today; the update for them must stay safe if that changes
const textRules = {...rules.video, 'snippet.categoryId': '10', 'snippet.defaultAudioLanguage': 'pt-BR'};
const update = (type, item) => buildUpdate(type, item, checkItem(item, rules[type]), rules[type]);

test('a video and a playlist that follow the rules have no findings', () => {
  assert.deepEqual(checkItem(good('a'), rules.video), []);
  assert.deepEqual(checkItem(playlist('p'), rules.playlist), []);
});

test('every video rule can fail; only some carry a fix', () => {
  const bad = good('b', {
    status: {privacyStatus: 'public', embeddable: false, publicStatsViewable: true, selfDeclaredMadeForKids: true,
      license: 'creativeCommon', containsSyntheticMedia: true},
    snippet: {categoryId: '22', defaultAudioLanguage: 'pt'},
    paid: {hasPaidProductPlacement: true},
  });
  const found = checkItem(bad, rules.video);
  assert.deepEqual(fields(found), Object.keys(rules.video).filter(k => k !== 'status.publishAt').sort());
  const f = Object.fromEntries(found.map(x => [x.field, x]));
  assert.equal(f['status.privacyStatus'].value, 'unlisted');  // array: first element
  assert.equal(f['status.embeddable'].value, true);
  assert.deepEqual(fields(found.filter(x => !('value' in x))), ['snippet.categoryId', 'snippet.defaultAudioLanguage']);
  assert.deepEqual(checkItem(good('na', {snippet: {defaultAudioLanguage: 'zxx'}}), rules.video), []);  // "Not applicable" in Studio
});

test('a scheduled video is reported but never changed', () => {
  const v = good('s', {status: {privacyStatus: 'private', publishAt: '2027-01-01T00:00:00Z', embeddable: false}});
  assert.deepEqual(fields(checkItem(v, rules.video)), ['status.embeddable', 'status.publishAt']);
  assert.equal(update('video', v), null);
});

test('private passes the visibility rule, unset paid promotion does not pass', () => {
  const v = good('c', {status: {privacyStatus: 'private'}});
  delete v.paidProductPlacementDetails;
  assert.deepEqual(fields(checkItem(v, rules.video)), ['paidProductPlacementDetails.hasPaidProductPlacement']);
});

test('a setting YouTube never returns: unset is fine, sent along with every other update', () => {
  const v = good('ai', {status: {containsSyntheticMedia: undefined}});
  assert.equal(update('video', v), null);
  v.paidProductPlacementDetails.hasPaidProductPlacement = true;
  const u = update('video', v);
  assert.equal(u.part, 'paidProductPlacementDetails,status');
  assert.deepEqual(u.resource.status, {privacyStatus: 'unlisted', embeddable: true, license: 'youtube', publicStatsViewable: false,
    selfDeclaredMadeForKids: false, containsSyntheticMedia: false});
});

test('null inside an array matches unset: podcast', () => {
  const podcast = podcastStatus => checkItem(playlist('p', [], {status: {podcastStatus}}), rules.playlist);
  assert.deepEqual(podcast('disabled'), []);
  assert.deepEqual(podcast(undefined), []);
  assert.equal(podcast('enabled')[0].value, 'disabled');
});

test('the exclude hashtag skips an item for every rule and cross-check', () => {
  const pub = good('x', {status: {privacyStatus: 'public'}, snippet: {description: 'open #Public'}});
  const almost = good('y', {status: {privacyStatus: 'public'}, snippet: {description: '#publicity'}});
  const r = check({videos: [pub, almost], playlists: []}, rules);
  assert.deepEqual(r.findings.map(f => f.item.id), ['y']);
  assert.deepEqual(r.cross, []);
});

test('orphans, dead items and duplicate titles', () => {
  const out = crossChecks({
    videos: [good('in'), good('orphan'), good('onlyInPrivate'), good('priv', {status: {privacyStatus: 'private'}})],
    playlists: [
      playlist('p1', [{videoId: 'in', title: 'in', privacyStatus: 'unlisted'}, {videoId: 'priv', title: 'secret', privacyStatus: 'private'},
        {videoId: 'gone', title: 'Deleted video'}], {snippet: {title: 'Samba '}}),
      playlist('p2', [], {snippet: {title: 'samba'}}),
      playlist('p3', [{videoId: 'onlyInPrivate', privacyStatus: 'unlisted'}], {status: {privacyStatus: 'private'}, snippet: {title: 'Samba'}}),
    ],
  });
  const of = word => out.filter(f => f.problem.startsWith(word));
  assert.deepEqual(of('orphan').map(f => f.item.id).sort(), ['onlyInPrivate', 'orphan']);
  assert.deepEqual(of('dead').map(f => f.problem.match(/\((\w+)\) is (\w+)/).slice(1)), [['priv', 'private'], ['gone', 'deleted']]);
  assert.equal(of('same title').length, 1);
  assert.match(of('same title')[0].problem, /as p2:/);  // not p3: a private playlist can't be in the library
});

test('buildUpdate, video: sends the whole changed part, never publishAt, always an audio language', () => {
  const v = good('u', {status: {embeddable: false, publishAt: '2020-01-01T00:00:00Z', privacyStatus: 'private'}, snippet: {categoryId: '22', defaultLanguage: 'de'}});
  v.recordingDetails = {recordingDate: '2026-01-01T00:00:00Z'};
  delete v.status.publishAt;  // see the scheduled video above
  const findings = checkItem(v, textRules);
  v.status.publishAt = '2020-01-01T00:00:00Z';
  const u = buildUpdate('video', v, findings, textRules);
  assert.equal(u.part, 'status,snippet');
  assert.deepEqual(u.resource, {
    id: 'u',
    status: {privacyStatus: 'private', embeddable: true, license: 'youtube', publicStatsViewable: false, selfDeclaredMadeForKids: false, containsSyntheticMedia: false},
    snippet: {title: 'Video u', description: 'Ensaio', tags: ['samba'], categoryId: '10', defaultLanguage: 'de', defaultAudioLanguage: 'pt-BR'},
  });
  assert.equal(v.status.embeddable, false);  // the dumped item is not changed
  // without a rule for the audio language, nothing would fill it in
  assert.throws(() => buildUpdate('video', v, [{field: 'snippet.categoryId', value: '10'}], rules.video), /audio language/);
});

test('buildUpdate, video: only changed parts, nothing for report-only findings, refuses unknown parts', () => {
  assert.equal(update('video', good('s', {status: {selfDeclaredMadeForKids: true}})).part, 'status');
  const r = good('r', {snippet: {categoryId: '22'}});
  assert.equal(update('video', r), null);
  assert.throws(() => buildUpdate('video', r, [{field: 'recordingDetails.locationDescription', value: 'x'}], rules.video), /cannot fix/);
});

test('buildUpdate, playlist: title and description go along with a visibility fix', () => {
  assert.deepEqual(update('playlist', playlist('p', [], {status: {privacyStatus: 'public'}})), {
    id: 'p', part: 'status,snippet',
    resource: {id: 'p', status: {privacyStatus: 'unlisted'}, snippet: {title: 'List p', description: 'Desfile'}},
  });
});

test('buildUpdate, playlist: translations and their language are kept', () => {
  const localizations = {de: {title: 'List p', description: 'Desfile'}, en: {title: 'English'}};
  const p = playlist('p', [], {status: {privacyStatus: 'public'}, snippet: {defaultLanguage: 'de'}, localizations});
  assert.ok(!('value' in checkItem(p, rules.playlist).find(f => f.field === 'snippet.defaultLanguage')));
  const u = update('playlist', p);
  assert.equal(u.part, 'status,snippet,localizations');
  assert.equal(u.resource.snippet.defaultLanguage, 'de');
  assert.deepEqual(u.resource.localizations, localizations);
});

test('buildUpdate, playlist: a language without translations is cleared', () => {
  // YouTube lists the title itself as the "translation" into its own language
  const u = update('playlist', playlist('p', [], {snippet: {defaultLanguage: 'de'}, localizations: {de: {title: 'List p'}}}));
  assert.deepEqual(u, {id: 'p', part: 'snippet', resource: {id: 'p', snippet: {title: 'List p', description: 'Desfile'}}});
});

test('report: ids and links, escaped titles, only fixable ids in the last line', () => {
  const dump = {
    videos: [good('a_1', {snippet: {title: 'Break | [x]\nline 2'}, status: {license: 'creativeCommon'}}), good('hand', {snippet: {categoryId: '22'}}),
      good('skip', {snippet: {description: '#public'}})],
    playlists: [playlist('PL1', [{videoId: 'a_1', privacyStatus: 'unlisted'}, {videoId: 'hand', privacyStatus: 'unlisted'}], {status: {privacyStatus: 'public'}})],
  };
  const text = reportMarkdown(dump, check(dump, rules), new Date(2026, 11, 25, 9, 5));
  assert.match(text, /Date: 2026-12-25 09:05/);
  assert.match(text, /Checked: 2 videos, 1 playlists/);
  assert.match(text, /description\): 1 videos, 0 playlists/);
  assert.ok(text.includes('### Break \\| \\[x\\] line 2'));
  assert.ok(text.includes('<https://www.youtube.com/watch?v=a_1>') && text.includes('<https://www.youtube.com/playlist?list=PL1>'));
  assert.ok(text.includes('| Licence | creativeCommon | youtube | yes |'));
  assert.ok(text.includes('| Category | 22 | 10 | no, by hand |'));
  assert.equal(text.trimEnd().split('\n').at(-1), '    node scripts/youtube-set.mjs --ids=a_1,PL1');
});

test('report without deviations says so', () => {
  const dump = {videos: [], playlists: [playlist('p')]};
  const text = reportMarkdown(dump, check(dump, rules), new Date());
  assert.match(text, /follow the rules/);
  assert.ok(!text.includes('--ids='));
});

test('selection: exactly one kind, valid dates', () => {
  for (const args of [[], ['--all', '--ids=a'], ['--all', '--from=2026-01-01'], ['--ids='], ['--to=2026-01-01'], ['--from=2026-02-30'],
    ['--from=1.1.2026'], ['--from=2026-01-02', '--to=2026-01-01'], ['--from=9999-01-01'], ['--fix'], ['a']])
    assert.throws(() => parseSelection(args), undefined, args.join(' '));
  assert.deepEqual(parseSelection(['--all']), {all: true});
  assert.deepEqual(parseSelection(['--ids=-abc,PL1']), {ids: ['-abc', 'PL1']});  // video ids can start with "-"
});

test('selection: by id and by date, both days included, in local time', () => {
  const at = (id, ...date) => good(id, {snippet: {publishedAt: new Date(...date).toISOString()}});
  const dump = {
    videos: [at('before', 2026, 11, 23, 23, 59, 59), at('first', 2026, 11, 24, 0, 0, 0), at('last', 2026, 11, 25, 23, 59, 59), at('after', 2026, 11, 26, 0, 0, 0)],
    playlists: [playlist('PL1', [], {snippet: {publishedAt: new Date(2026, 11, 24, 12).toISOString()}})],
  };
  const ids = args => selectItems(dump, parseSelection(args)).map(i => i.id);
  assert.deepEqual(ids(['--from=2026-12-24', '--to=2026-12-25']), ['first', 'last', 'PL1']);
  assert.deepEqual(ids(['--from=2026-12-24', '--to=2026-12-24']), ['first', 'PL1']);
  assert.deepEqual(ids(['--ids=PL1,last']), ['last', 'PL1']);
  assert.equal(ids(['--all']).length, 5);
  assert.throws(() => ids(['--ids=last,nope']), /nope/);
});
