// Made-up test data: the repo is public, so never real playlist titles or ids.
// Shape as written by the workflow: [{id, title, count, kind, published}]

const LONG_TITLE = 'Langes Arrangement ' + 'mit einem sehr langen Titel '.repeat(8).trim();  // 200+ characters

const playlists = [
  { id: 'PLtestS1', title: 'Setlist Karneval', count: 12, kind: 'setlist', published: '2026-02-10T10:00:00Z' },
  { id: 'PLtestS2', title: 'Setlist Sommerfest', count: 1, kind: 'setlist', published: '2026-07-01T10:00:00Z' },
  { id: 'PLtestS3', title: 'Setlist Probe Herbst', count: 5, kind: 'setlist', published: '2025-10-05T10:00:00Z' },
  // same title as an arrangement row: must not get its extras
  { id: 'PLtestS4', title: 'Break Oxum', count: 6, kind: 'setlist', published: '2024-01-01T10:00:00Z' },
  { id: 'PLtestA1', title: 'Break Oxum', count: 2, kind: 'break', published: '2025-01-01T10:00:00Z' },
  { id: 'PLtestA2', title: 'Desenho Mangue', count: 3, kind: 'desenho', published: '2025-01-01T10:00:00Z' },
  { id: 'PLtestA3', title: 'Show Fehlt', count: 4, kind: 'show', published: '2025-01-01T10:00:00Z' },
  { id: 'PLtestA4', title: 'Break Unsicher', count: 1, kind: 'break', published: '2025-01-01T10:00:00Z' },
  { id: 'PLtestA5', title: 'Break Skript', count: 2, kind: 'break', published: '2025-01-01T10:00:00Z' },
  { id: 'PLtestA6', title: 'Ärger Über Öl', count: 2, kind: 'desenho', published: '2025-01-01T10:00:00Z' },
  { id: 'PLtestA7', title: 'Break (a+b) .* [x]', count: 3, kind: 'break', published: '2025-01-01T10:00:00Z' },
  { id: 'PLtestA8', title: LONG_TITLE, count: 2, kind: 'show', published: '2025-01-01T10:00:00Z' },
  // a #solo playlist: the Apps Script gives it kind 'show' too
  { id: 'PLtestA9', title: 'Solo Tamborim', count: 2, kind: 'show', published: '2025-01-01T10:00:00Z' },
  { id: 'PLtestO1', title: '<b>bold</b> & "quotes"', count: 7, kind: 'other', published: '2025-01-01T10:00:00Z' },
];

const NOTES = {
  oxum: 'https://docs.google.com/spreadsheets/d/test-oxum',
  mangue: 'https://example.com/mangue.pdf',
  solo: 'https://example.com/solo.pdf',
};

// Sign Oxum.png exists in site/assets/signs/; does-not-exist.png does not.
// DESENHO MANGUE in capitals: rows match titles case-insensitively.
const arrangements = `# Arrangements

| Arrangement | Sign | Notes |
|---|---|---|
| Break Oxum | Oxum.png | ${NOTES.oxum} |
| DESENHO MANGUE | | ${NOTES.mangue} |
| Show Fehlt | does-not-exist.png | |
| Ärger Über Öl | Oxum.png | |
| Solo Tamborim | Oxum.png | ${NOTES.solo} |
| Break Unsicher | | http://example.com/insecure.pdf |
| Break Skript | | javascript:alert(1) |
`;

const json = body => ({ status: 200, contentType: 'application/json', body });
const stub = route => route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>stub</title>' });

// Answers the page's data requests and stubs every outside site, then opens the library.
// Routes go on the context, not the page: a notes link opens a new tab, which must hit the stubs too.
// playlists: a JSON-able value, or a route.fulfill() options object via {response}; arrangements: text, or null for 404.
async function openLibrary(page, { playlists: list = playlists, response, arrangements: table = arrangements, memberName, blockStorage } = {}) {
  const ctx = page.context();
  await ctx.route('**/data/playlists.json', r => r.fulfill(response || json(JSON.stringify(list))));
  await ctx.route('**/arrangements.md', r => table == null ? r.fulfill({ status: 404, body: '' })
    : r.fulfill({ status: 200, contentType: 'text/markdown', body: table }));
  for (const site of ['https://www.youtube-nocookie.com/**', 'https://docs.google.com/**', 'https://example.com/**', 'https://app.sapucaiu.de/**'])
    await ctx.route(site, stub);
  if (memberName) await page.addInitScript(n => localStorage.setItem('sapucaiu:memberName', n), memberName);
  if (blockStorage) await page.addInitScript(() => { Storage.prototype.getItem = () => { throw new Error('blocked'); }; });
  await page.goto('/');
}

module.exports = { playlists, arrangements, NOTES, LONG_TITLE, openLibrary };
