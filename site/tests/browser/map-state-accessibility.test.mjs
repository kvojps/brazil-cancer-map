import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright-core';

const base = process.env.SITE_URL ?? 'http://127.0.0.1:4321';
const trendLabels = { improving: 'Melhorando', worsening: 'Piorando', stable: 'Estável', no_clear_direction: 'Sem direção clara' };
const statusLabels = { below_25: 'Menos de 25%', from_25_to_50: '25% a 50%', from_50_to_reference: '50% até a meta' };
const reachedLabels = { within_60_days: '100% no prazo', mammography: '100% ou mais', cytopathology: '100% ou mais', hpv: 'Atingiu a meta (90%)' };
const PHRASES = {
  within_60_days: /\d% dos casos começaram o tratamento em até 60 dias\./, mammography: /Foram feitas .*% das mamografias esperadas\./,
  cytopathology: /Foram feitos .*% dos exames esperados\./, hpv: /% das crianças e adolescentes de 9 a 14 anos receberam a vacina\. A meta é 90%\./,
  mortality: /Taxa de mortalidade padronizada por idade: [\d,]+ por 100 mil\./,
};
let browser;
before(async () => { browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? '/snap/bin/chromium', args: ['--no-sandbox'] }); });
after(async () => { await browser?.close(); });

for (const colorScheme of ['light', 'dark']) {
  test(`every published map selection has text classes and origin without WebGL: ${colorScheme}`, async t => {
    const page = await browser.newPage({ colorScheme });
    try {
      await page.addInitScript(() => {
        const original = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, ...args) {
          return type.includes('webgl') ? null : original.call(this, type, ...args);
        };
      });
      const manifest = await (await page.request.get(`${base}/dados/manifest.json`)).json();
      for (const indicator of ['within_60_days', 'mammography', 'cytopathology', 'hpv', 'mortality']) {
        for (const cancerType of Object.keys(manifest.indicators[indicator])) {
          const layer = await (await page.request.get(`${base}/dados/map/${indicator}/${cancerType}.json`)).json();
          const modes = indicator === 'hpv' ? ['status'] : layer.has_status ? ['trend', 'status'] : ['trend'];
          for (const mode of modes) {
            await t.test(`${indicator}/${cancerType}/${mode}`, async () => {
              await page.goto(`${base}/?indicador=${indicator}&tipo=${cancerType}&modo=${{ trend: "tendencia", status: "hoje" }[mode]}&visualizacao=lista`);
              await page.locator('.indicator-table tbody tr').first().waitFor({ state: 'attached' });
              await page.locator('.indicator-table select').selectOption('PE');
              const row = page.locator('tr[data-code="261160"]');
              const entry = layer.municipalities['261160'];
              const expected = entry.adjustment_note && mode === 'trend' && !entry.trend ? 'Ajuste não calculável'
                : (mode === 'status' ? { ...statusLabels, reached: reachedLabels[indicator] }[entry.status] : trendLabels[entry.trend]) ?? 'Dado insuficiente';
              assert.ok((await row.locator('[data-reading]').textContent()).includes(expected));
              const origin = await row.locator('[data-column="origin"]').textContent();
              assert.match(origin, entry.adjustment_note ? /Ajuste não calculável/ : entry.origin === 'municipality' ? /próprio município/ : entry.origin === 'immediate_region' ? /Este dado é de toda a região de/ : /Poucos casos/);
              if (entry.value !== null) assert.match(await row.locator('[data-column="phrase"]').textContent(), PHRASES[indicator]);
              assert.equal(await page.locator('.value-period').textContent(), layer.period.value_years?.join('–') ?? String(layer.period.latest));
              if (indicator === 'mortality') assert.match(await page.locator('.status-note').textContent(), /sem Situação/);
              if (indicator === 'hpv') assert.equal(await row.locator('[data-reading]').getAttribute('data-column'), 'status');
              if (entry.status_note) assert.ok((await row.textContent()).includes(entry.status_note));
            });
          }
        }
      }
    } finally { await page.close(); }
  });
}

test('every cancer type has the distances and the destinations as text without WebGL', async t => {
  const page = await browser.newPage();
  try {
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        return type.includes('webgl') ? null : original.call(this, type, ...args);
      };
    });
    for (const cancerType of ['all', 'breast', 'cervix', 'prostate', 'colorectal', 'lung']) {
      await t.test(cancerType, async () => {
        const flow = await (await page.request.get(`${base}/dados/treatment_flow/${cancerType}.json`)).json();
        await page.goto(`${base}/?tipo=${cancerType}&modo=fluxo&visualizacao=lista`);
        const row = page.locator('tr[data-code="261160"]');
        await row.waitFor({ state: 'attached' });
        await page.locator('.map-status', { hasText: 'Não foi possível carregar o mapa' }).waitFor({ state: 'attached' });
        const { destinations, others } = flow.municipalities['261160'];
        assert.equal(await row.locator('[data-reading]').textContent(), 'Até 50 km');
        assert.equal(await row.locator('[data-column="value"]').textContent(), 'No próprio município');
        assert.match(await row.locator('[data-column="destinations"] li').first().textContent(), /^Recife \(PE\), seu município: /);
        assert.equal(await row.locator('[data-column="destinations"] li').count(), destinations.length + (others ? 1 : 0));
      });
    }
  } finally { await page.close(); }
});
