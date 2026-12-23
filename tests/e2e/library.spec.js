// Library page (site/index.html), desktop Chromium. Test numbers refer to docs/playwright-tests-increment-1.md.
const { test, expect } = require('@playwright/test');
const { playlists, NOTES, LONG_TITLE, openLibrary } = require('./fixtures');

const search = page => page.getByLabel('Suchen');
// the suggestions the search box offers (its <datalist>)
const suggestions = page => search(page).evaluate(i => [...i.list.options].map(o => o.value));
const cards = page => page.locator('details.card');
const titles = page => page.locator('details.card .card-title');
// a card by section and exact title ("Break Oxum" is both a setlist and an arrangement)
const card = (page, kind, title) =>
  page.locator(`#${kind} details.card`).filter({ has: page.locator('.card-title').getByText(title, { exact: true }) });
const toggle = c => c.locator('summary').click();
const players = page => page.locator('iframe');

test.describe('A. search', () => {
  test.beforeEach(({ page }) => openLibrary(page));

  test('1. empty and under 3 characters show all, the 3rd character filters', async ({ page }) => {
    await expect(cards(page)).toHaveCount(playlists.length);
    for (const q of ['q', 'qu', '  qu  ']) {
      await search(page).fill(q);
      await expect(cards(page)).toHaveCount(playlists.length);
    }
    await search(page).fill('quo');
    await expect(titles(page)).toHaveText(['<b>bold</b> & "quotes"']);
    await search(page).press('Backspace');  // back to 2 characters: everything again
    await expect(search(page)).toHaveValue('qu');
    await expect(cards(page)).toHaveCount(playlists.length);
  });

  test('2. short term, mid-word substring and full title match', async ({ page }) => {
    await search(page).fill('xum');
    await expect(titles(page)).toHaveText(['Break Oxum', 'Break Oxum']);  // setlist and arrangement
    await search(page).fill('nsich');
    await expect(titles(page)).toHaveText(['Break Unsicher']);
    await search(page).fill('Desenho Mangue');
    await expect(titles(page)).toHaveText(['Desenho Mangue']);
  });

  test('3. case-insensitive, umlauts', async ({ page }) => {
    await search(page).fill('SETLIST');  // the section's name: all setlists, also "Break Oxum"
    await expect(page.locator('section:visible h2')).toHaveText(['Setlists']);
    await expect(titles(page)).toHaveCount(4);
    await search(page).fill('über');  // title has "Über"
    await expect(titles(page)).toHaveText(['Ärger Über Öl']);
    await search(page).fill('ÄRGER');
    await expect(titles(page)).toHaveText(['Ärger Über Öl']);
  });

  test('4. outer spaces ignored, inner space kept', async ({ page }) => {
    await search(page).fill('   mangue   ');
    await expect(titles(page)).toHaveText(['Desenho Mangue']);
    await search(page).fill('break o');
    await expect(titles(page)).toHaveText(['Break Oxum', 'Break Oxum']);
    await search(page).fill('breako');
    await expect(page.getByText('Nichts gefunden.')).toBeVisible();
  });

  test('5. very long term finds nothing, long title matches itself', async ({ page }) => {
    await search(page).fill('a'.repeat(500));
    await expect(page.getByText('Nichts gefunden.')).toBeVisible();
    await expect(cards(page)).toHaveCount(0);
    await search(page).fill(LONG_TITLE);
    await expect(titles(page)).toHaveText([LONG_TITLE]);
  });

  test('6. regex and HTML characters are plain text', async ({ page }) => {
    await search(page).fill('(a+b) .* [x]');
    await expect(titles(page)).toHaveText(['Break (a+b) .* [x]']);
    await search(page).fill('.* [');
    await expect(titles(page)).toHaveText(['Break (a+b) .* [x]']);
    await search(page).fill('<b>');
    await expect(titles(page)).toHaveText(['<b>bold</b> & "quotes"']);
    await expect(page.locator('.card-title b')).toHaveCount(0);  // title rendered as text, no element injected
  });

  test('7. no match message, clearing restores, empty sections hidden', async ({ page }) => {
    await search(page).fill('mangue');
    await expect(page.locator('#arrangement')).toBeVisible();
    await expect(page.locator('#setlist')).toBeHidden();
    await expect(page.locator('#other')).toBeHidden();
    await search(page).fill('zzz');
    await expect(page.getByText('Nichts gefunden.')).toBeVisible();
    await expect(page.locator('section:visible')).toHaveCount(0);
    await search(page).fill('');
    await expect(page.getByText('Nichts gefunden.')).toBeHidden();
    await expect(cards(page)).toHaveCount(playlists.length);
  });

  test('8. start of a section name shows the whole section, plus title matches', async ({ page }) => {
    const extra = { id: 'PLtestO2', title: 'Barra Warm-up', count: 1, kind: 'other', published: '2025-01-01T10:00:00Z' };
    await openLibrary(page, { playlists: [...playlists, extra] });
    await search(page).fill('arr');
    await expect(page.locator('#arrangement details.card')).toHaveCount(8);
    await expect(page.locator('#other .card-title')).toHaveText(['Barra Warm-up']);  // "arr" in the title
    await expect(page.locator('#setlist')).toBeHidden();
    await search(page).fill('rang');  // inside the name, not its start: titles only
    await expect(titles(page)).toHaveText([LONG_TITLE]);  // "Langes Arrangement ..."
    await search(page).fill('Andere');
    await expect(page.locator('section:visible h2')).toHaveText(['Andere']);
    await expect(titles(page)).toHaveCount(2);
  });
});

test.describe('B. cards and C. player', () => {
  let yt;  // YouTube requests, recorded from before the page loads
  test.beforeEach(({ page }) => {
    yt = [];
    page.on('request', r => r.url().includes('youtube') && yt.push(r.url()));
    return openLibrary(page);
  });

  test('9 + 12 + 13. open shows the player, close removes it, reopen starts fresh', async ({ page }) => {
    const c = card(page, 'arrangement', 'Desenho Mangue');
    await expect(players(page)).toHaveCount(0);
    await toggle(c);
    await expect(c).toHaveAttribute('open', '');
    const f = c.locator('iframe');
    await expect(f).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/videoseries?list=PLtestA2');
    await expect(f).toHaveAttribute('allowfullscreen', '');
    await expect(f).toHaveAttribute('allow', /autoplay/);
    await expect(f).toHaveAttribute('title', 'Desenho Mangue');
    await toggle(c);
    await expect(c).not.toHaveAttribute('open');
    await expect(players(page)).toHaveCount(0);  // removing the iframe is what stops the sound
    await expect.poll(() => yt.length).toBe(1);
    await toggle(c);
    await expect(players(page)).toHaveCount(1);
    await expect.poll(() => yt.length).toBe(2);  // player loaded again: the video starts over
  });

  test('10. opening a card closes the others; rapid toggling stays consistent', async ({ page }) => {
    const a = card(page, 'setlist', 'Setlist Karneval');
    const b = card(page, 'arrangement', 'Break Oxum');
    const o = card(page, 'other', '<b>bold</b> & "quotes"');
    for (const c of [a, b, o]) {
      await toggle(c);
      await expect(c).toHaveAttribute('open', '');
      await expect(page.locator('details.card[open]')).toHaveCount(1);
      await expect(players(page)).toHaveCount(1);
      await expect(c.locator('iframe')).toHaveCount(1);
    }
    for (let i = 0; i < 7; i++) await toggle(a);  // odd number: ends open
    await expect(a).toHaveAttribute('open', '');
    await expect(page.locator('details.card[open]')).toHaveCount(1);
    await expect(players(page)).toHaveCount(1);
  });

  test('11. searching while a card is open rebuilds the list: the card closes, its player is gone', async ({ page }) => {
    // Current behaviour, recorded on purpose: render() replaces every card, so even a term that still
    // matches the open card closes it. No player is left playing in the background.
    const c = card(page, 'arrangement', 'Desenho Mangue');
    await toggle(c);
    await expect(players(page)).toHaveCount(1);
    await search(page).fill('mangue');
    await expect(titles(page)).toHaveText(['Desenho Mangue']);
    await expect(c).not.toHaveAttribute('open');
    await expect(players(page)).toHaveCount(0);
  });

  test('14. YouTube is contacted only after a card is opened', async ({ page }) => {
    await expect(cards(page)).toHaveCount(playlists.length);
    await page.waitForLoadState('networkidle');
    expect(yt).toEqual([]);
    await toggle(card(page, 'setlist', 'Setlist Karneval'));
    await expect.poll(() => yt.length).toBeGreaterThan(0);
    expect(yt[0]).toContain('youtube-nocookie.com/embed/videoseries?list=PLtestS1');
  });
});

test.describe('D. notes', () => {
  test.beforeEach(({ page }) => openLibrary(page));

  test('15 + 16. notes button inside the open card opens a new tab', async ({ page }) => {
    const c = card(page, 'arrangement', 'Break Oxum');
    const notes = c.getByRole('link', { name: 'Noten' });
    await expect(notes).toBeHidden();  // inside the closed card
    await toggle(c);
    await expect(notes).toBeVisible();
    await expect(notes).toHaveAttribute('href', NOTES.oxum);
    await expect(notes).toHaveAttribute('target', '_blank');
    await expect(notes).toHaveAttribute('rel', 'noopener');
    const [tab] = await Promise.all([page.context().waitForEvent('page'), notes.click()]);
    await tab.waitForLoadState();
    expect(tab.url()).toBe(NOTES.oxum);
    await expect(page).toHaveURL('/');
    await expect(c).toHaveAttribute('open', '');
    await expect(c.locator('iframe')).toHaveCount(1);  // the video wasn't stopped by opening the notes
  });

  test('17. no button for http:, javascript: or no notes', async ({ page }) => {
    for (const t of ['Break Unsicher', 'Break Skript', 'Show Fehlt']) {
      const c = card(page, 'arrangement', t);
      await toggle(c);
      await expect(c.locator('iframe')).toHaveCount(1);
      await expect(c.getByRole('link')).toHaveCount(0);
    }
    const s = card(page, 'setlist', 'Break Oxum');  // same title as an arrangement with notes
    await toggle(s);
    await expect(s.getByRole('link')).toHaveCount(0);
  });
});

test.describe('found in the repo', () => {
  test('18. order: setlists newest first, others A-Z in German', async ({ page }) => {
    await openLibrary(page);
    await expect(page.locator('#setlist .card-title')).toHaveText(
      ['Setlist Sommerfest', 'Setlist Karneval', 'Setlist Probe Herbst', 'Break Oxum']);
    await expect(page.locator('#arrangement .card-title')).toHaveText([
      'Ärger Über Öl', 'Break (a+b) .* [x]', 'Break Oxum', 'Break Skript', 'Break Unsicher',
      'Desenho Mangue', LONG_TITLE, 'Show Fehlt']);
    await expect(page.locator('section:visible h2')).toHaveText(['Setlists', 'Arrangements', 'Andere']);
  });

  test('19. icons: what the row holds, extras only on arrangements, words for screen readers', async ({ page }) => {
    await openLibrary(page);
    const has = (kind, t, words, icons) => {
      const c = card(page, kind, t);
      return Promise.all([
        expect(c.locator('summary .sr')).toHaveText(words),
        expect(c.locator('summary svg[aria-hidden="true"]')).toHaveCount(icons),
      ]);
    };
    await has('setlist', 'Setlist Sommerfest', 'Videos', 1);  // no video count any more
    await has('setlist', 'Break Oxum', 'Videos', 1);
    await has('arrangement', 'Break Oxum', 'Videos, Handzeichen, Noten', 3);
    await has('arrangement', 'Desenho Mangue', 'Videos, Noten', 2);
    await has('arrangement', 'Break Unsicher', 'Videos', 1);
    await has('arrangement', 'Break Skript', 'Videos', 1);
    // a sign file that doesn't exist is still announced: the page can't know before loading it
    await has('arrangement', 'Show Fehlt', 'Videos, Handzeichen', 2);
  });

  test('20. hand sign loads on first open only; a missing file leaves no broken image', async ({ page }) => {
    const signs = [];
    page.on('request', r => r.url().includes('/assets/signs/') && signs.push(r.url()));
    await openLibrary(page);
    const c = card(page, 'arrangement', 'Break Oxum');
    const img = c.locator('img');
    await expect(img).toHaveCount(1);
    await expect(img).not.toHaveAttribute('src');
    await page.waitForLoadState('networkidle');
    expect(signs).toEqual([]);
    await toggle(c);
    await expect(img).toHaveAttribute('src', 'assets/signs/Oxum.png');
    await expect(img).toHaveAttribute('alt', 'Handzeichen: Break Oxum');
    await expect.poll(() => img.evaluate(i => i.complete && i.naturalWidth)).toBeGreaterThan(0);
    const missing = card(page, 'arrangement', 'Show Fehlt');
    await toggle(missing);
    await expect(missing.locator('iframe')).toHaveCount(1);
    await expect(missing.locator('img')).toHaveCount(0);
  });

  test('21a. search suggests only sections with playlists, none if only one', async ({ page }) => {
    await openLibrary(page, { playlists: playlists.filter(p => p.kind !== 'other') });
    await expect(cards(page)).toHaveCount(playlists.length - 1);
    expect(await suggestions(page)).toEqual(['Setlists', 'Arrangements']);
    await openLibrary(page, { playlists: playlists.filter(p => p.kind === 'arrangement') });  // later routes win
    await expect(cards(page)).toHaveCount(8);
    expect(await suggestions(page)).toEqual([]);
  });

  test('21b. picking a suggestion is the same as typing it', async ({ page }) => {
    await openLibrary(page);
    await expect(cards(page)).toHaveCount(playlists.length);
    expect(await suggestions(page)).toEqual(['Setlists', 'Arrangements', 'Andere']);
    // the browser's suggestion popup can't be clicked: set the value the way picking does, with an input event
    await search(page).evaluate(i => {
      i.value = i.list.options[1].value;
      i.dispatchEvent(new InputEvent('input', { inputType: 'insertReplacementText', bubbles: true }));
    });
    await expect(page.locator('section:visible h2')).toHaveText(['Arrangements']);
    await expect(titles(page)).toHaveCount(8);
  });

  test('#23. two digits search a short year, two letters still show all', async ({ page }) => {
    await openLibrary(page, { playlists: [...playlists, { id: 'PLtestY1', title: 'Break Karneval 2025', count: 1, kind: 'arrangement', published: '2025-01-01T10:00:00Z' }] });
    await search(page).fill('25');
    await expect(titles(page)).toHaveText(['Break Karneval 25']);
    await search(page).fill('ka');
    await expect(cards(page)).toHaveCount(playlists.length + 1);
  });

  for (const [name, response] of [
    ['404', { status: 404, body: '' }],
    ['empty list', { status: 200, contentType: 'application/json', body: '[]' }],
    ['invalid JSON', { status: 200, contentType: 'application/json', body: '[{"id":' }],
  ]) {
    test(`22. playlists ${name}: error message`, async ({ page }) => {
      await openLibrary(page, { response });
      await expect(page.getByText('Die Liste konnte nicht geladen werden.')).toBeVisible();
      await expect(cards(page)).toHaveCount(0);
    });
  }

  test('22. no arrangements.md: list works without extras', async ({ page }) => {
    await openLibrary(page, { arrangements: null });
    await expect(cards(page)).toHaveCount(playlists.length);
    const c = card(page, 'arrangement', 'Break Oxum');
    await expect(c.locator('summary .sr')).toHaveText('Videos');
    await toggle(c);
    await expect(c.locator('iframe')).toHaveCount(1);
    await expect(c.locator('img, a')).toHaveCount(0);
  });

  test('25. titles: shortened automatically or from the Short title column; search and player keep the full title', async ({ page }) => {
    const p = (id, title, kind = 'arrangement') => ({ id, title, count: 1, kind, published: '2025-01-01T10:00:00Z' });
    await openLibrary(page, {
      playlists: [
        p('PLtestT1', 'Grande Teste 2026 - Break Lua'),
        p('PLtestT2', 'Break Finger Teste (Escola 2001)'),  // "Break" is part of the name: kept
        p('PLtestT3', 'Escola 2025 - Break Sol'),
        p('PLtestT4', 'Escola 2025 - Break Sol', 'setlist'),  // same title, not an arrangement: no Short title
        p('PLtestT5', 'Escola 2024 - Break Chuva'),
        p('PLtestT6', 'Desfile 1800 - Break Mar'),  // 4 digits but not a year: kept, and so is "Break"
      ],
      // 4 and 3 cells mixed; the Short title is shown exactly as written, an empty one means automatic
      arrangements: '| Arrangement | Sign | Notes | Short title |\n|---|---|---|---|\n'
        + '| Escola 2025 - Break Sol | | | Sol 2025 |\n| Grande Teste 2026 - Break Lua | Oxum.png | |\n'
        + '| Escola 2024 - Break Chuva | | | |\n',
    });
    await expect(page.locator('#arrangement .card-title')).toHaveText([  // still sorted by the full title
      'Break Finger Teste (Escola 01)', 'Desfile 1800 - Break Mar', 'Escola 24 - Chuva', 'Sol 2025', 'Grande Teste 26 - Lua']);
    await expect(page.locator('#setlist .card-title')).toHaveText(['Escola 25 - Sol']);
    await search(page).fill('2026');
    await expect(titles(page)).toHaveText(['Grande Teste 26 - Lua']);
    await search(page).fill('sol 2025');
    await expect(titles(page)).toHaveText(['Sol 2025']);
    await search(page).fill('break sol');
    await expect(titles(page)).toHaveText(['Escola 25 - Sol', 'Sol 2025']);
    await search(page).fill('');
    const c = card(page, 'arrangement', 'Grande Teste 26 - Lua');
    await toggle(c);
    await expect(c.locator('iframe')).toHaveAttribute('title', 'Grande Teste 2026 - Break Lua');
    await expect(c.locator('img')).toHaveAttribute('alt', 'Handzeichen: Grande Teste 2026 - Break Lua');
  });

  test('#31. row layout: 44px rows, no sideways scroll on a phone, opening a row leaves its neighbours alone', async ({ page }) => {
    const box = l => l.evaluate(e => e.getBoundingClientRect().toJSON());
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 800 });
      await openLibrary(page);
      await expect(cards(page)).toHaveCount(playlists.length);
      const heights = await page.locator('details.card summary').evaluateAll(s => s.map(e => e.offsetHeight));
      expect(Math.min(...heights), `${width}px`).toBeGreaterThanOrEqual(44);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${width}px`).toBeLessThanOrEqual(width);
      // the long title wraps onto several lines; its icon keeps its size
      const long = card(page, 'arrangement', LONG_TITLE);
      expect((await box(long.locator('.card-title'))).height).toBeGreaterThan(3 * 17 * 1.2);
      const icon = await box(long.locator('summary svg'));
      expect([icon.width, icon.height]).toEqual([16, 16]);
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    await openLibrary(page);
    const [a, b] = [0, 1].map(i => page.locator('#arrangement details.card').nth(i));
    const before = await box(b);
    expect((await box(a)).top).toBe(before.top);  // side by side, or the check below proves nothing
    await toggle(a);
    await expect(a.locator('iframe')).toBeVisible();
    expect((await box(a)).height).toBeGreaterThan(before.height);
    expect((await box(b)).height).toBe(before.height);
  });

  test('23. header links go to the events app', async ({ page }) => {
    await openLibrary(page);
    await expect(page.getByRole('link', { name: 'Bibliothek' })).toHaveAttribute('aria-current', 'page');
    await page.getByRole('link', { name: 'Alle Veranstaltungen' }).click();
    await expect(page).toHaveURL('https://app.sapucaiu.de/');
    await page.goBack();
    await page.locator('a.home').click();
    await expect(page).toHaveURL('https://app.sapucaiu.de/');
  });

  test('24. name chip: hidden, shown with stored name, page works when storage is blocked', async ({ page, browser }) => {
    await openLibrary(page);
    await expect(cards(page)).toHaveCount(playlists.length);
    await expect(page.locator('#me')).toBeHidden();

    const p2 = await (await browser.newContext()).newPage();
    await openLibrary(p2, { memberName: 'Testa' });
    const chip = p2.getByRole('link', { name: /Testa/ });
    await expect(chip).toBeVisible();
    await expect(chip).toHaveAttribute('href', 'https://app.sapucaiu.de/#name');
    await chip.click();
    await expect(p2).toHaveURL('https://app.sapucaiu.de/#name');

    const p3 = await (await browser.newContext()).newPage();
    await openLibrary(p3, { blockStorage: true });
    await expect(p3.locator('details.card')).toHaveCount(playlists.length);
    await expect(p3.locator('#me')).toBeHidden();
  });
});
