import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright-core';

const base = process.env.SITE_URL ?? 'http://127.0.0.1:4321';
let browser;
before(async () => {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? '/snap/bin/chromium', args: ['--no-sandbox', '--enable-unsafe-swiftshader'] });
});
after(async () => { await browser?.close(); });

for (const theme of ['light', 'dark']) {
  test(`${theme}: chart labels remain at least 12 px in a narrow screen`, async () => {
    const page = await browser.newPage({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });
    try {
      await page.goto(`${base}/municipio/261160-recife/?theme=${theme}`);
      await page.locator('.result-value').waitFor();
      const details = page.getByRole('button', { name: 'Ver detalhes', exact: true });
      if (await details.isVisible()) await details.press('Enter');
      for (const axis of ['acesso', 'deteccao', 'prevencao', 'panorama']) {
        const section = page.locator(`#${axis}`);
        if (await section.getAttribute('open') === null) await section.locator(':scope > summary').click();
        for (const evolution of await section.getByText('Ver a evolução', { exact: true }).all()) if (await evolution.isVisible()) await evolution.click();
        if (axis === 'acesso') assert.ok(await section.locator('svg[role="img"]:visible').count() > 0);
        for (const chart of await section.locator('svg[role="img"]').all()) {
          if (!await chart.isVisible()) continue;
          await chart.scrollIntoViewIfNeeded();
          const labels = await chart.locator('text').evaluateAll(nodes => nodes.map(node => ({
            size: parseFloat(getComputedStyle(node).fontSize) * node.getScreenCTM().d,
            bounds: node.getBoundingClientRect().toJSON(),
            chart: node.ownerSVGElement.getBoundingClientRect().toJSON(),
          })));
          for (const label of labels) {
            assert.ok(label.size >= 12, `rendered font ${label.size}px must reach 12px`);
            assert.ok(label.bounds.left >= label.chart.left - 1 && label.bounds.right <= label.chart.right + 1, 'axis label stays inside the chart');
          }
        }
      }
      await page.locator('#acesso > summary').click();
      assert.ok(await page.locator('#acesso [data-cancer-type="all"] table').isVisible());
    } finally { await page.close(); }
  });
}

test('a long summary scrolls inside the overlay while preserving the map', async () => {
  const page = await browser.newPage({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });
  try {
    await page.goto(base + '/municipio/210020-alcantara/');
    await page.locator('.result-warning').waitFor();
    assert.equal(await page.locator('#municipality-preview').evaluate(node => getComputedStyle(node).position), 'fixed');
    assert.equal(await page.evaluate(() => scrollY), 0);
    await page.locator('[data-clear-profile]').scrollIntoViewIfNeeded();
    assert.ok(await page.locator('[data-clear-profile]').evaluate(node => { const r = node.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }));
    assert.match(await page.locator('[data-profile-result]').innerText(), /Este dado é de toda a região de São Luís/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  } finally { await page.close(); }
});

for (const theme of ['light', 'dark']) for (const [width, height] of [[390, 844], [320, 568], [844, 390], [568, 320], [390, 360]]) {
  test(`${theme} ${width}x${height}: search, last list row and panel actions remain reachable`, async () => {
    const page = await browser.newPage({ viewport: { width, height }, isMobile: true, hasTouch: true });
    try {
      await page.goto(`${base}/?visualizacao=lista&theme=${theme}`);
      await page.locator(width < 768 ? '.indicator-table select' : '#filter-uf').selectOption('PE');
      const input = page.locator('#municipality-search');
      if (!await input.isVisible()) await page.locator('.search-toggle').click();
      await input.fill('Recife');
      await page.locator('#municipality-results button').first().waitFor();
      await input.press('Enter');
      await page.locator('.result-value').waitFor();
      const row = page.locator('.indicator-table tbody tr').last();
      const link = row.locator('a');
      await link.focus();
      await link.scrollIntoViewIfNeeded();
      const covered = await link.evaluate(node => {
        const r = node.getBoundingClientRect();
        return !node.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
      });
      assert.equal(covered, false, 'last row is not behind fixed surfaces');
      await page.locator('[data-clear-profile]').scrollIntoViewIfNeeded();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    } finally { await page.close(); }
  });
}

test('reducing the search viewport keeps its results and keyboard focus reachable', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  try {
    await page.goto(base + '/');
    await page.locator('.search-toggle').click();
    const input = page.locator('#municipality-search');
    await input.fill('Recife');
    await page.locator('#municipality-results button').first().waitFor();
    await page.setViewportSize({ width: 390, height: 360 });
    await page.waitForFunction(() => {
      const result = document.querySelector('#municipality-results button')?.getBoundingClientRect();
      return result && result.top >= 0 && result.bottom <= innerHeight;
    });
    assert.equal(await input.evaluate(node => node === document.activeElement), true);
    await input.press('Enter');
    await page.locator('.result-value').waitFor();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Ver detalhes', exact: true }).waitFor();
    assert.match(page.url(), /261160-recife/);
  } finally { await page.close(); }
});

test('a long caveat without municipal selection keeps the document stationary', async () => {
  const page = await browser.newPage({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });
  try {
    await page.goto(base + '/?tipo=prostate');
    await page.locator('#indicator-caveat').waitFor();
    assert.match(await page.locator('#indicator-caveat').innerText(), /vigilância ativa/);
    assert.equal(await page.locator('.map-controls').evaluate(node => getComputedStyle(node).position), 'absolute');
    await page.locator('#indicator-caveat').scrollIntoViewIfNeeded();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  } finally { await page.close(); }
});

for (const composition of ['floating details', 'short screen']) {
  test(`layout measurements preserve the reading position in ${composition}`, async () => {
    const height = composition === 'short screen' ? 568 : 844;
    const page = await browser.newPage({ viewport: { width: 390, height }, isMobile: true, hasTouch: true });
    try {
      await page.goto(base + '/municipio/261160-recife/');
      await page.locator('.result-value').waitFor();
      await page.getByRole('button', { name: 'Ver detalhes', exact: true }).click();
      await page.locator('#panorama > summary').scrollIntoViewIfNeeded();
      const position = () => page.evaluate(() => {
        const reading = document.querySelector('.panel-reading');
        return { page: scrollY, panel: reading.scrollTop, height: reading.clientHeight };
      });
      const before = await position();
      assert.ok(before.page + before.panel > 200, 'the consultation has been scrolled');
      await page.setViewportSize({ width: 390, height: height + 1 });
      await page.waitForFunction(height => document.querySelector('.panel-reading').clientHeight !== height, before.height);
      const after = await position();
      assert.ok(Math.abs(before.page - after.page) < 3, 'page reading position survives measurement');
      assert.ok(Math.abs(before.panel - after.panel) < 3, 'panel reading position survives measurement');
      assert.equal(await page.locator('#municipality-preview').evaluate(node => getComputedStyle(node).position), 'fixed');
    } finally { await page.close(); }
  });
}

for (const [name, path, notice] of [['own data', '355030-sao-paulo/?modo=fluxo', null], ['regional data', '520540-ceres/?modo=fluxo', /toda a região de/], ['Todos os cânceres', '520540-ceres/?modo=fluxo&tipo=lung', /“Todos os cânceres”/]]) {
  test(`the summary of the treatment flow fits the phone and leaves the map its room: ${name}`, async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    try {
      await page.goto(`${base}/municipio/${path}`);
      const result = page.locator('[data-profile-result]');
      await result.locator('.flow-destinations').waitFor();
      const text = await result.innerText();
      assert.match(text, /Onde os moradores daqui começam o tratamento\?/);
      assert.match(text, /2022–2024/);
      assert.match(text, /Distância típica: [\d.,]+ km\.|Pelo menos metade dos casos/);
      assert.match(text, /[Hh]á serviço habilitado /, 'the nearest service');
      assert.doesNotMatch(text, /, a \d|centro da região/, 'the distance of each destination waits for the details');
      if (notice) assert.match(text, notice);
      else assert.match(text, /Dado do próprio município/);
      assert.ok(await result.locator('.flow-destinations li').first().isVisible());
      const shown = await result.locator('.flow-destinations li:visible').count();
      assert.ok(shown <= 4, `${shown} destinations in the summary`);
      assert.equal(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth), true, 'no scroll outside');
      const sheet = await page.locator('#municipality-preview').evaluate(node => ({ height: node.getBoundingClientRect().height, scroll: node.scrollHeight - node.clientHeight }));
      assert.ok(sheet.scroll <= 1, 'nothing to scroll inside either');
      assert.ok(sheet.height < 844 / 2, `${sheet.height}px`);
      await page.locator('.map-status').waitFor({ state: 'hidden' });
      // Ceres sends its residents to three cities, apart from each other even in the strip the notice and the summary leave.
      if (notice) await page.waitForFunction(() => new Set([...document.querySelectorAll('.flow-label')].map(({ style }) => style.transform)).size > 1);
      await page.getByRole('button', { name: 'Ver detalhes', exact: true }).click();
      assert.equal(await result.locator('.flow-destinations li:visible').count(), await result.locator('.flow-destinations li').count(), 'the details list them all');
      if (notice) assert.match(await result.innerText(), /linha reta\.[\s\S]*, a [\d.]+ km[\s\S]*medidas do centro da região/);
      assert.equal(await result.locator('.result-more:visible').count(), 0);
    } finally { await page.close(); }
  });
}
