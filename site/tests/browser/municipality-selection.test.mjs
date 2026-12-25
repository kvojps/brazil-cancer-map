import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright-core';
import { HATCH, INSUFFICIENT_DOTS, STATUS_COLORS, TREND_COLORS } from '../../src/map/indicator-layer.ts';

const base = process.env.SITE_URL ?? 'http://127.0.0.1:4321';
let browser;
before(async () => {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? '/snap/bin/chromium', args: ['--no-sandbox', '--enable-unsafe-swiftshader'] });
});
after(async () => { await browser?.close(); });

test('municipal selections preserve list links without rewriting thousands of unchanged destinations', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  try {
    await page.goto(`${base}/?tipo=breast&theme=dark&visualizacao=lista`);
    await page.locator('.indicator-table tbody tr').first().waitFor({ state: 'attached' });
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => {
      window.listLinkWrites = 0;
      new MutationObserver(records => { window.listLinkWrites += records.length; })
        .observe(document.querySelector('.indicator-table tbody'), { attributes: true, attributeFilter: ['href'], childList: true, subtree: true });
    });
    for (const code of ['261160', '260960', '261160']) {
      await page.evaluate(code => window.dispatchEvent(new CustomEvent('municipality-map-select', { detail: code })), code);
      await page.locator(`#municipality-content .profile[data-code="${code}"]`).waitFor({ state: 'attached' });
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.equal(await page.evaluate(() => window.listLinkWrites), 0, 'changing only the selected municipality leaves municipal destinations unchanged');
      const method = new URL(await page.locator('.site-header a[href*="/metodologia/"]').first().getAttribute('href'), base);
      assert.equal(method.searchParams.get('municipio'), code, 'return links follow the new selection');
      const list = new URL(await page.locator('.indicator-table tbody a').first().getAttribute('href'), base);
      assert.equal(list.searchParams.get('tipo'), 'breast');
      assert.equal(list.searchParams.get('theme'), 'dark');
    }
    // Newly inserted profile links still receive the context without rescanning the list.
    await page.evaluate(() => {
      const link = document.createElement('a');
      link.id = 'selection-context-check';
      link.href = '/metodologia/#dados-e-fontes';
      document.querySelector('[data-profile-slot]').append(link);
    });
    await page.waitForFunction(() => document.querySelector('#selection-context-check').href.includes('municipio=261160'));
    const inserted = new URL(await page.locator('#selection-context-check').getAttribute('href'), base);
    assert.equal(inserted.searchParams.get('tipo'), 'breast');
    assert.equal(inserted.searchParams.get('theme'), 'dark');
    assert.equal(await page.evaluate(() => window.listLinkWrites), 0);
    await page.locator('.indicator-table select').selectOption('PE');
    await page.locator('.indicator-table [data-row-toggle]').first().click();
    await page.locator('[data-view="mapa"]').click();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));
    assert.equal(await page.locator('.indicator-table tbody tr').count(), 0, 'returning to the map removes hidden list rows');
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('municipality-map-select', { detail: '260960' })));
    await page.locator('.profile[data-code="260960"]').waitFor({ state: 'attached' });
    assert.equal(await page.locator('.indicator-table tbody tr').count(), 0, 'map selections keep hidden list rows out of the document');
    await page.locator('[data-view="lista"]').click();
    await page.locator('.indicator-table tbody tr').first().waitFor();
    assert.equal(await page.locator('.indicator-table select').inputValue(), 'PE');
    assert.equal(await page.locator('.indicator-table tbody tr').count(), 185);
    assert.equal(await page.locator('.indicator-table [data-row-toggle]').first().getAttribute('aria-expanded'), 'true');
  } finally { await page.close(); }
});

const OVERLAYS = '.site-header, .map-controls, .filters-toggle, .map-notes, .legend-corner, .view-controls, #municipality-preview, [data-panel-legend], .maplibregl-control-container, .maplibregl-popup { visibility: hidden !important; }';

/** Open the map with theme tokens replaced, so that a capture tells apart what each one paints. */
async function openMap(path, tokens, options = {}) {
  const page = await browser.newPage({ viewport: { width: 1000, height: 700 }, colorScheme: 'light', ...options });
  page.setDefaultTimeout(30000);
  await page.addInitScript(tokens => document.addEventListener('DOMContentLoaded', () => {
    for (const [name, color] of Object.entries(tokens)) document.documentElement.style.setProperty(name, color);
  }), tokens);
  await page.goto(base + path);
  await page.locator('.map-status').waitFor({ state: 'hidden' });
  return page;
}

/** Magenta pixels of the canvas, and how many separate groups of them do not reach its edge. */
async function magenta(page) {
  const png = await page.locator('.maplibregl-canvas').screenshot({ style: OVERLAYS });
  return page.evaluate(async base64 => {
    const image = new Image();
    image.src = `data:image/png;base64,${base64}`;
    await image.decode();
    const { width, height } = image;
    const context = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d');
    context.drawImage(image, 0, 0);
    const { data } = context.getImageData(0, 0, width, height);
    const marked = Uint8Array.from({ length: width * height }, (_, i) => Math.min(data[4 * i], data[4 * i + 2]) - data[4 * i + 1] > 100 ? 1 : 0);
    const pixels = marked.reduce((sum, value) => sum + value, 0);
    let enclosed = 0;
    for (let start = 0; start < marked.length; start++) {
      if (!marked[start]) continue;
      const pending = [start];
      marked[start] = 0;
      let reachesEdge = false;
      while (pending.length) {
        const i = pending.pop();
        const x = i % width;
        const y = Math.floor(i / width);
        if (!x || !y || x === width - 1 || y === height - 1) reachesEdge = true;
        for (const next of [x && i - 1, x < width - 1 && i + 1, y && i - width, y < height - 1 && i + width]) {
          if (next && marked[next]) { marked[next] = 0; pending.push(next); }
        }
      }
      if (!reachesEdge) enclosed++;
    }
    return { pixels, enclosed, total: width * height };
  }, png.toString('base64'));
}

/** The capture once it satisfies `ready` and two in a row agree: tiles and sources arrive after the page is quiet. */
async function settledMagenta(page, ready, message) {
  const deadline = Date.now() + 30000;
  let previous;
  while (Date.now() < deadline) {
    const current = await magenta(page);
    if (ready(current) && current.pixels === previous?.pixels) return current;
    previous = current;
    await page.waitForTimeout(300);
  }
  assert.fail(`${message}: ${JSON.stringify(previous)}`);
}

for (const [name, path, shared] of [
  ['regional data', '/municipio/520540-ceres/', true],
  ['own data', '/municipio/261160-recife/', false],
]) {
  test(`the mouse outlines what shares the data and the selection only the municipality: ${name}`, async () => {
    const page = await openMap(path, { '--selection': '#ff00ff' });
    try {
      // The municipality was framed: step back for the neighbours that share its data to come into view.
      await page.getByRole('button', { name: 'Zoom out', exact: true }).click();
      await page.waitForTimeout(1000);
      const selected = await settledMagenta(page, ({ pixels }) => pixels > 100, 'the selection is outlined');
      const box = await page.locator('.maplibregl-canvas').boundingBox();
      // Look for the selected municipality around the middle of the map.
      let found = false;
      for (const [dx, dy] of [[0, 0], [30, 0], [-30, 0], [0, 30], [0, -30], [60, 0], [-60, 0], [0, 60], [0, -60]]) {
        await page.mouse.move(box.x + box.width / 2 + dx, box.y + box.height / 2 + dy);
        await page.waitForTimeout(150);
        const label = await page.locator('.map-tooltip strong').first().evaluateAll(elements => elements[0]?.textContent);
        if (label === await page.locator('#preview-heading').textContent()) { found = true; break; }
      }
      assert.ok(found, 'the mouse reaches the selected municipality');
      if (shared) await settledMagenta(page, ({ pixels }) => pixels > selected.pixels * 1.2, 'the territory reaches beyond the municipality');
      else {
        await page.waitForTimeout(1000);
        const hovered = await magenta(page);
        assert.ok(Math.abs(hovered.pixels - selected.pixels) < selected.pixels * 0.05, `the outline stays on the municipality: ${hovered.pixels}, ${selected.pixels}`);
      }
      await page.mouse.move(0, 0);
      await settledMagenta(page, ({ pixels }) => pixels === selected.pixels, 'only the selection stays outlined');
    } finally { await page.close(); }
  });
}

test('boundaries follow the origins of the cancer type and stay the same in both modes', async () => {
  // One color for every class and texture, so that only the boundaries can change a capture.
  const fills = [...Object.values(TREND_COLORS), ...Object.values(STATUS_COLORS), INSUFFICIENT_DOTS.color, ...HATCH.lines.map(({ color }) => color)];
  const page = await openMap('/', { ...Object.fromEntries(fills.map(value => [value.slice(4, -1), '#ffffff'])), '--mesh-border': '#ff00ff' });
  try {
    const all = await settledMagenta(page, ({ pixels }) => pixels > 1000, 'the boundaries are drawn');
    await page.locator('#map-reading').selectOption('status');
    await page.waitForTimeout(1000);
    const status = await magenta(page);
    assert.ok(Math.abs(status.pixels - all.pixels) < all.pixels * 0.01, `both modes share the boundaries: ${status.pixels}, ${all.pixels}`);
    // Most municipalities have insufficient data in cervical cancer, and each keeps its own boundary.
    await page.locator('#cancer-type').selectOption('cervix');
    await settledMagenta(page, ({ pixels }) => pixels > all.pixels * 1.2, 'the boundaries were redrawn');
  } finally { await page.close(); }
});

for (const colorScheme of ['light', 'dark']) {
  test(`no gap opens between joined municipalities: ${colorScheme}`, async () => {
    // Without boundaries, anything of the background inside the country is a gap. A dense screen shows the thinnest.
    const page = await openMap('/', { '--mesh': '#ff00ff', '--mesh-border': 'transparent' }, { colorScheme, deviceScaleFactor: 2 });
    try {
      for (const zoom of [0, 1]) {
        if (zoom) await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
        await page.waitForTimeout(500);
        const { enclosed } = await settledMagenta(page, ({ pixels, total }) => pixels < total * 0.9, 'the country is painted');
        // The mesh itself has lagoons and a few enclaves of water; simplified neighbours leave hundreds of gaps.
        assert.ok(enclosed < 60, `${enclosed} gaps at zoom step ${zoom}`);
      }
    } finally { await page.close(); }
  });
}
