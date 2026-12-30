import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { matchingMunicipalities, matchText, NO_FILTERS, readFilters, regionalMatches, UFS, writeFilters } from '../../src/map/filters.ts';

const read = query => readFilters(new URLSearchParams(query), 'treatment_flow');
const written = (filters, mode = 'treatment_flow') => writeFilters({ ...NO_FILTERS, ...filters }, mode).toString();

test('the filters are written once each, in the order of the bands, and the defaults are omitted', () => {
  assert.equal(written({}), '');
  assert.equal(written({ bands: ['over_200', 'from_50_to_100'], uf: 'PE', noServiceNearby: true }),
    'faixa=50-100&faixa=mais-200&uf=PE&servico=sem-ate-50');
  assert.deepEqual(read('faixa=mais-200&faixa=ate-50&faixa=100-200&uf=PE&servico=sem-ate-50'),
    { bands: ['up_to_50', 'from_100_to_200', 'over_200'], uf: 'PE', noServiceNearby: true, ownDataOnly: false });
});

test('each invalid value is ignored alone, and a repeated band counts once', () => {
  assert.deepEqual(read('faixa=longe&faixa=50-100&faixa=50-100&faixa=toString&uf=XX&servico=1'), { bands: ['from_50_to_100'], uf: '', noServiceNearby: false, ownDataOnly: false });
  assert.deepEqual(read('faixa=&uf=pe&servico='), NO_FILTERS);
  assert.deepEqual(read(''), NO_FILTERS);
});

test('the UF belongs to every reading, and the band and the service only to the Deslocamento', () => {
  for (const mode of ['status', 'trend']) {
    assert.deepEqual(readFilters(new URLSearchParams('faixa=50-100&uf=PE&servico=sem-ate-50'), mode), { ...NO_FILTERS, uf: 'PE' });
    assert.deepEqual(readFilters(new URLSearchParams('uf=XX'), mode), NO_FILTERS);
    assert.equal(writeFilters({ ...NO_FILTERS, bands: ['over_200'], uf: 'PE', noServiceNearby: true }, mode, new URLSearchParams('faixa=50-100&uf=BA&theme=dark')).toString(), 'theme=dark&uf=PE');
    assert.equal(writeFilters(NO_FILTERS, mode, new URLSearchParams('uf=BA')).toString(), '');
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
const matching = (filters, from = { displacement: documents }) => {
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
  const without = { displacement: { ...documents, services: undefined } };
  assert.deepEqual(matching({ bands: ['from_50_to_100'], noServiceNearby: true }, without), ['2', '3']);
  assert.equal(matching({ noServiceNearby: true }, without), undefined);
});

test('in the readings with classes the UF asks for all its municipalities, whatever their data', () => {
  const entry = (origin, trend, status) => ({ origin, trend, status });
  const layer = { municipalities: { 1: entry('municipality', 'stable', 'reached'), 2: entry('immediate_region', 'worsening', 'below_25'), 3: entry('insufficient', null, null) } };
  for (const mode of ['status', 'trend']) {
    assert.deepEqual(matching({ uf: 'PE' }, { layer, mode }), ['2', '3', '4'], 'Dado insuficiente and a place without an entry included');
    assert.equal(matching({}, { layer, mode }), undefined);
  }
});

test('only the own data belongs to the readings with classes, and is written once, after the UF', () => {
  for (const mode of ['status', 'trend']) {
    assert.deepEqual(readFilters(new URLSearchParams('dado=municipio&uf=PE'), mode), { ...NO_FILTERS, uf: 'PE', ownDataOnly: true });
    assert.equal(written({ uf: 'PE', ownDataOnly: true }, mode), 'uf=PE&dado=municipio');
    for (const invalid of ['dado=', 'dado=regiao', 'dado=Municipio', 'dado=1']) {
      assert.deepEqual(readFilters(new URLSearchParams(`${invalid}&uf=PE`), mode), { ...NO_FILTERS, uf: 'PE' });
    }
  }
  assert.deepEqual(read('dado=municipio&uf=PE'), { ...NO_FILTERS, uf: 'PE' });
  assert.equal(written({ uf: 'PE', ownDataOnly: true }), 'uf=PE');
});

/** Own data in 1, 5 and 7, the last without a class for the adjustment that cannot be calculated; the region's in 2 and 6, the last alike; none in 3, and no entry for 4. */
const classed = () => {
  const entry = (origin, trend, status = null, adjustment_note = null) => ({ origin, trend, status, adjustment_note });
  const layer = { municipalities: {
    1: entry('municipality', 'stable', 'reached'), 2: entry('immediate_region', 'worsening', 'below_25'), 3: entry('insufficient', null),
    5: entry('municipality', 'worsening', 'below_25'), 6: entry('immediate_region', null, null, 'C55'), 7: entry('municipality', null, null, 'C55'),
  } };
  return { layer, places: [['1', 'BA'], ['2', 'PE'], ['3', 'PE'], ['4', 'PE'], ['5', 'PE'], ['6', 'PE'], ['7', 'PE']].map(([code, uf]) => ({ code, uf })) };
};

test('only the own data asks for the origin in the municipality and a result to show, and combines with the UF', () => {
  const { layer, places } = classed();
  for (const mode of ['status', 'trend']) {
    const matching = filters => [...matchingMunicipalities({ ...NO_FILTERS, ...filters }, { layer, mode }, places)];
    assert.deepEqual(matching({ ownDataOnly: true }), ['1', '5']);
    assert.deepEqual(matching({ ownDataOnly: true, uf: 'PE' }), ['5']);
    assert.deepEqual(matching({ ownDataOnly: true, uf: 'AC' }), []);
  }
  assert.equal(matching({ ownDataOnly: true }), undefined, 'the Deslocamento does not have it');
});

test('the ones that show the data of the region are counted among the matches, without the ones with no result', () => {
  const { layer } = classed();
  for (const mode of ['status', 'trend']) {
    assert.equal(regionalMatches(new Set(['1', '2', '3', '4', '6']), { layer, mode }), 1);
    assert.equal(regionalMatches(new Set(['1', '5']), { layer, mode }), 0);
  }
  assert.equal(regionalMatches(new Set(['2', '3']), { displacement: documents }), 0, 'the Deslocamento does not say it');
});

test('the count is a sentence', () => {
  assert.equal(matchText(0), 'Nenhum município atende aos filtros');
  assert.equal(matchText(1), '1 município atende aos filtros');
  assert.equal(matchText(1234), '1.234 municípios atendem aos filtros');
  assert.equal(matchText(1234, 1), '1.234 municípios atendem aos filtros; 1 mostra o dado da região');
  assert.equal(matchText(5571, 4273), '5.571 municípios atendem aos filtros; 4.273 mostram o dado da região');
});
