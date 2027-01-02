import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

// The contract of the panel decision (docs/cancer/ui-contract.md, section Painel Meu município).
const base = process.env.SITE_URL ?? 'http://127.0.0.1:4321';
const CHROMIUM = process.env.CHROMIUM_PATH ?? '/snap/bin/chromium';
const BALSAS = '/municipio/210140-balsas/';
const ALCANTARA = '/municipio/210020-alcantara/';
const ARAIOSES = '/municipio/210090-araioses/';
const RECIFE = '/municipio/261160-recife/';
const WARNING = 'Muitos casos estão sem informação de tratamento; o resultado pode não representar toda a situação.';
const PHONE = { width: 390, height: 844 };

let browser;
before(async () => {
  browser = await chromium.launch({ executablePath: CHROMIUM, headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
});
after(async () => { await browser?.close(); });

const box = (page, selector) => page.locator(selector).first().evaluate(element => {
  const { left, top, right, bottom, width, height } = element.getBoundingClientRect();
  return { left, top, right, bottom, width, height };
});
const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
const noHorizontalScroll = page => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
const openPanel = async (path, viewport, options = {}) => {
  const context = await browser.newContext({ viewport, ...(viewport.width < 768 ? { hasTouch: true, isMobile: true } : {}), ...options });
  const page = await context.newPage();
  page.on('close', () => { void context.close(); });
  await page.goto(base + path);
  if (options.javaScriptEnabled !== false) await page.locator('.panel-result [class^="result-"]').first().waitFor();
  return page;
};
const toggle = page => page.locator('[data-toggle-profile]');
const result = page => page.locator('.panel-result');
/** The text of the block, read through the layout, as a person sees it. */
const blockText = page => result(page).innerText();

for (const colorScheme of ['light', 'dark']) {
  test(`Balsas, band C: the same block collapsed and open, with its number and the warning, in ${colorScheme}`, async () => {
    const page = await openPanel(BALSAS, PHONE, { colorScheme });
    try {
      const collapsed = await blockText(page);
      assert.match(collapsed, /Dos casos tratados, quantos começaram em até 60 dias\?/);
      assert.match(collapsed, /47% dos casos começaram o tratamento em até 60 dias\. A lei garante esse prazo a todos\./);
      assert.match(collapsed, /Situação:\s+25% a 50%\s+Tendência 2015–2024:\s+\S/);
      assert.match(collapsed, /Dado do próprio município\. Casos tratados com quimioterapia ou radioterapia em 2022–2024\./);
      assert.match(collapsed, /em 2022–2024\. 24,4% dos casos estão sem informação de tratamento\./);
      assert.doesNotMatch(collapsed, /valor provável|falta de tratamento/, 'both wait in "Entenda este número"');
      assert.ok(collapsed.includes(`Faixa C. ${WARNING}`));
      assert.equal(await page.locator('.result-value').evaluate(element => getComputedStyle(element).fontSize), '32px');
      await toggle(page).click();
      assert.equal(await blockText(page), collapsed, 'opening the details changes nothing in the block');
      assert.equal(await page.locator('[data-in-result] .row-phrase').first().isVisible(), false, 'the number appears once');
    } finally { await page.close(); }
  });
}

test('Alcântara: the longest block keeps origin and warning at 320 × 568, with the name clear of the buttons', async () => {
  const page = await openPanel(ALCANTARA, { width: 320, height: 568 });
  try {
    const text = await blockText(page);
    assert.match(text, /^Poucos casos no seu município\. Este dado é de toda a região de São Luís\./, 'the origin opens the panel');
    assert.ok(text.includes(WARNING));
    assert.equal(await page.locator('#municipality-preview').evaluate(element => getComputedStyle(element).position), 'fixed');
    assert.equal(await page.evaluate(() => scrollY), 0);
    assert.equal(await page.evaluate(() => document.documentElement.scrollHeight), 568);
    const panel = page.locator('#municipality-preview');
    await toggle(page).scrollIntoViewIfNeeded();
    assert.ok(await panel.evaluate(element => element.scrollTop) > 0, 'long summary scrolls internally');
    await panel.evaluate(element => { element.scrollTop = 0; });
    await result(page).tap();
    assert.equal(await toggle(page).getAttribute('aria-expanded'), 'false', 'summary text does not open details');
    assert.equal(await toggle(page).isVisible(), true, 'the summary keeps deliberate details');
    assert.equal(await page.locator('[data-preview-content]').isVisible(), false);
    await toggle(page).click();
    await page.locator('#preview-heading').scrollIntoViewIfNeeded();
    const name = await box(page, '#preview-heading');
    assert.ok(name.top >= (await box(page, '.construction-notice')).bottom, 'the name is clear of the notice');
    assert.equal(overlaps(await box(page, '.view-controls'), name), false);
    assert.equal(await noHorizontalScroll(page), true);
  } finally { await page.close(); }
});

test('Araioses: Dado insuficiente takes the place of the number, and the warning waits in the Eixo with the state and the Action', async () => {
  const page = await openPanel(ARAIOSES, PHONE);
  try {
    const text = await blockText(page);
    assert.match(text, /Dado insuficiente/);
    assert.match(text, /Poucos casos aqui para mostrar um resultado confiável/);
    assert.equal(await page.locator('.result-value').count(), 0);
    assert.ok(!text.includes(WARNING));
    assert.match(await page.locator('.result-swatch').first().evaluate(element => element.style.background), /radial-gradient/);
    await toggle(page).click();
    const card = page.locator('#acesso [data-cancer-type="all"] [data-profile-row="within_60_days"]');
    const open = await card.innerText();
    assert.ok(open.includes(WARNING));
    assert.match(open, /Tendência no seu estado/);
    assert.match(open, /Conheça seus direitos/);
  } finally { await page.close(); }
});

test('prostate: the whole caveat is visible collapsed and open', async () => {
  const page = await openPanel(`${RECIFE}?tipo=prostate`, PHONE);
  try {
    assert.match(await blockText(page), /Na próstata, acompanhar o câncer antes de tratar \(vigilância ativa\) pode ser a conduta correta/);
    assert.equal(await page.locator('#indicator-caveat').isVisible(), false);
    await toggle(page).click();
    assert.match(await blockText(page), /Na próstata, acompanhar o câncer antes de tratar \(vigilância ativa\) pode ser a conduta correta/);
    assert.doesNotMatch(await blockText(page), /Sem comparação com o prazo/);
    assert.doesNotMatch(await page.locator('#acesso [data-cancer-type="prostate"] [data-profile-row="within_60_days"]').innerText(), /Situação/);
    await page.setViewportSize({ width: 1280, height: 800 });
    assert.match(await blockText(page), /Na próstata/, 'the column has no short form');
    assert.equal(await page.locator('#indicator-caveat').isVisible(), true, 'on a desktop it hangs from the bar, clear of the map');
  } finally { await page.close(); }
});

test('on a phone only the caveat the panel carries leaves the map: mortality keeps its own', async () => {
  const page = await openPanel(`${RECIFE}?indicador=mortality`, PHONE);
  try {
    await page.locator('#indicator-caveat').waitFor();
    assert.match(await page.locator('#indicator-caveat').innerText(), /só Tendência/);
  } finally { await page.close(); }
});

test('a C55 adjustment keeps its number and origin in the block, without the dots', async () => {
  const page = await openPanel('/municipio/160040-mazagao/?tipo=cervix&indicador=mortality', PHONE);
  try {
    const text = await blockText(page);
    assert.match(text, /11,09 por 100 mil/);
    assert.match(text, /Ajuste não calculável/);
    assert.match(text, /^Poucos óbitos no seu município\. Este dado é de toda a região de/);
    assert.doesNotMatch(text, /Dado insuficiente/);
    assert.doesNotMatch(await page.locator('.panel-result .result-swatch').first().evaluate(element => element.style.background), /radial-gradient/);
  } finally { await page.close(); }
  const empty = await openPanel('/municipio/412800-ubirata/?tipo=cervix&indicador=mortality', PHONE);
  try {
    assert.match(await blockText(empty), /Ajuste não calculável/);
    assert.doesNotMatch(await blockText(empty), /Dado insuficiente/);
    assert.equal(await empty.locator('.result-value').count(), 0);
  } finally { await empty.close(); }
});

/** The rows an Eixo shows, by subject. */
const rows = (page, axis) => page.locator(`#${axis} [data-profile-row]:visible`);
const row = (page, subject) => page.locator(`[data-profile-row="${subject}"]:visible`);
const openSubjects = (page, axis) => rows(page, axis).evaluateAll(all => all.filter(({ open }) => open).map(({ dataset }) => dataset.profileRow));
const NOTICE = 'Informação geral. A equipe de saúde orienta o cuidado indicado para você.';

test('Garanhuns: the Acesso shows three rows with the first open, one at a time, within half its former height', async () => {
  const page = await openPanel('/municipio/260600-garanhuns/', PHONE);
  try {
    await toggle(page).click();
    assert.deepEqual(await rows(page, 'acesso').evaluateAll(all => all.map(({ dataset }) => dataset.profileRow)), ['within_60_days', 'treatment_flow', 'where_to_treat']);
    assert.deepEqual(await openSubjects(page, 'acesso'), ['within_60_days']);
    const line = subject => row(page, subject).locator('summary').first().innerText();
    assert.match(await line('treatment_flow'), /^Onde os moradores daqui começam o tratamento\?\s+No próprio município\s+pelo menos metade dos casos · Garanhuns \(PE\), seu município: 57%$/);
    assert.match(await line('where_to_treat'), /^Onde se tratar\s+No seu município\s+CASA DE SAUDE PERPETUO SOCORRO$/);
    const actions = { within_60_days: 'Conheça seus direitos', treatment_flow: 'Pergunte sobre o Tratamento Fora de Domicílio', where_to_treat: 'Saiba como chegar' };
    for (const [subject, action] of Object.entries(actions)) {
      if (subject !== 'within_60_days') await row(page, subject).locator('summary').first().click();
      assert.deepEqual(await openSubjects(page, 'acesso'), [subject]);
      const text = await page.locator('#acesso').innerText();
      assert.ok(text.includes(action), subject);
      assert.equal(text.split(NOTICE).length, 2, 'the notice appears once');
      const { height } = await box(page, '#acesso');
      assert.ok(height <= 1575, `${subject}: ${height}px`);
    }
    assert.match(await line('within_60_days'), /^Tratamento em até 60 dias\s+41%\s+em 2022–2024 ·\s+25% a 50% ·\s+Sem direção clara$/);
    await row(page, 'where_to_treat').locator('summary').first().click();
    assert.deepEqual(await openSubjects(page, 'acesso'), [], 'the open row also closes');
  } finally { await page.close(); }
});

test('Garanhuns: the Detecção shows a row per exam and per type without an Indicador, within half its former height', async () => {
  const page = await openPanel('/municipio/260600-garanhuns/', PHONE);
  try {
    await toggle(page).click();
    await page.locator('#deteccao > summary').click();
    const subjects = ['mammography', 'cytopathology', 'guidance-prostate', 'guidance-lung', 'guidance-colorectal'];
    assert.deepEqual(await rows(page, 'deteccao').evaluateAll(all => all.map(({ dataset }) => dataset.profileRow)), subjects);
    assert.deepEqual(await openSubjects(page, 'deteccao'), ['mammography'], 'the first opens when the map shows another Eixo');
    assert.match(await row(page, 'cytopathology').locator('summary').first().innerText(), /^Papanicolau, 25 a 64 anos\s+54%\s+50% até a meta ·\s+Sem direção clara$/);
    for (const subject of subjects) {
      if (subject !== 'mammography') await row(page, subject).locator('summary').first().click();
      assert.deepEqual(await openSubjects(page, 'deteccao'), [subject]);
      const text = await page.locator('#deteccao').innerText();
      assert.equal(text.split(NOTICE).length, 2, 'the notice appears once');
      assert.equal(text.split('não há rastreamento organizado').length, 2, 'the reason appears once');
      const { height } = await box(page, '#deteccao');
      assert.ok(height <= 1990, `${subject}: ${height}px`);
    }
  } finally { await page.close(); }
});

test('the Papanicolau opens when it is on the map, and a type without an Indicador opens its orientation', async () => {
  const page = await openPanel(`${RECIFE}?indicador=cytopathology`, PHONE);
  try {
    await toggle(page).click();
    assert.deepEqual(await openSubjects(page, 'deteccao'), ['cytopathology']);
    const exam = await row(page, 'cytopathology').innerText();
    assert.match(exam, /Série encerrada em 2025 pela mudança no rastreamento/);
    assert.doesNotMatch(exam, /Foram feitos|Situação:/, 'the block above says it');
    await row(page, 'mammography').locator('summary').first().click();
    const mammography = row(page, 'mammography');
    assert.doesNotMatch(await mammography.innerText(), /50 a 74 anos/);
    await mammography.getByText('Entenda este número', { exact: true }).click();
    assert.match(await mammography.innerText(), /entre 50 e 69 anos .* 50 a 74 anos/);
    for (const type of ['prostate', 'lung', 'colorectal']) {
      await page.locator('[data-panel-cancer-type]').selectOption(type);
      await page.waitForFunction(value => new URL(location.href).searchParams.get('tipo') === value, type);
      if (await page.locator('#deteccao').getAttribute('open') === null) await page.locator('#deteccao > summary').click();
      assert.deepEqual(await openSubjects(page, 'deteccao'), [`guidance-${type}`]);
      assert.match(await row(page, `guidance-${type}`).innerText(), /Este Eixo não tem indicador para este tipo[\s\S]*Conheça os sinais/);
    }
  } finally { await page.close(); }
});

test('the open row of the Indicador on the map leaves the phrase and the classes to the block above', async () => {
  const page = await openPanel(BALSAS, PHONE);
  try {
    await toggle(page).click();
    const treatment = await row(page, 'within_60_days').innerText();
    assert.doesNotMatch(treatment, /dos casos começaram|Situação|Tendência|estão sem informação/);
    assert.match(treatment, /Referência: 100%/);
    await page.goto(`${base}${BALSAS}?modo=fluxo`);
    await page.locator('.panel-result .flow-destinations').waitFor();
    await toggle(page).click();
    assert.deepEqual(await openSubjects(page, 'acesso'), ['treatment_flow'], 'the Deslocamento opens its row');
    assert.equal(await page.locator('[data-profile-row="treatment_flow"] .flow-destinations:visible').count(), 0);
    await row(page, 'within_60_days').locator('summary').first().click();
    assertOrder(await row(page, 'within_60_days').innerText(), [/47% dos casos começaram/, /Dado do próprio município\. .* em 2022–2024\. 24,4% dos casos estão sem informação de tratamento\./, /Situação:\s+25% a 50%/, /Referência: 100%/, /Tendência 2015–2024:\s/, /Muitos casos estão sem informação/, /Conheça seus direitos/, /Ver a evolução/, /Entenda este número/], '60 dias');
  } finally { await page.close(); }
});

test('both controls of a row open its evidence, with the chart and the table together', async () => {
  const page = await openPanel(BALSAS, { width: 1280, height: 800 });
  try {
    const treatment = row(page, 'within_60_days');
    await treatment.getByText('Ver a evolução', { exact: true }).click();
    assert.equal(await treatment.locator('svg[role="img"]').isVisible(), true);
    assert.equal(await treatment.locator('table').isVisible(), true);
    assert.match(await treatment.innerText(), /Anos provisórios: \d{4}/);
    await treatment.getByText('Entenda este número', { exact: true }).click();
    assertOrder(await treatment.innerText(), [/% que começou em até 60 dias/, /O valor provável está entre 39,5% e 55,3%/, /Falta de registro não significa falta de tratamento/, /Qualidade do registro no estado/, /Período dos dados: \d{4}–\d{4}\. Último ano consolidado: 2024\./, /Fonte:/, /extração/, /Como calculamos/], 'explanation');
  } finally { await page.close(); }
});

test('away from the Indicador on the map, the rows of Acesso keep every caveat in sight', async () => {
  const cases = [
    [`${ALCANTARA}?indicador=mammography`, 'within_60_days', /Dado da região ·/, [/toda a região de São Luís/, /Muitos casos estão sem informação/]],
    [`${ARAIOSES}?indicador=mammography`, 'within_60_days', /Dado insuficiente$/, [/Dado insuficiente\. Poucos casos aqui/, /Tendência no seu estado/, /Muitos casos estão sem informação/, /Conheça seus direitos/]],
    [`${RECIFE}?indicador=mortality&tipo=prostate`, 'within_60_days', /Sem direção clara|Melhorando|Piorando|Estável/, [/vigilância ativa/]],
    ['/municipio/520540-ceres/?indicador=mortality&tipo=lung', 'treatment_flow', /Todos os cânceres · Dado da região ·/, [/Estes dados são de “Todos os cânceres”/, /toda a região de/, /medidas do centro da região/, /Não é indicação de onde se tratar/]],
  ];
  for (const [path, subject, closed, open] of cases) {
    const page = await openPanel(path, { width: 1280, height: 800 });
    try {
      await page.locator('#acesso > summary').click();
      const title = row(page, subject).locator('summary').first();
      if (await row(page, subject).getAttribute('open') !== null) await title.click();
      assert.match((await title.innerText()).replace(/\s+/g, ' ').trim(), closed, path);
      await title.click();
      const text = await row(page, subject).innerText();
      for (const caveat of open) assert.match(text, caveat, path);
    } finally { await page.close(); }
  }
});

test('Garanhuns: the Panorama shows two rows, one at a time, within half its former height', async () => {
  const page = await openPanel('/municipio/260600-garanhuns/', PHONE);
  try {
    await toggle(page).click();
    await page.locator('#panorama > summary').click();
    assert.deepEqual(await rows(page, 'panorama').evaluateAll(all => all.map(({ dataset }) => dataset.profileRow)), ['mortality', 'estimated_cases']);
    const line = subject => row(page, subject).locator('summary').first().innerText();
    assert.match(await line('estimated_cases'), /^Casos novos estimados\s+19\.790 por ano\s+Na sua UF \(PE\)$/);
    for (const [subject, action] of Object.entries({ mortality: 'Veja os caminhos de prevenção', estimated_cases: 'Explore as orientações' })) {
      if (subject !== 'mortality') await row(page, subject).locator('summary').first().click();
      assert.deepEqual(await openSubjects(page, 'panorama'), [subject]);
      const text = await page.locator('#panorama').innerText();
      assert.ok(text.includes(action), subject);
      assert.equal(text.split(NOTICE).length, 2, 'the notice appears once');
      const { height } = await box(page, '#panorama');
      assert.ok(height <= 747, `${subject}: ${height}px`);
    }
    assert.match(await line('mortality'), /^Mortalidade\s+[\d,]+ por 100 mil\s+\S/);
  } finally { await page.close(); }
});

test('the open mortality row leaves the rate and the Tendência to the block, and keeps the C55 in sight', async () => {
  const cases = [
    ['/municipio/160040-mazagao/', /11,09 por 100 mil\s+Dado da região ·\s+Ajuste não calculável$/],
    ['/municipio/412800-ubirata/', /^Mortalidade\s+Ajuste não calculável$/],
  ];
  for (const [path, closed] of cases) {
    const page = await openPanel(`${path}?tipo=cervix&indicador=mortality`, PHONE);
    try {
      await toggle(page).click();
      assert.deepEqual(await openSubjects(page, 'panorama'), ['mortality']);
      const onMap = await row(page, 'mortality').innerText();
      assert.doesNotMatch(onMap, /por 100 mil|Dado insuficiente|Tendência \d{4}/);
      assert.match(onMap, /A Tendência não foi calculada/);
      assert.match(onMap, /Estimativa ajustada para registros sem localização definida/);
      await page.goto(`${base}${path}?tipo=cervix`);
      await page.locator('.panel-result [class^="result-"]').first().waitFor();
      await toggle(page).click();
      await page.locator('#panorama > summary').click();
      const title = row(page, 'mortality').locator('summary').first();
      assert.match(await row(page, 'mortality').innerText(), /Ajuste não calculável: faltam registros/);
      await title.click();
      assert.match((await title.innerText()).trim(), closed);
    } finally { await page.close(); }
  }
});

test('Back from an Eixo reached by an Ação of the Panorama restores the row that was open', async () => {
  const page = await openPanel(RECIFE, { width: 1280, height: 800 });
  try {
    await page.locator('#panorama > summary').click();
    await row(page, 'estimated_cases').locator('summary').first().click();
    await row(page, 'estimated_cases').getByText('Saiba mais', { exact: true }).click();
    await row(page, 'estimated_cases').getByRole('link', { name: 'Detecção precoce', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('#deteccao').open);
    await page.goBack();
    await page.waitForFunction(() => document.querySelector('#panorama').open);
    assert.deepEqual(await openSubjects(page, 'panorama'), ['estimated_cases']);
  } finally { await page.close(); }
});

test('Garanhuns: Prevenção shows a row per subject, one open at a time, within half its former height', async () => {
  const page = await openPanel('/municipio/260600-garanhuns/', PHONE);
  try {
    await toggle(page).click();
    await page.locator('#prevencao > summary').click();
    const guidance = ['guidance-breast', 'guidance-prostate', 'guidance-colorectal'];
    const subjects = ['hpv', 'smoking', ...guidance];
    assert.deepEqual(await rows(page, 'prevencao').evaluateAll(all => all.map(({ dataset }) => dataset.profileRow)), subjects);
    assert.deepEqual(await openSubjects(page, 'prevencao'), ['hpv']);
    assert.match(await row(page, 'smoking').locator('summary').first().innerText(), /^Fumantes na capital do estado\s+10,4%\s+Recife ·\s+Acima da meta ·\s+Sem direção clara$/);
    for (const subject of subjects) {
      if (subject !== 'hpv') await row(page, subject).locator('summary').first().click();
      assert.deepEqual(await openSubjects(page, 'prevencao'), [subject]);
      assert.equal((await page.locator('#prevencao').innerText()).split(NOTICE).length, 2, 'the notice appears once');
      const { height } = await box(page, '#prevencao');
      assert.ok(height <= 1766, `${subject}: ${height}px`);
    }
    await page.locator('[data-panel-cancer-type]').selectOption('prostate');
    await row(page, 'guidance-breast').waitFor({ state: 'hidden' });
    assert.deepEqual(await openSubjects(page, 'prevencao'), ['guidance-prostate'], 'a type without an Indicador opens its guidance');
    assert.match(await page.locator('#prevencao').innerText(), /não tem indicador com dado aberto[\s\S]*fatores de risco do câncer de próstata/);
  } finally { await page.close(); }
});

test('the number keeps its 32 px on an ordinary phone and on the low screen of the compact form', async () => {
  for (const viewport of [{ width: 390, height: 664 }, { width: 320, height: 568 }]) {
    const page = await openPanel(ALCANTARA, viewport);
    try {
      assert.equal(await page.locator('.result-value').evaluate(element => getComputedStyle(element).fontSize), '32px');
    } finally { await page.close(); }
  }
});

test('the sheet runs edge to edge, opens up to the notice and takes the floating controls off the scene', async () => {
  const page = await openPanel(BALSAS, PHONE);
  try {
    const collapsed = await box(page, '#municipality-preview');
    assert.deepEqual([collapsed.left, collapsed.right, collapsed.bottom], [0, 390, 844]);
    assert.equal(await page.locator('[data-preview-content]').isVisible(), false);
    assert.equal(await page.locator('.site-header').isVisible(), true);
    await page.getByRole('button', { name: 'Ver detalhes', exact: true }).click();
    const close = page.getByRole('button', { name: 'Fechar detalhes', exact: true });
    await close.waitFor();
    const open = await box(page, '#municipality-preview');
    const notice = await box(page, '.construction-notice');
    assert.ok(open.top >= notice.bottom, 'the notice is never covered');
    assert.equal(notice.top, 0);
    assert.equal(open.bottom, 844);
    for (const selector of ['.site-header', '.filters-toggle', '.view-controls']) assert.equal(await page.locator(selector).isVisible(), false, selector);
    await close.click();
    await toggle(page).waitFor();
    assert.equal(await page.locator('[data-preview-content]').isVisible(), false);
    assert.equal(await page.locator('.view-controls').isVisible(), true);
    assert.equal(new URL(page.url()).pathname, BALSAS, 'collapsing keeps the selection');
    await page.locator('[data-clear-profile]').click();
    assert.equal(new URL(page.url()).pathname, '/');
    assert.equal(await page.locator('#municipality-preview').isVisible(), false);
    assert.equal(await page.locator('.legend-corner').isVisible(), true, 'the corner legend is back');
    assert.equal(await page.locator('[data-panel-legend]').isVisible(), false);
    const controls = await box(page, '.view-controls');
    assert.ok(controls.bottom > 800, 'the controls return to the bottom corner');
  } finally { await page.close(); }
});

test('Filtros, menu and search take the place of the sheet while open', async () => {
  const page = await openPanel(BALSAS, PHONE);
  try {
    const sheet = page.locator('#municipality-preview');
    await page.locator('.filters-toggle').click();
    assert.equal(await sheet.isVisible(), false, 'Filtros');
    await page.getByRole('button', { name: 'Ver mapa' }).click();
    assert.equal(await sheet.isVisible(), true);
    await page.locator('.site-menu summary').click();
    assert.equal(await sheet.isVisible(), false, 'menu');
    await page.locator('.site-menu summary').click();
    await page.locator('.search-toggle').click();
    assert.equal(await sheet.isVisible(), false, 'search');
    await page.keyboard.press('Escape');
    assert.equal(await sheet.isVisible(), true);
  } finally { await page.close(); }
});

test('in the list the sheet stays, Mapa/Lista rest on it and the last rows end above it', async () => {
  const page = await openPanel(BALSAS, PHONE);
  try {
    await page.locator('[data-view="lista"]').click();
    await page.waitForFunction(() => document.querySelector('.indicator-table tbody')?.children.length > 0);
    assert.equal(await page.getByRole('button', { name: 'Legenda', exact: true }).isVisible(), true);
    const sheet = await box(page, '#municipality-preview');
    assert.ok((await box(page, '.view-controls')).bottom <= sheet.top);
    await page.locator('.indicator-table tbody tr').last().scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollTo(0, document.querySelector('.indicator-table').getBoundingClientRect().bottom + scrollY - innerHeight));
    assert.ok((await box(page, '.indicator-table tbody tr:last-child')).bottom <= sheet.top + 1, 'the last row is reachable');
  } finally { await page.close(); }
});

test('on a desktop the column has the name fixed on top, scrolls inside and has no control to collapse', async () => {
  const page = await openPanel(BALSAS, { width: 1280, height: 800 });
  try {
    const panel = page.locator('#municipality-preview');
    assert.equal((await box(page, '#municipality-preview')).width, 400);
    assert.equal(await toggle(page).isVisible(), false);
    assert.equal(await page.locator('[data-clear-profile]').isVisible(), true);
    assert.equal(await page.locator('[data-panel-legend]').isVisible(), false);
    assert.equal(await page.locator('[data-preview-content]').isVisible(), true);
    assert.equal(await page.locator('.result-value').evaluate(element => getComputedStyle(element).fontSize), '32px');
    const before = await box(page, '#preview-heading');
    await panel.evaluate(element => { element.scrollTop = 400; });
    assert.equal(await panel.evaluate(element => element.scrollTop), 400);
    assert.equal((await box(page, '#preview-heading')).top, before.top, 'the name stays');
    assert.equal(await page.evaluate(() => scrollY), 0);
    await page.setViewportSize({ width: 1921, height: 900 });
    assert.equal((await box(page, '#municipality-preview')).width, 480);
  } finally { await page.close(); }
});

test('closed Eixos carry their results, one opens at a time, and the Eixo of the indicator opens first', async () => {
  const page = await openPanel(BALSAS, { width: 1280, height: 800 });
  try {
    const opened = () => page.locator('[data-profile-axis][open]').evaluateAll(axes => axes.map(axis => axis.id));
    const results = id => page.locator(`#${id} .axis-results`);
    assert.deepEqual(await opened(), ['acesso']);
    assert.equal(await results('acesso').isVisible(), false, 'open, the block and the card already say it');
    assert.match(await results('deteccao').innerText(), /Mamografias[\s\S]*22% · Menos de 25%[\s\S]*Papanicolau/);
    assert.match(await results('prevencao').innerText(), /Vacina HPV[\s\S]*69% · 50% até a meta[\s\S]*Fumantes na capital/);
    assert.match(await results('panorama').innerText(), /Mortalidade[\s\S]*por 100 mil · Sem direção clara[\s\S]*Casos estimados na UF[\s\S]*9\.630 por ano/);
    assert.equal(await page.locator('#deteccao .result-swatch').first().evaluate(element => element.style.background.includes('repeating-linear-gradient')), false);
    await page.locator('#deteccao > summary').click();
    assert.deepEqual(await opened(), ['deteccao']);
    assert.equal(await results('acesso').isVisible(), true);
    assert.equal(await page.locator('#acesso .result-swatch').first().evaluate(element => element.style.background.includes('repeating-linear-gradient')), true, 'band C only on the 60 dias');
    await page.locator('#panorama > summary').click();
    await page.locator('#panorama [data-cancer-type="all"] [data-indicator="mortality"] a[href$="#prevencao"]').click();
    assert.deepEqual(await opened(), ['prevencao'], 'a link to an Eixo opens it');
    await page.goto(`${base}${BALSAS}?indicador=mortality`);
    await page.locator('.panel-result [class^="result-"]').first().waitFor();
    assert.deepEqual(await opened(), ['panorama']);
    assert.match(await blockText(page), /por 100 mil/);
  } finally { await page.close(); }
});

/** Each pattern appears in the order given, in what a person reads in the card. */
function assertOrder(text, patterns, where) {
  let position = -1;
  for (const pattern of patterns) {
    const found = text.slice(position + 1).search(pattern);
    assert.notEqual(found, -1, `${where}: ${pattern} after position ${position}`);
    position += 1 + found;
  }
}

test('every card follows the order of the decision: result, Action, series, then source and method', async () => {
  const page = await openPanel(BALSAS, { width: 1280, height: 800 }, { javaScriptEnabled: false });
  try {
    const card = selector => page.locator(selector).first().innerText();
    assertOrder(await card('[data-indicator="within_60_days"]'), [/Tratamento em até 60 dias/, /dos casos começaram/, /Situação:/, /Referência/, /Tendência \d{4}/, /Conheça seus direitos/, /Ver a evolução/, /Entenda este número/], '60 dias');
    await page.locator('[data-profile-row="treatment_flow"] > summary').first().click();
    assertOrder(await card('[data-profile-row="treatment_flow"]'), [/Onde os moradores daqui começam o tratamento\?/, /Distância típica: [\d,.]+ km\. Metade dos casos/, /[Hh]á serviço habilitado/, /Na região, .* casos por ano começaram o tratamento a mais de 50 km\./, /\([A-Z]{2}\), a \d+ km/, /Outros municípios/, /2022–2024/, /radioterapia/, /sem contar cirurgias\. Não é indicação de onde se tratar/, /Vai se tratar em outra cidade\?/, /Entenda este número/], 'treatment flow');
    await page.locator('[data-profile-row="cytopathology"] > summary').first().click();
    assertOrder(await card('[data-indicator="mammography"]'), [/Mamografia, 50 a 69 anos/, /Foram feitas/, /Situação:/, /Referência/, /Tendência \d{4}/, /Converse na UBS/, /Saiba mais/, /Ver a evolução/, /Entenda este número/], 'mammography');
    assertOrder(await card('[data-indicator="cytopathology"]'), [/Papanicolau, 25 a 64 anos/, /Foram feitos/, /Situação:/, /Referência/, /Tendência \d{4}/, /Série encerrada em 2025/, /Confira na UBS/, /Saiba mais/, /Ver a evolução/, /Entenda este número/], 'Papanicolau');
    await page.locator('[data-profile-row="guidance-prostate"] > summary').first().click();
    assertOrder(await card('[data-profile-row="guidance-prostate"]'), [/Próstata/, /Conheça os sinais/, /Saiba mais/], 'guidance');
    assertOrder(await card('[data-indicator="hpv"]'), [/Vacina HPV, 9 a 14 anos/, /receberam a vacina/, /Situação:/, /Referência/, /Tendência:\s+Série curta/, /Confira sua vacinação/, /Ver a evolução/, /Entenda este número/], 'HPV');
    assertOrder(await card('[data-indicator="mortality"]'), [/Mortalidade/, /por 100 mil/, /Tendência \d{4}/, /Tendência do Brasil/, /Veja os caminhos/, /Ver a evolução/, /Entenda este número/], 'mortality');
    await page.locator('[data-profile-row="smoking"] > summary').first().click();
    assertOrder(await card('[data-profile-row="smoking"]'), [/Fumantes na capital do estado/, /dos adultos fumavam em/, /Na capital do seu estado/, /Situação:/, /Referência/, /Tendência/, /não estima o percentual de fumantes do seu município/, /Quer parar de fumar/, /Ver a evolução/, /Entenda este número/], 'smoking');
    await page.locator('[data-profile-row="estimated_cases"] > summary').first().click();
    assertOrder(await card('[data-profile-row="estimated_cases"]'), [/Casos novos estimados/, /Na sua UF/, /Na capital do seu estado/, /Explore as orientações/, /Entenda este número/], 'estimated cases');
  } finally { await page.close(); }
});

test('the notes about the interface and the panel actions that left stay out', async () => {
  const page = await openPanel(BALSAS, { width: 1280, height: 800 });
  try {
    const text = await page.locator('#municipality-preview').innerText();
    for (const gone of ['Consulta pronta', 'Meu município — dados sobre', 'Voltar ao mapa', 'Reabrir', 'Expandir consulta', 'Limpar seleção']) assert.ok(!text.includes(gone), gone);
    assert.equal(await page.getByText('Ir para Meu município').count(), 0);
    assert.equal((await page.locator('#preview-heading').innerText()), 'Balsas (MA)');
    assert.ok(!text.includes('muda entre os Eixos'));
    const explanation = async () => {
      await row(page, 'within_60_days').getByText('Entenda este número', { exact: true }).click();
      return row(page, 'within_60_days').innerText();
    };
    assert.match(await explanation(), /Cada eixo usa os registros adequados/);
    await page.locator('[data-panel-cancer-type]').selectOption('breast');
    await page.waitForFunction(() => new URL(location.href).searchParams.get('tipo') === 'breast');
    assert.equal(await page.locator('#cancer-type').inputValue(), 'breast');
    assert.doesNotMatch(await explanation(), /Cada eixo usa os registros adequados/);
  } finally { await page.close(); }
});

test('selecting keeps the bars still, speaks only to screen readers and takes focus to the name', async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const search = await context.newPage();
  try {
    await search.goto(base + '/');
    await search.locator('#municipality-search:enabled').waitFor();
    const before = [await box(search, '.site-header'), await box(search, '.map-controls')];
    await search.locator('#municipality-search').fill('balsas ma');
    await search.getByRole('button', { name: 'Balsas (MA)', exact: true }).focus();
    await search.keyboard.press('Enter');
    await search.locator('.panel-result [class^="result-"]').first().waitFor();
    assert.deepEqual([await box(search, '.site-header'), await box(search, '.map-controls')], before);
    assert.equal(await search.locator('#preview-heading').evaluate(element => element === document.activeElement), true);
    const status = await box(search, '#search-status');
    assert.ok(status.width <= 1 && status.height <= 1, 'status is for screen readers only');
    assert.match(await search.locator('#search-status').textContent(), /Balsas \(MA\): 47% dos casos.*25% a 50%.*2022–2024.*Faixa C/);
    await search.keyboard.press('Tab');
    assert.equal(await search.getByRole('button', { name: 'Compartilhar', exact: true }).evaluate(element => element === document.activeElement), true);
    await search.keyboard.press('Tab');
    assert.equal(await search.locator('[data-clear-profile]').evaluate(element => element === document.activeElement), true);
    assert.notEqual(await search.locator('[data-clear-profile]').evaluate(element => getComputedStyle(element).outlineStyle), 'none');
    await search.keyboard.press('Enter');
    assert.equal(await search.locator('#municipality-preview').isVisible(), false);
    assert.equal(await search.locator('#municipality-search').evaluate(element => element === document.activeElement), true, 'clearing gives focus back');
  } finally { await context.close(); }
});

test('the sheet works by keyboard, with visible focus', async () => {
  const page = await openPanel(BALSAS, PHONE);
  try {
    await toggle(page).focus();
    assert.equal(await toggle(page).innerText(), 'Ver detalhes');
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('[data-preview-content]').isVisible(), true);
    assert.equal(await page.locator('#preview-heading').evaluate(element => element === document.activeElement), true, 'focus enters the details heading');
    for (const selector of ['[data-close-details]', '[data-municipality-share] button', '[data-panel-legend]', '[data-panel-cancer-type]']) {
      await page.keyboard.press('Tab');
      assert.equal(await page.locator(selector).evaluate(element => element === document.activeElement), true, selector);
    }
    assert.notEqual(await page.locator('[data-panel-cancer-type]').evaluate(element => getComputedStyle(element).outlineStyle), 'none');
  } finally { await page.close(); }
});

for (const [width, height] of [[195, 422], [320, 450], [640, 400]]) {
  test(`at ${width} × ${height}, as under 200% zoom, the panel keeps internal reading`, async () => {
    const page = await openPanel(ALCANTARA, { width, height });
    try {
      assert.equal(await page.locator('#municipality-preview').evaluate(element => getComputedStyle(element).position), 'fixed');
      assert.equal(await toggle(page).isVisible(), true);
      assert.equal(await page.locator('[data-preview-content]').isVisible(), false);
      await toggle(page).click();
      assert.equal(await page.locator('[data-preview-content]').isVisible(), true);
      assert.ok((await blockText(page)).includes(WARNING));
      assert.equal(await noHorizontalScroll(page), true);
      assert.equal(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1), true);
      await page.getByRole('button', { name: 'Legenda', exact: true }).click();
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: 'Fechar detalhes', exact: true }).click();
      await toggle(page).waitFor();
    } finally { await page.close(); }
  });
}

test('native 200% zoom on a phone keeps internal reading and the warning in both themes', async () => {
  const extension = fileURLToPath(new URL('../shared/zoom-extension', import.meta.url));
  for (const colorScheme of ['light', 'dark']) {
    const context = await chromium.launchPersistentContext('', {
      executablePath: CHROMIUM, headless: true, colorScheme,
      ignoreDefaultArgs: ['--disable-extensions'],
      args: ['--no-sandbox', `--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
    });
    try {
      const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
      const page = await context.newPage();
      await page.goto(base + ALCANTARA);
      await page.locator('.panel-result [class^="result-"]').first().waitFor();
      await worker.evaluate(async base => {
        const tabs = await chrome.tabs.query({});
        await chrome.tabs.setZoom(tabs.find(tab => tab.url.startsWith(base)).id, 2);
      }, base);
      await page.setViewportSize({ width: 390, height: 844 });
      assert.equal(await page.evaluate(() => innerWidth), 195);
      assert.equal(await page.locator('#municipality-preview').evaluate(element => getComputedStyle(element).position), 'fixed', colorScheme);
      assert.ok((await blockText(page)).includes(WARNING), colorScheme);
      assert.equal(await noHorizontalScroll(page), true, colorScheme);
      assert.equal(await page.locator('[data-preview-content]').isVisible(), false);
      await toggle(page).click();
      assert.equal(await page.locator('[data-preview-content]').isVisible(), true);
      await page.locator('#acesso [data-cancer-type="all"] [data-profile-row="within_60_days"] .row-action').scrollIntoViewIfNeeded();
      await page.getByRole('button', { name: 'Fechar detalhes', exact: true }).click();
      await page.getByRole('button', { name: 'Ver detalhes', exact: true }).waitFor();
    } finally { await context.close(); }
  }
});

for (const colorScheme of ['light', 'dark']) {
  test(`without JavaScript a phone reads the municipality as a plain page, with the links of the types: ${colorScheme}`, async () => {
    for (const [width, height] of [[320, 568], [390, 844]]) {
      const page = await openPanel(ALCANTARA, { width, height }, { javaScriptEnabled: false, colorScheme });
      try {
        assert.equal(await page.locator('.map-frame').isVisible(), false);
        assert.equal(await page.locator('.filters-toggle').isVisible(), false);
        assert.equal(await page.locator('#preview-heading').innerText(), 'Alcântara (MA)');
        const heading = await box(page, '#preview-heading');
        assert.equal(overlaps(await box(page, '.site-header'), heading), false, 'nothing floats over the name');
        assert.equal(await page.getByRole('navigation', { name: 'Tipo de câncer', exact: true }).getByRole('link').count(), 6);
        assert.equal(await page.locator('[data-profile-axis][open]').count(), 4, 'all the Eixos, as anchors reach them');
        assert.equal(await page.locator('[data-toggle-profile]').isVisible(), false);
        assert.equal(await page.locator('[data-clear-profile]').isVisible(), false);
        assert.ok((await page.locator('#acesso [data-cancer-type="all"] [data-profile-row="within_60_days"]').innerText()).includes(WARNING));
        const card = await page.locator('#acesso [data-cancer-type="all"] [data-profile-row="within_60_days"]').innerText();
        assertOrder(card, [/Este dado é de toda a região de São Luís/, /57% dos casos começaram/, /em 2022–2024/, /estão sem informação de tratamento/, /Situação:/, /Tendência 2015–2024/], 'without JavaScript');
        assert.equal(await noHorizontalScroll(page), true);
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
        await page.waitForFunction(() => scrollY > 0);
        assert.equal(await page.locator('footer').isVisible(), true);
      } finally { await page.close(); }
    }
  });
}

for (const javaScriptEnabled of [true, false]) {
  for (const colorScheme of ['light', 'dark']) {
    test(`the hard cases have no horizontal scroll at 320, 768 and 1280 px: ${colorScheme}, JavaScript ${javaScriptEnabled}`, async () => {
      for (const path of [BALSAS, ALCANTARA, ARAIOSES, `${RECIFE}?tipo=prostate`]) {
        const page = await openPanel(path, { width: 1280, height: 800 }, { javaScriptEnabled, colorScheme });
        try {
          await page.locator('.profile details').evaluateAll(elements => elements.forEach(element => { element.removeAttribute('name'); element.open = true; }));
          for (const width of [320, 768, 1280]) {
            await page.setViewportSize({ width, height: 800 });
            assert.equal(await noHorizontalScroll(page), true, `${path}, ${width} px`);
            assert.equal(await page.locator('#municipality-preview').evaluate(element => element.scrollWidth <= element.clientWidth + 1), true, `${path}, inside the panel, ${width} px`);
          }
        } finally { await page.close(); }
      }
    });
  }
}

for (const [path, expected] of [
  [ALCANTARA, /Este dado é de toda a região de São Luís/],
  [BALSAS, /Faixa C/],
  [ARAIOSES, /Dado insuficiente/],
  [`${RECIFE}?tipo=prostate`, /vigilância ativa/],
  [`${RECIFE}?indicador=mortality`, /Tendência/],
]) test(`extreme summary preserves complete result and reachable exits: ${path}`, async () => {
  const page = await openPanel(path, { width: 568, height: 160 });
  page.setDefaultTimeout(5000);
  try {
    await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
    assert.match(await blockText(page), expected);
    if (path === ALCANTARA || path === BALSAS) assert.ok((await blockText(page)).includes(WARNING));
    await toggle(page).click();
    await page.locator('details[open] [data-cancer-type="' + (path.includes('prostate') ? 'prostate' : 'all') + '"] .row-action').last().scrollIntoViewIfNeeded();
    await page.getByRole('button', { name: 'Fechar detalhes', exact: true }).click();
    await page.getByRole('button', { name: 'Limpar seleção', exact: true }).click();
    await page.locator('.filters-toggle').click();
    await page.locator('#cancer-type').selectOption('breast');
    await page.keyboard.press('Escape');
    await page.locator('.search-toggle').click();
    await page.locator('#municipality-search').fill('Recife PE');
    await page.locator('#municipality-search').press('Enter');
    await toggle(page).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1), true);
    assert.equal(await noHorizontalScroll(page), true);
  } finally { await page.close(); }
});
