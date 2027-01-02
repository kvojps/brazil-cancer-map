import assert from 'node:assert/strict';
import { test } from 'node:test';
import { flowLine, nearbyServices, servicesLine } from '../../../src/cancer/profile/access-rows.ts';
import { smokingLine } from '../../../src/cancer/profile/prevention-rows.ts';
import { indicatorLine } from '../../../src/cancer/profile/row-line.ts';
import { presentTreatmentFlow } from '../../../src/cancer/map/treatment-flow.ts';

const PERIOD = { first_year: 2014, last_year: 2025, provisional: [2025], latest: 2024, trend: [2015, 2024], value_years: [2022, 2024], value_cases: 'chemo_radio' };
const data = { period: PERIOD, has_status: true, reference: { value: 100, label: 'o que a lei garante' } };
const own = { origin: 'municipality', value: 41, trend: 'no_clear_direction', status: 'from_25_to_50', status_note: null, without_treatment_info: 28.6, quality_band: 'C' };
const texts = line => line.notes.map(({ text }) => text);

test('a closed row says the number, its years and both classes, with the band C over their colors', () => {
  const line = indicatorLine('within_60_days', data, own);
  assert.equal(line.figure, '41%');
  assert.deepEqual(texts(line), ['em 2022–2024', '25% a 50%', 'Sem direção clara']);
  assert.match(line.notes[1].swatch, /repeating-linear-gradient.*var\(--status-from-25-to-50\)/);
});

test('a closed row says the data is of the region before the classes', () => {
  assert.deepEqual(texts(indicatorLine('within_60_days', data, { ...own, origin: 'immediate_region' })), ['Dado da região', 'em 2022–2024', '25% a 50%', 'Sem direção clara']);
});

test('in a closed row Dado insuficiente takes the place of the number, with no class', () => {
  const none = { ...own, origin: 'insufficient', value: null, trend: null, status: null };
  assert.deepEqual(indicatorLine('within_60_days', data, none), { figure: 'Dado insuficiente', notes: [] });
});

test('the closed row of prostate has only the Tendência, and a value of one year needs no period', () => {
  assert.deepEqual(texts(indicatorLine('within_60_days', { ...data, has_status: false, reference: null }, own)), ['em 2022–2024', 'Sem direção clara']);
  const { value_years, value_cases, ...oneYear } = PERIOD;
  const line = indicatorLine('mammography', { ...data, period: oneYear, reference: { value: 1, label: 'meta' } }, { ...own, value: .21611, status: 'below_25', quality_band: null });
  assert.equal(line.figure, '22%');
  assert.deepEqual(texts(line), ['Menos de 25%', 'Sem direção clara']);
});

const NAMES = { 210140: { name: 'Balsas', uf: 'MA' }, 210530: { name: 'Imperatriz', uf: 'MA' } };
function flow(chosen, all = chosen) {
  const document = (cancer_type, entry) => ({ cancer_type, period: { value_years: [2022, 2024], value_cases: 'chemo_radio' }, municipalities: { 210140: entry },
    immediate_regions: { 1: { typical_distance_km: 310.2, distance_band: 'over_200', destinations: [{ municipality: '210530', percent: 80, distance_km: 280, on_national_map: true }], others: { less_than: 21 } } } });
  return flowLine(presentTreatmentFlow('210140', { chosen: document('lung', chosen), all: document('all', all) }, NAMES, 'Balsas'));
}

test('the closed row of the Fluxo de tratamento says the typical distance, the main destination and what its data is of', () => {
  const own = { origin: 'municipality', typical_distance_km: 0, distance_band: 'up_to_50', destinations: [{ municipality: '210140', percent: 60, distance_km: 0 }, { municipality: '210530', percent: 40, distance_km: 300 }], others: null };
  assert.deepEqual(flow(own), { figure: 'No próprio município', notes: [{ text: 'pelo menos metade dos casos' }, { text: 'Balsas (MA), seu município: 60%' }] });
  assert.deepEqual(flow({ origin: 'insufficient' }, { origin: 'immediate_region', immediate_region: '1' }), {
    figure: '310 km', notes: [{ text: 'distância típica' }, { text: 'Todos os cânceres' }, { text: 'Dado da região' }, { text: 'Imperatriz (MA): 80%' }],
  });
  assert.deepEqual(flow({ origin: 'insufficient' }), { figure: 'Dado insuficiente', notes: [] });
});

/** Services of a municipality, each with its habilitation codes and distance. */
function services(...entries) {
  return {
    municipalities: { 260600: entries.map(([, distance_km], i) => ({ cnes: String(i), distance_km })) },
    facilities: Object.fromEntries(entries.map(([codes, distance_km], i) => [String(i), {
      cnes: String(i), name: `SERVICO ${i}`, municipality: distance_km ? '260410' : '260600', municipality_name: distance_km ? 'Caruaru' : 'Garanhuns', uf: 'PE',
      // The label never says it, so that only the code can.
      habilitations: codes.map(code => ({ code, label: 'Habilitação' })),
    }])),
  };
}
const shown = nearby => nearby.shown.map(({ facility, radiotherapy }) => [facility.cnes, radiotherapy]);

test('the three nearest services appear, and radiotherapy comes from the habilitation codes', () => {
  const nearby = nearbyServices(services([['1706'], 0], [['1707'], 82.2], [['1712'], 90], [['1715'], 98]), '260600');
  assert.deepEqual(shown(nearby), [['0', false], ['1', true], ['2', true]]);
  assert.deepEqual(nearby.others.map(({ facility }) => facility.cnes), ['3']);
  for (const [code, has] of [['1704', true], ['1707', true], ['1712', true], ['1713', true], ['1715', true], ['1706', false], ['1708', false], ['1709', false], ['1710', false], ['1711', false]]) {
    assert.equal(nearbyServices(services([[code], 0]), '260600').shown[0].radiotherapy, has, code);
  }
});

test('without radiotherapy among the three, the nearest service that has it is the fourth', () => {
  const nearby = nearbyServices(services([['1706'], 0], [['1708'], 82.2], [['1711'], 90], [['1706'], 95], [['1713'], 98], [['1707'], 120]), '260600');
  assert.deepEqual(shown(nearby), [['0', false], ['1', false], ['2', false], ['4', true]]);
  assert.deepEqual(nearby.others.map(({ facility }) => facility.cnes), ['3', '5']);
  assert.equal(nearbyServices(services([['1706'], 0], [['1706'], 1], [['1706'], 2], [['1706'], 3]), '260600').shown.length, 3);
});

test('the closed row of Onde se tratar says the nearest service and its distance', () => {
  assert.deepEqual(servicesLine(services([['1706'], 0]), '260600'), { figure: 'No seu município', notes: [{ text: 'SERVICO 0' }] });
  assert.deepEqual(servicesLine(services([['1706'], 82.2]), '260600'), { figure: '82,2 km', notes: [{ text: 'SERVICO 0' }] });
  assert.equal(servicesLine(services([['1706'], 1234.5]), '260600').figure, '1.234,5 km');
  assert.deepEqual(servicesLine(undefined, '260600'), { figure: 'Lista indisponível', notes: [] });
});

const smoking = { capital_name: 'Recife', value: 10.38, status: 'above_reference', trend: { trend_class: 'no_clear_direction', first_year: 2015, last_year: 2024 } };

test('the closed row of smoking names the capital before its classes, and above the goal takes no class color', () => {
  const line = smokingLine(smoking);
  assert.equal(line.figure, '10,4%');
  assert.deepEqual(texts(line), ['Recife', 'Acima da meta', 'Sem direção clara']);
  assert.equal(line.notes[1].swatch, 'var(--soft)');
  assert.deepEqual(texts(smokingLine({ ...smoking, value: 5.84, status: 'reached' })), ['Recife', 'Atingiu a meta', 'Sem direção clara']);
  assert.deepEqual(texts(smokingLine({ ...smoking, trend: null })), ['Recife', 'Acima da meta', 'Dado insuficiente']);
});

test('the closed row of the HPV has the Situação and says the series is short', () => {
  const data = { period: { first_year: 2020, last_year: 2026, latest: 2025, trend: [], provisional: [2026] }, has_status: true, reference: { value: 90, label: 'meta para 2030' } };
  const entry = { origin: 'municipality', value: 73.47, trend: null, status: 'from_50_to_reference', status_note: null, without_treatment_info: null, quality_band: null };
  const line = indicatorLine('hpv', data, entry);
  assert.equal(line.figure, '73%');
  assert.deepEqual(texts(line), ['50% até a meta', 'Série curta, ainda sem direção']);
});
