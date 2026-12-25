import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createTerritories } from '../../src/map/territories.ts';

/**
 * A row of unit squares, west to east, sharing the edge at each whole x. Each
 * municipality is [immediate region, origin, result?]; its code is its position.
 */
function row(...municipalities) {
  const count = municipalities.length;
  const upright = Array.from({ length: count + 1 }, (_, x) => [[x, 0], [x, 1]]);
  const tops = municipalities.map((_, x) => [[x, 1], [x + 1, 1]]);
  const bottoms = municipalities.map((_, x) => [[x + 1, 0], [x, 0]]);
  const mesh = {
    type: 'Topology',
    arcs: [...upright, ...tops, ...bottoms],
    objects: { municipalities: { type: 'GeometryCollection', geometries: municipalities.map(([region], x) => ({
      type: 'Polygon',
      properties: { CD_MUN: String(x), CD_RGI: region },
      arcs: [[x, count + 1 + x, ~(x + 1), 2 * count + 1 + x]],
    })) } },
  };
  const layer = { municipalities: Object.fromEntries(municipalities.map(([, origin, result = { trend: 'stable', status: null }], x) =>
    [String(x), { origin, trend: null, status: null, ...(origin === 'insufficient' ? {} : result) }])) };
  return { territories: createTerritories(mesh), layer };
}

/** Where a boundary crosses the row, from west to east, coastline included. */
const boundariesAt = geometry => geometry.coordinates
  .flatMap(line => line.slice(1).flatMap((point, i) => point[0] === line[i][0] ? [point[0]] : []))
  .sort((a, b) => a - b);

/** The stretches of the row a territory covers, as [west, east]. */
const stretches = geometry => geometry.coordinates
  .map(([ring]) => [Math.min(...ring.map(([x]) => x)), Math.max(...ring.map(([x]) => x))])
  .sort((a, b) => a[0] - b[0]);

test('neighbours with the data of the same immediate region have no boundary between them', () => {
  const { territories, layer } = row(['A', 'immediate_region'], ['A', 'immediate_region']);
  assert.deepEqual(boundariesAt(territories.boundaries(layer)), [0, 2]);
});

test('different immediate regions keep their boundary, even with the same class', () => {
  const { territories, layer } = row(['A', 'immediate_region'], ['B', 'immediate_region']);
  assert.deepEqual(boundariesAt(territories.boundaries(layer)), [0, 1, 2]);
});

test('own data and insufficient data keep every boundary inside the region', () => {
  for (const origin of ['municipality', 'insufficient']) {
    const { territories, layer } = row(['A', 'immediate_region'], ['A', origin], ['A', origin], ['A', 'immediate_region']);
    assert.deepEqual(boundariesAt(territories.boundaries(layer)), [0, 1, 2, 3, 4], origin);
  }
});

test('a region whose adjustment cannot be computed has no data to share', () => {
  const none = { trend: null, status: null };
  const { territories, layer } = row(['A', 'immediate_region', none], ['A', 'immediate_region', none]);
  assert.deepEqual(boundariesAt(territories.boundaries(layer)), [0, 1, 2]);
  assert.deepEqual(stretches(territories.territoryOf('0', layer)), [[0, 1]]);
});

test('a Situação without Tendência is regional data all the same', () => {
  const status = { trend: null, status: 'below_25' };
  const { territories, layer } = row(['A', 'immediate_region', status], ['A', 'immediate_region', status]);
  assert.deepEqual(boundariesAt(territories.boundaries(layer)), [0, 2]);
});

test('without a layer every municipality keeps its boundary', () => {
  const { territories } = row(['A', 'immediate_region'], ['A', 'immediate_region']);
  assert.deepEqual(boundariesAt(territories.boundaries(undefined)), [0, 1, 2]);
});

test('the territory of regional data is every municipality that shares it, near or apart', () => {
  const { territories, layer } = row(['A', 'immediate_region'], ['A', 'immediate_region'], ['A', 'municipality'],
    ['A', 'immediate_region'], ['B', 'immediate_region']);
  const territory = territories.territoryOf('0', layer);
  assert.deepEqual(stretches(territory), [[0, 2], [3, 4]]);
  assert.deepEqual(stretches(territories.territoryOf('3', layer)), [[0, 2], [3, 4]]);
});

test('the territory of own or insufficient data is the municipality alone', () => {
  for (const origin of ['municipality', 'insufficient']) {
    const { territories, layer } = row(['A', 'immediate_region'], ['A', origin], ['A', origin]);
    assert.deepEqual(stretches(territories.territoryOf('1', layer)), [[1, 2]], origin);
  }
});

test('each layer redraws the territories from its own origins', () => {
  const { territories, layer } = row(['A', 'immediate_region'], ['A', 'immediate_region']);
  const { layer: other } = row(['A', 'municipality'], ['A', 'immediate_region']);
  assert.deepEqual(boundariesAt(territories.boundaries(layer)), [0, 2]);
  assert.deepEqual(boundariesAt(territories.boundaries(other)), [0, 1, 2]);
  assert.deepEqual(stretches(territories.territoryOf('1', other)), [[1, 2]]);
});

test('the published mesh and origins are enough to join the small municipalities of a region', () => {
  const read = path => JSON.parse(readFileSync(new URL(`../../public/dados/${path}`, import.meta.url)));
  const territories = createTerritories(read('municipalities.topojson'));
  const points = geometry => geometry.coordinates.reduce((sum, line) => sum + line.length, 0);
  const all = points(territories.boundaries(undefined));
  const joined = points(territories.boundaries(read('map/within_60_days/all.json')));
  assert.ok(joined < all * 0.7, `${joined} of ${all} boundary points remain where 77% of the municipalities use regional data`);
});
