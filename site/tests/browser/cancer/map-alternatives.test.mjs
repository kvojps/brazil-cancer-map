import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';

// Run against `npm run dev` or `npm run preview`; supply an installed Chromium.
const base = process.env.SITE_URL ?? 'http://127.0.0.1:4321';
let browser;
before(async () => {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH ?? '/snap/bin/chromium',
    headless: true,
    args: ['--no-sandbox'],
  });
});
after(async () => { await browser?.close(); });

async function waitForData(page) {
  await page.waitForFunction(() => document.querySelector('#data-status')?.textContent === '');
}

async function disableWebGL(page) {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type.includes('webgl') ? null : getContext.call(this, type, ...args);
    };
  });
}

test('search, direct links and table work when WebGL fails', async () => {
  const page = await browser.newPage();
  try {
    await disableWebGL(page);
    await page.goto(`${base}/?tipo=breast&theme=dark`);
    await waitForData(page);
    await page.waitForFunction(() => document.querySelector('.map-status').textContent.includes('Não foi possível'));
    await page.locator('#municipality-search').fill('Recife PE');
    const result = page.locator('#municipality-results a');
    await result.waitFor();
    assert.match(await result.getAttribute('href'), /tipo=breast/);
    assert.match(await result.getAttribute('href'), /theme=dark/);
    await page.locator('#municipality-search').press('ArrowDown');
    assert.equal(await page.locator('#municipality-results button').evaluate(el => el === document.activeElement), true);
    await page.keyboard.press('Enter');
    await page.locator('#municipality-content .profile').waitFor({ state: 'attached' });
    assert.match(await page.locator('#preview-heading').textContent(), /Recife/);
    await page.locator('[data-view="lista"]').click();
    await page.locator('#filter-uf').selectOption('PE');
    assert.match(await page.locator('.table-count').textContent(), /185 municípios/);
    assert.match(await page.locator('.indicator-table tbody').textContent(), /Este dado é de toda a região de/);
    await page.locator('#map-reading').selectOption('status');
    await waitForData(page);
    assert.equal(await page.locator('.table-mode').textContent(), 'Como está hoje');
  } finally { await page.close(); }
});

test('existing search results follow a later change of cancer type', async () => {
  const page = await browser.newPage();
  try {
    await disableWebGL(page);
    await page.goto(`${base}/?tipo=breast&theme=dark`);
    await waitForData(page);
    await page.locator('#municipality-search').fill('Recife PE');
    await page.locator('#municipality-results a').waitFor();
    await page.locator('#cancer-type').selectOption('lung');
    await waitForData(page);
    await page.waitForFunction(() => document.querySelector('#municipality-results a')?.href.includes('tipo=lung'), undefined, { timeout: 5000 });
    assert.match(await page.locator('#municipality-results a').getAttribute('href'), /theme=dark/);
  } finally { await page.close(); }
});

test('a pending map never blocks loading text alternatives', async () => {
  const page = await browser.newPage();
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  try {
    await page.route('**/municipalities.topojson', async route => { await pending; await route.abort(); });
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    await waitForData(page);
    assert.equal(await page.locator('#municipality-search').isEnabled(), true);
  } finally { release(); await page.close(); }
});

test('layer failure clears old results, retries and respects the selected cancer type', async () => {
  const page = await browser.newPage();
  let fail = true;
  try {
    await disableWebGL(page);
    await page.route('**/map/within_60_days/breast.json', route => fail ? route.fulfill({ status: 503, body: '' }) : route.continue());
    await page.goto(base);
    await waitForData(page);
    await page.locator('[data-view="lista"]').click();
    await page.locator('#cancer-type').selectOption('breast');
    await page.locator('#retry-data').waitFor();
    assert.equal(await page.locator('.indicator-table tbody tr').count(), 0);
    assert.match(await page.locator('#data-status').textContent(), /Não foi possível carregar/);
    fail = false;
    await page.locator('#retry-data').click();
    await waitForData(page);
    assert.equal(await page.locator('.indicator-table .cancer-type').textContent(), 'Mama');
    await page.locator('#cancer-type').selectOption('prostate');
    await waitForData(page);
    assert.match(await page.locator('.indicator-table tbody tr').first().textContent(), /Não se aplica/);
    await page.locator('#map-indicator').selectOption('mortality');
    await waitForData(page);
    assert.match(await page.locator('.indicator-table .status-note').textContent(), /mortalidade/i);
  } finally { await page.close(); }
});

test('municipality listing failure explains recovery and retry enables search', async () => {
  const page = await browser.newPage();
  let fail = true;
  try {
    await disableWebGL(page);
    await page.route('**/dados/municipalities.json', route => fail ? route.fulfill({ status: 503, body: '' }) : route.continue());
    await page.goto(base);
    await page.locator('#retry-data').waitFor();
    assert.match(await page.locator('#data-status').textContent(), /lista de municípios/);
    assert.equal(new URL(await page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('link', { name: 'Municípios por UF', exact: true }).getAttribute('href'), base).pathname, '/municipios/');
    fail = false;
    await page.locator('#retry-data').click();
    await waitForData(page);
    assert.equal(await page.locator('#municipality-search').isEnabled(), true);
  } finally { await page.close(); }
});

test('an uncomputable C55 adjustment is distinct from insufficient data in the table', async () => {
  const page = await browser.newPage();
  try {
    await disableWebGL(page);
    await page.route('**/map/mortality/cervix.json', async route => {
      const response = await route.fetch();
      const layer = await response.json();
      layer.municipalities['261160'] = {
        ...layer.municipalities['261160'], origin: 'municipality', trend: null,
        value: null, adjustment_note: 'Ajuste não calculável',
      };
      await route.fulfill({ json: layer });
    });
    await page.goto(`${base}/?indicador=mortality&tipo=cervix`);
    await waitForData(page);
    await page.locator('[data-view="lista"]').click();
    const row = page.locator('.indicator-table tbody tr').filter({ has: page.getByRole('link', { name: 'Recife', exact: true }) });
    assert.equal(await row.locator('td').nth(1).textContent(), 'Ajuste não calculável');
  } finally { await page.close(); }
});

for (const javaScriptEnabled of [false, true]) {
  for (const colorScheme of ['light', 'dark']) {
    for (const width of [320, 768, 1280]) {
      test(`alternatives fit at ${width}px in ${colorScheme}, JavaScript ${javaScriptEnabled}`, async () => {
        const page = await browser.newPage({ javaScriptEnabled, colorScheme, viewport: { width, height: 900 } });
        try {
          if (javaScriptEnabled) await disableWebGL(page);
          await page.goto(base);
          if (javaScriptEnabled) {
            await waitForData(page);
            await page.locator('[data-view="lista"]').click();
          }
          await page.goto(`${base}/municipios/`);
          await page.locator('#municipalities-PE summary').click();
          const link = page.locator('#municipalities-PE a').filter({ hasText: /^Recife$/ });
          assert.match(await link.getAttribute('href'), /261160-recife/);
          for (const zoom of ['100%', '200%']) {
            await page.locator('body').evaluate((el, zoom) => { el.style.zoom = zoom; }, zoom);
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, `page overflow at zoom ${zoom}`);
          }
        } finally { await page.close(); }
      });
    }
  }
}

// A test-only extension calls Chrome's native tabs.setZoom API, exercising
// viewport/media-query changes as well as text scaling.
test('native 200% browser zoom keeps alternatives readable in both themes', async () => {
  const extension = fileURLToPath(new URL('../shared/zoom-extension', import.meta.url));
  for (const javaScriptEnabled of [false, true]) {
    for (const colorScheme of ['light', 'dark']) {
      const context = await chromium.launchPersistentContext('', {
        executablePath: process.env.CHROMIUM_PATH ?? '/snap/bin/chromium',
        headless: true, javaScriptEnabled, colorScheme,
        ignoreDefaultArgs: ['--disable-extensions'],
        args: ['--no-sandbox', `--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
      });
      try {
        const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
        const page = await context.newPage();
        if (javaScriptEnabled) await disableWebGL(page);
        await page.goto(base);
        if (javaScriptEnabled) {
          await waitForData(page);
          await page.locator('[data-view="lista"]').click();
        }
        await page.goto(`${base}/municipios/`);
          await page.locator('#municipalities-PE summary').click();
        await worker.evaluate(async base => {
          const tabs = await chrome.tabs.query({});
          const tab = tabs.find(tab => tab.url.startsWith(base));
          await chrome.tabs.setZoom(tab.id, 2);
        }, base);
        for (const width of [320, 768, 1280]) {
          await page.setViewportSize({ width, height: 900 });
          assert.equal(await page.evaluate(() => devicePixelRatio), 2);
          assert.equal(await page.evaluate(() => innerWidth), width / 2);
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true,
            `native zoom overflow: ${width}px, ${colorScheme}, JavaScript ${javaScriptEnabled}`);
        }
      } finally { await context.close(); }
    }
  }
});

test('list replaces the map and restores selection and filters through history', async () => {
  const page = await browser.newPage();
  try {
    await disableWebGL(page);
    await page.goto(`${base}/?tipo=breast&theme=dark`);
    await waitForData(page);
    await page.locator('[data-view="lista"]').click();
    assert.equal(await page.locator('.map-frame').isVisible(), false);
    assert.equal(await page.locator('.indicator-table').isVisible(), true);
    assert.equal(new URL(page.url()).searchParams.get('visualizacao'), 'lista');
    await page.locator('#filter-uf').selectOption('PE');
    await page.screenshot({ path: '/tmp/ticket38-list.png' });
    await page.locator('.indicator-table a').filter({ hasText: /^Recife$/ }).click();
    await page.waitForURL('**/municipio/261160-recife/**');
    await page.locator('#municipality-content .profile').waitFor({ state: 'attached' });
    await page.locator('[data-view="mapa"]').click();
    assert.equal(await page.locator('.indicator-table').isVisible(), false);
    assert.match(await page.locator('#preview-heading').textContent(), /Recife/);
    await page.goBack();
    await page.locator('.indicator-table').waitFor();
    assert.equal(await page.locator('#filter-uf').inputValue(), 'PE');
    assert.equal(await page.locator('#cancer-type').inputValue(), 'breast');
    await page.goForward();
    await page.locator('.map-frame').waitFor();
    assert.equal(await page.locator('.indicator-table').isVisible(), false);
  } finally { await page.close(); }
});

test('invalid state is corrected field by field and legacy queries become static municipal links', async () => {
  const page = await browser.newPage();
  try {
    await disableWebGL(page);
    await page.goto(`${base}/?municipio=261160&indicador=mortality&tipo=prostate&modo=hoje&visualizacao=invalid&theme=invalid`);
    await page.locator('#municipality-content .profile').waitFor({ state: 'attached' });
    const url = new URL(page.url());
    assert.equal(url.pathname, '/municipio/261160-recife/');
    assert.equal(url.searchParams.get('indicador'), 'mortality');
    assert.equal(url.searchParams.get('tipo'), 'prostate');
    for (const key of ['modo', 'municipio', 'theme', 'visualizacao']) assert.equal(url.searchParams.has(key), false, key);
    await page.locator('#municipality-search').fill('Olinda PE');
    await page.locator('#municipality-results button').click();
    await page.locator('.profile[data-code="260960"]').waitFor({ state: 'attached' });
    await page.goBack();
    await page.locator('.profile[data-code="261160"]').waitFor({ state: 'attached' });
    assert.match(await page.locator('#preview-heading').textContent(), /Recife/);
    const staticPage = await browser.newPage({ javaScriptEnabled: false });
    try {
      await staticPage.goto(page.url());
      assert.equal(await staticPage.locator('.profile[data-code="261160"]').count(), 1);
      assert.equal(await staticPage.locator('[data-profile-axis]').count(), 4);
      assert.equal(await staticPage.locator('[data-profile-type]').count(), 6);
    } finally { await staticPage.close(); }
  } finally { await page.close(); }
});

test('the directory link from a selected document survives reload and keeps the theme', async () => {
  const page = await browser.newPage();
  try {
    await disableWebGL(page);
    await page.goto(`${base}/municipio/261160-recife/?visualizacao=lista&theme=dark`);
    await page.locator('#municipality-search:enabled').waitFor();
    await page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('link', { name: 'Municípios por UF', exact: true }).click();
    assert.equal(new URL(page.url()).pathname, '/municipios/');
    assert.equal(new URL(page.url()).searchParams.get('municipio'), '261160', 'the Mapa link returns to the selection');
    assert.equal(new URL(page.url()).searchParams.get('theme'), 'dark');
    await page.reload();
    assert.equal(await page.locator('#municipality-index-heading').isVisible(), true);
    await page.locator('#municipalities-PE summary').focus();
    await page.keyboard.press('Enter');
    await page.getByRole('link', { name: 'Recife', exact: true }).click();
    assert.equal(new URL(page.url()).pathname, '/municipio/261160-recife/');
    assert.equal(new URL(page.url()).searchParams.get('theme'), 'dark');
  } finally { await page.close(); }
});

test('the Fluxo de tratamento loads only with its reading and its failure keeps the map, the search and the consultation', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  try {
    const requested = [];
    let failing = true;
    await page.route('**/dados/treatment_flow/*.json', async route => {
      requested.push(new URL(route.request().url()).pathname.split('/').at(-1));
      await (failing ? route.abort() : route.continue());
    });
    await page.goto(`${base}/?tipo=prostate`);
    await waitForData(page);
    await page.locator('.map-status').waitFor({ state: 'hidden' });
    assert.deepEqual(requested, []);

    await page.locator('#map-reading').selectOption('treatment_flow');
    await page.waitForURL(/modo=fluxo/);
    const retry = page.locator('#retry-flow');
    await retry.waitFor();
    assert.match(await page.locator('#flow-status').textContent(), /Não foi possível carregar as distâncias e os destinos do tratamento/);
    assert.equal(await page.locator('#data-status').textContent(), '', 'the layer did not fail');
    assert.equal(await page.locator('#retry-data').isVisible(), false);
    assert.equal(await page.locator('.map canvas').isVisible(), true);
    assert.equal(await page.locator('.legend-corner').isVisible(), false, 'a neutral map has no colors to explain');
    await page.locator('#municipality-search').fill('Recife PE');
    await page.locator('#municipality-results button').click();
    await page.locator('.result-value').waitFor();

    await page.locator('[data-view="lista"]').click();
    assert.equal(await page.locator('.indicator-table tbody tr').count(), 0, 'no classes in the place of the destinations');
    assert.equal(await retry.isVisible(), true, 'the message and the retry stay over the List');

    failing = false;
    const url = page.url();
    await retry.click();
    await page.locator('.indicator-table tr[data-code="261160"] [data-column="distance-band"]').waitFor();
    await page.waitForFunction(() => document.querySelector('#flow-status').textContent === '');
    assert.equal(await retry.isVisible(), false);
    assert.equal(page.url(), url, 'the retry creates no history');
    assert.match(await page.locator('#indicator-caveat').textContent(), /só 273 das 510 regiões/);
    assert.deepEqual([...new Set(requested)].sort(), ['all.json', 'prostate.json']);
  } finally { await page.close(); }
});

const BANDS = ['Até 50 km', '50 a 100 km', '100 a 200 km', 'Mais de 200 km', 'Dado insuficiente', 'Serviço habilitado'];

test('the Deslocamento has its own legend, belongs to the 60 dias and follows the history', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  try {
    await page.goto(`${base}/`);
    await waitForData(page);
    // By keyboard alone: the third option of the native select.
    await page.locator('#map-reading').focus();
    await page.keyboard.press('End');
    await page.waitForURL(`${base}/?modo=fluxo`);
    await waitForData(page);
    const corner = page.locator('.legend-corner');
    await corner.waitFor();
    const text = await corner.innerText();
    for (const part of ['Quanto os moradores se deslocam para começar o tratamento?', 'Distância típica 2022–2024', ...BANDS,
      'Distância em linha reta; não mostra o trajeto.']) assert.ok(text.includes(part), part);
    assert.doesNotMatch(text, /Faixa C|Começam|Menos de 25%/, 'neither hatching nor arrows without a selection');
    await page.locator('.legend-corner-more').click();
    assert.equal(await page.locator('#legend-full .flow-legend').isVisible(), true);
    for (const part of ['.status-legend', '.trend-legend', '.quality', '.legend-method']) assert.equal(await page.locator(`#legend-full ${part}`).isVisible(), false, part);
    await page.keyboard.press('Escape');

    await page.locator('#map-indicator').selectOption('mortality');
    await page.waitForURL(`${base}/?indicador=mortality`);
    assert.equal(await page.locator('#map-reading').inputValue(), 'trend');
    const option = page.locator('#map-reading option[value="treatment_flow"]');
    assert.equal(await option.evaluate(element => element.disabled), true);
    assert.equal(await option.textContent(), 'Deslocamento para tratamento — Disponível no indicador Até 60 dias.');
    await page.goBack();
    await page.waitForURL(`${base}/?modo=fluxo`);
    assert.equal(await page.locator('#map-reading').inputValue(), 'treatment_flow');

    await page.goto(`${base}/?indicador=hpv&modo=fluxo`);
    await waitForData(page);
    assert.equal(page.url(), `${base}/?indicador=hpv`);
  } finally { await page.close(); }
});

test('the bands keep their colors, their legend and their notice when the layer of the 60 dias fails', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  try {
    let failing = true;
    await page.route('**/map/within_60_days/lung.json', route => failing ? route.fulfill({ status: 503, body: '' }) : route.continue());
    await page.goto(`${base}/?tipo=lung&modo=fluxo&theme=light`);
    const retry = page.locator('#retry-data');
    await retry.waitFor();
    const corner = page.locator('.legend-corner');
    const explained = async when => {
      await corner.waitFor();
      const text = await corner.innerText();
      for (const part of ['Distância típica 2022–2024', ...BANDS]) assert.ok(text.includes(part), `${when}: ${part}`);
      assert.doesNotMatch(text, /Faixa C|Menos de 25%/, when);
      assert.ok(await painted(page, [0xf9, 0xcd, 0xb4], count => count > 1000), `${when}: the first band is on the map`);
      assert.match(await page.locator('#indicator-caveat').textContent(), /só \d+ das 510 regiões/, when);
      await page.locator('.legend-corner-more').click();
      assert.equal(await page.locator('#legend-full .flow-legend').isVisible(), true, when);
      for (const part of ['.status-legend', '.trend-legend', '.quality', '.legend-method']) assert.equal(await page.locator(`#legend-full ${part}`).isVisible(), false, `${when}: ${part}`);
      await page.keyboard.press('Escape');
    };
    await explained('layer failed');
    for (const [width, height] of [[1280, 800], [768, 800], [390, 844], [320, 700]]) {
      await page.setViewportSize({ width, height });
      const [notice, message, legend] = await Promise.all(['.map-notes', '.data-feedback', '.legend-corner'].map(part => page.locator(part).boundingBox()));
      assert.ok(notice.y + notice.height <= message.y, `${width}px: the notice does not cover the message and its retry`);
      assert.ok(message.y + message.height <= legend.y || message.x >= legend.x + legend.width, `${width}px: the message does not cover the legend`);
    }
    await page.setViewportSize({ width: 1280, height: 800 });

    // A reading with classes has no legend without its layer.
    await page.locator('#map-reading').selectOption('trend');
    await retry.waitFor();
    assert.equal(await corner.isVisible(), false);
    assert.equal(await page.locator('#indicator-caveat').isVisible(), false);

    await page.locator('#map-reading').selectOption('treatment_flow');
    await retry.waitFor();
    failing = false;
    await retry.click();
    await waitForData(page);
    await explained('layer loaded');
  } finally { await page.close(); }
});

test('the services load only with the Deslocamento, and without them the bands go on, with a message and a retry', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const BLUE = [0x0b, 0x4f, 0x8a];
  try {
    let requests = 0;
    let failing = true;
    await page.route('**/dados/nearest_services.json', route => { requests++; return failing ? route.abort() : route.continue(); });
    await page.goto(`${base}/?theme=light`);
    await waitForData(page);
    await page.locator('.map-status').waitFor({ state: 'hidden' });
    assert.equal(requests, 0);

    await page.locator('#map-reading').selectOption('treatment_flow');
    const retry = page.locator('#retry-services');
    await retry.waitFor();
    assert.match(await page.locator('#services-status').textContent(), /Não foi possível carregar os serviços habilitados/);
    assert.equal(await page.locator('#flow-status').textContent(), '', 'the distances did not fail');
    assert.ok(await painted(page, [0xf9, 0xcd, 0xb4], count => count > 1000), 'the bands');
    assert.ok(await painted(page, BLUE, count => count < 20), 'no points');
    const corner = page.locator('.legend-corner');
    assert.match(await corner.innerText(), /Mais de 200 km/);
    assert.doesNotMatch(await corner.innerText(), /Serviço habilitado/);
    // Gravatá (PE): the panel says the distance, and its row keeps the service that the block could not load.
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('municipality-map-select', { detail: '260640' })));
    await page.locator('.panel-result .flow-destinations').waitFor();
    assert.equal(await page.locator('.result-service').count(), 0);
    assert.equal(await page.locator('.service-in-result:visible').count(), 1);

    failing = false;
    const url = page.url();
    await retry.click();
    await page.locator('.result-service').waitFor();
    assert.match(await page.locator('.panel-result').innerText(), /Não há serviço habilitado a até 50 km\. O mais próximo fica a pouco mais de 50 km\.[\s\S]*Caruaru \(PE\), a pouco mais de 50 km/);
    assert.equal(await page.locator('.service-in-result:visible').count(), 0, 'said once');
    assert.equal(await retry.isVisible(), false);
    assert.equal(page.url(), url, 'the retry creates no history');
    assert.match(await corner.innerText(), /Serviço habilitado/);
    await page.locator('[data-clear-profile]').click();
    await page.locator('.legend-corner-more').click();
    assert.match(await page.locator('#legend-full').innerText(), /Município com serviço habilitado/);
    await page.keyboard.press('Escape');
    await page.locator('#cancer-type').selectOption('lung');
    await waitForData(page);
    assert.equal(requests, 2, 'the same for every cancer type');
  } finally { await page.close(); }
});

test('the points never stand in the way of the mouse, whose tooltip says the nearest service', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  try {
    // Framed on Garanhuns (PE), which has a service: its point is in the middle of the municipality.
    await page.goto(`${base}/municipio/260600-garanhuns/?modo=fluxo&theme=light`);
    await waitForData(page);
    await page.locator('.map-status').waitFor({ state: 'hidden' });
    await page.locator('.result-service').waitFor();
    await page.locator('#map-reading').selectOption('trend');
    await waitForData(page);
    await page.locator('#map-reading').selectOption('treatment_flow');
    await page.locator('.result-service').waitFor();
    await page.locator('[data-clear-profile]').click();
    await page.waitForTimeout(500);
    const at = await centreOf(page, [0x0b, 0x4f, 0x8a]);
    await page.mouse.move(at.x - 3, at.y);
    await page.mouse.move(at.x, at.y);
    const tooltip = page.locator('.map-tooltip');
    await tooltip.waitFor();
    assert.match(await tooltip.innerText(), /Há serviço habilitado no seu município/);
    await page.mouse.click(at.x, at.y);
    await page.locator('#municipality-preview').waitFor();
    assert.match(await page.locator('.result-service').innerText(), /^Há serviço habilitado no seu município/);
  } finally { await page.close(); }
});

/** The middle of the point of a color nearest to the middle of the map. */
async function centreOf(page, color) {
  const clip = { x: 300, y: 160, width: 900, height: 620 };
  const image = (await page.screenshot({ clip })).toString('base64');
  const at = await page.evaluate(async ([image, color]) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${image}`)).blob());
    const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d');
    context.drawImage(bitmap, 0, 0);
    const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height);
    const pixels = [];
    for (let i = 0; i < data.length; i += 4) if (color.every((channel, c) => Math.abs(data[i + c] - channel) <= 6)) pixels.push([i / 4 % bitmap.width, Math.floor(i / 4 / bitmap.width)]);
    const near = ([x, y], [cx, cy], reach) => Math.hypot(x - cx, y - cy) <= reach;
    const middle = [bitmap.width / 2, bitmap.height / 2];
    const seed = pixels.toSorted((a, b) => Math.hypot(a[0] - middle[0], a[1] - middle[1]) - Math.hypot(b[0] - middle[0], b[1] - middle[1]))[0];
    const point = pixels.filter(pixel => near(pixel, seed, 12));
    const mean = axis => point.reduce((sum, pixel) => sum + pixel[axis], 0) / point.length;
    return seed && { x: mean(0), y: mean(1) };
  }, [image, color]);
  assert.ok(at, 'a point on the map');
  return { x: at.x + clip.x, y: at.y + clip.y };
}

/** Whether enough pixels of a color are over the country, clear of the legend and the controls. */
async function painted(page, color, enough, tolerance = 6) {
  for (let attempt = 0; attempt < 40; attempt++) {
    const image = (await page.screenshot({ clip: { x: 300, y: 160, width: 560, height: 620 } })).toString('base64');
    const pixels = await page.evaluate(async ([image, color, tolerance]) => {
      const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${image}`)).blob());
      const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d');
      context.drawImage(bitmap, 0, 0);
      const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height);
      let count = 0;
      for (let i = 0; i < data.length; i += 4) if (color.every((channel, c) => Math.abs(data[i + c] - channel) <= tolerance)) count++;
      return count;
    }, [image, color, tolerance]);
    if (enough(pixels)) return true;
    await page.waitForTimeout(250);
  }
  return false;
}

test('the bands paint the map in both themes, and the arrows are only those of a selection', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const SERVICE = { light: [0x0b, 0x4f, 0x8a], dark: [0x7c, 0xc0, 0xff] };
  const LIGHT = { bands: [[0xf9, 0xcd, 0xb4], [0xf7, 0x9f, 0x6c], [0xbd, 0x57, 0x00], [0x5f, 0x29, 0x01]], arrow: [0x37, 0x41, 0x51] };
  const DARK = { bands: [[0x4d, 0x2a, 0x14], [0x8b, 0x4b, 0x24], [0xdb, 0x80, 0x4a], [0xff, 0xd8, 0xc3]], arrow: [0xdf, 0xe3, 0xe8] };
  const everyBand = async ({ bands }) => { for (const color of bands) assert.ok(await painted(page, color, count => count > 1000), String(color)); };
  try {
    await page.goto(`${base}/?modo=fluxo&theme=light`);
    await waitForData(page);
    await everyBand(LIGHT);
    assert.ok(await painted(page, LIGHT.arrow, count => count < 100), 'no arrows on the map of Brazil');
    assert.ok(await painted(page, SERVICE.light, count => count > 500), 'the points of the services');
    const corner = page.locator('.legend-corner');
    // Balsas (MA), with destinations in other cities.
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('municipality-map-select', { detail: '210140' })));
    await page.locator('.panel-result .flow-destinations').waitFor();
    assert.ok(await painted(page, LIGHT.arrow, count => count > 500), 'its arrows');
    for (const part of [...BANDS, 'Começam em outro município', 'Distância em linha reta; não mostra o trajeto.']) assert.ok((await corner.innerText()).includes(part), part);
    await page.locator('.theme-switcher').click();
    assert.ok(await painted(page, DARK.arrow, count => count > 500), 'dark, without reloading');
    await page.locator('[data-clear-profile]').click();
    assert.ok(await painted(page, DARK.arrow, count => count < 100), 'gone with the selection');
    assert.doesNotMatch(await corner.innerText(), /Começam/);
    await page.locator('.identity').click();
    await page.locator('#map-reading').selectOption('treatment_flow');
    await waitForData(page);
    await everyBand(DARK);
    assert.ok(await painted(page, SERVICE.dark, count => count > 500), 'the points of the services in the dark theme');
    await page.locator('#map-reading').selectOption('trend');
    await waitForData(page);
    assert.ok(await painted(page, DARK.bands[2], count => count < 100), 'no bands on the Tendência');
    assert.ok(await painted(page, SERVICE.dark, count => count < 20), 'nor points');
  } finally { await page.close(); }
});

/** Every announcement of the count from here on, each text put in the region, even when it repeats the one before. Emptying it says nothing. */
const listenToCount = async page => {
  await page.evaluate(() => {
    window.spoken = [];
    new MutationObserver(records => window.spoken.push(...records.flatMap(({ addedNodes }) => [...addedNodes].map(node => node.textContent.trim()).filter(Boolean))))
      .observe(document.querySelector('#filter-status'), { childList: true });
  });
  return () => page.evaluate(() => window.spoken);
};

test('the filters dim the map and shorten the List to the same count, without loading anything again', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const DIMMED = [0xd7, 0xdf, 0xf4];
  const LONGEST = [0x5f, 0x29, 0x01];
  const SHORTEST = [0xf9, 0xcd, 0xb4];
  try {
    // Cervix: many rows of the List show the band of "Todos os cânceres", which the map never paints.
    await page.goto(`${base}/?tipo=cervix&modo=fluxo&theme=light`);
    await waitForData(page);
    assert.ok(await painted(page, SHORTEST, count => count > 300));
    assert.ok(await painted(page, DIMMED, count => count < 3000), 'nothing dimmed without a filter');
    const requests = [];
    page.on('request', request => { if (request.url().includes('/dados/')) requests.push(request.url()); });
    const length = await page.evaluate(() => history.length);
    await page.locator('[data-filter-band]').last().focus();
    await page.keyboard.press('Space');
    await page.waitForURL(/faixa=mais-200/);
    assert.ok(await painted(page, SHORTEST, count => count < 100), 'the other bands are dimmed');
    assert.ok(await painted(page, LONGEST, count => count > 100), 'the band stays');
    assert.ok(await painted(page, DIMMED, count => count > 30000), 'and the others are still there');
    const shown = async () => Number((await page.locator('#filter-result').innerText()).match(/^([\d.]+) municípios? atende/)[1].replaceAll('.', ''));
    for (const change of [
      () => page.locator('[data-filter-band]').nth(2).check(),
      () => page.locator('#filter-service').check(),
      () => page.locator('#filter-uf').selectOption('MG'),
    ]) {
      await change();
      const onMap = await shown();
      assert.match(await page.locator('#filter-status').textContent(), new RegExp(`^${onMap.toLocaleString('pt-BR')} `));
      await page.locator('[data-view="lista"]').click();
      await page.waitForFunction(count => document.querySelector('.indicator-table tbody').children.length === count, onMap);
      assert.equal(await shown(), onMap);
      await page.locator('[data-view="mapa"]').click();
    }
    assert.equal(await page.evaluate(() => history.length), length + 10);
    assert.deepEqual(requests, []);
    // A selection that does not match stays, with its whole panel.
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('municipality-map-select', { detail: '261160' })));
    await page.locator('.panel-result .flow-destinations').waitFor();
    assert.match(new URL(page.url()).search, /faixa=100-200&faixa=mais-200&uf=MG&servico=sem-ate-50$/);
    // Leaving the reading takes away all but the UF; Back brings them again.
    await page.locator('#map-reading').selectOption('trend');
    await waitForData(page);
    assert.equal(new URL(page.url()).search, '?theme=light&tipo=cervix&modo=tendencia&uf=MG');
    assert.equal(await page.locator('.filter-bands').isVisible(), false);
    assert.equal(await page.locator('.filter-service').isVisible(), false);
    assert.equal(await shown(), 853);
    await page.goBack();
    await page.locator('.filter-bands').waitFor();
    assert.equal(await page.locator('#filter-uf').inputValue(), 'MG');
    assert.equal(await page.locator('#filter-service').isChecked(), true);
  } finally { await page.close(); }
});

for (const [colorScheme, STATUS_DIMMED, TREND_DIMMED] of [['light', [0xd7, 0xdf, 0xf4], [0xb2, 0xc0, 0xd2]], ['dark', [0x35, 0x41, 0x4d], [0x4c, 0x5a, 0x6b]]]) {
  test(`the UF leaves one neutral tone in the other municipalities, without dots or hatching, in Como está hoje and in Tendência: ${colorScheme}`, async () => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    // The two textures in colors nothing else has, to tell them from the borders of the municipalities.
    const DOTTED = [0xff, 0, 0xff];
    // Its thin lines blend with the class under them.
    const hatched = enough => painted(page, [0, 0xff, 0], enough, 100);
    await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => {
      for (const [token, color] of [['--insufficient', '#f0f'], ['--insufficient-dots', '#f0f'], ['--quality-hatch', '#0f0'], ['--quality-hatch-edge', '#0f0']]) document.documentElement.style.setProperty(token, color);
    }));
    try {
      await page.goto(`${base}/?tipo=breast&theme=${colorScheme}`);
      await waitForData(page);
      assert.ok(await painted(page, DOTTED, count => count > 3000), 'Dado insuficiente has its dots');
      assert.ok(await hatched(count => count > 300), 'and the band C its hatching');
      const legend = page.locator('.legend-corner').getByText('Não atende aos filtros').filter({ visible: true });
      assert.equal(await legend.count(), 0);
      const requests = [];
      page.on('request', request => { if (request.url().includes('/dados/')) requests.push(request.url()); });
      const spoken = await listenToCount(page);
      const length = await page.evaluate(() => history.length);
      await page.locator('#filter-uf').selectOption('DF');
      assert.ok(await painted(page, STATUS_DIMMED, count => count > 50000), 'the country is still there');
      assert.ok(await painted(page, DOTTED, count => count < 100), 'no dots outside the UF');
      assert.ok(await hatched(count => count < 30), 'nor hatching');
      assert.equal(await legend.count(), 1);
      assert.match(await page.locator('#filter-result').innerText(), /^1 município atende aos filtros/);
      assert.deepEqual(await spoken(), ['1 município atende aos filtros.'], 'said once');
      assert.equal(await page.evaluate(() => history.length), length + 1);
      assert.deepEqual(requests, []);
      // A selection that does not match stays, with its whole panel.
      await page.evaluate(() => window.dispatchEvent(new CustomEvent('municipality-map-select', { detail: '261160' })));
      await page.locator('#municipality-content .profile').waitFor({ state: 'attached' });
      assert.match(await page.locator('#preview-heading').textContent(), /Recife/);
      assert.equal(new URL(page.url()).searchParams.get('uf'), 'DF');
      await page.locator('[data-clear-profile]').click();
      await page.locator('#map-reading').selectOption('trend');
      await waitForData(page);
      assert.ok(await painted(page, TREND_DIMMED, count => count > 50000), 'a tone of its own in the Tendência');
      assert.ok(await painted(page, DOTTED, count => count < 100));
      assert.ok(await hatched(count => count < 30));
      assert.equal(await legend.count(), 1);
      await page.locator('#filter-result').getByRole('button', { name: 'Limpar filtros' }).click();
      assert.ok(await painted(page, TREND_DIMMED, count => count < 100));
      assert.equal(await legend.count(), 0);
      assert.equal(new URL(page.url()).searchParams.has('uf'), false);
    } finally { await page.close(); }
  });
}

test('the chosen classes keep their color on the map, the others take the neutral tone, and none left says so', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const STATUS = { below: [0xf7, 0xde, 0x72], middle: [0xe0, 0x9b, 0xb5], high: [0x1f, 0x6f, 0xb5], dimmed: [0xd7, 0xdf, 0xf4] };
  const TREND = { improving: [0x0f, 0x6e, 0x6b], worsening: [0xd6, 0x8f, 0x10], unclear: [0xd9, 0xdd, 0xe2], dimmed: [0xb2, 0xc0, 0xd2] };
  const shown = color => painted(page, color, count => count > 1000);
  // The borders over the neutral tone come close to the lightest class, so its absence takes a narrower match.
  const gone = color => painted(page, color, count => count < 500, 2);
  try {
    await page.goto(`${base}/?theme=light`);
    await waitForData(page);
    for (const color of [STATUS.below, STATUS.middle, STATUS.high]) assert.ok(await shown(color), String(color));
    const requests = [];
    page.on('request', request => { if (request.url().includes('/dados/')) requests.push(request.url()); });
    await page.locator('[data-filter-class][value="below_25"]').check();
    assert.ok(await gone(STATUS.middle));
    assert.ok(await shown(STATUS.below));
    assert.ok(await shown(STATUS.dimmed));
    await page.locator('[data-filter-class][value="from_50_to_reference"]').check();
    assert.ok(await shown(STATUS.high), 'the second class adds up');
    assert.ok(await shown(STATUS.below));
    assert.ok(await gone(STATUS.middle));
    assert.match(await page.locator('#filter-result').innerText(), /^1\.388 municípios atendem aos filtros/);
    assert.deepEqual(requests, []);
    await page.locator('#map-reading').selectOption('trend');
    await waitForData(page);
    assert.equal(new URL(page.url()).search, '?theme=light&modo=tendencia');
    assert.ok(await shown(TREND.unclear), 'the class of the Situação left');
    await page.locator('[data-filter-class][value="worsening"]').check();
    assert.ok(await gone(TREND.unclear));
    assert.ok(await gone(TREND.improving));
    assert.ok(await shown(TREND.worsening));
    assert.ok(await shown(TREND.dimmed));
    await page.locator('[data-filter-class][value="worsening"]').uncheck();
    await page.locator('[data-filter-class][value="stable"]').check();
    assert.ok(await gone(TREND.worsening));
    assert.match(await page.locator('#filter-result').innerText(), /^Nenhum município atende aos filtros/);
    await page.locator('#filter-result').getByRole('button', { name: 'Limpar filtros' }).click();
    assert.ok(await shown(TREND.unclear));
    assert.equal(new URL(page.url()).search, '?theme=light&modo=tendencia');
  } finally { await page.close(); }
});

test('only the own data dims every municipality of a Território, and leaves the ones with a result of their own', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  try {
    await page.goto(`${base}/?theme=light&dado=municipio`);
    await waitForData(page);
    await page.locator('.map-status').waitFor({ state: 'hidden' });
    assert.match(await page.locator('#filter-result').innerText(), /^1\.225 municípios atendem aos filtros\s+Limpar filtros$/, 'none shows the data of the region');
    assert.ok(await painted(page, [0xd7, 0xdf, 0xf4], count => count > 50000));
    await page.waitForTimeout(1000);
    const image = (await page.screenshot()).toString('base64');
    const points = [];
    for (let y = 200; y < 780; y += 20) for (let x = 450; x < 1000; x += 20) points.push([x, y]);
    const colors = await page.evaluate(async ([image, points]) => {
      const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${image}`)).blob());
      const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d');
      context.drawImage(bitmap, 0, 0);
      return points.map(([x, y]) => {
        const around = context.getImageData(x - 2, y - 2, 5, 5).data;
        const pixels = Array.from({ length: 25 }, (_, i) => around.slice(i * 4, i * 4 + 3).join());
        // At an edge the pixel and the mouse can fall on different municipalities.
        return new Set(pixels).size === 1 ? pixels[0] : null;
      });
    }, [image, points]);
    const classes = ['247,222,114', '224,155,181', '31,111,181', '42,13,79'];
    const seen = { regional: 0, own: 0 };
    for (const [index, [x, y]] of points.entries()) {
      const dimmed = colors[index] === '215,223,244';
      if (!dimmed && !classes.includes(colors[index])) continue;
      await page.mouse.move(x - 2, y);
      await page.mouse.move(x, y);
      const text = await page.locator('.map-tooltip').innerText();
      const regional = /toda a região de/.test(text);
      assert.equal(dimmed, regional || /Dado insuficiente/.test(text), `${colors[index]}: ${text}`);
      seen[regional ? 'regional' : 'own'] += 1;
    }
    assert.ok(seen.regional > 20 && seen.own > 5, JSON.stringify(seen));
  } finally { await page.close(); }
});

test('only the own data combines with the UF by keyboard, says how many show the data of the region and stays between Situação and Tendência', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  try {
    await page.goto(`${base}/?uf=PE`);
    await waitForData(page);
    const own = page.getByRole('checkbox', { name: 'Só dado do próprio município' });
    const spoken = text => page.waitForFunction(text => document.querySelector('#filter-status').textContent === text, text);
    const regional = '185 municípios atendem aos filtros; 128 mostram o dado da região';
    await spoken(`${regional}.`);
    assert.ok((await page.locator('#filter-result').innerText()).startsWith(regional), 'the same in sight');
    const requests = [];
    page.on('request', request => { if (request.url().includes('/dados/')) requests.push(request.url()); });
    const said = await listenToCount(page);
    const length = await page.evaluate(() => history.length);
    await page.locator('#filter-uf').focus();
    await page.keyboard.press('Tab');
    assert.equal(await own.evaluate(element => element === document.activeElement), true);
    await page.keyboard.press('Space');
    await page.waitForURL(url => url.search === '?uf=PE&dado=municipio');
    assert.deepEqual(await said(), ['57 municípios atendem aos filtros.'], 'said once');
    assert.equal(await page.evaluate(() => history.length), length + 1);
    assert.deepEqual(requests, []);
    await page.locator('#map-reading').selectOption('trend');
    await waitForData(page);
    assert.equal(new URL(page.url()).search, '?modo=tendencia&uf=PE&dado=municipio');
    assert.equal(await own.isChecked(), true);
    await page.locator('#map-indicator').selectOption('mammography');
    await spoken('184 municípios atendem aos filtros.');
    await page.locator('#map-indicator').selectOption('within_60_days');
    await spoken('57 municípios atendem aos filtros.');
    await page.locator('#map-reading').selectOption('treatment_flow');
    await spoken('185 municípios atendem aos filtros.');
    assert.equal(new URL(page.url()).search, '?modo=fluxo&uf=PE');
    assert.equal(await own.isVisible(), false);
    await page.goBack();
    await spoken('57 municípios atendem aos filtros.');
    assert.equal(await own.isChecked(), true);
    // A selection that shows the data of the region does not match, and stays.
    const { municipalities } = await (await page.request.get(`${base}/dados/map/within_60_days/all.json`)).json();
    const code = Object.keys(municipalities).find(code => code.startsWith('26') && municipalities[code].origin === 'immediate_region');
    await page.evaluate(code => window.dispatchEvent(new CustomEvent('municipality-map-select', { detail: code })), code);
    await page.locator('#municipality-content .profile').waitFor({ state: 'attached' });
    assert.match(await page.locator('.panel-result').innerText(), /toda a região/);
    assert.match(new URL(page.url()).search, /dado=municipio/);
  } finally { await page.close(); }
});

test('each change of the filters says the count once, even the same one, and nothing else says it again', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  try {
    await page.goto(`${base}/?classe=menos-25`);
    await waitForData(page);
    const count = await page.locator('#filter-status').textContent();
    assert.match(count, /^[\d.]+ municípios atendem aos filtros/);
    const spoken = await listenToCount(page);
    // No municipality reached the goal, so the second class adds none.
    await page.locator('[data-filter-class][value="reached"]').check();
    await page.waitForURL(/classe=atingiu-meta/);
    assert.deepEqual(await spoken(), [count]);
    await page.locator('[data-filter-class][value="reached"]').uncheck();
    await page.waitForURL(url => !url.search.includes('atingiu-meta'));
    assert.deepEqual(await spoken(), [count, count]);
    await page.locator('[data-view="lista"]').click();
    await page.locator('.indicator-table tbody tr').first().waitFor();
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('municipality-map-select', { detail: '261160' })));
    await page.locator('#municipality-content .profile').waitFor({ state: 'attached' });
    await page.goBack();
    assert.deepEqual(await spoken(), [count, count], 'the List, a selection and Back change no filter');
  } finally { await page.close(); }
});

test('zero after zero is said again, and the same count in another cancer type is not', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  try {
    await page.goto(`${base}/?modo=tendencia&classe=estavel`);
    await waitForData(page);
    let spoken = await listenToCount(page);
    for (const uf of ['DF', 'PE']) await page.locator('#filter-uf').selectOption(uf);
    await page.waitForURL(/uf=PE/);
    assert.deepEqual(await spoken(), Array(2).fill('Nenhum município atende aos filtros.'));
    await page.goto(`${base}/?modo=fluxo&uf=PE`);
    await waitForData(page);
    spoken = await listenToCount(page);
    await page.locator('#cancer-type').selectOption('lung');
    await page.locator('#indicator-caveat', { hasText: 'só 89 das 510 regiões' }).waitFor();
    assert.deepEqual(await spoken(), []);
    assert.equal(await page.locator('#filter-status').textContent(), '185 municípios atendem aos filtros.', 'and it can still be read');
  } finally { await page.close(); }
});

test('a municipality is dimmed on its own inside the territory it shares', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  try {
    const read = async file => (await page.request.get(`${base}/dados/${file}`)).json();
    const flow = await read('treatment_flow/all.json');
    const services = await read('nearest_services.json');
    // A region whose municipalities share the data, with a service near some of them only.
    const regions = Map.groupBy(Object.entries(flow.municipalities).filter(([, { origin }]) => origin === 'immediate_region'), ([, entry]) => entry.immediate_region);
    const near = code => services.municipalities[code].up_to_50_km;
    const mixed = [...regions.values()].find(all => all.some(([code]) => near(code)) && all.some(([code]) => !near(code)));
    assert.ok(mixed, 'there is such a region');
    // Framed close on one of them in another reading, then left there: the camera stays.
    await page.goto(`${base}/?municipio=${mixed[0][0]}&theme=light&modo=tendencia`);
    await waitForData(page);
    await page.locator('.map-status').waitFor({ state: 'hidden' });
    await page.locator('#municipality-content .profile').waitFor({ state: 'attached' });
    await page.waitForTimeout(500);
    await page.locator('[data-clear-profile]').click();
    for (let step = 0; step < 2; step++) {
      await page.locator('.maplibregl-ctrl-zoom-out').click();
      await page.waitForTimeout(500);
    }
    await page.locator('#map-reading').selectOption('treatment_flow');
    await waitForData(page);
    await page.locator('#filter-service').check();
    await page.waitForTimeout(1000);
    const image = (await page.screenshot()).toString('base64');
    const points = [];
    for (let y = 300; y < 780; y += 40) for (let x = 320; x < 1180; x += 40) points.push([x, y]);
    const colors = await page.evaluate(async ([image, points]) => {
      const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${image}`)).blob());
      const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d');
      context.drawImage(bitmap, 0, 0);
      return points.map(([x, y]) => [...context.getImageData(x, y, 1, 1).data].slice(0, 3).join());
    }, [image, points]);
    const seen = new Map();
    for (const [index, [x, y]] of points.entries()) {
      const dimmed = colors[index] === '215,223,244';
      if (!dimmed && !['249,205,180', '247,159,108', '189,87,0', '95,41,1'].includes(colors[index])) continue;
      await page.mouse.move(x - 2, y);
      await page.mouse.move(x, y);
      const text = await page.locator('.map-tooltip').innerText();
      assert.equal(dimmed, /(^|\n)Há serviço habilitado/.test(text), `${colors[index]}: ${text}`);
      const region = text.match(/toda a região de ([^.]+)\./)?.[1];
      if (region) seen.set(region, (seen.get(region) ?? new Set()).add(dimmed));
    }
    assert.ok([...seen.values()].some(states => states.size === 2), 'both tones in a single territory');
  } finally { await page.close(); }
});

test('without the services only their filter is out of reach, with the reason, and the retry brings it back', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  try {
    let failing = true;
    await page.route('**/dados/nearest_services.json', route => failing ? route.abort() : route.continue());
    await page.goto(`${base}/?modo=fluxo&faixa=mais-200&servico=sem-ate-50`);
    await page.locator('#retry-services').waitFor();
    const service = page.locator('#filter-service');
    assert.equal(await service.isDisabled(), true);
    assert.equal(await service.isChecked(), false, 'it does not count');
    assert.match(await page.locator('#filter-service-reason').innerText(), /Indisponível/);
    const without = await page.locator('#filter-status').textContent();
    await page.locator('#filter-uf').selectOption('BA');
    assert.match(new URL(page.url()).search, /servico=sem-ate-50/, 'the address still asks for it');
    await page.locator('#filter-uf').selectOption('');
    assert.equal(await page.locator('#filter-status').textContent(), without);
    failing = false;
    await page.locator('#retry-services').click();
    await page.waitForFunction(() => document.querySelector('#filter-service').checked);
    assert.equal(await service.isDisabled(), false);
    assert.equal(await page.locator('#filter-service-reason').isVisible(), false);
    assert.notEqual(await page.locator('#filter-status').textContent(), without);
  } finally { await page.close(); }
});
