import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';

// The contract of the Lista decision (docs/cancer/ui-contract.md, section Lista).
const base = process.env.SITE_URL ?? 'http://127.0.0.1:4321';
const CHROMIUM = process.env.CHROMIUM_PATH ?? '/snap/bin/chromium';
const BALSAS = '/municipio/210140-balsas/';
const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1280, height: 800 };

let browser;
before(async () => {
  browser = await chromium.launch({ executablePath: CHROMIUM, headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
});
after(async () => { await browser?.close(); });

const box = (page, selector) => page.locator(selector).first().evaluate(element => {
  const { left, top, right, bottom, width, height } = element.getBoundingClientRect();
  return { left, top, right, bottom, width, height };
});
const open = async (viewport, { path = '/', query = '', uf = 'MA', colorScheme = 'light' } = {}) => {
  const touch = viewport.width < 768;
  const context = await browser.newContext({ viewport, colorScheme, hasTouch: touch, isMobile: touch });
  const page = await context.newPage();
  page.on('close', () => { void context.close(); });
  await page.goto(`${base}${path}?visualizacao=lista${query}`);
  await page.waitForFunction(() => document.querySelector('.indicator-table tbody')?.children.length > 0);
  // From 768 px the UF is among the filters of the bar, not in the List.
  if (uf) await page.locator(!touch ? '#filter-uf' : '.indicator-table select').selectOption(uf);
  return page;
};
const row = (page, name) => page.locator('.indicator-table tbody tr').filter({ has: page.getByRole('link', { name, exact: true }) });
const toggle = (page, name) => page.getByRole('button', { name: `Mais dados de ${name}`, exact: true });
const isNarrow = page => page.locator('.indicator-table thead').evaluate(element => getComputedStyle(element).position === 'absolute');
const noHorizontalScroll = page => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
/** The data columns of a row that are on the screen. */
const visibleCells = (page, name) => row(page, name).locator('th, td').evaluateAll(cells => cells
  .filter(cell => cell.getBoundingClientRect().height > 0)
  .map(cell => cell.dataset.column));

test('narrow: a closed row has name, class with swatch, Faixa C and value, and the chevron opens the rest in place', async () => {
  const page = await open(PHONE);
  try {
    assert.equal(await isNarrow(page), true);
    assert.deepEqual(await visibleCells(page, 'Balsas'), ['name', 'status', 'value', 'more']);
    const reading = row(page, 'Balsas').locator('[data-reading]');
    assert.match(await reading.innerText(), /25% a 50%\s+Faixa C/);
    const swatch = await reading.locator('.row-swatch').evaluate(element => getComputedStyle(element).backgroundImage);
    assert.match(swatch, /repeating-linear-gradient/, 'the texture of the map');
    assert.equal(await row(page, 'Balsas').locator('[data-column="value"]').evaluate(element => getComputedStyle(element).fontSize), '20px');

    const control = toggle(page, 'Balsas');
    assert.equal(await control.getAttribute('aria-expanded'), 'false');
    assert.ok((await control.boundingBox()).height >= 44, 'a touch target');
    await control.click();
    assert.equal(await control.getAttribute('aria-expanded'), 'true');
    const opened = await row(page, 'Balsas').innerText();
    for (const expected of [/UF: MA/, /O que o número diz: 47% dos casos começaram o tratamento em até 60 dias\./, /Tendência: /, /Sem informação de tratamento: /, /Origem do dado: /, /Qualidade do registro na UF: Faixa C/]) {
      assert.match(opened, expected);
    }
    await control.click();
    assert.equal(await control.getAttribute('aria-expanded'), 'false');
    assert.deepEqual(await visibleCells(page, 'Balsas'), ['name', 'status', 'value', 'more']);
  } finally { await page.close(); }
});

test('regional data says so before the value, in short on a closed narrow row and in full elsewhere', async () => {
  const notice = 'Poucos casos no seu município. Este dado é de toda a região de São Luís.';
  const narrow = await open(PHONE);
  try {
    assert.deepEqual(await visibleCells(narrow, 'Alcântara'), ['name', 'status', 'origin', 'value', 'more']);
    const origin = row(narrow, 'Alcântara').locator('[data-column="origin"]');
    const top = locator => locator.evaluate(element => element.getBoundingClientRect().top);
    const beforeTheClass = async () => assert.ok(await top(origin) < await top(row(narrow, 'Alcântara').locator('[data-reading]')));
    assert.equal(await origin.innerText(), 'Dado da região');
    await beforeTheClass();
    await toggle(narrow, 'Alcântara').click();
    assert.equal(await origin.innerText(), `Origem do dado: ${notice}`);
    await beforeTheClass();
  } finally { await narrow.close(); }
  const wide = await open(DESKTOP);
  try {
    const origin = row(wide, 'Alcântara').locator('[data-column="origin"]');
    assert.equal(await origin.innerText(), notice);
    assert.ok((await origin.boundingBox()).x < (await row(wide, 'Alcântara').locator('[data-column="value"]').boundingBox()).x);
  } finally { await wide.close(); }
});

test('Como está hoje asks its question in view above the rows, and Tendência has none', async () => {
  for (const viewport of [PHONE, DESKTOP]) {
    const page = await open(viewport);
    try {
      const question = page.locator('.list-question');
      assert.equal(await question.innerText(), 'Dos casos tratados, quantos começaram em até 60 dias?');
      assert.ok((await question.boundingBox()).y < (await box(page, '.indicator-table .scroll')).top);
      await page.locator('#map-reading').evaluate(element => { element.value = 'trend'; element.dispatchEvent(new Event('change', { bubbles: true })); });
      await question.waitFor({ state: 'hidden' });
    } finally { await page.close(); }
  }
});

test('narrow: labels are real text, and a row stays open when the reading changes', async () => {
  const page = await open(PHONE);
  try {
    await toggle(page, 'Balsas').click();
    const label = row(page, 'Balsas').locator('[data-column="origin"] .cell-label');
    assert.equal(await label.textContent(), 'Origem do dado: ');
    assert.equal(await label.evaluate(element => getComputedStyle(element, '::before').content), 'none');
    await page.locator('.indicator-table select').selectOption('');
    await page.locator('.indicator-table select').selectOption('MA');
    assert.equal(await toggle(page, 'Balsas').getAttribute('aria-expanded'), 'true');
  } finally { await page.close(); }
});

test('the name opens Meu município from a row', async () => {
  const page = await open(PHONE);
  try {
    await page.getByRole('link', { name: 'Balsas', exact: true }).click();
    await page.waitForURL('**/municipio/210140-balsas/**');
    await page.locator('#municipality-content .profile').waitFor({ state: 'attached' });
    assert.match(await page.locator('#preview-heading').textContent(), /Balsas/);
  } finally { await page.close(); }
});

test('the form follows the width of the list, not of the window', async () => {
  const wideWindow = await open(DESKTOP, { path: BALSAS });
  try {
    assert.ok((await box(wideWindow, '.indicator-table')).width >= 640);
    assert.equal(await isNarrow(wideWindow), false, 'wide at 1280 px with the panel open');
  } finally { await wideWindow.close(); }
  const panelOpen = await open({ width: 768, height: 900 }, { path: BALSAS });
  try {
    assert.ok((await box(panelOpen, '.indicator-table')).width < 640);
    assert.equal(await isNarrow(panelOpen), true, 'narrow at 768 px with the panel open');
    await toggle(panelOpen, 'Balsas').click();
    assert.equal(await toggle(panelOpen, 'Balsas').getAttribute('aria-expanded'), 'true');
    assert.equal(await panelOpen.evaluate(() => scrollY), 0, 'rows scroll inside, also in this form');
  } finally { await panelOpen.close(); }
  const noPanel = await open({ width: 768, height: 900 });
  try {
    assert.equal(await isNarrow(noPanel), false, 'wide at 768 px with no panel');
  } finally { await noPanel.close(); }
  const justWide = await open({ width: 640, height: 900 });
  try {
    assert.equal((await box(justWide, '.indicator-table')).width, 640);
    assert.equal(await isNarrow(justWide), false, 'at exactly 640 px it is already wide');
  } finally { await justWide.close(); }
  const justNarrow = await open({ width: 639, height: 900 });
  try {
    assert.equal(await isNarrow(justNarrow), true);
  } finally { await justNarrow.close(); }
});

test('wide: a table scrolling inside the map area, with its header and municipality fixed, filters and panel in view', async () => {
  const page = await open(DESKTOP, { path: BALSAS, uf: '' });
  try {
    const list = await box(page, '.indicator-table');
    assert.equal(list.bottom, DESKTOP.height);
    assert.equal(list.top, (await box(page, '.map-controls')).bottom);
    const controls = await box(page, '.map-controls');
    const panel = await box(page, '#municipality-preview');
    await page.locator('.indicator-table .scroll').evaluate(element => { element.scrollTo(300, 900); });
    await page.waitForFunction(() => document.querySelector('.indicator-table .scroll').scrollTop > 0);
    assert.equal(await page.evaluate(() => scrollY), 0, 'the page stays put');
    assert.deepEqual(await box(page, '.map-controls'), controls);
    assert.deepEqual(await box(page, '#municipality-preview'), panel);
    const scroller = await box(page, '.indicator-table .scroll');
    assert.equal((await box(page, '.indicator-table thead th')).top, scroller.top, 'header fixed');
    const name = await page.locator('.indicator-table tbody th').nth(30).boundingBox();
    assert.equal(name.x, scroller.left, 'municipality fixed');
    assert.equal(await page.locator('.indicator-table [data-column="more"]').first().isVisible(), false, 'nothing to open: every field is in the table');
    assert.equal(await page.locator('.indicator-table thead').evaluate(element => getComputedStyle(element).position), 'static');
    const value = page.locator('.indicator-table tbody td[data-column="value"]').first();
    assert.equal(await value.evaluate(element => getComputedStyle(element).textAlign), 'right');
    assert.match(await value.evaluate(element => getComputedStyle(element).fontVariantNumeric), /tabular-nums/);
  } finally { await page.close(); }
});

test('wide at 1280 px with the panel open: no column is cut, the last ones in the inner scroll', async () => {
  const page = await open(DESKTOP, { path: BALSAS });
  try {
    const widths = await page.locator('.indicator-table thead th').evaluateAll(cells => cells
      .filter(cell => cell.getBoundingClientRect().width > 0)
      .map(cell => [cell.dataset.column, cell.getBoundingClientRect().width]));
    assert.deepEqual(widths.map(([column]) => column), ['name', 'uf', 'trend', 'status', 'origin', 'value', 'note', 'phrase', 'missing', 'quality']);
    for (const [column, width] of widths) assert.ok(width >= 40, `${column}: ${width}`);
    const scroller = page.locator('.indicator-table .scroll');
    await scroller.evaluate(element => { element.scrollLeft = element.scrollWidth; });
    const last = await box(page, '.indicator-table thead [data-column="quality"]');
    assert.ok(last.right <= (await box(page, '.indicator-table .scroll')).right + 1, 'the last column is reachable');
    assert.ok(last.right <= (await box(page, '#municipality-preview')).left + 1, 'and clear of the panel');
    assert.equal(await noHorizontalScroll(page), true);
  } finally { await page.close(); }
});

test('phone: rows scroll internally while UF, controls and notice remain reachable', async () => {
  const page = await open(PHONE, { uf: '' });
  try {
    const bar = await box(page, '.list-bar');
    const switcher = await box(page, '.view-controls');
    await page.locator('.indicator-table .scroll').hover();
    await page.mouse.wheel(0, 3000);
    await page.waitForFunction(() => document.querySelector('.indicator-table .scroll').scrollTop > 0);
    assert.equal(await page.evaluate(() => scrollY), 0);
    assert.deepEqual(await box(page, '.list-bar'), bar);
    assert.deepEqual(await box(page, '.view-controls'), switcher);
    assert.equal((await box(page, '.construction-notice')).top, 0);
    assert.ok((await box(page, '.filters-toggle')).top > 0);
    assert.equal(await noHorizontalScroll(page), true);
  } finally { await page.close(); }
});

test('the period stays in view and the long paragraph is in Como ler esta lista, with the warning of band C', async () => {
  const page = await open(PHONE);
  try {
    assert.match(await page.locator('.table-lede').innerText(), /^Referência: .+ · valor de 2022–2024$/);
    const paragraph = page.locator('.table-description');
    assert.equal(await paragraph.isVisible(), false);
    assert.match(await paragraph.textContent(), /Na faixa C: Muitos casos estão sem informação de tratamento/);
    await page.getByText('Como ler esta lista').click();
    assert.equal(await paragraph.isVisible(), true);
    await page.locator('#map-reading').evaluate(element => { element.value = 'trend'; element.dispatchEvent(new Event('change', { bubbles: true })); });
    await page.waitForFunction(() => /^Tendência/.test(document.querySelector('.table-lede').textContent));
    assert.match(await page.locator('.table-lede').innerText(), /^Tendência de \d{4}–\d{4} · valor de 2022–2024$/);
  } finally { await page.close(); }
});

for (const [form, viewport] of [['narrow', PHONE], ['wide', DESKTOP]]) {
  test(`${form}: the browser still exposes a table, with each cell of a closed row answering to its column`, async () => {
    const page = await open(viewport);
    const session = await page.context().newCDPSession(page);
    try {
      await session.send('Accessibility.enable');
      const { nodes } = await session.send('Accessibility.getFullAXTree');
      const roles = nodes.filter(node => !node.ignored).map(node => node.role?.value);
      for (const role of ['table', 'rowgroup', 'row', 'columnheader', 'rowheader', 'cell']) assert.ok(roles.includes(role), `${role} in the tree`);
      const headers = page.getByRole('columnheader');
      assert.equal(await headers.filter({ hasText: 'Tendência' }).getAttribute('aria-colindex'), '3');
      const cells = row(page, 'Balsas').locator('th, td');
      assert.deepEqual(await cells.evaluateAll(all => all.map(cell => [cell.dataset.column, cell.getAttribute('aria-colindex')])), [
        ['name', '1'], ['uf', '2'], ['trend', '3'], ['status', '4'], ['origin', '5'], ['value', '6'], ['note', '7'], ['phrase', '8'], ['missing', '9'], ['quality', '10'], ['more', '11'],
      ]);
      assert.equal(await row(page, 'Balsas').locator('th').getAttribute('role'), 'rowheader');
      assert.equal(await page.locator('#list-heading').evaluate(element => element.getBoundingClientRect().height <= 1), true, 'the titles are for screen readers only');
      assert.equal(await page.locator('.indicator-table caption').evaluate(element => element.getBoundingClientRect().height <= 1), true);
    } finally { await page.close(); }
  });
}

for (const viewport of [PHONE, { width: 320, height: 568 }]) test(`${viewport.width}: a phone sheet leaves last row fields and keyboard controls reachable`, async () => {
  const page = await open(viewport, { path: BALSAS });
  try {
    const sheet = await box(page, '#municipality-preview');
    assert.ok((await box(page, '.view-controls')).bottom <= sheet.top, 'Mapa/Lista above the sheet');
    const last = page.locator('.indicator-table tbody tr').last();
    const control = last.locator('[data-row-toggle]');
    await control.focus();
    await control.press('Enter');
    await page.locator('.indicator-table .scroll').evaluate(element => element.scrollTo(0, element.scrollHeight));
    assert.equal(await control.getAttribute('aria-expanded'), 'true');
    assert.equal(await page.evaluate(() => scrollY), 0);
    const fields = last.locator('[data-column=quality]');
    await fields.scrollIntoViewIfNeeded();
    assert.ok((await fields.boundingBox()).y + (await fields.boundingBox()).height <= (await box(page, '#municipality-preview')).top + 1, 'the final field is above the sheet');
    await control.press('Shift+Tab');
    await page.keyboard.press('Tab');
    assert.equal(await control.evaluate(element => element === document.activeElement), true);
    const focused = await control.boundingBox();
    assert.ok(focused.y >= (await box(page, '.indicator-table .scroll')).top - 1);
    assert.ok(focused.y + focused.height <= (await box(page, '#municipality-preview')).top + 1, 'the last keyboard control is above the sheet');
  } finally { await page.close(); }
});

test('the rows of the keyboard stay clear of the fixed parts', async () => {
  const page = await open(PHONE, { path: BALSAS, uf: 'MA' });
  try {
    const control = toggle(page, 'Balsas');
    await control.press('Shift+Tab');
    await page.keyboard.press('Tab');
    assert.equal(await control.evaluate(element => element === document.activeElement), true);
    const focused = await control.boundingBox();
    assert.ok(focused.y >= (await box(page, '.list-bar')).bottom - 1, 'not under the bar');
    assert.ok(focused.y + focused.height <= (await box(page, '#municipality-preview')).top + 1, 'not under the sheet');
    await page.keyboard.press('Enter');
    assert.equal(await control.getAttribute('aria-expanded'), 'true');
    assert.equal(await control.evaluate(element => element === document.activeElement), true);
    const outline = await control.evaluate(element => getComputedStyle(element).outlineStyle);
    assert.equal(outline, 'solid', 'focus is visible');
  } finally { await page.close(); }
});

test('at 320 px the bar stays on one line with all the UFs, and focus moving up never lands under it', async () => {
  const page = await open({ width: 320, height: 568 }, { uf: '' });
  try {
    const bar = await box(page, '.list-bar');
    assert.ok(bar.height <= 56, `the bar is ${bar.height} px tall`);
    assert.ok((await box(page, '.table-count')).height <= 24, 'the count on one line');
    assert.ok((await box(page, '.table-count')).right <= 320, 'and inside the screen');
    assert.equal(await page.locator('.list-bar label').evaluate(element => {
      const text = document.createRange();
      text.selectNodeContents(element.firstChild);
      return text.getClientRects().length;
    }), 1, 'UF on one line');
    const toggles = page.locator('.indicator-table [data-row-toggle]');
    await toggles.nth(12).focus();
    for (let step = 0; step < 12; step++) {
      await page.keyboard.press('Shift+Tab');
      const focused = await page.evaluate(() => {
        const { left, top, width, height } = document.activeElement.getBoundingClientRect();
        const hit = document.elementFromPoint(left + width / 2, top + height / 2);
        return hit === document.activeElement || document.activeElement.contains(hit);
      });
      assert.equal(focused, true, `step ${step}`);
    }
  } finally { await page.close(); }
});

test('rows are ordered by UF and name, never by value', async () => {
  const page = await open(PHONE, { uf: '' });
  try {
    const rows = await page.locator('.indicator-table tbody tr').evaluateAll(all => all.map(row => [
      row.querySelector('[data-column="uf"]').textContent.replace('UF: ', ''),
      row.querySelector('th').textContent,
    ]));
    const collator = new Intl.Collator('pt-BR');
    const sorted = [...rows].sort((a, b) => collator.compare(a[0], b[0]) || collator.compare(a[1], b[1]));
    assert.deepEqual(rows, sorted);
    const { municipalities } = await (await page.request.get(`${base}/dados/municipalities.json`)).json();
    assert.equal(rows.length, municipalities.length);
  } finally { await page.close(); }
});

test('prostate has no Situação, and mortality reads only as Tendência', async () => {
  const prostate = await open(PHONE, { query: '&tipo=prostate' });
  try {
    assert.deepEqual(await visibleCells(prostate, 'Balsas'), ['name', 'trend', 'value', 'more']);
    await toggle(prostate, 'Balsas').click();
    assert.match(await row(prostate, 'Balsas').innerText(), /Situação: Não se aplica/);
    assert.match(await prostate.locator('.table-lede').innerText(), /^Tendência de/);
  } finally { await prostate.close(); }
  const mortality = await open(PHONE, { query: '&indicador=mortality' });
  try {
    assert.deepEqual(await visibleCells(mortality, 'Balsas'), ['name', 'trend', 'value', 'more']);
    assert.match(await mortality.locator('.table-lede').innerText(), /^Tendência de/);
    await toggle(mortality, 'Balsas').click();
    const opened = await row(mortality, 'Balsas').innerText();
    assert.match(opened, /Situação: Não se aplica/);
    assert.doesNotMatch(opened, /Sem informação de tratamento|Qualidade do registro/, 'treatment fields only on treatment');
    assert.equal(await noHorizontalScroll(mortality), true);
    const value = row(mortality, 'Balsas').locator('[data-column="value"]');
    assert.equal(await value.locator('.value-unit').evaluate(element => getComputedStyle(element).display), 'block', 'the unit goes under the number');
    assert.match(await value.textContent(), /^\d+,\d+ por 100 mil$/);
  } finally { await mortality.close(); }
});

test('phone: the filters and the list call the exam Papanicolau, and the name fits the screen', async () => {
  const page = await browser.newPage({ viewport: PHONE });
  try {
    await page.goto(`${base}/?indicador=cytopathology&tipo=cervix&modo=tendencia&visualizacao=lista`);
    await page.locator('.indicator-table tbody tr').first().waitFor();
    const name = 'Papanicolau (25–64 anos; série até 2025)';
    assert.equal(await page.locator('#map-indicator-heading').textContent(), name);
    assert.equal(await page.locator('.indicator-name').textContent(), name);
    assert.equal(await page.locator('#map-indicator option:checked').textContent(), name);
    const summary = page.getByRole('button', { name: /Papanicolau · Colo do útero · Tendência/ });
    assert.equal(await summary.isVisible(), true);
    assert.equal(await summary.evaluate(element => element.scrollWidth <= element.clientWidth), true, 'the summary is not cut');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.goto(`${base}/?indicador=cytopathology&tipo=cervix&visualizacao=lista`);
    await page.locator('.indicator-table tbody tr').first().waitFor();
    const question = 'Dos Papanicolaus esperados, quantos foram feitos?';
    assert.equal(await page.locator('#map-indicator-heading').textContent(), question);
    assert.equal(await page.locator('.legend-corner-question').textContent(), question);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.doesNotMatch(await page.locator('body').innerText(), /citopatológic/i);
  } finally { await page.close(); }
});

test('HPV has no Tendência: its row reads as Situação, without inventing a trend class', async () => {
  const page = await browser.newPage({ viewport: PHONE });
  try {
    // No UF has HPV published yet, so the layer is built here, on the real municipalities.
    const source = await (await page.request.get(`${base}/dados/map/within_60_days/all.json`)).json();
    await page.route('**/map/hpv/*.json', route => route.fulfill({ json: {
      ...source, indicator: 'hpv', period: { ...source.period, trend: [] }, quality: undefined, has_status: true,
      reference: { value: 90, label: 'meta' },
      municipalities: { 210140: { origin: 'municipality', trend: null, status: 'from_50_to_reference', value: 72.4, status_note: null, without_treatment_info: null, quality_band: null, series_id: null } },
    } }));
    await page.goto(`${base}/?visualizacao=lista&indicador=hpv&modo=hoje`);
    await page.waitForFunction(() => document.querySelector('.indicator-table tbody')?.children.length > 0);
    await page.locator('.indicator-table select').selectOption('MA');
    assert.deepEqual(await visibleCells(page, 'Balsas'), ['name', 'status', 'value', 'more']);
    await toggle(page, 'Balsas').click();
    const opened = await row(page, 'Balsas').innerText();
    assert.match(opened, /50% até a meta/);
    assert.match(opened, /Tendência: Série curta, ainda sem direção/);
    assert.doesNotMatch(await page.locator('.table-lede').innerText(), /Tendência/);
    assert.doesNotMatch(await page.locator('.table-description').textContent(), /Período da Tendência/, 'no empty sentence');
  } finally { await page.close(); }
});

test('a layer that fails to load leaves no rows and offers a new try', async () => {
  for (const viewport of [PHONE, DESKTOP]) {
    const page = await browser.newPage({ viewport });
    let fail = true;
    try {
      await page.route('**/map/within_60_days/breast.json', route => fail ? route.fulfill({ status: 503, body: '' }) : route.continue());
      await page.goto(`${base}/?visualizacao=lista&tipo=breast&uf=PE`);
      await page.locator('#retry-data').waitFor();
      assert.equal(await page.locator('.indicator-table tbody tr').count(), 0);
      assert.equal(await page.locator('.table-lede').isVisible(), false);
      assert.match(await page.locator('.table-count').innerText(), /Sem resultados/);
      assert.equal(await noHorizontalScroll(page), true);
      assert.equal(await page.locator('#filter-status').textContent(), '', 'no count without the data');
      assert.equal(await page.locator('.indicator-table select').inputValue(), 'PE');
      const message = await box(page, '.data-feedback');
      const bar = await box(page, '.list-bar');
      assert.ok(message.top >= bar.bottom || message.bottom <= bar.top, 'the message leaves the bar free');
      fail = false;
      await page.locator('#retry-data').click();
      await page.waitForFunction(() => document.querySelector('.indicator-table tbody')?.children.length > 0);
      assert.equal(await page.locator('.table-lede').isVisible(), true);
      assert.equal(await page.locator('.indicator-table tbody tr').count(), 185, 'the filter was kept');
    } finally { await page.close(); }
  }
});

for (const colorScheme of ['light', 'dark']) {
  for (const [width, height] of [[320, 568], [768, 900], [1280, 800]]) {
    test(`no horizontal scroll outside the table at ${width} px in ${colorScheme}, with a row open`, async () => {
      for (const path of ['/', BALSAS]) {
        const page = await open({ width, height }, { path, colorScheme });
        try {
          if (await isNarrow(page)) await toggle(page, 'Alcântara').click();
          await page.getByText('Como ler esta lista').click();
          assert.equal(await noHorizontalScroll(page), true, path);
          await page.locator('body').evaluate(element => { element.style.zoom = '200%'; });
          assert.equal(await noHorizontalScroll(page), true, `${path} at 200%`);
        } finally { await page.close(); }
      }
    });
  }
}

test('without JavaScript the list is not offered and Municípios por UF is the way out', async () => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: PHONE });
  const page = await context.newPage();
  try {
    await page.goto(`${base}/?visualizacao=lista`);
    assert.equal(await page.locator('.indicator-table').isVisible(), false);
    assert.equal(await page.locator('.view-controls').isVisible(), false);
    const link = page.locator('a[href*="/municipios/"]').first();
    assert.equal(new URL(await link.getAttribute('href'), base).pathname, '/municipios/');
  } finally { await context.close(); }
});

test('native 200% zoom at 1280 px, in both themes: the list fits and keeps the wide or narrow form of its width', async () => {
  const extension = fileURLToPath(new URL('../shared/zoom-extension', import.meta.url));
  for (const colorScheme of ['light', 'dark']) {
    const context = await chromium.launchPersistentContext('', {
      executablePath: CHROMIUM, headless: true, colorScheme, viewport: DESKTOP,
      ignoreDefaultArgs: ['--disable-extensions'],
      args: ['--no-sandbox', `--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
    });
    try {
      const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
      const page = await context.newPage();
      await page.goto(`${base}/?visualizacao=lista`);
      await page.waitForFunction(() => document.querySelector('.indicator-table tbody')?.children.length > 0);
      await page.locator('#filter-uf').selectOption('MA');
      await worker.evaluate(async base => {
        const tabs = await chrome.tabs.query({});
        await chrome.tabs.setZoom(tabs.find(tab => tab.url.startsWith(base)).id, 2);
      }, base);
      await page.waitForFunction(() => innerWidth === 640);
      assert.equal(await isNarrow(page), false, 'exactly 640 px of list');
      assert.equal(await noHorizontalScroll(page), true);
      const rows = page.locator('.indicator-table .scroll');
      assert.ok((await box(page, '.indicator-table .scroll')).height >= 200, 'room for the rows');
      await rows.focus();
      await page.keyboard.press('PageDown');
      await page.waitForFunction(() => document.querySelector('.indicator-table .scroll').scrollTop > 0);
    } finally { await context.close(); }
  }
});

for (const [viewport, colorScheme] of [[PHONE, 'light'], [{ width: 320, height: 568 }, 'dark']]) {
  test(`${viewport.width}: selecting names during loading preserves the current list exploration`, async () => {
    const page = await open(viewport, { uf: 'PE', query: '&tipo=breast', colorScheme });
    let release;
    const pending = new Promise(resolve => { release = resolve; });
    try {
      await page.route('**/municipio/260960-olinda/', async route => { await pending; await route.continue(); });
      const olinda = page.getByRole('link', { name: 'Olinda', exact: true });
      await toggle(page, 'Olinda').click();
      await olinda.click();
      assert.equal(new URL(page.url()).pathname, '/municipio/260960-olinda/');
      const recife = page.getByRole('link', { name: 'Recife', exact: true });
      await recife.scrollIntoViewIfNeeded();
      const position = await page.locator('.indicator-table .scroll').evaluate(element => element.scrollTop);
      await recife.click();
      await page.locator('.profile[data-code="261160"]').waitFor({ state: 'attached' });
      release();
      await page.waitForLoadState('networkidle');
      assert.match(await page.locator('#preview-heading').innerText(), /Recife/);
      assert.equal(await page.locator('[data-preview-content]').isVisible(), false);
      assert.equal(await page.locator('.indicator-table select').inputValue(), 'PE');
      assert.equal(await toggle(page, 'Olinda').getAttribute('aria-expanded'), 'true');
      assert.equal(new URL(page.url()).searchParams.get('tipo'), 'breast');
      assert.equal(new URL(page.url()).searchParams.get('visualizacao'), 'lista');
      assert.equal(await page.evaluate(() => scrollY), 0);
      assert.ok(Math.abs(await page.locator('.indicator-table .scroll').evaluate(element => element.scrollTop) - position) < 3);
      await page.locator('[data-view="mapa"]').click();
      await page.locator('[data-view="lista"]').click();
      await page.waitForFunction(position => Math.abs(document.querySelector('.indicator-table .scroll').scrollTop - position) < 3, position);
      assert.equal(await toggle(page, 'Olinda').getAttribute('aria-expanded'), 'true');
      assert.equal(new URL(page.url()).pathname, '/municipio/261160-recife/');
    } finally { release(); await page.close(); }
  });
}

// The Fluxo de tratamento, whose texts are the ones of the ficha (cancer spec, sections 11.1 and 11.2).
const flowOf = async (page, type) => (await page.request.get(`${base}/dados/treatment_flow/${type}.json`)).json();
const headerNames = page => page.locator('.indicator-table thead th').evaluateAll(all => all.filter(th => !th.hidden).map(th => th.textContent.trim()));
const FLOW_HEADERS = ['Município', 'UF', 'Origem do dado', 'Faixa de distância', 'Distância típica', 'Qualidade do registro na UF', 'Serviço habilitado mais próximo', 'Casos por ano na região', 'Destinos', 'Período', 'Mais dados'];
const OPEN_CELLS = ['name', 'uf', 'origin', 'distance-band', 'value', 'quality', 'service', 'volume', 'destinations', 'basis', 'more'];

test('the Deslocamento as a list, narrow: the typical distance and its band closed; the service, the volume and the destinations open', async () => {
  const page = await open(PHONE, { query: '&modo=fluxo', uf: 'PE' });
  try {
    const { municipalities } = await flowOf(page, 'all');
    const { destinations, typical_distance_km: typical } = municipalities['260010'];
    assert.equal(await page.locator('.list-question').innerText(), 'Quanto os moradores se deslocam para começar o tratamento?');
    assert.equal(await page.locator('.table-lede').innerText(), 'Distância típica · casos de 2022–2024');
    const city = 'Afogados da Ingazeira';
    assert.deepEqual(await visibleCells(page, city), ['name', 'distance-band', 'value', 'more']);
    assert.equal(await row(page, city).locator('[data-column="distance-band"]').innerText(), 'Mais de 200 km');
    assert.equal(await row(page, city).locator('[data-column="value"]').innerText(), `${Math.round(typical)} km`);
    assert.equal(await row(page, 'Recife').locator('[data-column="value"]').innerText(), 'No próprio município');
    await toggle(page, city).click();
    assert.equal(await toggle(page, city).getAttribute('aria-expanded'), 'true');
    assert.deepEqual(await visibleCells(page, city), OPEN_CELLS);
    assert.equal(await row(page, city).locator('[data-column="service"]').innerText(), 'Serviço habilitado mais próximo: Não há serviço habilitado a até 50 km. O mais próximo fica a 89 km. A radioterapia mais próxima fica a 183 km do seu município.');
    assert.match(await row(page, city).locator('[data-column="volume"]').innerText(), /^Casos por ano na região: Na região, .* casos por ano começaram o tratamento a mais de 50 km\.$/);
    const items = await row(page, city).locator('[data-column="destinations"] li').allInnerTexts();
    assert.equal(items.length, destinations.length + 1);
    assert.equal(items[0], `Recife (PE), a ${Math.round(destinations[0].distance_km)} km: ${destinations[0].percent}%`);
    assert.match(items.at(-1), /^Outros municípios: (menos de )?\d+%$/);
    assert.equal(await row(page, city).locator('[data-column="origin"]').innerText(), 'Origem do dado: Dado do próprio município.');
    assert.equal(await row(page, city).locator('[data-column="basis"]').innerText(), 'Período: Casos tratados com quimioterapia ou radioterapia em 2022–2024.');
    assert.equal(await noHorizontalScroll(page), true);
  } finally { await page.close(); }
});

test('regional data, the change to "Todos os cânceres" and Dado insuficiente read in the List as in the ficha', async () => {
  const page = await open(PHONE, { query: '&modo=fluxo&tipo=cervix', uf: '' });
  try {
    assert.equal(await page.locator('#indicator-caveat').isVisible(), false, 'the notice of the regions without arrows belongs to the map');
    const [chosen, all, { municipalities }] = [await flowOf(page, 'cervix'), await flowOf(page, 'all'),
      await (await page.request.get(`${base}/dados/municipalities.json`)).json()];
    const example = (own, general) => municipalities.find(({ code }) => chosen.municipalities[code].origin === own && (!general || all.municipalities[code].origin === general));
    const cases = [
      ['regional', example('immediate_region'), 'Dado da região'],
      ['substituted', example('insufficient', 'municipality'), 'Todos os cânceres'],
      ['substituted and regional', example('insufficient', 'immediate_region'), 'Todos os cânceres · Dado da região'],
      ['insufficient', example('insufficient', 'insufficient'), null],
    ];
    for (const [label, place, mark] of cases) {
      assert.ok(place, label);
      const listed = page.locator(`.indicator-table tr[data-code="${place.code}"]`);
      const origin = listed.locator('[data-column="origin"]');
      if (mark) assert.equal(await origin.innerText(), mark, label);
      else {
        assert.equal(await listed.locator('[data-column="distance-band"]').innerText(), 'Dado insuficiente');
        assert.equal(await listed.locator('[data-column="value"]').innerText(), '—');
      }
      await listed.locator('[data-row-toggle]').click();
      const text = (await origin.innerText()).replace('Origem do dado: ', '');
      const service = (await listed.locator('[data-column="service"]').innerText()).replace('Serviço habilitado mais próximo: ', '');
      const items = await listed.locator('[data-column="destinations"] li').allInnerTexts();
      const href = await listed.locator('th a').getAttribute('href');
      const ficha = await page.context().newPage();
      await ficha.route('**/*.js', route => route.abort());
      await ficha.goto(new URL(new URL(href, base).pathname, base).href);
      const card = ficha.locator('#tipo-cervix [data-profile-row="treatment_flow"]');
      const cardText = (await card.textContent()).replace(/\s+/g, ' ');
      const fichaItems = (await card.locator('.flow-destinations li').allTextContents()).map(item => item.replace(/\s+/g, ' ').trim());
      await ficha.close();
      assert.deepEqual(items.map(item => item.replace(/: (?=[^:]*$)/, ' ')), fichaItems, label);
      for (const sentence of `${text} ${service}`.split(/(?<=\.) /)) assert.ok(cardText.includes(sentence), `${label}: ${sentence}`);
    }
  } finally { await page.close(); }
});

test('the List of the Deslocamento warns of the band C, without waiting for the layer that has it', async () => {
  const page = await open(PHONE, { uf: '' });
  let release;
  const held = new Promise(resolve => { release = resolve; });
  try {
    await page.route('**/dados/map/within_60_days/all.json', async route => { await held; await route.continue(); });
    await page.goto(`${base}/?visualizacao=lista&modo=fluxo&uf=MA`);
    await toggle(page, 'Balsas').click();
    const quality = row(page, 'Balsas').locator('[data-column="quality"]');
    assert.equal(await quality.isVisible(), false);
    release();
    await quality.waitFor();
    assert.match(await quality.innerText(), /^Qualidade do registro na UF: Faixa C \([\d,]+% sem informação de tratamento\)\. Muitos casos estão sem informação de tratamento; o resultado pode não representar toda a situação\.$/);
    assert.equal(await toggle(page, 'Balsas').getAttribute('aria-expanded'), 'true');
    await page.getByText('Como ler esta lista').click();
    assert.match(await page.locator('.flow-description').innerText(), /Na faixa C: Muitos casos estão sem informação/);
    assert.equal(await noHorizontalScroll(page), true);
  } finally { release(); await page.close(); }
});

for (const [form, viewport] of [['narrow', PHONE], ['wide', DESKTOP]]) {
  test(`${form}: the Deslocamento is a table whose cells answer to the headers of this reading, which leave with it`, async () => {
    const page = await open(viewport, { query: '&modo=fluxo', uf: 'PE' });
    const session = await page.context().newCDPSession(page);
    try {
      assert.equal(await isNarrow(page), form === 'narrow');
      assert.deepEqual(await headerNames(page), FLOW_HEADERS);
      const cells = await row(page, 'Olinda').locator('th, td').evaluateAll(all => all.map(cell => [cell.dataset.column, cell.getAttribute('role'), cell.getAttribute('aria-colindex')]));
      const indexes = Object.fromEntries(await page.locator('.indicator-table thead th:not([hidden])').evaluateAll(all => all.map(th => [th.dataset.column, th.getAttribute('aria-colindex')])));
      assert.deepEqual(cells.map(([column]) => column), OPEN_CELLS);
      for (const [column, role, index] of cells) {
        assert.equal(role, column === 'name' ? 'rowheader' : 'cell');
        assert.equal(index, indexes[column], column);
      }
      await session.send('Accessibility.enable');
      const { nodes } = await session.send('Accessibility.getFullAXTree');
      const exposed = nodes.filter(node => !node.ignored);
      for (const role of ['table', 'rowgroup', 'row', 'columnheader', 'rowheader', 'cell']) assert.ok(exposed.some(node => node.role?.value === role), `${role} in the tree`);
      assert.deepEqual(exposed.filter(node => node.role?.value === 'columnheader').map(node => node.name.value), form === 'narrow' ? FLOW_HEADERS : FLOW_HEADERS.slice(0, -1), 'a header for every column on the screen');
      assert.equal(await page.locator('.indicator-table table').getAttribute('aria-describedby'), 'flow-description');
      await page.getByText('Como ler esta lista').click();
      assert.equal(await page.locator('.flow-description').isVisible(), true);
      assert.equal(await page.locator('.table-description').isVisible(), false);
      assert.match(await page.locator('.flow-description').innerText(), /Cirurgias não entram\..*não são indicação de onde se tratar/);
      if (form === 'wide') {
        assert.ok((await row(page, 'Olinda').locator('[data-column="destinations"] li').count()) > 1);
        assert.equal(await page.locator('.indicator-table [data-column="more"]').first().isVisible(), false);
      }
      await page.locator('#map-reading').evaluate(element => { element.value = 'status'; element.dispatchEvent(new Event('change', { bubbles: true })); });
      await page.waitForFunction(() => /^Referência/.test(document.querySelector('.table-lede').textContent));
      assert.equal((await headerNames(page)).includes('Faixa de distância'), false);
      assert.equal(await page.locator('.indicator-table table').getAttribute('aria-describedby'), 'table-description');
    } finally { await page.close(); }
  });
}

test('the List of the Deslocamento is ordered by UF and name, and goes on without the map and without the services', async () => {
  const page = await open(PHONE, { uf: '' });
  try {
    await page.route('**/dados/municipalities.topojson', route => route.abort());
    await page.route('**/dados/nearest_services.json', route => route.abort());
    await page.goto(`${base}/?visualizacao=lista&modo=fluxo`);
    await page.locator('#retry-services').waitFor();
    const { municipalities } = await (await page.request.get(`${base}/dados/municipalities.json`)).json();
    const { compare } = new Intl.Collator('pt-BR');
    assert.deepEqual(await page.locator('.indicator-table tbody tr').evaluateAll(all => all.map(({ dataset }) => dataset.code)),
      municipalities.toSorted((a, b) => compare(a.uf, b.uf) || compare(a.name, b.name)).map(({ code }) => code));
    assert.equal((await headerNames(page)).includes('Serviço habilitado mais próximo'), false, 'no empty column that could read as no service');
    await page.locator('.indicator-table select').selectOption('PE');
    await toggle(page, 'Olinda').click();
    assert.deepEqual(await visibleCells(page, 'Olinda'), OPEN_CELLS.filter(column => column !== 'service'));
    await page.unroute('**/dados/nearest_services.json');
    const position = await page.locator('.indicator-table .scroll').evaluate(element => element.scrollTop);
    assert.ok(position > 0);
    await page.locator('#retry-services').click();
    await row(page, 'Olinda').locator('[data-column="service"]').waitFor();
    assert.equal(await page.locator('#services-status').textContent(), '');
    assert.equal(await page.locator('.indicator-table select').inputValue(), 'PE');
    assert.ok(Math.abs(await page.locator('.indicator-table .scroll').evaluate(element => element.scrollTop) - position) < 3, 'the retry keeps the reading position');
  } finally { await page.close(); }
});

test('in the reading of the arrows, Mapa/Lista keeps the reading, the selection, the UF, the open rows and the position', async () => {
  const page = await open(PHONE, { path: '/municipio/260960-olinda/', query: '&modo=fluxo', uf: 'PE' });
  try {
    await toggle(page, 'Olinda').scrollIntoViewIfNeeded();
    await toggle(page, 'Olinda').click();
    const scroller = page.locator('.indicator-table .scroll');
    const position = await scroller.evaluate(element => element.scrollTop);
    assert.ok(position > 0);
    await page.locator('[data-view="mapa"]').click();
    await page.waitForURL(url => !url.searchParams.has('visualizacao'));
    assert.equal(new URL(page.url()).searchParams.get('modo'), 'fluxo');
    await page.locator('[data-view="lista"]').click();
    await page.waitForFunction(position => Math.abs(document.querySelector('.indicator-table .scroll').scrollTop - position) < 3, position);
    const url = new URL(page.url());
    assert.equal(url.pathname, '/municipio/260960-olinda/');
    assert.equal(url.searchParams.get('modo'), 'fluxo');
    assert.equal(await page.locator('#map-reading').inputValue(), 'treatment_flow');
    assert.equal(await page.locator('.indicator-table select').inputValue(), 'PE');
    assert.equal(await toggle(page, 'Olinda').getAttribute('aria-expanded'), 'true');
    assert.equal(await row(page, 'Olinda').locator('[data-column="destinations"]').isVisible(), true);
  } finally { await page.close(); }
});

const rowCodes = page => page.locator('.indicator-table tbody tr').evaluateAll(all => all.map(({ dataset }) => dataset.code));
/** What the bar of the List says, a line for each sentence. */
const countInSight = async page => (await page.locator('.table-counts').innerText()).replace(/\n+/g, '\n').trim();
const spokenCount = page => page.locator('#filter-status').textContent();

test('the UF of the List and the one of the filters are the same, and it stays in every reading, indicator and cancer type', async () => {
  const page = await open(PHONE, { uf: 'MA' });
  const listUf = page.locator('.indicator-table select');
  const choose = async (selector, value) => {
    await page.locator(selector).evaluate((element, value) => { element.value = value; element.dispatchEvent(new Event('change', { bubbles: true })); }, value);
    await page.waitForFunction(() => document.querySelector('.indicator-table tbody').children.length > 0 && !document.querySelector('.indicator-table select').disabled);
  };
  // How many show the data of the region goes with the count, except in the Deslocamento.
  const shows = async (uf, count, regional = '') => {
    assert.equal(new URL(page.url()).searchParams.get('uf'), uf);
    assert.equal(await listUf.inputValue(), uf);
    assert.equal(await page.locator('#filter-uf').inputValue(), uf);
    assert.equal((await rowCodes(page)).length, count);
    assert.equal(await spokenCount(page), `${count} municípios atendem aos filtros${regional && `; ${regional}`}.`, 'announced with the sheet closed');
    assert.equal(await countInSight(page), [`${count} municípios atendem aos filtros`, regional].filter(Boolean).join('\n'));
  };
  try {
    await shows('MA', 217, '193 mostram o dado da região');
    await choose('#map-reading', 'treatment_flow');
    await shows('MA', 217);
    await listUf.selectOption('PE');
    await page.waitForURL(/uf=PE/);
    await shows('PE', 185);
    await page.goBack();
    await page.waitForURL(/uf=MA/);
    await page.waitForFunction(() => document.querySelector('.indicator-table tbody').children.length === 217);
    await page.goForward();
    await page.waitForURL(/uf=PE/);
    await choose('#map-reading', 'trend');
    await shows('PE', 185, '128 mostram o dado da região');
    await choose('#map-indicator', 'mammography');
    await shows('PE', 185, '1 mostra o dado da região');
    await choose('#cancer-type', 'breast');
    await shows('PE', 185, '1 mostra o dado da região');
    await listUf.selectOption('');
    await page.waitForURL(url => !url.searchParams.has('uf'));
    assert.equal((await rowCodes(page)).length, 5571);
    assert.equal(await spokenCount(page), 'Filtros limpos.');
    assert.equal(await countInSight(page), '5.571 municípios', 'nothing to match without a filter');
  } finally { await page.close(); }
});

test('the List drops what does not match, in the same order, and with nothing left says so and offers the way out', async () => {
  const page = await open(DESKTOP, { query: '&modo=fluxo&tipo=cervix&faixa=mais-200&faixa=100-200&servico=sem-ate-50', uf: '' });
  try {
    const { municipalities } = await (await page.request.get(`${base}/dados/municipalities.json`)).json();
    const flow = await (await page.request.get(`${base}/dados/treatment_flow/cervix.json`)).json();
    const services = await (await page.request.get(`${base}/dados/nearest_services.json`)).json();
    const { compare } = new Intl.Collator('pt-BR');
    const expected = municipalities.filter(({ code }) => {
      const entry = flow.municipalities[code];
      const band = (entry.origin === 'immediate_region' ? flow.immediate_regions[entry.immediate_region] : entry).distance_band;
      return ['from_100_to_200', 'over_200'].includes(band) && !services.municipalities[code].up_to_50_km;
    }).toSorted((a, b) => compare(a.uf, b.uf) || compare(a.name, b.name)).map(({ code }) => code);
    assert.ok(expected.length > 0);
    assert.deepEqual(await rowCodes(page), expected);
    assert.equal(await page.locator('.indicator-table select').isVisible(), false, 'one UF on the screen');
    await page.locator('#filter-uf').selectOption('DF');
    assert.deepEqual(await rowCodes(page), []);
    assert.equal(await spokenCount(page), 'Nenhum município atende aos filtros.');
    const result = page.locator('#filter-result');
    assert.match(await result.innerText(), /Nenhum município atende aos filtros/);
    await result.getByRole('button', { name: 'Limpar filtros' }).press('Enter');
    await page.waitForFunction(total => document.querySelector('.indicator-table tbody').children.length === total, municipalities.length);
    assert.equal(new URL(page.url()).search, '?visualizacao=lista&tipo=cervix&modo=fluxo');
    assert.equal(await page.locator('[data-filter-band]').first().evaluate(element => element === document.activeElement), true);
  } finally { await page.close(); }
});

test('one or more classes shorten the List to the published municipalities that have them, with the UF, never in the order of the class', async () => {
  const page = await open(DESKTOP, { uf: '' });
  const { municipalities } = await (await page.request.get(`${base}/dados/municipalities.json`)).json();
  const { compare } = new Intl.Collator('pt-BR');
  const expected = async (file, matches) => {
    const layer = await (await page.request.get(`${base}/dados/map/${file}.json`)).json();
    return municipalities.filter(({ code, uf }) => matches(layer.municipalities[code], uf))
      .toSorted((a, b) => compare(a.uf, b.uf) || compare(a.name, b.name)).map(({ code }) => code);
  };
  const option = name => page.getByRole('checkbox', { name, exact: true });
  const shows = async (codes, search) => {
    await page.waitForFunction(total => document.querySelector('.indicator-table tbody').children.length === total, codes.length);
    assert.deepEqual(await rowCodes(page), codes);
    const text = codes.length ? `${codes.length.toLocaleString('pt-BR')} municípios atendem aos filtros` : 'Nenhum município atende aos filtros';
    assert.ok((await spokenCount(page)).startsWith(text));
    assert.ok((await page.locator('#filter-result').innerText()).startsWith(text));
    assert.equal(new URL(page.url()).search, search);
  };
  const choose = async (selector, value) => { await page.locator(selector).selectOption(value); };
  try {
    assert.deepEqual(await page.locator('.filter-classes .filter-option').filter({ visible: true }).allInnerTexts(), ['Menos de 25%', '25% a 50%', '50% até a meta', '100% no prazo']);
    await option('25% a 50%').focus();
    await page.keyboard.press('Space');
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Space');
    const low = await expected('within_60_days/all', ({ status }) => ['below_25', 'from_25_to_50'].includes(status));
    await shows(low, '?visualizacao=lista&classe=menos-25&classe=25-50');
    await choose('#filter-uf', 'PE');
    await shows(await expected('within_60_days/all', ({ status }, uf) => uf === 'PE' && ['below_25', 'from_25_to_50'].includes(status)), '?visualizacao=lista&classe=menos-25&classe=25-50&uf=PE');
    // With only the own data, the three filters together.
    await option('Só dado do próprio município').check();
    await shows(await expected('within_60_days/all', ({ origin, status }, uf) => uf === 'PE' && origin === 'municipality' && ['below_25', 'from_25_to_50'].includes(status)), '?visualizacao=lista&classe=menos-25&classe=25-50&uf=PE&dado=municipio');
    await option('Só dado do próprio município').uncheck();
    // The class stays with another indicator of the reading, whose own name of the last class shows.
    await choose('#map-indicator', 'mammography');
    await shows(await expected('mammography/all', ({ status }, uf) => uf === 'PE' && ['below_25', 'from_25_to_50'].includes(status)), '?visualizacao=lista&indicador=mammography&classe=menos-25&classe=25-50&uf=PE');
    assert.equal(await option('100% ou mais').count(), 1);
    await choose('#cancer-type', 'breast');
    await page.waitForURL(/tipo=breast/);
    assert.equal(await option('Menos de 25%').isChecked(), true);
    // An indicator with no Situação changes the reading, and the class leaves.
    await choose('#cancer-type', 'all');
    await choose('#map-indicator', 'mortality');
    await shows(await expected('mortality/all', (_entry, uf) => uf === 'PE'), '?visualizacao=lista&indicador=mortality&uf=PE');
    assert.deepEqual(await page.locator('.filter-classes .filter-option').filter({ visible: true }).allInnerTexts(), ['Melhorando', 'Piorando', 'Estável', 'Sem direção clara']);
    assert.equal(await page.locator('[data-filter-class]:checked').count(), 0);
    await choose('#filter-uf', '');
    await option('Estável').check();
    await shows(await expected('mortality/all', ({ trend }) => trend === 'stable'), '?visualizacao=lista&indicador=mortality&classe=estavel');
    // No municipality of this one is stable: that is an answer too.
    await choose('#map-indicator', 'within_60_days');
    await choose('#map-reading', 'trend');
    await option('Estável').check();
    await shows([], '?visualizacao=lista&modo=tendencia&classe=estavel');
    await page.locator('#filter-result').getByRole('button', { name: 'Limpar filtros' }).press('Enter');
    await page.waitForFunction(total => document.querySelector('.indicator-table tbody').children.length === total, municipalities.length);
    assert.equal(await option('Melhorando').evaluate(element => element === document.activeElement), true);
  } finally { await page.close(); }
});

for (const [reading, query] of [['Como está hoje', ''], ['Tendência', '&modo=tendencia']]) {
  test(`with only the own data the List has just the rows with a result of the municipality, in the same order: ${reading}`, async () => {
    const page = await open(DESKTOP, { query: `${query}&tipo=breast&dado=municipio`, uf: '' });
    try {
      const { municipalities } = await (await page.request.get(`${base}/dados/municipalities.json`)).json();
      const layer = await (await page.request.get(`${base}/dados/map/within_60_days/breast.json`)).json();
      const { compare } = new Intl.Collator('pt-BR');
      const expected = municipalities.filter(({ code }) => layer.municipalities[code].origin === 'municipality')
        .toSorted((a, b) => compare(a.uf, b.uf) || compare(a.name, b.name)).map(({ code }) => code);
      assert.equal(expected.length, 275);
      assert.deepEqual(await rowCodes(page), expected);
      assert.equal(await page.locator('.indicator-table tbody').getByText('Dado insuficiente').count(), 0);
      assert.equal(await page.locator('.table-regional').isVisible(), false);
    } finally { await page.close(); }
  });
}

for (const [query, uf, expected] of [
  ['', 'BA', '417 municípios atendem aos filtros\n351 mostram o dado da região'],
  ['&classe=25-50', '', /^4\.\d{3} municípios atendem aos filtros\n3\.\d{3} mostram o dado da região$/],
  ['&modo=fluxo', 'BA', '417 municípios atendem aos filtros'],
]) {
  test(`at 320 px the bar says how many match and how many show the data of the region, and the last row stays in reach: ${query || 'Como está hoje'}`, async () => {
    const page = await open({ width: 320, height: 568 }, { query, uf });
    try {
      const said = await countInSight(page);
      if (expected instanceof RegExp) assert.match(said, expected);
      else assert.equal(said, expected);
      assert.ok((await box(page, '.list-bar')).height <= 56, `the bar is ${(await box(page, '.list-bar')).height} px tall`);
      assert.ok((await box(page, '.table-counts')).right <= 320);
      assert.ok((await box(page, '.list-bar label')).right <= (await box(page, '.table-counts')).left);
      assert.ok((await box(page, '.indicator-table select')).width >= 56, 'the UF is readable');
      assert.equal(await noHorizontalScroll(page), true);
      const last = page.locator('.indicator-table [data-row-toggle]').last();
      await last.focus();
      assert.equal(await last.evaluate(element => {
        const { left, top, width, height } = element.getBoundingClientRect();
        return element.contains(document.elementFromPoint(left + width / 2, top + height / 2));
      }), true, 'nothing covers the last row');
    } finally { await page.close(); }
  });
}
