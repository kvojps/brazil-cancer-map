import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createTerritories } from '../../../src/cancer/map/territories.ts';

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
  const read = path => JSON.parse(readFileSync(new URL(`../../../public/dados/${path}`, import.meta.url)));
  const territories = createTerritories(read('municipalities.topojson'));
  const points = geometry => geometry.coordinates.reduce((sum, line) => sum + line.length, 0);
  const all = points(territories.boundaries(undefined));
  const joined = points(territories.boundaries(read('map/within_60_days/all.json')));
  assert.ok(joined < all * 0.7, `${joined} of ${all} boundary points remain where 77% of the municipalities use regional data`);
});

const topology = JSON.parse(readFileSync(new URL('../../../public/dados/municipalities.topojson', import.meta.url), 'utf8'));
const listing = JSON.parse(readFileSync(new URL('../../../public/dados/municipalities.json', import.meta.url), 'utf8'));
const places = createTerritories(topology);
const codeOf = (name, uf) => listing.municipalities.find(place => place.name === name && place.uf === uf).code;

test('the documents of the Deslocamento join the same territories as the layer they share the origins with', () => {
  const read = path => JSON.parse(readFileSync(new URL(`../../../public/dados/${path}`, import.meta.url), 'utf8'));
  const territories = createTerritories(read('municipalities.topojson'));
  for (const type of ['all', 'lung']) {
    assert.deepEqual(territories.boundaries(read(`treatment_flow/${type}.json`)), territories.boundaries(read(`map/within_60_days/${type}.json`)), type);
  }
});

test('the point of a municipality falls on its mainland, not between it and its islands', () => {
  // Vitória includes Trindade, 1,100 km into the ocean: the middle of its box is at sea.
  const [longitude, latitude] = places.municipalityPoint(codeOf('Vitória', 'ES'));
  assert.ok(longitude > -40.4 && longitude < -40.2 && latitude > -20.4 && latitude < -20.2, `${longitude}, ${latitude}`);
  for (const { code, name, uf } of listing.municipalities) {
    const [x, y] = places.municipalityPoint(code);
    assert.ok(contains(places.territoryOf(code, { municipalities: {} }), [x, y]), `${name} (${uf}) contains its point`);
    if (name !== 'Fernando de Noronha') assert.ok(x < -34.7, `${name} (${uf}) is on the mainland`);
  }
});

test('the center of an immediate region falls inside one of its municipalities', () => {
  for (const [region, name] of Object.entries(listing.immediate_regions)) {
    const point = places.regionPoint(region);
    const members = listing.municipalities.filter(place => place.immediate_region === region);
    assert.ok(members.some(({ code }) => contains(places.territoryOf(code, { municipalities: {} }), point)), name);
  }
  assert.equal(places.regionPoint('000000'), undefined);
  assert.equal(places.municipalityPoint('000000'), undefined);
});

test('a municipality knows its immediate region', () => {
  const { code, immediate_region: region } = listing.municipalities.find(({ name }) => name === 'Recife');
  assert.equal(places.regionOf(code), region);
  assert.equal(places.regionOf('000000'), undefined);
});

/** Even-odd rule over every ring. */
function contains({ coordinates }, [x, y]) {
  let inside = false;
  for (const ring of coordinates.flat()) for (let i = 1; i < ring.length; i++) {
    const [[ax, ay], [bx, by]] = [ring[i - 1], ring[i]];
    if (ay > y !== by > y && x < ax + (y - ay) * (bx - ax) / (by - ay)) inside = !inside;
  }
  return inside;
}

test('a whole immediate region is outlined whatever data its municipalities use', () => {
  const { territories } = row(['A', 'immediate_region'], ['A', 'municipality'], ['B', 'insufficient']);
  assert.deepEqual(stretches(territories.regionOutline('A')), [[0, 2]]);
});

test('the land of a place leaves its islands out', () => {
  const { territories } = row(['A', 'municipality'], ['B', 'municipality'], ['A', 'municipality'], ['A', 'municipality']);
  assert.deepEqual(territories.municipalityLand('1'), [[1, 0], [2, 1]]);
  assert.deepEqual(territories.regionLand('A'), [[2, 0], [4, 1]], 'the largest of its two lands');
  assert.equal(territories.regionLand('C'), undefined);
});

test('the oceanic islands of Vitória do not stretch its land', () => {
  const territories = createTerritories(JSON.parse(readFileSync(new URL('../../../public/dados/municipalities.topojson', import.meta.url), 'utf8')));
  const [[west], [east]] = territories.municipalityLand('320530');
  assert.ok(west > -41 && east < -40, `${west} to ${east}`);
});

test('the arrows of a region leave from the point its published distances are measured from', () => {
  // The pipeline has its own copy of the rule (`_land_center`, in `pipeline/shared/territory.py`).
  const { immediate_regions: regions } = JSON.parse(readFileSync(new URL('../../../public/dados/treatment_flow/all.json', import.meta.url), 'utf8'));
  for (const [region, { destinations }] of Object.entries(regions)) for (const { municipality, distance_km } of destinations) {
    const shown = kilometres(places.regionPoint(region), centroid(places.territoryOf(municipality, { municipalities: {} })));
    assert.ok(Math.abs(shown - distance_km) < 0.051, `${listing.immediate_regions[region]} to ${municipality}: ${shown} instead of ${distance_km}`);
  }
});

/** The center of a municipality as the pipeline measures distances to it: the centroid of its largest land, even where it falls outside. */
function centroid({ coordinates }) {
  const measured = coordinates.map(([ring]) => {
    const [[x0, y0]] = ring;
    let area = 0, x = 0, y = 0;
    for (let i = 1; i < ring.length; i++) {
      const [[ax, ay], [bx, by]] = [ring[i - 1], ring[i]].map(([px, py]) => [px - x0, py - y0]);
      const cross = ax * by - bx * ay;
      area += cross; x += (ax + bx) * cross; y += (ay + by) * cross;
    }
    return { area: Math.abs(area), point: [x0 + x / (3 * area), y0 + y / (3 * area)] };
  });
  return measured.reduce((largest, land) => land.area > largest.area ? land : largest).point;
}

/** Great-circle distance, as in the pipeline. */
function kilometres([fromX, fromY], [toX, toY]) {
  const radians = degrees => degrees * Math.PI / 180;
  const angle = Math.sin(radians(toY - fromY) / 2) ** 2
    + Math.cos(radians(fromY)) * Math.cos(radians(toY)) * Math.sin(radians(toX - fromX) / 2) ** 2;
  return 6371.0088 * 2 * Math.asin(Math.sqrt(angle));
}
