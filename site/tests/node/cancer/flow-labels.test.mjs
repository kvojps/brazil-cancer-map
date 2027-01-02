import assert from 'node:assert/strict';
import { test } from 'node:test';
import { placeLabels } from '../../../src/cancer/map/flow-labels.ts';

const AREA = { left: 0, top: 0, right: 400, bottom: 300 };
const label = (x, y) => ({ at: { x, y }, width: 100, height: 20 });
const boxes = (labels, places) => places.map((place, i) => place && ({ left: place.x, top: place.y, right: place.x + labels[i].width, bottom: place.y + labels[i].height }));
const overlap = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

test('a label alone stands to the right of its city, at mid height', () => {
  const [place] = placeLabels([label(100, 100)], AREA);
  assert.equal(place.y, 90);
  assert.ok(place.x > 100 && place.x < 120);
});

test('near the edge of the map a label turns inwards', () => {
  const labels = [label(390, 150), label(200, 5), label(5, 295)];
  for (const box of boxes(labels, placeLabels(labels, AREA))) {
    assert.ok(box.left >= AREA.left && box.right <= AREA.right && box.top >= AREA.top && box.bottom <= AREA.bottom, JSON.stringify(box));
  }
});

test('labels of neighbouring cities cover neither each other nor the cities', () => {
  const labels = [label(200, 150), label(212, 150), label(206, 160), label(200, 140)];
  const placed = boxes(labels, placeLabels(labels, AREA));
  for (const [i, a] of placed.entries()) {
    assert.ok(a, `label ${i}`);
    for (const b of placed.slice(i + 1)) assert.equal(overlap(a, b), false);
    for (const { at } of labels) assert.equal(overlap(a, { left: at.x - 1, right: at.x + 1, top: at.y - 1, bottom: at.y + 1 }), false);
  }
});

test('a label keeps out of what floats over the map', () => {
  const legend = { left: 105, top: 60, right: 260, bottom: 140 };
  const [box] = boxes([label(100, 100)], placeLabels([label(100, 100)], AREA, [legend]));
  assert.equal(overlap(box, legend), false);
});

test('without room the first labels stay and the others leave, and so does one of a city out of the map or covered', () => {
  const small = { left: 0, top: 0, right: 130, bottom: 24 };
  assert.deepEqual(placeLabels([label(10, 12), label(12, 12)], small).map(Boolean), [true, false]);
  assert.deepEqual(placeLabels([label(-20, 100)], AREA), [undefined]);
  assert.deepEqual(placeLabels([label(100, 280)], AREA, [{ left: 0, top: 260, right: 400, bottom: 300 }]), [undefined]);
});
