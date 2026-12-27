// Library page (site/index.html), desktop Chromium. Test numbers refer to docs/playwright-tests-increment-1.md.
const { test, expect } = require('@playwright/test');
const { entries, entry, NOTES, LONG_TITLE, openLibrary } = require('./fixtures');

const search = page => page.getByLabel('Suchen');
// the suggestions the search box offers (its <datalist>)
const suggestions = page => search(page).evaluate(i => [...i.list.options].map(o => o.value));
const cards = page => page.locator('details.card');
const titles = page => page.locator('details.card .card-title');
// a card by section and exact title ("Break Oxum" is both a setlist and a break)
const card = (page, kind, title) =>
  page.locator(`#${kind} details.card`).filter({ has: page.locator('.card-title').getByText(title, { exact: true }) });
const toggle = c => c.locator('summary').click();
const toYouTube = request => /(^|\.)youtube(-nocookie)?\.com$/.test(new URL(request.url()).hostname);
const players = page => page.locator('iframe');

test.describe('A. search', () => {
  test.beforeEach(({ page }) => openLibrary(page));

  test('1. empty and under 3 characters show all, the 3rd character filters', async ({ page }) => {
    await expect(cards(page)).toHaveCount(entries.length);
    for (const q of ['q', 'qu', '  qu  ']) {
      await search(page).fill(q);
      await expect(cards(page)).toHaveCount(entries.length);
    }
    await search(page).fill('quo');
    await expect(titles(page)).toHaveText(['<b>bold</b> & "quotes"']);
    await search(page).press('Backspace');  // back to 2 characters: everything again
    await expect(search(page)).toHaveValue('qu');
    await expect(cards(page)).toHaveCount(entries.length);
  });

  test('2. short term, mid-word substring and full title match', async ({ page }) => {
    await search(page).fill('xum');
    await expect(titles(page)).toHaveText(['Break Oxum', 'Break Oxum']);  // setlist and break
    await search(page).fill('nsich');
    await expect(titles(page)).toHaveText(['Break Unsicher']);
    await search(page).fill('Desenho Mangue');
    await expect(titles(page)).toHaveText(['Desenho Mangue']);
  });

  test('3. case-insensitive, umlauts', async ({ page }) => {
    await search(page).fill('SETLIST');  // a word of the section's name: all setlists, also "Break Oxum"
    await expect(page.locator('section:visible h2')).toHaveText(['Auftritte Setlists']);
    await expect(titles(page)).toHaveCount(4);
    await search(page).fill('auftr');  // the start of the name
    await expect(page.locator('section:visible h2')).toHaveText(['Auftritte Setlists']);
    await expect(titles(page)).toHaveCount(4);
    await search(page).fill('über');  // title has "Über"
    await expect(titles(page)).toHaveText(['Ärger Über Öl']);
    await search(page).fill('ÄRGER');
    await expect(titles(page)).toHaveText(['Ärger Über Öl']);
  });

  test('4. outer spaces ignored, every word must match, in any order', async ({ page }) => {
    await search(page).fill('   mangue   ');
    await expect(titles(page)).toHaveText(['Desenho Mangue']);
    await search(page).fill('break o');
    await expect(titles(page)).toHaveText(['Break Oxum', 'Break Oxum']);
    await search(page).fill('oxum  brea');
    await expect(titles(page)).toHaveText(['Break Oxum', 'Break Oxum']);
    await search(page).fill('oxum mangue');  // each word matches something, but no entry has both
    await expect(page.getByText('Nichts gefunden.')).toBeVisible();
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
    await expect(page.locator('#desenho')).toBeVisible();
    await expect(page.locator('#setlist')).toBeHidden();
    await expect(page.locator('#other')).toBeHidden();
    await search(page).fill('zzz');
    await expect(page.getByText('Nichts gefunden.')).toBeVisible();
    await expect(page.locator('section:visible')).toHaveCount(0);
    await search(page).fill('');
    await expect(page.getByText('Nichts gefunden.')).toBeHidden();
    await expect(cards(page)).toHaveCount(entries.length);
  });

  test('8. start of a section name shows the whole section, plus title matches', async ({ page }) => {
    await openLibrary(page, { entries: [...entries, entry('PLtestO2', 'Desfile Warm-up', 'other')] });
    await search(page).fill('des');
    await expect(page.locator('#desenho .card-title')).toHaveText(['Ärger Über Öl', 'Desenho Mangue']);
    await expect(page.locator('#other .card-title')).toHaveText(['Desfile Warm-up']);  // "des" in the title
    await expect(page.locator('section:visible h2')).toHaveText(['Desenhos', 'Andere']);
    await search(page).fill('bre');  // all Breaks, plus the setlist "Break Oxum" by its title
    await expect(page.locator('section:visible h2')).toHaveText(['Auftritte Setlists', 'Breaks']);
    await expect(page.locator('#break details.card')).toHaveCount(4);
    await expect(page.locator('#setlist .card-title')).toHaveText(['Break Oxum']);
    await search(page).fill('sho');
    await expect(page.locator('section:visible h2')).toHaveText(['Shows + Solos']);
    await expect(page.locator('#show details.card')).toHaveCount(3);
    await search(page).fill('solo');  // the second word of "Shows + Solos" opens it too
    await expect(page.locator('section:visible h2')).toHaveText(['Shows + Solos']);
    await expect(page.locator('#show details.card')).toHaveCount(3);
    await search(page).fill('enho');  // inside the name, not its start: titles only
    await expect(titles(page)).toHaveText(['Desenho Mangue']);
    await search(page).fill('Andere');
    await expect(page.locator('section:visible h2')).toHaveText(['Andere']);
    await expect(titles(page)).toHaveCount(2);
  });
});

test.describe('B. cards and C. player', () => {
  let yt;  // YouTube requests, recorded from before the page loads
  test.beforeEach(({ page }) => {
    yt = [];
    page.on('request', r => toYouTube(r) && yt.push(r.url()));
    return openLibrary(page);
  });

  test('9 + 12 + 13. open shows the player, close removes it, reopen starts fresh', async ({ page }) => {
    const c = card(page, 'desenho', 'Desenho Mangue');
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
    const b = card(page, 'break', 'Break Oxum');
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
    const c = card(page, 'desenho', 'Desenho Mangue');
    await toggle(c);
    await expect(players(page)).toHaveCount(1);
    await search(page).fill('mangue');
    await expect(titles(page)).toHaveText(['Desenho Mangue']);
    await expect(c).not.toHaveAttribute('open');
    await expect(players(page)).toHaveCount(0);
  });

  test('14. YouTube is contacted only after a card is opened', async ({ page }) => {
    await expect(cards(page)).toHaveCount(entries.length);
    await page.waitForLoadState('networkidle');
    expect(yt).toEqual([]);
    await toggle(card(page, 'setlist', 'Setlist Karneval'));
    await expect.poll(() => yt.length).toBeGreaterThan(0);
    expect(yt[0]).toContain('youtube-nocookie.com/embed/videoseries?list=PLtestS1');
  });
});

test.describe('D. notes', () => {
  test.beforeEach(({ page }) => openLibrary(page));

  for (const [kind, t, href] of [['break', 'Break Oxum', NOTES.oxum], ['desenho', 'Desenho Mangue', NOTES.mangue], ['show', 'Solo Tamborim', NOTES.solo]]) {
    test(`15 + 16. ${kind}: notes button inside the open card opens a new tab`, async ({ page }) => {
      const c = card(page, kind, t);
      const notes = c.getByRole('link', { name: 'Noten' });
      await expect(notes).toBeHidden();  // inside the closed card
      await toggle(c);
      await expect(notes).toBeVisible();
      await expect(notes).toHaveAttribute('href', href);
      await expect(notes).toHaveAttribute('target', '_blank');
      await expect(notes).toHaveAttribute('rel', 'noopener');
      const [tab] = await Promise.all([page.context().waitForEvent('page'), notes.click()]);
      await tab.waitForLoadState();
      expect(tab.url()).toBe(href);
      await expect(page).toHaveURL('/');
      await expect(c).toHaveAttribute('open', '');
      await expect(c.locator('iframe')).toHaveCount(1);  // the video wasn't stopped by opening the notes
    });
  }

  test('17. no button for http:, javascript: or no notes', async ({ page }) => {
    for (const [kind, t] of [['break', 'Break Unsicher'], ['break', 'Break Skript'], ['desenho', 'Ärger Über Öl'], ['show', 'Show Fehlt']]) {
      const c = card(page, kind, t);
      await toggle(c);
      await expect(c.locator('iframe')).toHaveCount(1);
      await expect(c.getByRole('link')).toHaveCount(0);
    }
    const s = card(page, 'setlist', 'Break Oxum');  // same title as a break with notes
    await toggle(s);
    await expect(s.getByRole('link')).toHaveCount(0);
  });
});

test.describe('found in the repo', () => {
  test('18. order: setlists newest first, others A-Z in German', async ({ page }) => {
    await openLibrary(page);
    await expect(page.locator('#setlist .card-title')).toHaveText(
      ['Setlist Sommerfest', 'Setlist Karneval', 'Setlist Probe Herbst', 'Break Oxum']);
    await expect(page.locator('#break .card-title')).toHaveText(
      ['Break (a+b) .* [x]', 'Break Oxum', 'Break Skript', 'Break Unsicher']);
    await expect(page.locator('#desenho .card-title')).toHaveText(['Ärger Über Öl', 'Desenho Mangue']);  // Ä next to A
    await expect(page.locator('#show .card-title')).toHaveText([LONG_TITLE, 'Show Fehlt', 'Solo Tamborim']);
    await expect(page.locator('section:visible h2')).toHaveText(['Auftritte Setlists', 'Breaks', 'Desenhos', 'Shows + Solos', 'Andere']);
  });

  test('19. icons: what the row holds, words for screen readers', async ({ page }) => {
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
    await has('break', 'Break Oxum', 'Videos, Handzeichen, Noten', 3);
    await has('desenho', 'Desenho Mangue', 'Videos, Noten', 2);
    await has('desenho', 'Ärger Über Öl', 'Videos, Handzeichen', 2);
    await has('show', 'Solo Tamborim', 'Videos, Handzeichen, Noten', 3);
    await has('break', 'Break Unsicher', 'Videos', 1);
    await has('break', 'Break Skript', 'Videos', 1);
    await has('other', '<b>bold</b> & "quotes"', 'Videos', 1);
    // a sign file that doesn't exist is still announced: the page can't know before loading it
    await has('show', 'Show Fehlt', 'Videos, Handzeichen', 2);
  });

  test('20. hand sign loads on first open only; a missing file leaves no broken image', async ({ page }) => {
    const signs = [];
    page.on('request', r => r.url().includes('/signs/') && signs.push(r.url()));
    await openLibrary(page);
    const withSign = [['break', 'Break Oxum'], ['desenho', 'Ärger Über Öl'], ['show', 'Solo Tamborim']];
    for (const [kind, t] of withSign) {
      const img = card(page, kind, t).locator('img');
      await expect(img).toHaveCount(1);
      await expect(img).not.toHaveAttribute('src');
    }
    await page.waitForLoadState('networkidle');
    expect(signs).toEqual([]);
    for (const [kind, t] of withSign) {
      const c = card(page, kind, t);
      const img = c.locator('img');
      await toggle(c);
      await expect(img).toHaveAttribute('src', /\/storage\/v1\/object\/public\/signs\/Oxum\.png$/);
      await expect(img).toHaveAttribute('alt', 'Handzeichen: ' + t);
      await expect.poll(() => img.evaluate(i => i.complete && i.naturalWidth)).toBeGreaterThan(0);
    }
    const missing = card(page, 'show', 'Show Fehlt');
    await toggle(missing);
    await expect(missing.locator('iframe')).toHaveCount(1);
    await expect(missing.locator('img')).toHaveCount(0);
  });

  test('21a. search suggests only sections with entries, none if only one', async ({ page }) => {
    await openLibrary(page, { entries: entries.filter(e => e.type !== 'other') });
    await expect(cards(page)).toHaveCount(entries.length - 1);
    expect(await suggestions(page)).toEqual(['Auftritte Setlists', 'Breaks', 'Desenhos', 'Shows + Solos']);
    await openLibrary(page, { entries: entries.filter(e => e.type === 'show') });  // later routes win
    await expect(cards(page)).toHaveCount(3);
    expect(await suggestions(page)).toEqual([]);
  });

  test('21b. picking a suggestion is the same as typing it', async ({ page }) => {
    await openLibrary(page);
    await expect(cards(page)).toHaveCount(entries.length);
    expect(await suggestions(page)).toEqual(['Auftritte Setlists', 'Breaks', 'Desenhos', 'Shows + Solos', 'Andere']);
    // the full names match no title, so each shows its section only
    for (const [n, name, count] of [[1, 'Breaks', 4], [2, 'Desenhos', 2], [3, 'Shows + Solos', 3]]) {
      // the browser's suggestion popup can't be clicked: set the value the way picking does, with an input event
      await search(page).evaluate((i, n) => {
        i.value = i.list.options[n].value;
        i.dispatchEvent(new InputEvent('input', { inputType: 'insertReplacementText', bubbles: true }));
      }, n);
      await expect(page.locator('section:visible h2')).toHaveText([name]);
      await expect(titles(page)).toHaveCount(count);
    }
  });

  test('#23. two digits search a short year, two letters still show all', async ({ page }) => {
    await openLibrary(page, { entries: [...entries, entry('PLtestY1', 'Break Karneval 2025', 'break')] });
    await search(page).fill('25');
    await expect(titles(page)).toHaveText(['Break Karneval 25']);
    await search(page).fill('ka');
    await expect(cards(page)).toHaveCount(entries.length + 1);
  });

  for (const [name, response] of [
    ['404', { status: 404, body: '' }],
    ['empty list', { status: 200, contentType: 'application/json', body: '[]' }],
    ['invalid JSON', { status: 200, contentType: 'application/json', body: '[{"id":' }],
  ]) {
    test(`22. database answers ${name}: error message`, async ({ page }) => {
      await openLibrary(page, { response });
      await expect(page.getByText('Die Liste konnte nicht geladen werden.')).toBeVisible();
      await expect(cards(page)).toHaveCount(0);
    });
  }

  test('22. entries of an unknown type are listed under Andere, not dropped', async ({ page }) => {
    await openLibrary(page, { entries: [...entries, entry('PLtestX1', 'Neuer Typ', 'later')] });
    await expect(cards(page)).toHaveCount(entries.length + 1);
    await expect(card(page, 'other', 'Neuer Typ')).toBeVisible();
    expect(await suggestions(page)).toContain('Andere');
    await search(page).fill('neuer');
    await expect(titles(page)).toHaveText(['Neuer Typ']);
  });

  test('#58. section titles show the number of entries listed, also during a search; suggestions do not', async ({ page }) => {
    await openLibrary(page, { entries: [...entries, entry('PLtestX1', 'Neuer Typ', 'later')] });
    // the visible section titles as a member reads them, each with as many cards below it
    const counts = async expected => {
      await expect(page.locator('section:visible')).toHaveCount(expected.length);
      for (const [i, [name, count]] of expected.entries()) {
        const s = page.locator('section:visible').nth(i);
        await expect(s.getByRole('heading')).toHaveAccessibleName(`${name} (${count})`);
        await expect(s.locator('details.card')).toHaveCount(count);
      }
    };
    const total = [['Auftritte Setlists', 4], ['Breaks', 4], ['Desenhos', 2], ['Shows + Solos', 3], ['Andere', 2]];  // Andere: with the unknown type
    await counts(total);
    expect(await suggestions(page)).toEqual(total.map(([name]) => name));
    await search(page).fill('oxum');
    await counts([['Auftritte Setlists', 1], ['Breaks', 1]]);
    await search(page).fill('');
    await counts(total);
  });

  test('25. titles: shortened automatically or the display name; search and player keep the full title', async ({ page }) => {
    await openLibrary(page, {
      entries: [
        entry('PLtestT1', 'Grande Teste 2026 - Break Lua', 'break', { sign: 'Oxum.png' }),
        entry('PLtestT5', 'Grande Teste 2026 - Break Mar', 'break', { display_name: 'Mar' }),
        entry('PLtestT2', 'Break Finger Teste (Escola 2001)', 'show'),  // "Break" is part of the name: kept
        entry('PLtestT6', 'Show Teste Comprido', 'show', { display_name: 'A Show' }),
        entry('PLtestT3', 'Escola 2025 - Break Sol', 'desenho', { display_name: 'Sol 2025' }),  // shown exactly as written
        entry('PLtestT4', 'Escola 2025 - Break Sol', 'setlist'),
        entry('PLtestT7', 'Escola 2024 - Break Chuva', 'desenho', { display_name: '' }),  // cleared cell: automatic
        entry('PLtestT8', 'Desfile 1800 - Break Mar', 'show'),  // 4 digits but not a year: kept, and so is "Break"
      ],
    });
    // still sorted by the full title
    await expect(page.locator('#break .card-title')).toHaveText(['Grande Teste 26 - Lua', 'Mar']);
    await expect(page.locator('#desenho .card-title')).toHaveText(['Escola 24 - Chuva', 'Sol 2025']);
    await expect(page.locator('#show .card-title')).toHaveText(
      ['Break Finger Teste (Escola 01)', 'Desfile 1800 - Break Mar', 'A Show']);
    await expect(page.locator('#setlist .card-title')).toHaveText(['Escola 25 - Sol']);
    await search(page).fill('2026');
    await expect(titles(page)).toHaveText(['Grande Teste 26 - Lua', 'Mar']);
    await search(page).fill('sol 2025');
    await expect(titles(page)).toHaveText(['Escola 25 - Sol', 'Sol 2025']);
    await search(page).fill('break chuva');  // "Break" is only in the full title
    await expect(titles(page)).toHaveText(['Escola 24 - Chuva']);
    await search(page).fill('');
    const c = card(page, 'break', 'Grande Teste 26 - Lua');
    await toggle(c);
    await expect(c.locator('iframe')).toHaveAttribute('title', 'Grande Teste 2026 - Break Lua');
    await expect(c.locator('img')).toHaveAttribute('alt', 'Handzeichen: Grande Teste 2026 - Break Lua');
  });

  test('#42. a single video plays in the page', async ({ page }) => {
    await openLibrary(page, { entries: [entry('testVideo_1', 'Video Teste', 'break')] });
    const c = card(page, 'break', 'Video Teste');
    await expect(c.locator('summary .sr')).toHaveText('Videos');
    await toggle(c);
    await expect(c.locator('iframe')).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/testVideo_1');
  });

  test('#42. no video yet, or its id removed: no player, no icon, sign and notes work', async ({ page }) => {
    const yt = [];
    page.on('request', r => toYouTube(r) && yt.push(r.url()));
    const extras = { sign: 'Oxum.png', notes_url: NOTES.oxum };
    await openLibrary(page, { entries: [
      entry(null, null, 'break', { display_name: 'Ohne Video', ...extras }),
      entry(null, 'Video weg', 'break', extras),  // the YouTube title stays
      entry('testVideo_3', 'Setlist Datum', 'setlist'),
      entry(null, null, 'setlist', { display_name: 'Aaa ohne Datum', notes_url: NOTES.solo }),
    ] });
    await expect(page.locator('#setlist .card-title')).toHaveText(['Setlist Datum', 'Aaa ohne Datum']);  // no date: last
    for (const t of ['Ohne Video', 'Video weg']) {
      const c = card(page, 'break', t);
      await expect(c.locator('summary .sr')).toHaveText('Handzeichen, Noten');
      await expect(c.locator('summary svg')).toHaveCount(2);
      await toggle(c);
      await expect(c.getByRole('link', { name: 'Noten' })).toHaveAttribute('href', NOTES.oxum);
      await expect(c.locator('img')).toHaveAttribute('alt', 'Handzeichen: ' + t);
      await expect.poll(() => c.locator('img').evaluate(i => i.complete && i.naturalWidth)).toBeGreaterThan(0);
      await expect(players(page)).toHaveCount(0);
    }
    await page.waitForLoadState('networkidle');
    expect(yt).toEqual([]);
  });

  test('#42. sign and notes on any section', async ({ page }) => {
    await openLibrary(page, { entries: ['setlist', 'other'].map((type, i) =>
      entry('PLtestE' + i, 'Eintrag', type, { sign: 'Oxum.png', notes_url: NOTES.solo })) });
    for (const type of ['setlist', 'other']) {
      const c = card(page, type, 'Eintrag');
      await expect(c.locator('summary .sr')).toHaveText('Videos, Handzeichen, Noten');
      await toggle(c);
      await expect(c.getByRole('link', { name: 'Noten' })).toBeVisible();
      await expect(c.locator('img')).toBeVisible();
    }
  });

  test('#42. search over school, year, instruments and translated names; suggests schools and instruments', async ({ page }) => {
    await openLibrary(page, { entries: [
      entry('PLtestQ1', 'Eins', 'break', { school: 'Escola Azul', year: 2024, instruments: ['Tamborim', 'Surdo 1a'] }),
      entry('PLtestQ2', 'Zwei', 'desenho', { school: 'Escola Azul', year: 2023, instruments: ['Caixa'] }),
      entry('PLtestQ3', 'Drei', 'show', { school: 'Beta', instruments: ['Tamborim'], display_name_en: 'Three birds', display_name_pt: 'Três pássaros' }),
    ] });
    await expect(cards(page)).toHaveCount(3);
    expect(await suggestions(page)).toEqual(['Breaks', 'Desenhos', 'Shows + Solos', 'Beta', 'Escola Azul', 'Caixa', 'Surdo 1a', 'Tamborim']);
    for (const [q, found] of [['azul', ['Eins', 'Zwei']], ['tamborim', ['Eins', 'Drei']], ['Escola Azul', ['Eins', 'Zwei']],
      ['tamborim azul', ['Eins']], ['azul 23', ['Zwei']], ['24', ['Eins']], ['desenhos azul', ['Zwei']], ['surdo 1a', ['Eins']],
      ['birds', ['Drei']], ['pássaros', ['Drei']], ['Shows + Solos', ['Drei']]]) {
      await search(page).fill(q);
      await expect(titles(page), q).toHaveText(found);
    }
    await search(page).fill('caixa beta');
    await expect(page.getByText('Nichts gefunden.')).toBeVisible();
  });

  test('#51. Samba Lieder: between Desenhos and Shows + Solos, A-Z, found by its name, card with playlist, audio, notes, lyrics', async ({ page }) => {
    const audio_url = 'https://drive.google.com/file/d/testAudio-1_x/view', lyrics_url = 'https://example.com/lyrics.pdf';
    await openLibrary(page, { entries: [...entries,
      // the newer one second: A-Z, not newest first
      entry('PLtestM2', 'Escola Teste 2026', 'samba_enredo', { youtube_published: '2026-05-01T10:00:00+00:00', notes_url: NOTES.solo, audio_url, lyrics_url }),
      entry('PLtestM1', 'Escola Teste 2025', 'samba_enredo'),
    ] });
    await expect(cards(page)).toHaveCount(entries.length + 2);
    const names = ['Auftritte Setlists', 'Breaks', 'Desenhos', 'Samba Lieder', 'Shows + Solos', 'Andere'];
    await expect(page.locator('section:visible h2')).toHaveText(names);
    expect(await suggestions(page)).toEqual(names);
    for (const q of ['Samba Lieder', 'lied', 'samba']) {
      await search(page).fill(q);
      await expect(page.locator('section:visible h2'), q).toHaveText(['Samba Lieder']);
      await expect(titles(page), q).toHaveText(['Escola Teste 25', 'Escola Teste 26']);
    }
    const c = card(page, 'samba_enredo', 'Escola Teste 26');
    await expect(c.locator('summary .sr')).toHaveText('Videos, Audio, Noten, Liedtext');
    await toggle(c);
    await expect(c.locator('iframe')).toHaveCount(2);  // they arrive just after the click
    const order = await c.locator('.card-body > *').evaluateAll(list => list.map(e => e.title || e.alt || e.textContent));
    expect(order).toEqual(['Escola Teste 2026', 'Audio: Escola Teste 2026', 'Noten', 'Liedtext']);
    await expect(c.locator('iframe').first()).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/videoseries?list=PLtestM2');
  });

  test('#31. row layout: 44px rows, no sideways scroll on a phone, opening a row leaves its neighbours alone', async ({ page }) => {
    const box = l => l.evaluate(e => e.getBoundingClientRect().toJSON());
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 800 });
      await openLibrary(page);
      await expect(cards(page)).toHaveCount(entries.length);
      const heights = await page.locator('details.card summary').evaluateAll(s => s.map(e => e.offsetHeight));
      expect(Math.min(...heights), `${width}px`).toBeGreaterThanOrEqual(44);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${width}px`).toBeLessThanOrEqual(width);
      // the long title wraps onto several lines; its icon keeps its size
      const long = card(page, 'show', LONG_TITLE);
      expect((await box(long.locator('.card-title'))).height).toBeGreaterThan(3 * 17 * 1.2);
      const icon = await box(long.locator('summary svg'));
      expect([icon.width, icon.height]).toEqual([16, 16]);
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    await openLibrary(page);
    const [a, b] = [0, 1].map(i => page.locator('#break details.card').nth(i));
    const before = await box(b);
    expect((await box(a)).top).toBe(before.top);  // side by side, or the check below proves nothing
    await toggle(a);
    await expect(a.locator('iframe')).toBeVisible();
    expect((await box(a)).height).toBeGreaterThan(before.height);
    expect((await box(b)).height).toBe(before.height);
  });

  test.describe('#46. audio', () => {
    const AUDIO = 'https://drive.google.com/file/d/testAudio-1_x/view?usp=drive_link';
    const PLAYER = 'https://drive.google.com/file/d/testAudio-1_x/preview';
    const list = [
      entry('testVideo_1', 'Alles', 'break', { sign: 'Oxum.png', notes_url: NOTES.oxum, audio_url: AUDIO }),
      entry(null, null, 'break', { display_name: 'Nur Audio', audio_url: AUDIO }),
      entry('testVideo_2', 'Nur Video', 'break'),
    ];
    let drive;  // Google Drive requests, recorded from before the page loads
    test.beforeEach(({ page }) => {
      drive = [];
      page.on('request', r => new URL(r.url()).hostname === 'drive.google.com' && drive.push(r.url()));
    });

    test('below the video, above notes and sign; loads only when the card is opened', async ({ page }) => {
      await openLibrary(page, { entries: list });
      const c = card(page, 'break', 'Alles');
      await expect(c.locator('summary .sr')).toHaveText('Videos, Audio, Handzeichen, Noten');
      await expect(c.locator('summary svg')).toHaveCount(4);
      await page.waitForLoadState('networkidle');
      expect(drive).toEqual([]);
      await toggle(c);
      await expect(c.getByTitle('Audio: Alles')).toHaveAttribute('src', PLAYER);
      // twice: reopening must keep the order
      for (let i = 0; i < 2; i++) {
        await expect(c.locator('iframe')).toHaveCount(2);
        const order = await c.locator('.card-body > *').evaluateAll(list => list.map(e => e.title || e.alt || e.textContent));
        expect(order).toEqual(['Alles', 'Audio: Alles', 'Noten', 'Handzeichen: Alles']);
        await toggle(c);
        await expect(players(page)).toHaveCount(0);  // removing the iframe is what stops the sound
        await toggle(c);
      }
      await expect.poll(() => drive.length).toBeGreaterThan(0);
      expect(new Set(drive)).toEqual(new Set([PLAYER]));
    });

    test('without a video it comes first; opening another card stops it', async ({ page }) => {
      await openLibrary(page, { entries: list });
      const c = card(page, 'break', 'Nur Audio');
      await expect(c.locator('summary .sr')).toHaveText('Audio');
      await expect(c.locator('summary svg')).toHaveCount(1);
      await toggle(c);
      await expect(c.locator('.card-body > *')).toHaveCount(1);
      await expect(c.locator('.card-body > iframe')).toHaveAttribute('title', 'Audio: Nur Audio');
      await toggle(c);  // the player's invisible part lies over the row: it must not catch the tap
      await expect(players(page)).toHaveCount(0);
      await toggle(c);
      await expect(players(page)).toHaveCount(1);
      await toggle(card(page, 'break', 'Nur Video'));
      await expect(c).not.toHaveAttribute('open');
      await expect(page.getByTitle(/^Audio/)).toHaveCount(0);
      await expect(players(page)).toHaveCount(1);
    });

    test('keeps the resource key of an older file, and nothing else of the link', async ({ page }) => {
      const audio_url = 'https://drive.google.com/file/d/testAudio-1_x/view?usp=sharing&resourcekey=0-aB_c&x=1';
      await openLibrary(page, { entries: [entry(null, null, 'break', { display_name: 'Alt', audio_url })] });
      const c = card(page, 'break', 'Alt');
      await toggle(c);
      await expect(c.getByTitle('Audio: Alt')).toHaveAttribute('src', PLAYER + '?resourcekey=0-aB_c');
    });

    test('any other link gives no player and no icon', async ({ page }) => {
      // the database refuses these links; the page must not trust it
      const links = ['', 'javascript:alert(1)', 'http://drive.google.com/file/d/testAudio-1_x/view',
        'https://example.com/file/d/testAudio-1_x/view', 'https://drive.google.com/drive/folders/testAudio-1_x',
        'https://drive.google.com.example.com/file/d/testAudio-1_x/view'];
      await openLibrary(page, { entries: links.map((audio_url, i) => entry('PLtestU' + i, 'Eintrag ' + i, 'break', { audio_url })) });
      await expect(cards(page)).toHaveCount(links.length);
      for (const i of links.keys()) {
        const c = card(page, 'break', 'Eintrag ' + i);
        await expect(c.locator('summary .sr'), links[i]).toHaveText('Videos');
        await toggle(c);
        await expect(c.locator('iframe'), links[i]).toHaveCount(1);
        await expect(c.locator('iframe'), links[i]).toHaveAttribute('src', /youtube-nocookie/);
      }
      expect(drive).toEqual([]);
    });

    test('phone width: four icons and an open player, no sideways scrolling', async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 800 });
      await openLibrary(page, { entries: [{ ...list[0], youtube_title: LONG_TITLE }] });
      await toggle(card(page, 'break', LONG_TITLE));
      // of the 300px player only a 72px strip shows, 82px down: the video ends above it, the notes start below it
      const [video, audio, notes] = await Promise.all([page.getByTitle(LONG_TITLE, { exact: true }), page.getByTitle(/^Audio/),
        page.getByRole('link', { name: 'Noten' })].map(l => l.boundingBox()));
      expect(audio.width).toBeGreaterThan(200);
      expect(audio.height).toBe(300);
      const above = audio.y + 82 - (video.y + video.height), below = notes.y - (audio.y + 82 + 72);
      for (const gap of [above, below]) expect(gap).toBeCloseTo(8.8, 0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    });
  });

  test.describe('#47. lyrics', () => {
    const AUDIO = 'https://drive.google.com/file/d/testAudio-1_x/view';
    const LYRICS = 'https://drive.google.com/file/d/testLyrics-1/view?usp=drive_link';
    const all = entry('testVideo_1', 'Alles', 'break', { sign: 'Oxum.png', notes_url: NOTES.mangue, audio_url: AUDIO, lyrics_url: LYRICS });
    const liedtext = c => c.getByRole('link', { name: 'Liedtext', exact: true });

    test('button inside the open card opens the PDF in a new tab, the video stays', async ({ page }) => {
      await openLibrary(page, { entries: [entry('PLtestL1', 'Samba Enredo', 'other', { lyrics_url: LYRICS })] });
      const c = card(page, 'other', 'Samba Enredo');
      await expect(c.locator('summary .sr')).toHaveText('Videos, Liedtext');
      await expect(liedtext(c)).toBeHidden();  // inside the closed card
      await toggle(c);
      await expect(liedtext(c)).toBeVisible();
      await expect(liedtext(c)).toHaveAttribute('href', LYRICS);
      await expect(liedtext(c)).toHaveAttribute('target', '_blank');
      await expect(liedtext(c)).toHaveAttribute('rel', 'noopener');
      await expect(c.getByRole('link')).toHaveCount(1);  // no Noten button
      await c.locator('iframe').evaluate(f => { f.dataset.same = 'yes'; });  // a rebuilt player would lose this
      const [tab] = await Promise.all([page.context().waitForEvent('page'), liedtext(c).click()]);
      await tab.waitForLoadState();
      expect(tab.url()).toBe(LYRICS);
      await expect(page).toHaveURL('/');
      await expect(c).toHaveAttribute('open', '');
      await expect(c.locator('iframe')).toHaveAttribute('data-same', 'yes');
    });

    test('everything in one entry: order, icons, and not to be confused with the notes', async ({ page }) => {
      await openLibrary(page, { entries: [all] });
      const c = card(page, 'break', 'Alles');
      await expect(c.locator('summary .sr')).toHaveText('Videos, Audio, Handzeichen, Noten, Liedtext');
      await expect(c.locator('summary svg[aria-hidden="true"]')).toHaveCount(5);
      await toggle(c);
      const order = await c.locator('.card-body > *').evaluateAll(list => list.map(e => e.title || e.alt || e.textContent));
      expect(order).toEqual(['Alles', 'Audio: Alles', 'Noten', 'Liedtext', 'Handzeichen: Alles']);
      const notes = c.getByRole('link', { name: 'Noten' });
      await expect(notes).toHaveAttribute('href', NOTES.mangue);
      await expect(liedtext(c)).toHaveAttribute('href', LYRICS);
      const icon = l => l.locator('svg').innerHTML();
      expect(await icon(liedtext(c))).not.toBe(await icon(notes));
      expect(await icon(liedtext(c))).toBe(await c.locator('summary svg').last().innerHTML());  // same as in the row
    });

    test('lyrics only: one icon, opens to the button', async ({ page }) => {
      await openLibrary(page, { entries: [entry(null, null, 'other', { display_name: 'Nur Liedtext', lyrics_url: LYRICS })] });
      const c = card(page, 'other', 'Nur Liedtext');
      await expect(c.locator('summary .sr')).toHaveText('Liedtext');
      await expect(c.locator('summary svg')).toHaveCount(1);
      await toggle(c);
      await expect(liedtext(c)).toBeVisible();
      await expect(c.locator('.card-body > *')).toHaveCount(1);
    });

    test('no link, or not https: no button and no icon', async ({ page }) => {
      // the database refuses the last two; the page must not trust it
      const links = [null, '', 'http://example.com/insecure.pdf', 'javascript:alert(1)'];
      await openLibrary(page, { entries: links.map((lyrics_url, i) => entry('PLtestU' + i, 'Eintrag ' + i, 'break', { lyrics_url })) });
      await expect(cards(page)).toHaveCount(links.length);
      for (const i of links.keys()) {
        const c = card(page, 'break', 'Eintrag ' + i);
        await expect(c.locator('summary .sr'), links[i]).toHaveText('Videos');
        await expect(c.locator('summary svg'), links[i]).toHaveCount(1);
        await toggle(c);
        await expect(c.locator('iframe'), links[i]).toHaveCount(1);
        await expect(c.getByRole('link'), links[i]).toHaveCount(0);
      }
    });

    test('phone width: five icons, both buttons on one line, no sideways scrolling', async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 800 });
      await openLibrary(page, { entries: [{ ...all, youtube_title: LONG_TITLE }] });
      const c = card(page, 'break', LONG_TITLE);
      await expect(c.locator('summary svg')).toHaveCount(5);
      for (const icon of await c.locator('summary svg').all()) expect((await icon.boundingBox()).width).toBe(16);
      await toggle(c);
      await expect(c.locator('iframe')).toHaveCount(2);  // they arrive just after the click and move the buttons
      const buttons = [c.getByRole('link', { name: 'Noten' }), liedtext(c)];
      const [notes, lyrics] = await Promise.all(buttons.map(b => b.boundingBox()));
      expect(lyrics.y).toBe(notes.y);
      expect(lyrics.x).toBeGreaterThanOrEqual(notes.x + notes.width);
      for (const b of [notes, lyrics]) expect(b.height).toBeGreaterThanOrEqual(44);
      for (const b of buttons) expect(await b.evaluate(e => e.scrollWidth <= e.clientWidth)).toBe(true);  // text not cut off
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    });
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
    await expect(cards(page)).toHaveCount(entries.length);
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
    await expect(p3.locator('details.card')).toHaveCount(entries.length);
    await expect(p3.locator('#me')).toBeHidden();
  });
});

test.describe('#53. news', () => {
  const news = [
    { id: 3, text: 'Neu: Testfunktion' },
    { id: 2, text: 'Neuer Break: <b>Test</b> & "mehr"' },  // plain text, never HTML
    { id: 1, text: LONG_TITLE },
  ];
  const box = page => page.locator('#news');
  const heading = page => page.getByRole('heading', { name: 'Neuigkeiten' });
  const isOpen = (page, open) => expect(box(page)).toHaveJSProperty('open', open);
  // the page remembers a moment after the click: wait for it before opening the page again
  const click = async (page, remembered) => {
    await heading(page).click();
    await expect.poll(() => page.evaluate(() => localStorage.getItem('sapucaiu:libraryNewsClosed'))).toBe(remembered);
  };

  test('starts open above the search box, plain text in the given order, untouched by a search', async ({ page }) => {
    await openLibrary(page, { news });
    await isOpen(page, true);
    await expect(box(page).getByRole('listitem')).toHaveText(news.map(n => n.text));
    const [n, q] = [await box(page).boundingBox(), await search(page).boundingBox()];
    expect(n.y + n.height).toBeLessThanOrEqual(q.y);
    await page.setViewportSize({ width: 320, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await search(page).fill('qqq');
    await expect(page.getByText('Nichts gefunden.')).toBeVisible();
    await expect(box(page).getByRole('listitem').first()).toBeVisible();
  });

  test('stays closed until there is a new item', async ({ page }) => {
    const visit = async list => { await openLibrary(page, { news: list }); await expect(heading(page)).toBeVisible(); };
    await visit(news);
    await click(page, '3');
    await visit(news);
    await isOpen(page, false);
    await visit(news.slice(1));  // newest deleted
    await isOpen(page, false);
    await visit([{ id: 3, text: 'Tippfehler korrigiert' }, ...news.slice(1)]);
    await isOpen(page, false);
    await visit([{ id: 7, text: 'Neu' }, ...news]);  // ids can have gaps
    await isOpen(page, true);
    await click(page, '7');
    await click(page, null);  // opened again by hand: stays open
    await visit([{ id: 7, text: 'Neu' }, ...news]);
    await isOpen(page, true);
  });

  for (const [name, answer] of [
    ['no news', []],
    ['the table is missing', { status: 404, contentType: 'application/json', body: '{}' }],
    ['a broken answer', { status: 200, contentType: 'application/json', body: '[{"id":' }],
  ]) {
    test(`${name}: no section, the library works`, async ({ page }) => {
      await openLibrary(page, { news: answer });
      await expect(cards(page)).toHaveCount(entries.length);
      await expect(box(page)).toBeHidden();
    });
  }

  test('blocked storage: opens and closes, starts open every time', async ({ page }) => {
    await openLibrary(page, { news, blockStorage: true });
    await isOpen(page, true);
    await heading(page).click();
    await isOpen(page, false);
    await page.reload();
    await expect(heading(page)).toBeVisible();
    await isOpen(page, true);
  });
});
