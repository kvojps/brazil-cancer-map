import assert from 'node:assert/strict';
import { test } from 'node:test';
import { coverageNotice, presentTreatmentFlow } from '../../src/map/treatment-flow.ts';

const NAMES = {
  '260005': { name: 'Abreu e Lima', uf: 'PE' }, '261160': { name: 'Recife', uf: 'PE' },
  '260410': { name: 'Caruaru', uf: 'PE' }, '251080': { name: 'Patos', uf: 'PB' },
};
const flow = (cancerType, municipality, region) => ({
  cancer_type: cancerType, source: {}, period: { value_years: [2022, 2024], value_cases: 'chemo_radio' },
  municipalities: { '260005': municipality }, immediate_regions: region ? { '260001': region } : {},
});
const OWN = {
  origin: 'municipality', others: { less_than: 4 },
  destinations: [{ municipality: '261160', percent: 70 }, { municipality: '260005', percent: 25 }, { municipality: '251080', percent: 2 }],
};
const REGIONAL = { origin: 'immediate_region', immediate_region: '260001' };
const REGION = { destinations: [{ municipality: '261160', percent: 88, on_national_map: true }], others: { percent: 12 } };
const INSUFFICIENT = { origin: 'insufficient' };
const present = (chosen, all = chosen) => presentTreatmentFlow('260005', { chosen, all }, NAMES, 'Recife');
const lines = shown => shown.destinations.map(({ name, percent }) => `${name}: ${percent}`);

test('own data names every published destination, the municipality itself included, and the limit of the others', () => {
  const shown = present(flow('breast', OWN));
  assert.deepEqual(lines(shown), ['Recife (PE): 70%', 'Abreu e Lima (PE), seu município: 25%', 'Patos (PB): 2%', 'Outros municípios: menos de 4%']);
  assert.deepEqual(shown.destinations.map(({ code }) => code), ['261160', '260005', '251080', null], 'the others are no place on the map');
  assert.equal(shown.cancerType, 'breast');
  assert.equal(shown.substitution, null);
  assert.equal(shown.regional, false);
  assert.equal(shown.origin, 'Dado do próprio município.');
  assert.equal(shown.basis, 'Casos tratados com quimioterapia ou radioterapia em 2022–2024.');
});

test('regional data says it is of the whole region', () => {
  const shown = present(flow('all', REGIONAL, REGION));
  assert.equal(shown.regional, true);
  assert.equal(shown.origin, 'Poucos casos no seu município. Este dado é de toda a região de Recife.');
  assert.deepEqual(lines(shown), ['Recife (PE): 88%', 'Outros municípios: 12%']);
});

test('a type without data shows "Todos os cânceres", clearly labelled, with the origin of that data', () => {
  const shown = present(flow('cervix', INSUFFICIENT), flow('all', REGIONAL, REGION));
  assert.equal(shown.cancerType, 'all');
  assert.equal(shown.substitution, 'Poucos casos neste tipo de câncer (Colo do útero). Estes destinos são de “Todos os cânceres”.');
  assert.match(shown.origin, /toda a região de Recife/);
  assert.deepEqual(lines(shown), ['Recife (PE): 88%', 'Outros municípios: 12%']);
});

test('without data in "Todos os cânceres" either, the text of Dado insuficiente takes the place of the destinations', () => {
  for (const type of ['all', 'prostate']) {
    const shown = present(flow(type, INSUFFICIENT), flow('all', INSUFFICIENT));
    assert.deepEqual(shown.destinations, []);
    assert.equal(shown.substitution, null, 'nothing took the place of the type');
    assert.equal(shown.origin, 'Poucos casos aqui para mostrar um resultado confiável. Isso é comum em municípios pequenos e não é um problema do seu município.');
  }
});

test('prostate is shown like any other type', () => {
  const shown = present(flow('prostate', OWN), flow('all', REGIONAL, REGION));
  assert.equal(shown.cancerType, 'prostate');
  assert.equal(lines(shown)[0], 'Recife (PE): 70%');
});

test('rounding never reads as none of the cases, nor as all of them when there are other destinations', () => {
  const rounded = { origin: 'municipality', destinations: [{ municipality: '261160', percent: 100 }, { municipality: '260410', percent: 0 }], others: null };
  assert.deepEqual(lines(present(flow('all', rounded))), ['Recife (PE): mais de 99%', 'Caruaru (PE): menos de 1%']);
  const only = { origin: 'municipality', destinations: [{ municipality: '261160', percent: 100 }], others: null };
  assert.deepEqual(lines(present(flow('all', only))), ['Recife (PE): 100%']);
});

test('a type with data in few regions says how many, and that the others are not filled in; "Todos os cânceres" needs no notice', () => {
  const regions = count => ({ ...flow('cervix', OWN), immediate_regions: Object.fromEntries(Array.from({ length: count }, (_, i) => [String(i), REGION])) });
  assert.equal(coverageNotice(regions(91), 510),
    'Neste tipo de câncer, só 91 das 510 regiões do Brasil têm casos suficientes para mostrar. As outras ficam sem seta nem ponto.');
  assert.equal(coverageNotice(regions(510), 510), null);
  assert.equal(coverageNotice({ ...regions(494), cancer_type: 'all' }, 510), null);
});
