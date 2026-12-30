import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright-core';

const base = process.env.SITE_URL ?? 'http://127.0.0.1:4321';
const recife = '/municipio/261160-recife/';
const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
let browser;

before(async () => {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH ?? '/snap/bin/chromium',
    args: ['--no-sandbox', '--enable-unsafe-swiftshader'],
  });
});
after(async () => { await browser?.close(); });

async function openConsultation(t, options, capabilities, path = recife) {
  const context = await browser.newContext(options);
  t.after(() => context.close());
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  await page.addInitScript(({ share, clipboard }) => {
    window.shareCalls = [];
    window.copiedLinks = [];
    Object.defineProperty(navigator, 'share', {
      value: share && (async data => {
        window.shareCalls.push(data);
        if (share === 'cancel') throw new DOMException('Cancelled', 'AbortError');
        if (share === 'fail') throw new DOMException('Unavailable', 'NotAllowedError');
      }),
    });
    Object.defineProperty(navigator, 'clipboard', {
      value: clipboard && { async writeText(url) {
        window.copiedLinks.push(url);
        if (clipboard === 'deferred') {
          await new Promise((_, reject) => {
            window.rejectClipboard = () => reject(new DOMException('Unavailable', 'NotAllowedError'));
          });
        }
        if (clipboard === 'fail') throw new DOMException('Unavailable', 'NotAllowedError');
      } },
    });
  }, capabilities);
  await page.goto(base + path);
  await page.getByRole('heading', { name: 'Recife (PE)', exact: true }).waitFor();
  return page;
}

const shareButton = page => page.getByRole('button', { name: 'Compartilhar', exact: true });

function visit(page) {
  return page.evaluate(() => ({ url: location.href, length: history.length, state: history.state }));
}

test('native sharing sends the municipal route from the mobile summary and preserves the visit', async t => {
  const page = await openConsultation(t, phone, { share: 'success', clipboard: 'success' },
    recife + '?modo=tendencia&visualizacao=lista&theme=dark');
  const beforeShare = await visit(page);
  await shareButton(page).click();
  await page.waitForFunction(() => window.shareCalls.length === 1);
  assert.equal(await page.evaluate(() => window.shareCalls[0].url), base + recife + '?modo=tendencia', 'the link opens in the Tendência being read');
  assert.deepEqual(await page.evaluate(() => window.copiedLinks), []);
  assert.deepEqual(await visit(page), beforeShare);
  assert.equal(await page.getByRole('button', { name: 'Ver detalhes', exact: true }).isVisible(), true);
});

test('a shared link opens the arrows of the same municipality and cancer type', async t => {
  const page = await openConsultation(t, phone, { share: 'success', clipboard: 'success' }, recife + '?tipo=breast&modo=fluxo');
  await page.locator('.panel-result .flow-destinations').waitFor();
  await shareButton(page).click();
  await page.waitForFunction(() => window.shareCalls.length === 1);
  const shared = await page.evaluate(() => window.shareCalls[0].url);
  assert.equal(shared, base + recife + '?tipo=breast&modo=fluxo');
  await page.goto(shared);
  await page.locator('.panel-result .flow-destinations').waitFor();
  assert.equal(await page.locator('#map-reading').inputValue(), 'treatment_flow');
  assert.equal(await page.locator('#cancer-type').inputValue(), 'breast');
  assert.match(await page.locator('.flow-label').first().textContent(), /^Recife \(PE\) (mais de )?\d+%$/);
});

test('a shared link carries the filters of the Deslocamento and opens them', async t => {
  const filters = 'modo=fluxo&faixa=100-200&faixa=mais-200&uf=BA&servico=sem-ate-50';
  const page = await openConsultation(t, phone, { share: 'success', clipboard: 'success' }, `${recife}?${filters}&faixa=perto`);
  await page.locator('.panel-result .flow-destinations').waitFor();
  const count = await page.locator('#filter-status').textContent();
  await shareButton(page).click();
  await page.waitForFunction(() => window.shareCalls.length === 1);
  const shared = await page.evaluate(() => window.shareCalls[0].url);
  assert.equal(shared, `${base}${recife}?${filters}`);
  await page.goto(shared);
  await page.locator('.panel-result .flow-destinations').waitFor();
  assert.equal(await page.locator('#filter-status').textContent(), count);
  assert.equal(await page.locator('#filter-uf').inputValue(), 'BA');
});

test('a shared link carries the UF and only the own data in a reading with classes and opens them', async t => {
  const page = await openConsultation(t, phone, { share: 'success', clipboard: 'success' }, `${recife}?modo=tendencia&faixa=50-100&uf=BA&dado=municipio`);
  await shareButton(page).click();
  await page.waitForFunction(() => window.shareCalls.length === 1);
  const shared = await page.evaluate(() => window.shareCalls[0].url);
  assert.equal(shared, `${base}${recife}?modo=tendencia&uf=BA&dado=municipio`);
  await page.goto(shared);
  await page.locator('#filter-status', { hasText: '66 municípios atendem aos filtros.' }).waitFor({ state: 'attached' });
  assert.equal(await page.locator('#filter-uf').inputValue(), 'BA');
  assert.equal(await page.locator('#filter-own-data').isChecked(), true);
});

test('a shared link carries the classes and opens them, without the ones of another reading', async t => {
  const page = await openConsultation(t, phone, { share: 'success', clipboard: 'success' }, `${recife}?classe=25-50&classe=piorando&classe=menos-25`);
  await page.locator('#filter-status', { hasText: 'municípios atendem aos filtros' }).waitFor({ state: 'attached' });
  const count = await page.locator('#filter-status').textContent();
  await shareButton(page).click();
  await page.waitForFunction(() => window.shareCalls.length === 1);
  const shared = await page.evaluate(() => window.shareCalls[0].url);
  assert.equal(shared, `${base}${recife}?classe=menos-25&classe=25-50`);
  await page.goto(shared);
  await page.locator('#filter-status', { hasText: count }).waitFor({ state: 'attached' });
  assert.deepEqual(await page.locator('[data-filter-class]:checked').evaluateAll(all => all.map(({ value }) => value)), ['below_25', 'from_25_to_50']);
});

test('without native sharing, mobile details copy the normalized selection after changing cancer type', async t => {
  const page = await openConsultation(t, phone, { share: null, clipboard: 'success' },
    recife + '?indicador=mammography&tipo=breast&modo=hoje&visualizacao=lista&theme=light#deteccao');
  const type = page.getByRole('combobox', { name: 'Tipo de câncer', exact: true });
  await type.selectOption('cervix');
  await page.waitForURL(url => url.searchParams.get('tipo') === 'cervix');
  const beforeShare = await visit(page);
  await shareButton(page).click();
  await page.getByRole('status').filter({ hasText: /^Link copiado$/ }).waitFor();
  assert.deepEqual(await visit(page), beforeShare);
  const [link] = await page.evaluate(() => window.copiedLinks);
  assert.equal(link, base + recife + '?tipo=cervix');

  const recipient = await browser.newContext({ ...phone, colorScheme: 'dark' });
  t.after(() => recipient.close());
  const received = await recipient.newPage();
  received.setDefaultTimeout(10000);
  await received.goto(link);
  await received.getByRole('heading', { name: 'Recife (PE)', exact: true }).waitFor();
  await received.getByRole('button', { name: 'Ver detalhes', exact: true }).waitFor();
  await received.getByRole('button', { name: /Até 60 dias · Colo do útero · Como está hoje/i }).waitFor();
  assert.equal(await received.locator('[data-map-view]').isVisible(), true);
  assert.equal(await received.locator('html').getAttribute('data-theme'), null);
  assert.equal(await received.evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches), true);
  assert.equal(received.url(), link);

  const noScript = await browser.newContext({ ...phone, javaScriptEnabled: false });
  t.after(() => noScript.close());
  const staticPage = await noScript.newPage();
  staticPage.setDefaultTimeout(10000);
  await staticPage.goto(link);
  await staticPage.getByRole('heading', { name: 'Recife (PE)', exact: true }).waitFor();
  await staticPage.getByText('Acesso ao tratamento', { exact: true }).first().waitFor();
  assert.equal(await shareButton(staticPage).count(), 0);
});

test('cancelling native sharing returns to the same consultation without copying', async t => {
  const page = await openConsultation(t, phone, { share: 'cancel', clipboard: 'success' });
  await shareButton(page).waitFor();
  const beforeShare = await visit(page);
  await shareButton(page).press('Enter');
  await page.waitForFunction(() => window.shareCalls.length === 1);
  assert.deepEqual(await page.evaluate(() => window.copiedLinks), []);
  assert.deepEqual(await visit(page), beforeShare);
  assert.equal(await shareButton(page).evaluate(button => button === document.activeElement), true);
  assert.equal(await page.getByText('Link copiado', { exact: true }).count(), 0);
  assert.equal(await page.getByRole('textbox', { name: 'Link da consulta municipal' }).count(), 0);
});

test('the copy confirmation aligns with Share and expires three seconds after the latest copy', async t => {
  const page = await openConsultation(t, { viewport: { width: 1280, height: 800 } },
    { share: null, clipboard: 'success' });
  await page.clock.install();
  const share = shareButton(page);
  const confirmation = page.getByRole('status').filter({ hasText: /^Link copiado$/ });
  await share.press('Enter');
  await confirmation.waitFor();
  const button = await share.boundingBox();
  const message = await confirmation.boundingBox();
  const aligned = message.x >= button.x + button.width
    && Math.abs(message.y + message.height / 2 - button.y - button.height / 2) <= 1;
  await page.clock.fastForward(2000);
  await share.press('Enter');
  await confirmation.waitFor();
  await page.clock.fastForward(1100);
  const visibleAfterCopyingAgain = await confirmation.isVisible();
  await page.clock.fastForward(1900);
  assert.deepEqual(
    { aligned, visibleAfterCopyingAgain, expired: !(await confirmation.isVisible()) },
    { aligned: true, visibleAfterCopyingAgain: true, expired: true },
  );
});

test('when native sharing and clipboard fail, desktop exposes a focused, selected, read-only link', async t => {
  const page = await openConsultation(t, { viewport: { width: 1280, height: 800 } },
    { share: 'fail', clipboard: 'fail' }, recife + '?indicador=mammography&tipo=breast&theme=dark');
  const heading = await page.getByRole('heading', { name: 'Recife (PE)', exact: true }).boundingBox();
  const share = await shareButton(page).boundingBox();
  assert.ok(share.x >= heading.x + heading.width && share.y < heading.y + heading.height);
  const beforeShare = await visit(page);
  await shareButton(page).click();
  const field = page.getByRole('textbox', { name: 'Link da consulta municipal' });
  await field.waitFor();
  const url = base + recife + '?indicador=mammography&tipo=breast';
  assert.deepEqual(await page.evaluate(() => window.copiedLinks), [url]);
  assert.equal(await field.inputValue(), url);
  assert.deepEqual(await field.evaluate(input => ({
    focused: input === document.activeElement,
    readOnly: input.readOnly,
    selection: input.value.slice(input.selectionStart, input.selectionEnd),
  })), { focused: true, readOnly: true, selection: url });
  assert.deepEqual(await visit(page), beforeShare);
});

test('manual copying stays available and focused across a change of layout', async t => {
  const page = await openConsultation(t, phone, { share: null, clipboard: 'deferred' });
  await shareButton(page).press('Enter');
  await page.waitForFunction(() => window.rejectClipboard);
  await page.setViewportSize({ width: 1280, height: 800 });
  await shareButton(page).scrollIntoViewIfNeeded();
  await page.evaluate(() => window.rejectClipboard());
  const field = page.getByRole('textbox', { name: 'Link da consulta municipal' });
  await field.waitFor();
  assert.equal(await field.inputValue(), base + recife);
  assert.equal(await field.evaluate(input => input === document.activeElement), true);
  await page.setViewportSize({ width: 568, height: 160 });
  const details = page.getByRole('button', { name: 'Ver detalhes', exact: true });
  await details.waitFor();
  assert.equal(await field.evaluate(input => input === document.activeElement), true);
  await page.waitForFunction(() => {
    const field = document.activeElement;
    if (!(field instanceof HTMLInputElement) || !field.readOnly) return false;
    const { top, bottom } = field.getBoundingClientRect();
    return top >= -1 && bottom <= innerHeight + 1;
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await field.scrollIntoViewIfNeeded();
  assert.equal(await field.evaluate(input => input === document.activeElement), true);

  await page.setViewportSize(phone.viewport);
  await details.press('Enter');
  await shareButton(page).focus();
  await page.goBack();
  await details.waitFor();
  assert.equal(await details.evaluate(button => button === document.activeElement), true);
});
