import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { figureText, mapQuestion, phraseText, present } from '../../../src/cancer/map/presentation.ts';

const PERIOD = { first_year: 2014, last_year: 2025, provisional: [2025], latest: 2024, trend: [2015, 2024] };
const POOLED = { ...PERIOD, value_years: [2022, 2024], value_cases: 'chemo_radio', trend_cases: 'chemo_radio' };
const REFERENCE = { within_60_days: 100, mammography: 1, cytopathology: 1, hpv: 90 };
const data = (indicator, overrides = {}) => ({
  period: indicator === 'within_60_days' ? POOLED : PERIOD, has_status: indicator in REFERENCE,
  reference: indicator in REFERENCE ? { value: REFERENCE[indicator], label: 'meta' } : null, ...overrides,
});
const entry = (value, status, overrides = {}) => ({
  origin: 'municipality', value, status, trend: 'improving', status_note: null, without_treatment_info: null, quality_band: null, ...overrides,
});
const phrase = (indicator, value, status, overrides) => phraseText(present(indicator, data(indicator, overrides), entry(value, status), 'Ceres', 'status').phrase);

test('each indicator answers its question with one phrase, in whole numbers', () => {
  const question = indicator => present(indicator, data(indicator), entry(1, 'below_25'), 'Ceres', 'status').question;
  assert.equal(question('within_60_days'), 'Dos casos tratados, quantos começaram em até 60 dias?');
  assert.equal(question('mammography'), 'Das mamografias esperadas, quantas foram feitas?');
  assert.equal(question('cytopathology'), 'Dos Papanicolaus esperados, quantos foram feitos?');
  assert.equal(question('hpv'), 'Quantas crianças e adolescentes tomaram a vacina contra o HPV?');
  assert.equal(phrase('within_60_days', 37.2, 'from_25_to_50'), '37% dos casos começaram o tratamento em até 60 dias. A lei garante esse prazo a todos.');
  assert.equal(phrase('mammography', .4212, 'from_25_to_50'), 'Foram feitas 42% das mamografias esperadas.');
  assert.equal(phrase('cytopathology', .3851, 'from_25_to_50'), 'Foram feitos 39% dos exames esperados.');
  assert.equal(phrase('hpv', 89.2, 'from_50_to_reference'), '89% das crianças e adolescentes de 9 a 14 anos receberam a vacina. A meta é 90%.');
});

test('one decimal appears only when the whole number would read as another class', () => {
  assert.equal(phrase('mammography', .247, 'below_25'), 'Foram feitas 24,7% das mamografias esperadas.');
  assert.equal(phrase('mammography', .253, 'from_25_to_50'), 'Foram feitas 25% das mamografias esperadas.');
  assert.match(phrase('within_60_days', 49.6, 'from_25_to_50'), /^49,6% dos casos/);
  assert.match(phrase('within_60_days', 99.7, 'from_50_to_reference'), /^99,7% dos casos/);
  assert.match(phrase('hpv', 89.6, 'from_50_to_reference'), /^89,6% das crianças/);
  assert.match(phrase('hpv', 90.4, 'reached'), /^90% das crianças/);
  assert.match(phrase('hpv', 742.44, 'reached'), /^742% das crianças/, 'an impossible value is not cut');
});

test('a value that still reaches the cut with one decimal is "quase", by the published class', () => {
  assert.equal(phrase('mammography', .2496, 'below_25'), 'Foram feitas quase 25% das mamografias esperadas.');
  assert.equal(phrase('cytopathology', .99975, 'from_50_to_reference'), 'Foram feitos quase 100% dos exames esperados.');
  assert.match(phrase('hpv', 89.98, 'from_50_to_reference'), /^Quase 90% das crianças/);
  // Published with one decimal: 24.96 arrives as 25.0, and only the class tells it apart.
  assert.match(phrase('within_60_days', 25, 'below_25'), /^Quase 25% dos casos/);
  assert.match(phrase('within_60_days', 25, 'from_25_to_50'), /^25% dos casos/);
  assert.equal(figureText('hpv', entry(89.98, 'from_50_to_reference'), { value: 90 }), 'quase 90%', 'the same figure out of the phrase');
});

test('a few exams never read as none', () => {
  assert.equal(phrase('mammography', .003, 'below_25'), 'Foram feitas menos de 1% das mamografias esperadas.');
  assert.equal(phrase('mammography', 0, 'below_25'), 'Foram feitas 0% das mamografias esperadas.');
});

test('no published phrase contradicts its published class', () => {
  const root = new URL('../../../public/dados/map/', import.meta.url);
  let phrases = 0;
  for (const indicator of Object.keys(REFERENCE)) for (const file of readdirSync(new URL(`${indicator}/`, root))) {
    const layer = JSON.parse(readFileSync(new URL(`${indicator}/${file}`, root)));
    if (!layer.has_status) continue;
    const goal = indicator === 'hpv' ? 90 : 100;
    for (const [code, published] of Object.entries(layer.municipalities)) {
      const { phrase: shown } = present(indicator, layer, published, 'X', 'status');
      if (!shown) continue;
      phrases++;
      const [, almost, number] = phraseText(shown).match(/(quase |menos de )?(\d+(?:,\d)?)%/i);
      const value = Number(number.replace(',', '.')) - (almost ? .01 : 0);
      const read = value < 25 ? 'below_25' : value < 50 ? 'from_25_to_50' : value < goal ? 'from_50_to_reference' : 'reached';
      assert.equal(read, published.status, `${indicator}/${file} ${code}: ${phraseText(shown)}`);
    }
  }
  assert.ok(phrases > 30000);
});

test('Situação and Tendência come together, the reading of the map first', () => {
  const readings = (indicator, mode, overrides) => present(indicator, data(indicator, overrides), entry(37, 'from_25_to_50', indicator === 'hpv' ? { trend: null } : {}), 'Ceres', mode).readings
    .map(({ name, label }) => `${name}: ${label}`);
  assert.deepEqual(readings('within_60_days', 'status'), ['Situação: 25% a 50%', 'Tendência 2015–2024: Melhorando']);
  assert.deepEqual(readings('within_60_days', 'trend'), ['Tendência 2015–2024: Melhorando', 'Situação: 25% a 50%']);
  assert.deepEqual(readings('hpv', 'status', { period: { ...PERIOD, trend: [] } }), ['Situação: 25% a 50%', 'Tendência: Série curta, ainda sem direção']);
  assert.deepEqual(readings('within_60_days', 'status', { has_status: false, reference: null }), ['Tendência 2015–2024: Melhorando']);
});

test('the origin is in words, with the term of each indicator', () => {
  const origin = (indicator, value) => present(indicator, data(indicator), entry(.3, 'from_25_to_50', { origin: value }), 'Ceres', 'status').origin;
  assert.equal(origin('within_60_days', 'municipality'), 'Dado do próprio município.');
  assert.equal(origin('within_60_days', 'immediate_region'), 'Poucos casos no seu município. Este dado é de toda a região de Ceres.');
  assert.equal(origin('mammography', 'immediate_region'), 'Poucos exames no seu município. Este dado é de toda a região de Ceres.');
  assert.equal(origin('cytopathology', 'immediate_region'), 'Poucos exames no seu município. Este dado é de toda a região de Ceres.');
  assert.equal(origin('mortality', 'immediate_region'), 'Poucos óbitos no seu município. Este dado é de toda a região de Ceres.');
  // The region also stands in for a municipality the Censo does not have, so the reason speaks of the Censo.
  assert.equal(origin('hpv', 'immediate_region'), 'O Censo 2022 não tem população suficiente de 9 a 14 anos no seu município. Este dado é de toda a região de Ceres.');
});

test('the basis says the period and, on the 60 dias, which cases', () => {
  assert.equal(present('within_60_days', data('within_60_days'), entry(37, 'from_25_to_50'), 'Ceres', 'status').basis, 'Casos tratados com quimioterapia ou radioterapia em 2022–2024.');
  assert.equal(present('hpv', data('hpv'), entry(37, 'from_25_to_50'), 'Ceres', 'status').basis, 'Período: 2024.');
});

test('prostate is not measured against the law, and mortality keeps its rate', () => {
  assert.equal(phrase('within_60_days', 37.2, null, { has_status: false, reference: null }), '37% dos casos começaram o tratamento em até 60 dias.');
  assert.equal(phrase('mortality', 78.324, null), 'Taxa de mortalidade padronizada por idade: 78,32 por 100 mil.');
});

test('without a number there is no phrase, and the origin says why', () => {
  const shown = present('within_60_days', data('within_60_days'), entry(null, null, { origin: 'insufficient', trend: null }), 'Ceres', 'status');
  assert.equal(shown.phrase, null);
  assert.equal(shown.origin, 'Poucos casos aqui para mostrar um resultado confiável.');
  assert.equal(shown.reassurance, 'Isso é comum em municípios pequenos e não é um problema do seu município.');
  assert.deepEqual(shown.readings.map(({ label }) => label), ['Dado insuficiente', 'Dado insuficiente']);
});

test('only a lack of data is reassured, never a result or an adjustment', () => {
  const reassurance = (indicator, overrides) => present(indicator, data(indicator), entry(null, null, { origin: 'insufficient', trend: null, ...overrides }), 'Ceres', 'status').reassurance;
  assert.equal(reassurance('mammography'), 'Isso é comum em municípios pequenos.');
  assert.equal(reassurance('hpv'), null);
  assert.equal(reassurance('mortality', { adjustment_note: 'not_calculable' }), null);
  assert.equal(present('within_60_days', data('within_60_days'), entry(37, 'from_25_to_50'), 'Ceres', 'status').reassurance, null);
});

test('the map asks its question only in Como está hoje, and only where there is a Situação', () => {
  assert.equal(mapQuestion('within_60_days', 'status'), 'Dos casos tratados, quantos começaram em até 60 dias?');
  assert.equal(mapQuestion('within_60_days', 'trend'), null);
  assert.equal(mapQuestion('within_60_days', 'treatment_flow'), 'Quanto os moradores se deslocam para começar o tratamento?');
  assert.equal(mapQuestion('mortality', 'trend'), null);
});
