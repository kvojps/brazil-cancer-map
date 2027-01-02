import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { matchingMunicipalities, matchText, NO_FILTERS, readFilters, UFS, writeFilters } from '../../../src/cancer/map/filters.ts';

const read = query => readFilters(new URLSearchParams(query), 'treatment_flow');
const written = (filters, mode = 'treatment_flow') => writeFilters({ ...NO_FILTERS, ...filters }, mode).toString();

test('the filters are written once each, in the order of the bands, and the defaults are omitted', () => {
  assert.equal(written({}), '');
  assert.equal(written({ bands: ['over_200', 'from_50_to_100'], uf: 'PE', noServiceNearby: true }),
    'faixa=50-100&faixa=mais-200&uf=PE&servico=sem-ate-50');
  assert.deepEqual(read('faixa=mais-200&faixa=ate-50&faixa=100-200&uf=PE&servico=sem-ate-50'),
    { ...NO_FILTERS, bands: ['up_to_50', 'from_100_to_200', 'over_200'], uf: 'PE', noServiceNearby: true });
});

test('each invalid value is ignored alone, and a repeated band counts once', () => {
  assert.deepEqual(read('faixa=longe&faixa=50-100&faixa=50-100&faixa=toString&uf=XX&servico=1'), { ...NO_FILTERS, bands: ['from_50_to_100'] });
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

const CLASSES = {
  status: { 'menos-25': 'below_25', '25-50': 'from_25_to_50', '50-meta': 'from_50_to_reference', 'atingiu-meta': 'reached' },
  trend: { melhorando: 'improving', piorando: 'worsening', estavel: 'stable', 'sem-direcao-clara': 'no_clear_direction' },
};

test('each class of the Situação and of the Tendência has its name in the address, repeated and in the order of the legend', () => {
  for (const [mode, names] of Object.entries(CLASSES)) {
    for (const [param, state] of Object.entries(names)) {
      assert.deepEqual(readFilters(new URLSearchParams({ classe: param }), mode), { ...NO_FILTERS, classes: [state] });
      assert.equal(written({ classes: [state] }, mode), `classe=${param}`);
    }
  }
  assert.equal(written({ classes: ['reached', 'below_25'], uf: 'PE' }, 'status'), 'classe=menos-25&classe=atingiu-meta&uf=PE');
  assert.deepEqual(readFilters(new URLSearchParams('classe=sem-direcao-clara&classe=piorando'), 'trend').classes, ['worsening', 'no_clear_direction']);
});

test('each class that is invalid or of another reading is ignored alone', () => {
  const query = new URLSearchParams('classe=x&classe=menos-25&classe=menos-25&classe=piorando&classe=toString&classe=&classe=insufficient&uf=PE');
  assert.deepEqual(readFilters(query, 'status'), { ...NO_FILTERS, classes: ['below_25'], uf: 'PE' });
  assert.deepEqual(readFilters(query, 'trend'), { ...NO_FILTERS, classes: ['worsening'], uf: 'PE' });
  assert.deepEqual(readFilters(query, 'treatment_flow'), { ...NO_FILTERS, uf: 'PE' });
  assert.equal(writeFilters({ ...NO_FILTERS, classes: ['worsening', 'reached'] }, 'status', query).toString(), 'classe=atingiu-meta');
  assert.equal(writeFilters({ ...NO_FILTERS, classes: ['reached'] }, 'treatment_flow', query).toString(), '');
});

test('the UFs of the address are the ones of the published municipalities', () => {
  const { municipalities } = JSON.parse(readFileSync(new URL('../../../public/dados/municipalities.json', import.meta.url), 'utf8'));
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
const PLACES = [['1', 'BA'], ['2', 'PE'], ['3', 'PE'], ['4', 'PE']].map(([code, uf]) => ({ code, uf }));
const matching = (filters, from = { displacement: documents }) => {
  const matches = matchingMunicipalities({ ...NO_FILTERS, ...filters }, from, PLACES);
  return matches && [...matches.codes];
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

/** Own data in 1, the region's in 2, Dado insuficiente in 3 and no entry for 4. */
const layer = { municipalities: {
  1: { origin: 'municipality', trend: 'stable', status: 'reached' },
  2: { origin: 'immediate_region', trend: 'worsening', status: 'below_25' },
  3: { origin: 'insufficient', trend: null, status: null },
} };

test('in the readings with classes the UF asks for all its municipalities, whatever their data', () => {
  for (const mode of ['status', 'trend']) {
    assert.deepEqual(matching({ uf: 'PE' }, { layer, mode }), ['2', '3', '4'], 'Dado insuficiente and a place without an entry included');
    assert.equal(matching({}, { layer, mode }), undefined);
  }
});

test('one or more classes add up, combine with the UF, and Dado insuficiente matches none of them', () => {
  const [status, trend] = ['status', 'trend'].map(mode => filters => matching(filters, { layer, mode }));
  assert.deepEqual(status({ classes: ['below_25'] }), ['2']);
  assert.deepEqual(status({ classes: ['below_25', 'reached'] }), ['1', '2']);
  assert.deepEqual(status({ classes: ['below_25', 'reached'], uf: 'PE' }), ['2']);
  assert.deepEqual(status({ classes: ['from_25_to_50'] }), []);
  assert.deepEqual(status({ classes: Object.values(CLASSES.status) }), ['1', '2'], 'every class is not the same as no class');
  assert.deepEqual(trend({ classes: ['worsening'] }), ['2']);
  assert.deepEqual(trend({ classes: Object.values(CLASSES.trend) }), ['1', '2']);
  assert.equal(matching({ classes: ['below_25'] }), undefined, 'the Deslocamento has no classes');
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
    const matching = filters => [...matchingMunicipalities({ ...NO_FILTERS, ...filters }, { layer, mode }, places).codes];
    assert.deepEqual(matching({ ownDataOnly: true }), ['1', '5']);
    assert.deepEqual(matching({ ownDataOnly: true, uf: 'PE' }), ['5']);
    assert.deepEqual(matching({ ownDataOnly: true, uf: 'AC' }), []);
  }
  assert.equal(matching({ ownDataOnly: true }), undefined, 'the Deslocamento does not have it');
});

test('the class, the UF and only the own data combine, in the address and in what matches', () => {
  const { layer, places } = classed();
  for (const [mode, param, state] of [['status', 'menos-25', 'below_25'], ['trend', 'piorando', 'worsening']]) {
    const filters = { ...NO_FILTERS, classes: [state], uf: 'PE', ownDataOnly: true };
    const query = `classe=${param}&uf=PE&dado=municipio`;
    assert.equal(written(filters, mode), query);
    assert.deepEqual(readFilters(new URLSearchParams(query), mode), filters);
    const matching = filters => [...matchingMunicipalities({ ...NO_FILTERS, ...filters }, { layer, mode }, places).codes];
    assert.deepEqual(matching({ classes: [state] }), ['2', '5']);
    assert.deepEqual(matching(filters), ['5']);
    assert.deepEqual(matching({ ...filters, uf: 'BA' }), []);
  }
});

test('the ones that show the data of the region are counted among the matches, the ones with no class to show included', () => {
  const { layer, places } = classed();
  const regional = (filters, content, all) => matchingMunicipalities({ ...NO_FILTERS, ...filters }, content, all).regional;
  for (const mode of ['status', 'trend']) {
    assert.equal(regional({ uf: 'PE' }, { layer, mode }, places), 2);
    assert.equal(regional({ uf: 'BA' }, { layer, mode }, places), 0);
    assert.equal(regional({ uf: 'PE', ownDataOnly: true }, { layer, mode }, places), 0);
  }
  // 2 and 3 show the data of the region there.
  assert.equal(regional({ uf: 'PE' }, { displacement: documents }, PLACES), 0, 'the Deslocamento does not say it');
});

test('the count is a sentence', () => {
  const text = (count, regional = 0) => matchText({ codes: new Set(Array(count).keys()), regional });
  assert.equal(text(0), 'Nenhum município atende aos filtros');
  assert.equal(text(1), '1 município atende aos filtros');
  assert.equal(text(1234), '1.234 municípios atendem aos filtros');
  assert.equal(text(1234, 1), '1.234 municípios atendem aos filtros; 1 mostra o dado da região');
  assert.equal(text(5571, 4273), '5.571 municípios atendem aos filtros; 4.273 mostram o dado da região');
});
