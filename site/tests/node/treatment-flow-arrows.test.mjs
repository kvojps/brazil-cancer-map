import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createTerritories } from '../../src/map/territories.ts';
import { drawTreatmentFlow } from '../../src/map/treatment-flow-arrows.ts';

/** Region A holds a1 and a2, region B holds b1; each place is one degree from the next. */
const REGIONS = { a1: 'A', a2: 'A', b1: 'B', c1: 'C' };
const PLACES = { a1: [0, 0], a2: [1, 0], b1: [10, 0], c1: [0, 10] };
const CENTERS = { A: [0.5, 0], B: [10, 0], C: [0, 10] };
const points = { regionOf: code => REGIONS[code], municipalityPoint: code => PLACES[code], regionPoint: region => CENTERS[region] };
const to = (municipality, percent, on_national_map = true) => ({ municipality, percent, on_national_map });
const REGIONAL = { origin: 'immediate_region', immediate_region: 'A' };
const flow = (regions, municipalities = {}) => ({
  cancer_type: 'all', municipalities,
  immediate_regions: Object.fromEntries(Object.entries(regions).map(([region, destinations]) => [region, { destinations, others: null }])),
});
const draw = (regions, { selection, municipalities } = {}) => drawTreatmentFlow({ flow: flow(regions, municipalities), points, selection });

test('an arrow leaves the center of the region for each destination marked for the map of Brazil', () => {
  const { arrows, markers } = draw({ A: [to('b1', 60), to('c1', 30), to('b1', 9, false)] });
  assert.deepEqual(arrows.map(({ region, destination, percent, from, to }) => ({ region, destination, percent, from, to })), [
    { region: 'A', destination: 'c1', percent: 30, from: [0.5, 0], to: [0, 10] },
    { region: 'A', destination: 'b1', percent: 60, from: [0.5, 0], to: [10, 0] },
  ], 'the main destinations last, on top of the others');
  assert.deepEqual(markers, []);
});

test('a destination in its own region is a marker on its city', () => {
  const { arrows, markers } = draw({ A: [to('a2', 80), to('b1', 20)] });
  assert.deepEqual(arrows.map(({ destination }) => destination), ['b1']);
  assert.deepEqual(markers.map(({ region, destination, percent, at }) => ({ region, destination, percent, at })),
    [{ region: 'A', destination: 'a2', percent: 80, at: [1, 0] }]);
});

test('an arrow knows whether its city also has a marker, which its head must not hide behind', () => {
  const { arrows } = draw({ A: [to('b1', 60), to('c1', 40)], B: [to('b1', 100)] });
  assert.deepEqual(arrows.map(({ destination, toMarker }) => [destination, toMarker]), [['c1', false], ['b1', true]]);
});

test('the larger the percentage, the thicker the arrow and the larger the marker', () => {
  const { arrows, markers } = draw({ A: [to('b1', 60), to('c1', 11), to('a1', 90), to('a2', 10)], C: [to('b1', 100)] });
  assert.deepEqual(arrows.map(({ percent }) => percent), [11, 60, 100]);
  assert.ok(arrows[0].width > 0 && arrows[0].width < arrows[1].width && arrows[1].width < arrows[2].width);
  assert.ok(markers[0].radius > 0 && markers[0].radius < markers[1].radius);
});

test('an arrow points along the straight line the map draws', () => {
  const { arrows } = draw({ A: [to('b1', 60)], B: [to('c1', 60)], C: [to('b1', 60)] });
  const bearing = Object.fromEntries(arrows.map(({ region, bearing }) => [region, bearing]));
  assert.equal(Math.round(bearing.A), 90, 'east, clockwise from north');
  assert.equal(Math.round(bearing.B), -45, 'northwest');
  assert.equal(Math.round(bearing.C), 135, 'southeast');
});

test('a selection keeps the arrows of Brazil and tells which ones are of its data', () => {
  const regions = { A: [to('b1', 60), to('a1', 40)], B: [to('c1', 50)] };
  const municipalities = { a1: REGIONAL, a2: { origin: 'municipality', destinations: [], others: null }, b1: { origin: 'insufficient' } };
  const selected = selection => {
    const { arrows, markers } = draw(regions, { selection, municipalities });
    assert.equal(arrows.length + markers.length, 3);
    return [...arrows, ...markers].filter(({ ofSelection }) => ofSelection).map(({ region, destination }) => `${region}→${destination}`);
  };
  assert.deepEqual(selected('a1'), ['A→b1', 'A→a1'], 'regional data');
  assert.deepEqual(selected('a2'), [], 'own data has other arrows than those of its region');
  assert.deepEqual(selected('b1'), []);
  assert.deepEqual(selected(undefined), []);
  assert.equal(draw(regions, { selection: 'a1', municipalities }).arrows.at(-1).region, 'A', 'its arrows on top');
});

const read = path => JSON.parse(readFileSync(new URL(`../../public/dados/${path}`, import.meta.url), 'utf8'));

test('every published destination marked for the map of Brazil is drawn, and only those', () => {
  const territories = createTerritories(read('municipalities.topojson'));
  for (const type of ['all', 'breast', 'cervix', 'prostate', 'colorectal', 'lung']) {
    const published = read(`treatment_flow/${type}.json`);
    const { arrows, markers } = drawTreatmentFlow({ flow: published, points: territories });
    const drawn = [...arrows, ...markers].map(({ region, destination }) => `${region}→${destination}`).sort();
    const marked = Object.entries(published.immediate_regions)
      .flatMap(([region, { destinations }]) => destinations.filter(entry => entry.on_national_map).map(entry => `${region}→${entry.municipality}`)).sort();
    assert.deepEqual(drawn, marked, type);
    assert.equal(new Set(drawn.map(pair => pair.split('→')[0])).size, Object.keys(published.immediate_regions).length, `${type}: no region with data is left out`);
  }
});
