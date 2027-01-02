import assert from 'node:assert/strict';
import { test } from 'node:test';
import { phraseText } from '../../../src/cancer/map/presentation.ts';
import { awayText, coverageNotice, DISTANCE_LABELS, distanceState, presentTreatmentFlow } from '../../../src/cancer/map/treatment-flow.ts';

const NAMES = {
  '260005': { name: 'Abreu e Lima', uf: 'PE', immediate_region: '260001' }, '261160': { name: 'Recife', uf: 'PE' },
  '260410': { name: 'Caruaru', uf: 'PE' }, '251080': { name: 'Patos', uf: 'PB' },
};
const flow = (cancerType, municipality, region) => ({
  cancer_type: cancerType, source: {}, period: { value_years: [2022, 2024], value_cases: 'chemo_radio' },
  municipalities: { '260005': municipality }, immediate_regions: region ? { '260001': region } : {},
});
const OWN = {
  origin: 'municipality', others: { less_than: 4 }, typical_distance_km: 18.204, distance_band: 'up_to_50',
  destinations: [{ municipality: '261160', percent: 70, distance_km: 18.2 }, { municipality: '260005', percent: 25, distance_km: 0 }, { municipality: '251080', percent: 2, distance_km: 270.6 }],
};
const REGIONAL = { origin: 'immediate_region', immediate_region: '260001' };
const REGION = { typical_distance_km: 122.71, distance_band: 'from_100_to_200', volume_band: 'from_100_to_300', destinations: [{ municipality: '261160', percent: 88, distance_km: 97.4, on_national_map: true }], others: { percent: 12 } };
const INSUFFICIENT = { origin: 'insufficient' };
const present = (chosen, all = chosen) => presentTreatmentFlow('260005', { chosen, all }, NAMES, 'Recife');
const lines = shown => shown.destinations.map(({ name, distance, percent }) => `${name}${awayText({ distance })}: ${percent}`);
const distance = shown => shown.distance && phraseText(shown.distance);

test('own data names every published destination, the municipality itself included, and the limit of the others', () => {
  const shown = present(flow('breast', OWN));
  assert.deepEqual(lines(shown), ['Recife (PE), a 18 km: 70%', 'Abreu e Lima (PE), seu município: 25%', 'Patos (PB), a 271 km: 2%', 'Outros municípios: menos de 4%']);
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
  assert.deepEqual(lines(shown), ['Recife (PE), a 97 km: 88%', 'Outros municípios: 12%']);
});

test('the typical distance is one sentence, of the municipality or of the region', () => {
  const own = present(flow('all', OWN));
  assert.equal(distance(own), 'Distância típica: 18 km. Metade dos casos começou o tratamento a essa distância ou mais, em linha reta.');
  assert.equal(own.distanceNote, null);
  const regional = present(flow('all', REGIONAL, REGION));
  assert.match(distance(regional), /^Distância típica: 123 km\./);
  assert.equal(regional.distanceNote, 'As distâncias dos destinos são medidas do centro da região, e não do seu município.');
  const none = present(flow('all', INSUFFICIENT));
  assert.deepEqual([none.distance, none.distanceLine, none.distanceNote], [null, null, null]);
});

test('with half of the cases treated where they live, words take the place of 0 km', () => {
  for (const shown of [present(flow('all', { ...OWN, typical_distance_km: 0 })), present(flow('all', REGIONAL, { ...REGION, typical_distance_km: 0, distance_band: 'up_to_50' }))]) {
    assert.equal(distance(shown), 'Pelo menos metade dos casos começou o tratamento no próprio município.');
  }
});

test('the volume is said in words for each band, always of the region, also when the distance is of the municipality', () => {
  const volume = (volume_band, municipality = REGIONAL) => present(flow('all', municipality, { ...REGION, volume_band })).volume;
  assert.equal(volume('under_50'), 'Na região, menos de 50 casos por ano começaram o tratamento a mais de 50 km.');
  assert.equal(volume('from_50_to_100'), 'Na região, de 50 a 100 casos por ano começaram o tratamento a mais de 50 km.');
  assert.equal(volume('from_100_to_300'), 'Na região, de 100 a 300 casos por ano começaram o tratamento a mais de 50 km.');
  assert.equal(volume('from_300'), 'Na região, 300 ou mais casos por ano começaram o tratamento a mais de 50 km.');
  assert.equal(volume('from_300', OWN), volume('from_300'));
});

test('the volume is of the same cancer type as the distance, and there is none with Dado insuficiente', () => {
  const lung = flow('lung', INSUFFICIENT, { ...REGION, volume_band: 'under_50' });
  assert.match(present(lung, flow('all', OWN, REGION)).volume, /de 100 a 300 casos/, 'of "Todos os cânceres", like the distance');
  assert.equal(present(flow('all', INSUFFICIENT)).volume, null);
});

test('a distance is a whole number unless that would read as another band', () => {
  const typical = (typical_distance_km, distance_band) => present(flow('all', { ...OWN, typical_distance_km, distance_band })).distance.figure;
  assert.equal(typical(49.993, 'up_to_50'), '50 km');
  assert.equal(typical(50, 'up_to_50'), '50 km');
  assert.equal(typical(50.004, 'from_50_to_100'), 'pouco mais de 50 km');
  assert.equal(typical(50, 'from_50_to_100'), 'pouco mais de 50 km', 'the band is of the unrounded distance');
  assert.equal(typical(50.284, 'from_50_to_100'), '50,3 km');
  assert.equal(typical(50.61, 'from_50_to_100'), '51 km');
  assert.equal(typical(99.7, 'from_50_to_100'), '100 km');
  assert.equal(typical(100.4, 'from_100_to_200'), '100,4 km');
  assert.equal(typical(200.12, 'over_200'), '200,1 km');
  assert.equal(typical(1234.5, 'over_200'), '1.235 km');
});

test('a destination in the very center of the region is not at 0 km', () => {
  const region = { ...REGION, destinations: [{ municipality: '261160', percent: 88, distance_km: 0.3, on_national_map: true }] };
  assert.equal(lines(present(flow('all', REGIONAL, region)))[0], 'Recife (PE), a menos de 1 km: 88%');
});

test('without a service up to 50 km, no destination of the municipality reads as being at 50 km', () => {
  const nearest = up_to_50_km => ({ distance_km: up_to_50_km ? 49.99 : 50.01, up_to_50_km, radiotherapy_distance_km: up_to_50_km ? 49.99 : 50.01 });
  const entry = { ...OWN, destinations: [{ municipality: '261160', percent: 60, distance_km: 50 }, { municipality: '260410', percent: 25, distance_km: 50.3 }, { municipality: '251080', percent: 15, distance_km: 30.2 }], others: null };
  const distances = service => presentTreatmentFlow('260005', { chosen: flow('all', entry), all: flow('all', entry) }, NAMES, 'Recife', service).destinations.map(({ distance }) => distance);
  assert.deepEqual(distances(nearest(false)), ['pouco mais de 50 km', '50,3 km', '30 km']);
  assert.deepEqual(distances(nearest(true)), ['50 km', '50,3 km', '30 km']);
  assert.deepEqual(distances(undefined), ['50 km', '50,3 km', '30 km']);
});

test('beyond a cut, a destination reads as beyond it, like the typical distance and the nearest service', () => {
  const entry = (typical_distance_km, distance_band, ...distances) => ({ ...OWN, typical_distance_km, distance_band, destinations: distances.map(distance_km => ({ municipality: '261160', percent: 30, distance_km })), others: null });
  const read = (own, nearest) => { const shown = presentTreatmentFlow('260005', { chosen: flow('all', own), all: flow('all', own) }, NAMES, 'Recife', nearest); return [shown.distance.figure, ...shown.destinations.map(({ distance }) => distance)]; };
  assert.deepEqual(read(entry(50.402, 'from_50_to_100', 50.4, 100.3, 200.4)), ['50,4 km', '50,4 km', '100,3 km', '200,4 km']);
  assert.deepEqual(read(entry(100.021, 'from_100_to_200', 100, 200)), ['pouco mais de 100 km', 'pouco mais de 100 km', '200 km'], 'the decimal hides that the first passed the cut');
  assert.deepEqual(read(entry(30, 'up_to_50', 100), { distance_km: 60, up_to_50_km: false, radiotherapy_distance_km: 100.021 }), ['30 km', 'pouco mais de 100 km']);
  assert.deepEqual(read(entry(99.96, 'from_50_to_100', 100)), ['100 km', '100 km']);
  const regional = present(flow('all', REGIONAL, { ...REGION, destinations: [{ municipality: '261160', percent: 88, distance_km: 100.3, on_national_map: true }] }));
  assert.equal(regional.destinations[0].distance, '100,3 km');
});

test('a type without data shows "Todos os cânceres", clearly labelled, with the origin of that data', () => {
  const shown = present(flow('cervix', INSUFFICIENT), flow('all', REGIONAL, REGION));
  assert.equal(shown.cancerType, 'all');
  assert.equal(shown.substitution, 'Poucos casos neste tipo de câncer (Colo do útero). Estes dados são de “Todos os cânceres”.');
  assert.match(shown.origin, /toda a região de Recife/);
  assert.deepEqual(lines(shown), ['Recife (PE), a 97 km: 88%', 'Outros municípios: 12%']);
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
  assert.equal(lines(shown)[0], 'Recife (PE), a 18 km: 70%');
});

test('rounding never reads as none of the cases, nor as all of them when there are other destinations', () => {
  const rounded = { origin: 'municipality', destinations: [{ municipality: '261160', percent: 100, distance_km: 18.2 }, { municipality: '260410', percent: 0, distance_km: 120 }], others: null };
  assert.deepEqual(lines(present(flow('all', rounded))), ['Recife (PE), a 18 km: mais de 99%', 'Caruaru (PE), a 120 km: menos de 1%']);
  const only = { origin: 'municipality', destinations: [{ municipality: '261160', percent: 100, distance_km: 18.2 }], others: null };
  assert.deepEqual(lines(present(flow('all', only))), ['Recife (PE), a 18 km: 100%']);
});

test('a type with data in few regions says how many, and that the others are not filled in; "Todos os cânceres" needs no notice', () => {
  const regions = count => ({ ...flow('cervix', OWN), immediate_regions: Object.fromEntries(Array.from({ length: count }, (_, i) => [String(i), REGION])) });
  assert.equal(coverageNotice(regions(91), 510),
    'Neste tipo de câncer, só 91 das 510 regiões do Brasil têm casos suficientes para mostrar. Nas outras há Dado insuficiente, que não quer dizer distância curta.');
  assert.equal(coverageNotice(regions(510), 510), null);
  assert.equal(coverageNotice({ ...regions(494), cancer_type: 'all' }, 510), null);
});

test('a result has the band of the type its data is of, and every band has a name', () => {
  assert.equal(present(flow('all', REGIONAL, REGION)).band, 'from_100_to_200');
  assert.equal(present(flow('all', { origin: 'insufficient' })).band, null);
  assert.deepEqual(Object.values(DISTANCE_LABELS), ['Até 50 km', '50 a 100 km', '100 a 200 km', 'Mais de 200 km', 'Dado insuficiente']);
});

test('the map paints a municipality by its own band, by the one of its region, or as Dado insuficiente', () => {
  const code = '261160';
  const own = { origin: 'municipality', typical_distance_km: 0, distance_band: 'up_to_50', destinations: [], others: null };
  assert.equal(distanceState({ ...flow('all', own, REGION), municipalities: { [code]: own } }, code), 'up_to_50');
  assert.equal(distanceState({ ...flow('all', own, REGION), municipalities: { [code]: REGIONAL } }, code), 'from_100_to_200');
  assert.equal(distanceState({ ...flow('lung', own, REGION), municipalities: { [code]: { origin: 'insufficient' } } }, code), 'insufficient');
});
