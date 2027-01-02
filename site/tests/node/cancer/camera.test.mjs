import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMapCamera, createViewMemory } from '../../../src/cancer/map/camera.ts';

/** A renderer that records what the camera asked of it; `visible` stands for a map that takes up space. */
function fakeRenderer({ visible = true } = {}) {
  const calls = [];
  return {
    calls,
    visible,
    isVisible() { return this.visible; },
    frameCountry() { calls.push(['frameCountry']); },
    resetCountry() { calls.push(['resetCountry']); },
    focusMunicipality(code, options) { calls.push(['focus', code, options]); },
    showsDestinations() { return false; },
    highlightMunicipality(code) { calls.push(['highlight', code]); },
    clearMunicipality() { calls.push(['clear']); },
  };
}

const FRAME = { preserveCamera: false, revealOutside: false };
const PRESERVE = { preserveCamera: true, revealOutside: false };

test('the first layer frames the country once, and a second layer does not frame it again', () => {
  const camera = createMapCamera();
  const renderer = fakeRenderer();
  camera.attach(renderer);
  renderer.calls.length = 0;
  camera.layerShown(true);
  camera.layerShown(false);
  camera.layerShown(true);
  assert.deepEqual(renderer.calls, [['frameCountry']]);
});

test('the country waits for a visible map with no municipality selected', () => {
  const camera = createMapCamera();
  const renderer = fakeRenderer({ visible: false });
  camera.layerShown(true);
  camera.attach(renderer);
  renderer.calls.length = 0;
  camera.mapResized();
  assert.deepEqual(renderer.calls, [], 'the list view hides the map');
  renderer.visible = true;
  camera.mapResized();
  assert.deepEqual(renderer.calls, [['frameCountry']], 'the map that shows again frames the country');

  const selected = createMapCamera();
  const other = fakeRenderer();
  selected.attach(other);
  selected.select('261160');
  other.calls.length = 0;
  selected.layerShown(true);
  selected.mapResized();
  assert.deepEqual(other.calls, [], 'a selected municipality replaces the country');
});

test('a selection made before the map exists frames the municipality once it is attached', () => {
  const camera = createMapCamera();
  camera.layerShown(true);
  camera.select('261160');
  const renderer = fakeRenderer();
  camera.attach(renderer);
  camera.layerShown(true);
  assert.deepEqual(renderer.calls, [['focus', '261160', FRAME]]);
});

test('a gesture before the map exists leaves the camera alone once it is attached', () => {
  const camera = createMapCamera();
  camera.layerShown(true);
  camera.select('261160');
  camera.userTookOver();
  const renderer = fakeRenderer();
  camera.attach(renderer);
  camera.layerShown(true);
  camera.mapResized();
  assert.deepEqual(renderer.calls, [['highlight', '261160']]);
});

test('a gesture with an arrival pending cancels it, and selecting another municipality arrives again', () => {
  const camera = createMapCamera();
  camera.select('261160');
  camera.userTookOver();
  camera.select('240810');
  const renderer = fakeRenderer();
  camera.attach(renderer);
  assert.deepEqual(renderer.calls, [['focus', '240810', FRAME]]);

  const late = createMapCamera();
  late.select('261160');
  late.userTookOver();
  late.select('261160');
  const lateRenderer = fakeRenderer();
  late.attach(lateRenderer);
  assert.deepEqual(lateRenderer.calls, [['highlight', '261160']], 'the same municipality keeps the gesture');
});

test('the logo frames the country again even with an arrival pending, and the old arrival never happens (#48)', () => {
  const camera = createMapCamera();
  camera.layerShown(true);
  camera.select('261160');
  camera.userTookOver();
  camera.clear();
  camera.resetCountry();
  const renderer = fakeRenderer();
  camera.attach(renderer);
  assert.deepEqual(renderer.calls, [['clear'], ['frameCountry']], 'the reset restores the arrival of the country');

  const hidden = fakeRenderer({ visible: false });
  const attached = createMapCamera();
  attached.attach(hidden);
  attached.layerShown(true);
  attached.select('261160');
  hidden.calls.length = 0;
  attached.clear();
  attached.resetCountry();
  hidden.visible = true;
  attached.mapResized();
  attached.mapResized();
  assert.deepEqual(hidden.calls, [['clear'], ['resetCountry'], ['resetCountry']], 'the hidden selection is not framed afterwards');
});

test('a selection that preserves the camera only reveals the municipality', () => {
  const camera = createMapCamera();
  const renderer = fakeRenderer();
  camera.attach(renderer);
  renderer.calls.length = 0;
  camera.select('261160', { preserveCamera: true });
  assert.deepEqual(renderer.calls, [['focus', '261160', PRESERVE]]);
});

test('a selection on a hidden map is framed when the map shows again', () => {
  const camera = createMapCamera();
  const renderer = fakeRenderer({ visible: false });
  camera.attach(renderer);
  camera.layerShown(true);
  renderer.calls.length = 0;
  camera.select('261160');
  camera.mapResized();
  renderer.visible = true;
  camera.mapResized();
  camera.mapResized();
  assert.deepEqual(renderer.calls, [
    ['focus', '261160', FRAME],
    ['focus', '261160', { preserveCamera: false, revealOutside: true }],
  ]);
});

test('a layout change reveals the selected municipality preserving the camera, unless the sheet covers the map', () => {
  const camera = createMapCamera();
  const renderer = fakeRenderer();
  camera.layoutChanged();
  camera.attach(renderer);
  camera.layoutChanged();
  camera.select('261160');
  renderer.calls.length = 0;
  camera.sheetChanged('open');
  camera.layoutChanged();
  camera.sheetChanged('none');
  renderer.visible = false;
  camera.layoutChanged();
  renderer.visible = true;
  camera.layoutChanged();
  camera.sheetChanged('collapsed');
  camera.layoutChanged();
  assert.deepEqual(renderer.calls, [['focus', '261160', PRESERVE], ['focus', '261160', PRESERVE]]);
});

test('clearing the selection removes the outline without moving the camera', () => {
  const camera = createMapCamera();
  const renderer = fakeRenderer();
  camera.attach(renderer);
  camera.layerShown(true);
  camera.select('261160');
  renderer.calls.length = 0;
  camera.clear();
  camera.layerShown(true);
  camera.mapResized();
  camera.layoutChanged();
  assert.deepEqual(renderer.calls, [['clear']]);
});

test('a second renderer after a failure receives the current state without reopening a cancelled arrival (#49)', () => {
  const camera = createMapCamera();
  camera.layerShown(true);
  camera.attach(fakeRenderer());
  camera.select('261160');
  camera.userTookOver();
  const second = fakeRenderer();
  camera.attach(second);
  camera.layerShown(true);
  camera.mapResized();
  assert.deepEqual(second.calls, [['highlight', '261160']]);

  const fresh = createMapCamera();
  fresh.layerShown(true);
  fresh.attach(fakeRenderer());
  fresh.select('261160', { preserveCamera: true });
  const next = fakeRenderer();
  fresh.attach(next);
  assert.deepEqual(next.calls, [['focus', '261160', PRESERVE]], 'an arrival still allowed reaches the new map');
});

test('the logo frames the country even while a municipality is still selected', () => {
  const camera = createMapCamera();
  const renderer = fakeRenderer();
  camera.attach(renderer);
  camera.layerShown(true);
  camera.select('261160');
  renderer.calls.length = 0;
  camera.resetCountry();
  camera.mapResized();
  camera.layerShown(true);
  assert.deepEqual(renderer.calls, [['resetCountry']], 'the selected municipality is not framed again after the reset');
});

test('an open sheet defers the framing until it comes down', () => {
  const camera = createMapCamera();
  const renderer = fakeRenderer();
  camera.attach(renderer);
  renderer.calls.length = 0;
  camera.sheetChanged('open');
  camera.select('261160');
  camera.sheetChanged('open');
  assert.deepEqual(renderer.calls, [], 'the open sheet covers the municipality');
  camera.sheetChanged('collapsed');
  camera.sheetChanged('collapsed');
  assert.deepEqual(renderer.calls, [['focus', '261160', FRAME]]);
});

test('the rendered summary frames the municipality again above the collapsed sheet, once per selection', () => {
  const camera = createMapCamera();
  const renderer = fakeRenderer();
  camera.attach(renderer);
  renderer.calls.length = 0;
  camera.sheetChanged('collapsed');
  camera.select('261160');
  camera.summaryRendered();
  camera.summaryRendered();
  assert.deepEqual(renderer.calls, [['focus', '261160', FRAME], ['focus', '261160', FRAME]]);

  const opened = createMapCamera();
  const behind = fakeRenderer();
  opened.attach(behind);
  behind.calls.length = 0;
  opened.sheetChanged('collapsed');
  opened.select('261160');
  opened.sheetChanged('open');
  opened.summaryRendered();
  opened.sheetChanged('collapsed');
  assert.deepEqual(behind.calls, [['focus', '261160', FRAME], ['focus', '261160', FRAME]], 'a summary that opens the sheet waits for it to collapse');

  const desktop = createMapCamera();
  const wide = fakeRenderer();
  desktop.attach(wide);
  wide.calls.length = 0;
  desktop.select('261160');
  desktop.summaryRendered();
  assert.deepEqual(wide.calls, [['focus', '261160', FRAME]], 'a summary in the page flow does not move the camera');
});

test('a gesture cancels the summary framing, and retrying the profile frames when the summary appears', () => {
  const camera = createMapCamera();
  const renderer = fakeRenderer();
  camera.attach(renderer);
  camera.sheetChanged('collapsed');
  camera.select('261160');
  renderer.calls.length = 0;
  camera.userTookOver();
  camera.summaryRendered();
  assert.deepEqual(renderer.calls, [], 'the user already moved the map');

  // Pressing the retry button is itself a gesture.
  camera.userTookOver();
  camera.summaryReloading();
  camera.summaryRendered();
  assert.deepEqual(renderer.calls, [['focus', '261160', FRAME]]);
});

test('a gesture while the sheet is open keeps the arrival that waits for it, since closing the sheet takes a gesture', () => {
  const camera = createMapCamera();
  const renderer = fakeRenderer();
  camera.attach(renderer);
  renderer.calls.length = 0;
  camera.sheetChanged('open');
  camera.select('261160');
  camera.userTookOver();
  camera.summaryRendered();
  assert.deepEqual(renderer.calls, []);
  camera.sheetChanged('collapsed');
  assert.deepEqual(renderer.calls, [['focus', '261160', FRAME]]);

  const late = createMapCamera();
  late.layerShown(true);
  late.sheetChanged('open');
  late.select('261160');
  late.userTookOver();
  const map = fakeRenderer();
  late.attach(map);
  late.mapResized();
  assert.deepEqual(map.calls, [['highlight', '261160']], 'a map that loads behind the open sheet does not move');
  late.sheetChanged('collapsed');
  assert.deepEqual(map.calls, [['highlight', '261160'], ['focus', '261160', FRAME]]);
});

test('restoring the municipality already selected does not move the camera', () => {
  const camera = createMapCamera();
  const renderer = fakeRenderer();
  camera.attach(renderer);
  camera.select('261160', { preserveCamera: true });
  renderer.calls.length = 0;
  camera.select('261160');
  assert.deepEqual(renderer.calls, []);
});

test('clearing or resetting drops the arrival that waits for the sheet', () => {
  const cleared = createMapCamera();
  const renderer = fakeRenderer();
  cleared.attach(renderer);
  cleared.sheetChanged('open');
  cleared.select('261160');
  renderer.calls.length = 0;
  cleared.clear();
  cleared.sheetChanged('collapsed');
  cleared.summaryRendered();
  assert.deepEqual(renderer.calls, [['clear']]);

  const reset = createMapCamera();
  const country = fakeRenderer();
  reset.attach(country);
  reset.sheetChanged('open');
  reset.select('261160');
  country.calls.length = 0;
  reset.resetCountry();
  reset.sheetChanged('collapsed');
  reset.summaryRendered();
  assert.deepEqual(country.calls, [['resetCountry']], 'the old arrival does not move the camera after the logo (#48)');
});

test('choosing the municipality already selected on the map keeps the camera for its later framing', () => {
  const camera = createMapCamera();
  const renderer = fakeRenderer();
  camera.attach(renderer);
  camera.sheetChanged('collapsed');
  camera.select('261160');
  renderer.calls.length = 0;
  camera.select('261160', { preserveCamera: true });
  camera.select('261160');
  camera.summaryRendered();
  assert.deepEqual(renderer.calls, [['focus', '261160', PRESERVE]], 'a restore without intent keeps the click on the map');

  camera.select('261160', { preserveCamera: false });
  camera.summaryReloading();
  camera.summaryRendered();
  assert.deepEqual(renderer.calls.at(-1), ['focus', '261160', FRAME], 'the search frames the same municipality again');
});

test('a selection comes back to the view it had at each canvas size', () => {
  const memory = createViewMemory();
  const portrait = { center: [-49.6, -15.3], zoom: 7, covered: true };
  const landscape = { center: [-49, -15], zoom: 7, covered: false };
  memory.settle('520540', '390x700', portrait);
  memory.settle('520540', '700x390', landscape);
  assert.deepEqual(memory.at('520540', '390x700'), portrait);
  assert.deepEqual(memory.at('520540', '700x390'), landscape);
  assert.equal(memory.at('520540', '320x568'), undefined, 'a size not seen yet');
  assert.equal(memory.at('210140', '390x700'), undefined, 'the view of another selection');
});

test('another selection, a move of the visitor or the logo forgets the other sizes', () => {
  const view = { center: [0, 0], zoom: 5, covered: false };
  const memory = createViewMemory();
  memory.settle('520540', 'a', view);
  memory.settle('520540', 'b', view, { restart: true });
  assert.equal(memory.at('520540', 'a'), undefined);
  memory.settle('210140', 'c', view);
  assert.equal(memory.at('520540', 'b'), undefined);
  memory.forget();
  assert.equal(memory.at('210140', 'c'), undefined);
});

/** A renderer over municipalities whose destinations the map can show, but for those `without` data. */
const flowRenderer = ({ without = [], ...options } = {}) => Object.assign(fakeRenderer(options), { showsDestinations: code => !without.includes(code) });

test('in the reading of the treatment flow a click on the map frames the origin and the destinations', () => {
  const camera = createMapCamera();
  const renderer = flowRenderer({ without: ['140040'] });
  camera.attach(renderer);
  camera.flowChanged('loading');
  camera.flowChanged('ready');
  renderer.calls.length = 0;
  camera.select('261160', { preserveCamera: true });
  assert.deepEqual(renderer.calls, [['focus', '261160', FRAME]]);
  camera.select('140040', { preserveCamera: true });
  assert.deepEqual(renderer.calls.at(-1), ['focus', '140040', PRESERVE], 'without destinations there is nothing more to show');
  camera.flowChanged('none');
  camera.select('240810', { preserveCamera: true });
  assert.deepEqual(renderer.calls.at(-1), ['focus', '240810', PRESERVE], 'the other readings keep the zoom');
  assert.equal(renderer.calls.length, 3, 'leaving the reading does not move the map');
});

test('an arrival waits for the destinations to load, and a gesture meanwhile cancels it', () => {
  for (const [gesture, expected] of [[false, [['highlight', '261160'], ['focus', '261160', FRAME]]], [true, [['highlight', '261160']]]]) {
    const camera = createMapCamera();
    const renderer = flowRenderer();
    camera.attach(renderer);
    camera.flowChanged('loading');
    renderer.calls.length = 0;
    camera.select('261160', { preserveCamera: true });
    if (gesture) camera.userTookOver();
    camera.flowChanged('ready');
    camera.mapResized();
    assert.deepEqual(renderer.calls, expected);
  }
});

test('a link to the reading frames the destinations whether the map or the documents come first', () => {
  const mapFirst = createMapCamera();
  mapFirst.select('261160');
  mapFirst.flowChanged('loading');
  const renderer = flowRenderer();
  mapFirst.attach(renderer);
  mapFirst.flowChanged('ready');
  assert.deepEqual(renderer.calls, [['highlight', '261160'], ['focus', '261160', FRAME]]);

  const documentsFirst = createMapCamera();
  documentsFirst.select('261160');
  documentsFirst.flowChanged('loading');
  documentsFirst.flowChanged('ready');
  const late = flowRenderer();
  documentsFirst.attach(late);
  assert.deepEqual(late.calls, [['focus', '261160', FRAME]]);

  const moved = createMapCamera();
  moved.select('261160');
  moved.flowChanged('loading');
  moved.userTookOver();
  const kept = flowRenderer();
  moved.attach(kept);
  moved.flowChanged('ready');
  assert.deepEqual(kept.calls, [['highlight', '261160']]);
});

test('choosing the reading, or another type in it, frames the destinations of the municipality already selected', () => {
  const camera = createMapCamera();
  const renderer = flowRenderer();
  camera.attach(renderer);
  camera.select('261160', { preserveCamera: true });
  // Choosing in a filter is itself a gesture, before the change.
  camera.userTookOver();
  renderer.calls.length = 0;
  camera.flowChanged('loading');
  camera.flowChanged('ready');
  assert.deepEqual(renderer.calls, [['highlight', '261160'], ['focus', '261160', FRAME]]);
});

test('destinations that fail to load leave the arrival to the rule of the other readings', () => {
  const camera = createMapCamera();
  const renderer = flowRenderer();
  camera.attach(renderer);
  camera.flowChanged('loading');
  camera.select('261160', { preserveCamera: true });
  renderer.calls.length = 0;
  camera.flowChanged('none');
  assert.deepEqual(renderer.calls, [['focus', '261160', PRESERVE]]);
});

test('destinations that load behind the open details are framed when the sheet comes down', () => {
  const camera = createMapCamera();
  const renderer = flowRenderer();
  camera.attach(renderer);
  camera.select('261160');
  camera.sheetChanged('open');
  renderer.calls.length = 0;
  camera.flowChanged('loading');
  camera.userTookOver();
  camera.flowChanged('ready');
  assert.deepEqual(renderer.calls, []);
  camera.sheetChanged('collapsed');
  assert.deepEqual(renderer.calls, [['focus', '261160', FRAME]]);
});

test('a map hidden by the list frames the destinations when it shows again', () => {
  const camera = createMapCamera();
  const renderer = flowRenderer({ visible: false });
  camera.attach(renderer);
  camera.flowChanged('loading');
  camera.select('261160', { preserveCamera: true });
  camera.flowChanged('ready');
  renderer.calls.length = 0;
  renderer.visible = true;
  camera.mapResized();
  assert.deepEqual(renderer.calls, [['focus', '261160', { preserveCamera: false, revealOutside: true }]]);
});
