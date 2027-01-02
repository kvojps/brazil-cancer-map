import assert from 'node:assert/strict';
import { test } from 'node:test';
import { displacementLede, listDistance, listLede, listReading, recordQuality } from '../../../src/cancer/map/indicator-table.ts';

const PERIOD = { first_year: 2014, last_year: 2025, provisional: [2025], latest: 2024, trend: [2015, 2024] };
const layer = (indicator, overrides = {}) => ({
  indicator, cancer_type: 'all', period: PERIOD, source: {}, has_status: true,
  reference: { value: 100, label: 'o que a lei garante' }, municipalities: {}, ...overrides,
});
const entry = (overrides = {}) => ({
  origin: 'municipality', value: 69.1, trend: 'improving', status: 'from_50_to_reference', status_note: null,
  without_treatment_info: 31.8, quality_band: 'A', series_id: null, ...overrides,
});
const DOTS = /radial-gradient/;
const HATCHING = /repeating-linear-gradient/;

test('the list shows the class of the map reading, in the color of the map', () => {
  const treatment = layer('within_60_days');
  const trend = listReading(treatment, entry(), 'trend');
  assert.equal(trend.column, 'trend');
  assert.equal(trend.swatch, 'var(--trend-improving)');
  assert.equal(trend.bandC, false);
  const status = listReading(treatment, entry(), 'status');
  assert.equal(status.column, 'status');
  assert.equal(status.swatch, 'var(--status-from-50-to-reference)');
});

test('band C is marked and hatched on the treatment indicator only', () => {
  const reading = listReading(layer('within_60_days'), entry({ quality_band: 'C' }), 'trend');
  assert.equal(reading.bandC, true);
  assert.match(reading.swatch, HATCHING);
  const other = listReading(layer('mammography'), entry({ quality_band: 'C' }), 'trend');
  assert.equal(other.bandC, false);
  assert.doesNotMatch(other.swatch, HATCHING);
});

test('insufficient data keeps only its dots, even in band C', () => {
  const insufficient = entry({ origin: 'insufficient', value: null, trend: null, status: null, quality_band: 'C' });
  const reading = listReading(layer('within_60_days'), insufficient, 'trend');
  assert.equal(reading.bandC, false);
  assert.match(reading.swatch, DOTS);
  assert.doesNotMatch(reading.swatch, HATCHING);
});

test('a municipality missing from the layer reads as insufficient data', () => {
  const reading = listReading(layer('within_60_days'), undefined, 'trend');
  assert.equal(reading.column, 'trend');
  assert.match(reading.swatch, DOTS);
  assert.equal(reading.bandC, false);
});

test('HPV reads only as Situação, whatever the mode', () => {
  const reading = listReading(layer('hpv'), entry({ trend: null, status: 'from_50_to_reference' }), 'trend');
  assert.equal(reading.column, 'status');
  assert.equal(reading.swatch, 'var(--status-from-50-to-reference)');
});

test('without Situação, as in mortality and prostate, the reading stays on the Tendência', () => {
  for (const indicator of ['mortality', 'within_60_days']) {
    const reading = listReading(layer(indicator, { has_status: false, reference: null }), entry({ status: null }), 'status');
    assert.equal(reading.column, 'trend', indicator);
  }
});

test('an uncomputable C55 adjustment does not borrow the dots of insufficient data', () => {
  const adjustment = entry({ trend: null, status: null, value: null, adjustment_note: 'Ajuste não calculável' });
  const reading = listReading(layer('mortality', { has_status: false, reference: null }), adjustment, 'trend');
  assert.equal(reading.column, 'trend');
  assert.doesNotMatch(reading.swatch, DOTS);
});

test('the line above the list has the period of the Tendência and the year of the value', () => {
  assert.equal(listLede(layer('within_60_days'), 'trend'), 'Tendência de 2015–2024 · valor de 2024');
});

test('in Como está hoje the line has the Referência and the year of the value', () => {
  assert.equal(listLede(layer('within_60_days'), 'status'), 'Referência: 100% · valor de 2024');
});

test('prostate has neither Situação nor Referência, so the line stays on the Tendência', () => {
  assert.equal(listLede(layer('within_60_days', { has_status: false, reference: null }), 'status'), 'Tendência de 2015–2024 · valor de 2024');
});

test('HPV never mentions a Tendência, and a line with only the year still reads as a sentence', () => {
  const hpv = layer('hpv', { period: { ...PERIOD, trend: [] } });
  assert.equal(listLede(hpv, 'trend'), 'Referência: 100% · valor de 2024');
  assert.equal(listLede({ ...hpv, reference: null }, 'status'), 'Valor de 2024');
});

test('a value that pools several years names all of them, and the Tendência keeps its own period', () => {
  const pooled = layer('within_60_days', { period: { ...PERIOD, value_years: [2022, 2024] } });
  assert.equal(listLede(pooled, 'trend'), 'Tendência de 2015–2024 · valor de 2022–2024');
  assert.equal(listLede(pooled, 'status'), 'Referência: 100% · valor de 2022–2024');
});

const flowShown = (overrides = {}) => ({
  cancerType: 'cervix', substitution: null, regional: false, origin: 'Dado do próprio município.', band: 'over_200',
  distanceLine: { figure: '325 km', label: 'distância típica' }, destinations: [], basis: '', ...overrides,
});

test('in the Deslocamento a closed row has the typical distance and its band in text, with the color of the map', () => {
  assert.deepEqual(listDistance(flowShown()), { figure: '325 km', band: 'Mais de 200 km', swatch: 'var(--distance-over-200)', mark: null });
});

test('with half of the cases in the municipality itself, the row says so in words', () => {
  const { figure, band } = listDistance(flowShown({ band: 'up_to_50', distanceLine: { figure: 'No próprio município', label: 'pelo menos metade dos casos' } }));
  assert.deepEqual([figure, band], ['No próprio município', 'Até 50 km']);
});

test('a closed row says when the distance is of the region, of "Todos os cânceres" or of both', () => {
  const substitution = 'Poucos casos neste tipo de câncer (Colo do útero). Estes dados são de “Todos os cânceres”.';
  assert.equal(listDistance(flowShown({ regional: true })).mark, 'Dado da região');
  assert.equal(listDistance(flowShown({ cancerType: 'all', substitution })).mark, 'Todos os cânceres');
  assert.equal(listDistance(flowShown({ cancerType: 'all', substitution, regional: true })).mark, 'Todos os cânceres · Dado da região');
  assert.equal(listDistance(flowShown({ cancerType: 'all' })).mark, null, 'the chosen type needs no mark');
});

test('without a distance the row reads as Dado insuficiente, with its dots and no number', () => {
  const { figure, band, swatch, mark } = listDistance(flowShown({ band: null, distanceLine: null }));
  assert.deepEqual([figure, band, mark], ['—', 'Dado insuficiente', null]);
  assert.match(swatch, DOTS);
});

test('the quality of the records goes with the distance, and the band C with its caveat', () => {
  const quality = { quality: { 21: { band: 'C', without_treatment_info: 41 }, 26: { band: 'B', without_treatment_info: 20 } } };
  assert.equal(recordQuality(flowShown(), quality, '210140'), 'Faixa C (41,0% sem informação de tratamento). Muitos casos estão sem informação de tratamento; o resultado pode não representar toda a situação.');
  assert.equal(recordQuality(flowShown(), quality, '261160'), 'Faixa B (20,0% sem informação de tratamento).');
  assert.equal(recordQuality(flowShown({ band: null }), quality, '210140'), null, 'Dado insuficiente has no result to qualify');
  assert.equal(recordQuality(flowShown({ substitution: 'Poucos casos' }), quality, '210140'), null, 'the layer is of the chosen type');
  assert.equal(recordQuality(flowShown(), undefined, '210140'), null, 'without the layer the row says nothing');
});

test('the line above the distances has the years they are of', () => {
  assert.equal(displacementLede({ period: { value_years: [2022, 2024], value_cases: 'chemo_radio' } }), 'Distância típica · casos de 2022–2024');
});
