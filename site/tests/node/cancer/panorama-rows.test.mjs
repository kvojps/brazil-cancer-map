import assert from 'node:assert/strict';
import { test } from 'node:test';
import { estimatedCasesLine } from '../../../src/cancer/profile/panorama-rows.ts';
import { indicatorLine } from '../../../src/cancer/profile/row-line.ts';

const data = { period: { first_year: 2014, last_year: 2025, provisional: [], latest: 2025, trend: [2016, 2025] }, has_status: false, reference: null };
const own = { origin: 'municipality', value: 78.324, trend: 'worsening', status: null, status_note: null, without_treatment_info: null, quality_band: null };
const texts = line => line.notes.map(({ text }) => text);

test('the closed row of the estimated cases says the number is of the UF', () => {
  assert.deepEqual(estimatedCasesLine({ state_cases: 19790 }, 'PE'), { figure: '19.790 por ano', notes: [{ text: 'Na sua UF (PE)' }] });
  assert.deepEqual(estimatedCasesLine(undefined, 'PE'), { figure: 'Estimativa indisponível', notes: [] });
});

test('the closed row of the mortality says the rate and the Tendência, and an adjustment is not Dado insuficiente', () => {
  const line = indicatorLine('mortality', data, own);
  assert.equal(line.figure, '78,32 por 100 mil');
  assert.deepEqual(texts(line), ['Piorando']);
  const adjusted = { ...own, origin: 'immediate_region', trend: null, adjustment_note: 'not_calculable' };
  assert.deepEqual(texts(indicatorLine('mortality', data, adjusted)), ['Dado da região', 'Ajuste não calculável']);
  assert.deepEqual(indicatorLine('mortality', data, { ...adjusted, origin: 'insufficient', value: null }), { figure: 'Ajuste não calculável', notes: [] });
});
