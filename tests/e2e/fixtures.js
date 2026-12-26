// Made-up test data: the repo is public, so never real titles or ids.
// Shape: rows of the table library_entries (supabase/library.sql), as the database answers them.

const LONG_TITLE = 'Langes Arrangement ' + 'mit einem sehr langen Titel '.repeat(8).trim();  // 200+ characters

const NOTES = {
  oxum: 'https://docs.google.com/spreadsheets/d/test-oxum',
  mangue: 'https://example.com/mangue.pdf',
  solo: 'https://example.com/solo.pdf',
};

// One row; `more` sets any other column. Ids of 11 characters are single videos, all others playlists.
const entry = (youtube_id, youtube_title, type, more) => ({
  youtube_id, youtube_title, youtube_published: youtube_id && '2025-01-01T10:00:00+00:00', type,
  school: null, year: null, instruments: [], display_name: null, display_name_en: null, display_name_pt: null,
  sign: null, notes_url: null, audio_url: null, lyrics_url: null, ...more,
});

// The sign Oxum.png is answered by openLibrary; does-not-exist.png is a 404.
const entries = [
  entry('PLtestS1', 'Setlist Karneval', 'setlist', { youtube_published: '2026-02-10T10:00:00+00:00' }),
  entry('PLtestS2', 'Setlist Sommerfest', 'setlist', { youtube_published: '2026-07-01T10:00:00+00:00' }),
  entry('PLtestS3', 'Setlist Probe Herbst', 'setlist', { youtube_published: '2025-10-05T10:00:00+00:00' }),
  // same title as a break: each has its own sign and notes
  entry('PLtestS4', 'Break Oxum', 'setlist', { youtube_published: '2024-01-01T10:00:00+00:00' }),
  entry('PLtestA1', 'Break Oxum', 'break', { sign: 'Oxum.png', notes_url: NOTES.oxum }),
  entry('PLtestA2', 'Desenho Mangue', 'desenho', { sign: '', notes_url: NOTES.mangue }),  // '': a cleared cell
  entry('PLtestA3', 'Show Fehlt', 'show', { sign: 'does-not-exist.png' }),
  // the database refuses these two links; the page must not trust it
  entry('PLtestA4', 'Break Unsicher', 'break', { notes_url: 'http://example.com/insecure.pdf' }),
  entry('PLtestA5', 'Break Skript', 'break', { notes_url: 'javascript:alert(1)' }),
  entry('PLtestA6', 'Ärger Über Öl', 'desenho', { sign: 'Oxum.png' }),
  entry('PLtestA7', 'Break (a+b) .* [x]', 'break'),
  entry('PLtestA8', LONG_TITLE, 'show'),
  entry('PLtestA9', 'Solo Tamborim', 'show', { sign: 'Oxum.png', notes_url: NOTES.solo }),
  entry('PLtestO1', '<b>bold</b> & "quotes"', 'other'),
];

const json = body => ({ status: 200, contentType: 'application/json', body });
const stub = route => route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>stub</title>' });

// Answers the page's database and hand-sign requests, stubs every outside site, then opens the library.
// Routes go on the context, not the page: a notes link opens a new tab, which must hit the stubs too.
// response: a route.fulfill() options object instead of the entries.
// news: rows of library_news, or like response a route.fulfill() options object.
async function openLibrary(page, { entries: list = entries, news = [], response, memberName, blockStorage } = {}) {
  const ctx = page.context();
  await ctx.route('**/rest/v1/library_entries?**', r => {
    // only the columns the page asks for, like the database: a forgotten one must fail a test
    const columns = new URL(r.request().url()).searchParams.get('select').split(',');
    r.fulfill(response || json(JSON.stringify(list.map(e => Object.fromEntries(columns.map(c => [c, e[c]]))))));
  });
  await ctx.route('**/rest/v1/library_news?**', r => r.fulfill(Array.isArray(news) ? json(JSON.stringify(news)) : news));
  await ctx.route('**/storage/v1/object/public/signs/*', r =>
    r.fulfill(r.request().url().endsWith('/Oxum.png') ? { path: 'site/assets/icon-192.png' } : { status: 404, body: '' }));
  for (const site of ['https://www.youtube-nocookie.com/**', 'https://docs.google.com/**', 'https://drive.google.com/**', 'https://example.com/**', 'https://app.sapucaiu.de/**'])
    await ctx.route(site, stub);
  if (memberName) await page.addInitScript(n => localStorage.setItem('sapucaiu:memberName', n), memberName);
  if (blockStorage) await page.addInitScript(() => { Storage.prototype.getItem = () => { throw new Error('blocked'); }; });
  await page.goto('/');
}

module.exports = { entries, entry, NOTES, LONG_TITLE, openLibrary };
