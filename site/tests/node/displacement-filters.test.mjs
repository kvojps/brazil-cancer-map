import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { matchingMunicipalities, matchText, NO_FILTERS, readFilters, UFS, writeFilters } from '../../src/map/displacement-filters.ts';

const read = query => readFilters(new URLSearchParams(query), 'treatment_flow');
const written = (filters, mode = 'treatment_flow') => writeFilters({ ...NO_FILTERS, ...filters }, mode).toString();

test('the filters are written once each, in the order of the bands, and the defaults are omitted', () => {
  assert.equal(written({}), '');
  assert.equal(written({ bands: ['over_200', 'from_50_to_100'], uf: 'PE', noServiceNearby: true }),
    'faixa=50-100&faixa=mais-200&uf=PE&servico=sem-ate-50');
  assert.deepEqual(read('faixa=mais-200&faixa=ate-50&faixa=100-200&uf=PE&servico=sem-ate-50'),
    { bands: ['up_to_50', 'from_100_to_200', 'over_200'], uf: 'PE', noServiceNearby: true });
});

test('each invalid value is ignored alone, and a repeated band counts once', () => {
  assert.deepEqual(read('faixa=longe&faixa=50-100&faixa=50-100&faixa=toString&uf=XX&servico=1'), { bands: ['from_50_to_100'], uf: '', noServiceNearby: false });
  assert.deepEqual(read('faixa=&uf=pe&servico='), NO_FILTERS);
  assert.deepEqual(read(''), NO_FILTERS);
});

test('the filters belong to the Deslocamento: another reading neither reads nor writes them', () => {
  for (const mode of ['status', 'trend']) {
    assert.deepEqual(readFilters(new URLSearchParams('faixa=50-100&uf=PE&servico=sem-ate-50'), mode), NO_FILTERS);
    assert.equal(writeFilters({ bands: ['over_200'], uf: 'PE', noServiceNearby: true }, mode, new URLSearchParams('faixa=50-100&uf=BA&theme=dark')).toString(), 'theme=dark');
  }
});

test('the UFs of the address are the ones of the published municipalities', () => {
  const { municipalities } = JSON.parse(readFileSync(new URL('../../public/dados/municipalities.json', import.meta.url), 'utf8'));
  assert.deepEqual([...UFS], [...new Set(municipalities.map(({ uf }) => uf))].sort());
});

const shares = distance_band => ({ distance_band, typical_distance_km: 1, destinations: [] });
/** Own data beyond 200 km, a region at 50 to 100 km with two municipalities, and one with data only in "Todos os cânceres". */
const flow = (cancer_type, last) => ({
  cancer_type, immediate_regions: { 260010: shares('from_50_to_100') },
  municipalities: {
    1: { origin: 'municipality', ...shares('over_200') },
    2: { origin: 'immediate_region', immediate_region: '260010' }, 3: { origin: 'immediate_region', immediate_region: '260010' }, 4: last,
  },
});
const services = { municipalities: Object.fromEntries([[1, false], [2, true], [3, false], [4, false]].map(([code, up_to_50_km]) => [code, { up_to_50_km }])) };
const documents = { chosen: flow('lung', { origin: 'insufficient' }), all: flow('all', { origin: 'municipality', ...shares('over_200') }), services };
const places = [['1', 'BA'], ['2', 'PE'], ['3', 'PE'], ['4', 'PE']].map(([code, uf]) => ({ code, uf }));
const matching = (filters, from = documents) => {
  const matches = matchingMunicipalities({ ...NO_FILTERS, ...filters }, from, places);
  return matches && [...matches];
};

test('without a filter nothing is set apart', () => { assert.equal(matching({}), undefined); });

test('one or more bands, the UF and the service combine', () => {
  assert.deepEqual(matching({ bands: ['from_50_to_100'] }), ['2', '3']);
  assert.deepEqual(matching({ bands: ['from_50_to_100', 'over_200'] }), ['1', '2', '3']);
  assert.deepEqual(matching({ uf: 'PE' }), ['2', '3', '4']);
  assert.deepEqual(matching({ noServiceNearby: true }), ['1', '3', '4']);
  assert.deepEqual(matching({ bands: ['from_50_to_100'], uf: 'PE', noServiceNearby: true }), ['3']);
  assert.deepEqual(matching({ bands: ['up_to_50'] }), []);
});

test('the band is of the chosen type alone: "Todos os cânceres" never fills in for it, as on the map', () => {
  assert.deepEqual(matching({ bands: ['over_200'] }), ['1']);
  assert.deepEqual(matching({ bands: ['up_to_50', 'from_50_to_100', 'from_100_to_200', 'over_200'] }), ['1', '2', '3'], 'every band is not the same as no band');
});

test('without the services only their filter stops counting', () => {
  const without = { ...documents, services: undefined };
  assert.deepEqual(matching({ bands: ['from_50_to_100'], noServiceNearby: true }, without), ['2', '3']);
  assert.equal(matching({ noServiceNearby: true }, without), undefined);
});

test('the count is a sentence', () => {
  assert.equal(matchText(0), 'Nenhum município atende aos filtros');
  assert.equal(matchText(1), '1 município atende aos filtros');
  assert.equal(matchText(1234), '1.234 municípios atendem aos filtros');
});
