import assert from 'node:assert/strict';
import { test } from 'node:test';
import { municipalityFromUrl } from '../../../src/cancer/map/navigation.ts';
const places = [
  { code: '1', name: 'São João', uf: 'PE', immediate_region: '1' },
  { code: '2', name: 'São João', uf: 'PR', immediate_region: '2' },
];
test('the municipal path takes precedence over a legacy query selection', () => {
  const url = new URL('https://example.org/municipio/1-sao-joao/?visualizacao=lista&municipio=2');
  assert.equal(municipalityFromUrl(places, url), places[0]);
  assert.equal(municipalityFromUrl(places, new URL('/?municipio=2', url)), places[1]);
});
