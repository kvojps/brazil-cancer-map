import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFlowDocuments } from '../../src/map/treatment-flow-documents.ts';

/** Documents whose requests are recorded, failing for the types in `failing`. */
function documents(failing = new Set()) {
  const requested = [];
  const flows = createFlowDocuments(async type => {
    requested.push(type);
    if (failing.has(type)) throw new Error(`${type} failed`);
    return { cancer_type: type };
  });
  return { flows, requested, failing };
}

test('nothing is requested before the reading asks for it', () => {
  assert.deepEqual(documents().requested, []);
});

test('the chosen type comes with "Todos os cânceres", which takes its place where it has no data', async () => {
  const { flows, requested } = documents();
  assert.deepEqual(await flows.load('breast'), { chosen: { cancer_type: 'breast' }, all: { cancer_type: 'all' } });
  assert.deepEqual(requested.sort(), ['all', 'breast']);
});

test('each document is requested once, however many parts ask for it', async () => {
  const { flows, requested } = documents();
  await Promise.all([flows.load('all'), flows.load('all'), flows.load('lung')]);
  await flows.load('lung');
  assert.deepEqual(requested.sort(), ['all', 'lung']);
});

test('a failure is not remembered: asking again requests only what failed', async () => {
  const { flows, requested, failing } = documents(new Set(['lung']));
  await assert.rejects(flows.load('lung'), /lung failed/);
  failing.clear();
  assert.equal((await flows.load('lung')).chosen.cancer_type, 'lung');
  assert.deepEqual(requested.sort(), ['all', 'lung', 'lung']);
});
