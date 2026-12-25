// node --test scripts/youtube-check.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { checkItem, check, crossChecks, buildUpdate } from './youtube-check.mjs';

const rules = JSON.parse(fs.readFileSync(new URL('youtube-rules.json', import.meta.url), 'utf8'));

// a video that follows every default rule
const good = (id, extra = {}) => ({
  id,
  snippet: {title: `Video ${id}`, description: 'Ensaio #break', tags: ['samba'], categoryId: '10', ...extra.snippet},
  status: {privacyStatus: 'unlisted', embeddable: true, publicStatsViewable: false, selfDeclaredMadeForKids: false,
    license: 'youtube', uploadStatus: 'processed', madeForKids: false, ...extra.status},
  recordingDetails: {locationDescription: 'Berlin', recordingDate: '2026-01-01T00:00:00Z', ...extra.recordingDetails},
});
const playlist = (id, items, extra = {}) => ({
  id, snippet: {title: `List ${id}`, description: '#setlist', ...extra.snippet},
  status: {privacyStatus: 'unlisted', ...extra.status}, items,
});
const fields = findings => findings.map(f => f.field).sort();

test('a video that follows the rules has no findings', () => {
  assert.deepEqual(checkItem(good('a'), rules.video), []);
});

test('every rule form fails, and only the fixable ones carry a value', () => {
  const bad = good('b', {
    status: {privacyStatus: 'public', embeddable: false, publicStatsViewable: true, selfDeclaredMadeForKids: true},
    snippet: {defaultLanguage: 'de', defaultAudioLanguage: 'pt', description: 'no tag here'},
    recordingDetails: {locationDescription: '', recordingDate: undefined},
  });
  const f = Object.fromEntries(checkItem(bad, rules.video).map(x => [x.field, x]));
  assert.equal(Object.keys(f).length, 9);
  assert.equal(f['status.privacyStatus'].value, 'unlisted');        // array: first element
  assert.equal(f['status.embeddable'].value, true);                 // scalar
  assert.equal(f['snippet.defaultLanguage'].value, null);           // null: clear
  for (const k of ['recordingDetails.locationDescription', 'recordingDetails.recordingDate', 'snippet.description'])
    assert.ok(!('value' in f[k]), k);                               // "*" and regex: report only
});

test('private passes the visibility rule, a missing part counts as unset', () => {
  const v = good('c', {status: {privacyStatus: 'private'}});
  delete v.recordingDetails;
  assert.deepEqual(fields(checkItem(v, rules.video)), ['recordingDetails.locationDescription', 'recordingDetails.recordingDate']);
});

test('playlist kind tag regex: whole tag only, any case', () => {
  for (const description of ['x #SHOW', '#solo'])
    assert.deepEqual(checkItem(playlist('p', [], {snippet: {description}}), rules.playlist), []);
  assert.deepEqual(fields(checkItem(playlist('p', [], {snippet: {description: '#showcase'}}), rules.playlist)), ['snippet.description']);
});

test('the exclude hashtag skips an item for every rule and cross-check', () => {
  const pub = good('x', {status: {privacyStatus: 'public'}, snippet: {description: 'open #Public'}});
  const almost = good('y', {status: {privacyStatus: 'public'}, snippet: {description: '#publicity'}});
  const found = check({videos: [pub, almost], playlists: [playlist('p', [{videoId: 'y', privacyStatus: 'public'}])]}, rules);
  assert.ok(found.every(f => f.item.id === 'y'));
  assert.ok(found.length > 0);
});

test('orphans, dead items and duplicate titles', () => {
  const dump = {
    videos: [good('in'), good('orphan'), good('onlyInPrivate'), good('priv', {status: {privacyStatus: 'private'}})],
    playlists: [
      playlist('p1', [{videoId: 'in', title: 'in', privacyStatus: 'unlisted'}, {videoId: 'priv', title: 'secret', privacyStatus: 'private'},
        {videoId: 'gone', title: 'Deleted video'}], {snippet: {title: 'Samba '}}),
      playlist('p2', [], {snippet: {title: 'samba'}}),
      playlist('p3', [{videoId: 'onlyInPrivate', privacyStatus: 'unlisted'}], {status: {privacyStatus: 'private'}, snippet: {title: 'Samba'}}),
    ],
  };
  const out = crossChecks(dump);
  assert.deepEqual(out.filter(f => f.field === 'playlists').map(f => f.item.id).sort(), ['onlyInPrivate', 'orphan']);
  assert.deepEqual(out.filter(f => f.field === 'video').map(f => f.actual), ['"secret" is private', '"Deleted video" is deleted']);
  const dup = out.filter(f => f.field === 'title');
  assert.equal(dup.length, 1);
  assert.match(dup[0].actual, /2 playlists/);  // the private one can't be in the library
});

test('buildUpdate sends the whole changed part, keeps untouched fields, omits cleared languages', () => {
  const v = good('u', {status: {embeddable: false, publishAt: undefined}, snippet: {defaultLanguage: 'de', defaultAudioLanguage: 'pt'}});
  const u = buildUpdate('video', v, checkItem(v, rules.video));
  assert.equal(u.part, 'status,snippet');
  assert.deepEqual(u.resource, {
    id: 'u',
    status: {privacyStatus: 'unlisted', embeddable: true, license: 'youtube', publicStatsViewable: false, selfDeclaredMadeForKids: false},
    snippet: {title: 'Video u', description: 'Ensaio #break', tags: ['samba'], categoryId: '10'},
  });
  assert.equal(v.status.embeddable, false);  // the dumped item is not changed
});

test('buildUpdate: only changed parts, nothing for report-only findings, refuses unknown parts', () => {
  const v = good('s', {status: {selfDeclaredMadeForKids: true}});
  assert.equal(buildUpdate('video', v, checkItem(v, rules.video)).part, 'status');
  const r = good('r', {snippet: {description: 'no tag'}});
  assert.equal(buildUpdate('video', r, checkItem(r, rules.video)), null);
  assert.throws(() => buildUpdate('video', r, [{field: 'recordingDetails.locationDescription', value: 'x'}]), /cannot fix/);
  const p = playlist('p', [], {status: {privacyStatus: 'public'}, snippet: {defaultLanguage: 'de'}});
  assert.deepEqual(buildUpdate('playlist', p, checkItem(p, rules.playlist)), {id: 'p', part: 'status', resource: {id: 'p', status: {privacyStatus: 'unlisted'}}});
});
