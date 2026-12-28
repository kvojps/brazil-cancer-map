import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createTerritories } from '../../src/map/territories.ts';
import { drawTreatmentFlow, selectedFlow } from '../../src/map/treatment-flow-arrows.ts';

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
const to = (municipality, percent, on_national_map = true) => ({ municipality, percent, on_national_map });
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
/** The marks of a drawing by emphasis, as [from, to] and percentage. */
const marks = ({ arrows, markers }, emphasis) => [
  ...arrows.filter(mark => mark.emphasis === emphasis).map(({ from, to, percent }) => [from, to, percent]),
  ...markers.filter(mark => mark.emphasis === emphasis).map(({ at, percent }) => ['marker', at, percent]),
];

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

test('a municipality with its own data has arrows from it to every published destination, and the others fade', () => {
  const drawing = draw({ A: [to('b1', 60), to('a1', 40)], B: [to('c1', 50)] }, { selection: 'a1', municipalities: { a1: OWN([['b1', 70], ['a2', 20], ['c1', 3]]) } });
  assert.deepEqual(marks(drawing, 'highlighted'), [
    [[0, 0], [0, 10], 3], [[0, 0], [1, 0], 20], [[0, 0], [10, 0], 70],
  ], 'also below the 10% of the map of Brazil, and to a city of its own region');
  assert.deepEqual(marks(drawing, 'faded'), [[[10, 0], [0, 10], 50], [[0.5, 0], [10, 0], 60], ['marker', [0, 0], 40]]);
  assert.deepEqual(marks(drawing, 'normal'), []);
  assert.equal(drawing.region, undefined, 'only the municipality is outlined');
  assert.equal(drawing.arrows.at(-1).emphasis, 'highlighted', 'its arrows on top');
});

test('the municipality as its own destination is a marker on it', () => {
  const drawing = draw({}, { selection: 'a1', municipalities: { a1: OWN([['a1', 90], ['b1', 10]]) } });
  assert.deepEqual(marks(drawing, 'highlighted'), [[[0, 0], [10, 0], 10], ['marker', [0, 0], 90]]);
});

test('with regional data the arrows leave the center of the region, which is outlined whole', () => {
  const drawing = draw({ A: [to('b1', 60), to('a2', 30), to('c1', 5, false)], B: [to('c1', 50)] }, { selection: 'a1', municipalities: { a1: REGIONAL } });
  assert.deepEqual(marks(drawing, 'highlighted'), [[[0.5, 0], [0, 10], 5], [[0.5, 0], [10, 0], 60], ['marker', [1, 0], 30]]);
  assert.deepEqual(marks(drawing, 'faded'), [[[10, 0], [0, 10], 50]], 'the arrows of the region are not drawn twice');
  assert.equal(drawing.region, 'A');
});

test('a type without data for the municipality highlights the arrows of "Todos os cânceres" over those of the type', () => {
  const all = flow({ A: [to('c1', 100)] }, { a1: REGIONAL });
  const drawing = draw({ B: [to('c1', 50)] }, { selection: 'a1', municipalities: { a1: INSUFFICIENT }, all });
  assert.deepEqual(marks(drawing, 'highlighted'), [[[0.5, 0], [0, 10], 100]]);
  assert.deepEqual(marks(drawing, 'faded'), [[[10, 0], [0, 10], 50]]);
  assert.equal(drawing.region, 'A');
});

test('without data in either there is no arrow of the municipality, and clearing brings back those of Brazil', () => {
  const regions = { B: [to('c1', 50)] };
  const municipalities = { a1: INSUFFICIENT };
  const none = draw(regions, { selection: 'a1', municipalities });
  assert.deepEqual(marks(none, 'highlighted'), []);
  assert.equal(none.region, undefined);
  assert.deepEqual(marks(none, 'faded'), [[[10, 0], [0, 10], 50]]);
  assert.deepEqual(marks(draw(regions, { municipalities }), 'normal'), [[[10, 0], [0, 10], 50]]);
});

test('the map has to show the land of the origin and every published destination', () => {
  const municipalities = { a1: OWN([['b1', 70], ['a1', 30]]), a2: REGIONAL, b1: INSUFFICIENT };
  const chosen = flow({ A: [to('c1', 100, false)] }, municipalities);
  const extent = code => selectedFlow(code, { chosen, all: chosen }, points)?.extent;
  assert.deepEqual(extent('a1'), [[-.5, -.5], [.5, .5], [10, 0], [0, 0]]);
  assert.deepEqual(extent('a2'), [[0, -.5], [1, .5], [0, 10]]);
  assert.equal(extent('b1'), undefined);
});

const read = path => JSON.parse(readFileSync(new URL(`../../public/dados/${path}`, import.meta.url), 'utf8'));

test('every published destination marked for the map of Brazil is drawn, and only those', () => {
  const territories = createTerritories(read('municipalities.topojson'));
  for (const type of ['all', 'breast', 'cervix', 'prostate', 'colorectal', 'lung']) {
    const published = read(`treatment_flow/${type}.json`);
    const { arrows, markers } = drawTreatmentFlow({ flows: { chosen: published, all: published }, points: territories });
    const drawn = [...arrows, ...markers].map(({ region, destination }) => `${region}→${destination}`).sort();
    const marked = Object.entries(published.immediate_regions)
      .flatMap(([region, { destinations }]) => destinations.filter(entry => entry.on_national_map).map(entry => `${region}→${entry.municipality}`)).sort();
    assert.deepEqual(drawn, marked, type);
    assert.equal(new Set(drawn.map(pair => pair.split('→')[0])).size, Object.keys(published.immediate_regions).length, `${type}: no region with data is left out`);
  }
});

test('the percentage the legend gives for the map of Brazil is the one the pipeline marks from', () => {
  const legend = readFileSync(new URL('../../src/components/TrendLegend.astro', import.meta.url), 'utf8');
  const cut = Number(legend.match(/No mapa do Brasil, aparecem as cidades com (\d+)% ou mais/)[1]);
  const destinations = ['all', 'breast', 'cervix', 'prostate', 'colorectal', 'lung']
    .flatMap(type => Object.values(read(`treatment_flow/${type}.json`).immediate_regions).flatMap(region => region.destinations));
  const percents = marked => destinations.filter(entry => entry.on_national_map === marked).map(({ percent }) => percent);
  // The cut is exact and the published percentages are rounded, so one just below it reads the same.
  assert.equal(Math.min(...percents(true)), cut);
  assert.ok(Math.max(...percents(false)) <= cut);
});

test('every municipality with data has all its published destinations highlighted', () => {
  const territories = createTerritories(read('municipalities.topojson'));
  const all = read('treatment_flow/all.json');
  const chosen = read('treatment_flow/lung.json');
  for (const [code, entry] of Object.entries(all.municipalities)) {
    // One in ten keeps this fast; every origin is among them.
    if (Number(code) % 10) continue;
    const own = [chosen, all].map(({ municipalities, immediate_regions }) => municipalities[code].destinations ?? immediate_regions[municipalities[code].immediate_region]?.destinations).find(Boolean);
    const flowOfCode = selectedFlow(code, { chosen, all }, territories);
    if (!own) { assert.equal(flowOfCode, undefined, code); assert.equal(entry.origin, 'insufficient'); continue; }
    assert.deepEqual([...flowOfCode.arrows, ...flowOfCode.markers].map(({ destination }) => destination).sort(), own.map(({ municipality }) => municipality).sort(), code);
  }
});
