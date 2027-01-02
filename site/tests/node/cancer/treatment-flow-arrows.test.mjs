import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createTerritories } from '../../../src/cancer/map/territories.ts';
import { drawTreatmentFlow } from '../../../src/cancer/map/treatment-flow-arrows.ts';

/** Region A holds a1 and a2, region B holds b1; each place is one degree from the next. */
const REGIONS = { a1: 'A', a2: 'A', b1: 'B', c1: 'C' };
const PLACES = { a1: [0, 0], a2: [1, 0], b1: [10, 0], c1: [0, 10] };
const CENTERS = { A: [0.5, 0], B: [10, 0], C: [0, 10] };
/** The land around a point, half a degree on each side. */
const land = ([x, y]) => [[x - .5, y - .5], [x + .5, y + .5]];
const points = {
  regionOf: code => REGIONS[code], municipalityPoint: code => PLACES[code], regionPoint: region => CENTERS[region],
  municipalityLand: code => land(PLACES[code]), regionLand: region => land(CENTERS[region]),
};
const to = (municipality, percent) => ({ municipality, percent });
const REGIONAL = { origin: 'immediate_region', immediate_region: 'A' };
const flow = (regions, municipalities = {}) => ({
  cancer_type: 'all', municipalities,
  immediate_regions: Object.fromEntries(Object.entries(regions).map(([region, destinations]) => [region, { destinations, others: null }])),
});
const draw = (regions, { selection, municipalities, all } = {}) => {
  const chosen = flow(regions, municipalities);
  return drawTreatmentFlow({ flows: { chosen, all: all ?? chosen }, points, selection });
};
const OWN = destinations => ({ origin: 'municipality', destinations: destinations.map(([municipality, percent]) => ({ municipality, percent })), others: null });
const INSUFFICIENT = { origin: 'insufficient' };
/** The marks of a drawing, as [from, to] and percentage. */
const marks = ({ arrows, markers }) => [
  ...arrows.map(({ from, to, percent }) => [from, to, percent]), ...markers.map(({ at, percent }) => ['marker', at, percent]),
];

test('without a selection the map has no arrows nor markers', () => {
  assert.equal(draw({ A: [to('b1', 60), to('a1', 40)], B: [to('c1', 50)] }, { municipalities: { a1: OWN([['b1', 70]]) } }), undefined);
});

test('a municipality with its own data has arrows from it to every published destination, and no other place has any', () => {
  const drawing = draw({ A: [to('b1', 60), to('a1', 40)], B: [to('c1', 50)] }, { selection: 'a1', municipalities: { a1: OWN([['b1', 70], ['a2', 20], ['c1', 3]]) } });
  assert.deepEqual(marks(drawing), [
    [[0, 0], [0, 10], 3], [[0, 0], [1, 0], 20], [[0, 0], [10, 0], 70],
  ], 'also to a city of its own region, the main destinations last, on top of the others');
  assert.equal(drawing.region, undefined, 'only the municipality is outlined');
});

test('the municipality as its own destination is a marker on it', () => {
  const drawing = draw({}, { selection: 'a1', municipalities: { a1: OWN([['a1', 90], ['b1', 10]]) } });
  assert.deepEqual(marks(drawing), [[[0, 0], [10, 0], 10], ['marker', [0, 0], 90]]);
});

test('with regional data the arrows leave the center of the region, which is outlined whole', () => {
  const drawing = draw({ A: [to('b1', 60), to('a2', 30), to('c1', 5)], B: [to('c1', 50)] }, { selection: 'a1', municipalities: { a1: REGIONAL } });
  assert.deepEqual(marks(drawing), [[[0.5, 0], [0, 10], 5], [[0.5, 0], [10, 0], 60], ['marker', [1, 0], 30]]);
  assert.equal(drawing.region, 'A');
});

test('a type without data for the municipality draws the arrows of "Todos os cânceres"', () => {
  const all = flow({ A: [to('c1', 100)] }, { a1: REGIONAL });
  const drawing = draw({ B: [to('c1', 50)] }, { selection: 'a1', municipalities: { a1: INSUFFICIENT }, all });
  assert.deepEqual(marks(drawing), [[[0.5, 0], [0, 10], 100]]);
  assert.equal(drawing.region, 'A');
});

test('without data in either type a selection has no arrow', () => {
  assert.equal(draw({ B: [to('c1', 50)] }, { selection: 'a1', municipalities: { a1: INSUFFICIENT } }), undefined);
});

test('the larger the percentage, the thicker the arrow and the larger the marker', () => {
  const { arrows, markers } = draw({ A: [to('b1', 60), to('c1', 11), to('a1', 90), to('a2', 10)] }, { selection: 'a1', municipalities: { a1: REGIONAL } });
  assert.ok(arrows[0].width > 0 && arrows[0].width < arrows[1].width);
  assert.ok(markers[0].radius > 0 && markers[0].radius < markers[1].radius);
});

test('an arrow points along the straight line the map draws', () => {
  const bearing = (origin, destination) => {
    const [arrow] = draw({}, { selection: origin, municipalities: { [origin]: OWN([[destination, 60]]) } }).arrows;
    return Math.round(arrow.bearing);
  };
  assert.equal(bearing('a1', 'b1'), 90, 'east, clockwise from north');
  assert.equal(bearing('b1', 'c1'), -45, 'northwest');
  assert.equal(bearing('c1', 'b1'), 135, 'southeast');
});

test('the map has to show the land of the origin and every published destination', () => {
  const municipalities = { a1: OWN([['b1', 70], ['a1', 30]]), a2: REGIONAL };
  const extent = selection => draw({ A: [to('c1', 100)] }, { selection, municipalities }).extent;
  assert.deepEqual(extent('a1'), [[-.5, -.5], [.5, .5], [10, 0], [0, 0]]);
  assert.deepEqual(extent('a2'), [[0, -.5], [1, .5], [0, 10]]);
});

const read = path => JSON.parse(readFileSync(new URL(`../../../public/dados/${path}`, import.meta.url), 'utf8'));

test('every municipality with data has all its published destinations drawn', () => {
  const territories = createTerritories(read('municipalities.topojson'));
  const all = read('treatment_flow/all.json');
  const chosen = read('treatment_flow/lung.json');
  for (const [code, entry] of Object.entries(all.municipalities)) {
    // One in ten keeps this fast; every origin is among them.
    if (Number(code) % 10) continue;
    const own = [chosen, all].map(({ municipalities, immediate_regions }) => municipalities[code].destinations ?? immediate_regions[municipalities[code].immediate_region]?.destinations).find(Boolean);
    const flowOfCode = drawTreatmentFlow({ flows: { chosen, all }, points: territories, selection: code });
    if (!own) { assert.equal(flowOfCode, undefined, code); assert.equal(entry.origin, 'insufficient'); continue; }
    assert.deepEqual([...flowOfCode.arrows, ...flowOfCode.markers].map(({ destination }) => destination).sort(), own.map(({ municipality }) => municipality).sort(), code);
  }
});
