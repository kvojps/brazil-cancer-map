import assert from 'node:assert/strict';
import { test } from 'node:test';
import { navigationUrl } from '../../../src/shared/navigation.ts';
import { readTheme } from '../../../src/shared/theme-url.ts';

test('invalid themes follow the system', () => {
  for (const theme of ['', 'invalid', 'DARK']) assert.equal(readTheme(new URLSearchParams({ theme })), null);
  assert.equal(readTheme(new URLSearchParams()), null);
  assert.equal(readTheme(new URLSearchParams('theme=light')), 'light');
});

test('an Observatory under a prefix keeps the selection and its own state inside that prefix only', () => {
  const other = { prefix: '/other/', carryState: (destination, from) => {
    const result = new URLSearchParams(destination);
    if (from.has('reading')) result.set('reading', from.get('reading'));
    return result;
  } };
  const selected = new URL('https://example.org/other/municipio/261160-recife/?reading=deaths&tipo=breast&theme=dark');
  const to = path => navigationUrl(new URL(path, selected), selected, other).href;
  for (const page of ['/other/', '/other/municipios/', '/other/metodologia/']) {
    assert.equal(to(page), `https://example.org${page}?reading=deaths&municipio=261160&theme=dark`);
  }
  assert.equal(to('/other/municipio/260960-olinda/'), 'https://example.org/other/municipio/260960-olinda/?reading=deaths&theme=dark');
  for (const outside of ['/', '/metodologia/', '/municipio/261160-recife/', '/other/dados/manifest.json']) {
    assert.equal(to(outside), `https://example.org${outside}`);
  }
});
