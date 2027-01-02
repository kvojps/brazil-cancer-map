import assert from 'node:assert/strict';
import { test } from 'node:test';
import { phraseText } from '../../../src/cancer/map/presentation.ts';
import { presentDisplacement } from '../../../src/cancer/map/nearest-service.ts';
import { presentTreatmentFlow } from '../../../src/cancer/map/treatment-flow.ts';
import { axisResults, flowResult, panelResult, spokenResult } from '../../../src/cancer/profile/panel-result.ts';

const PERIOD = { first_year: 2014, last_year: 2025, provisional: [2025], latest: 2024, trend: [2015, 2024] };
const treatment = (entries, overrides = {}) => ({
  period: PERIOD, source: {}, has_status: true, reference: { value: 100, label: 'o que a lei garante' }, municipalities: entries, series: {}, ...overrides,
});
const balsas = { origin: 'municipality', value: 69.1, ci_low: 61, ci_high: 76.2, trend: 'no_clear_direction', status: 'from_50_to_reference', status_note: null, without_treatment_info: 31.8, quality_band: 'C', series_id: null };
const POOLED = { ...PERIOD, value_years: [2022, 2024], value_cases: 'chemo_radio' };
const readings = result => result.readings.map(({ name, label }) => `${name}: ${label}`);
const place = { code: '210140', name: 'Balsas', uf: 'MA', immediate_region: '1' };
const profile = indicators => ({ uf: 'MA', indicators });
const TREND = { indicator: 'within_60_days', cancerType: 'all', mode: 'trend' };
const WARNING = 'Muitos casos estão sem informação de tratamento; o resultado pode não representar toda a situação.';

test('a band C municipality shows number, class, period, missing information and the warning', () => {
  const result = panelResult(place, profile({ within_60_days: { all: treatment({ '210140': balsas }, { period: POOLED }) } }), TREND, 'Balsas');
  assert.equal(result.kind, 'value');
  assert.equal(result.question, 'Dos casos tratados, quantos começaram em até 60 dias?');
  assert.equal(phraseText(result.phrase), '69% dos casos começaram o tratamento em até 60 dias. A lei garante esse prazo a todos.');
  assert.deepEqual(readings(result), ['Tendência 2015–2024: Sem direção clara', 'Situação: 50% até a meta']);
  assert.equal(result.withoutInformation, '31,8% dos casos estão sem informação de tratamento.');
  assert.doesNotMatch(JSON.stringify(result), /valor provável|falta de tratamento/, 'the margin and the reason wait in "Entenda este número"');
  assert.equal(result.notice, null, 'own data needs no warning before the number');
  assert.equal(result.basis, 'Dado do próprio município. Casos tratados com quimioterapia ou radioterapia em 2022–2024.');
  assert.equal(result.warning, `Faixa C. ${WARNING}`);
  assert.match(result.readings[0].swatch, /repeating-linear-gradient.*var\(--trend-no-clear-direction\)/, 'the hatching of the map over the class color');
});

test('a regional result says so before the number, and the Situação comes first in its reading', () => {
  const alcantara = { ...balsas, origin: 'immediate_region', value: 58.6, trend: 'improving', status: 'from_50_to_reference', without_treatment_info: 67.5 };
  const result = panelResult(place, profile({ within_60_days: { all: treatment({ '210140': alcantara }, { period: POOLED }) } }), { ...TREND, mode: 'status' }, 'São Luís');
  assert.equal(result.notice, 'Poucos casos no seu município. Este dado é de toda a região de São Luís.');
  assert.equal(result.basis, 'Casos tratados com quimioterapia ou radioterapia em 2022–2024.', 'the origin is not said twice');
  assert.deepEqual(readings(result), ['Situação: 50% até a meta', 'Tendência 2015–2024: Melhorando']);
  assert.match(result.readings[0].swatch, /repeating-linear-gradient.*var\(--status-from-50-to-reference\)/);
});

test('Dado insuficiente takes the place of the number, and the band C warning leaves the block', () => {
  const araioses = { ...balsas, origin: 'insufficient', value: null, ci_low: null, ci_high: null, trend: null, status: null, without_treatment_info: null };
  const result = panelResult(place, profile({ within_60_days: { all: treatment({ '210140': araioses }) } }), TREND, 'Tutóia - Araioses');
  assert.equal(result.kind, 'insufficient');
  assert.equal(result.headline.label, 'Dado insuficiente');
  assert.equal(result.explanation, 'Poucos casos aqui para mostrar um resultado confiável. Isso é comum em municípios pequenos e não é um problema do seu município.');
  assert.equal(result.phrase, null);
  assert.equal(result.withoutInformation, null);
  assert.equal(result.warning, null);
  assert.match(result.headline.swatch, /radial-gradient/, 'the dots of the map, never the hatching');
  assert.doesNotMatch(result.headline.swatch, /repeating-linear-gradient/);
});

test('each indicator explains Dado insuficiente in its own words', () => {
  const none = { origin: 'insufficient', value: null, trend: null, status: null, status_note: null, without_treatment_info: null, quality_band: null, series_id: null };
  const explanation = (indicator, cancerType, mode) => panelResult(place, profile({ [indicator]: { [cancerType]: treatment({ '210140': none }) } }), { indicator, cancerType, mode }, undefined).explanation;
  assert.match(explanation('mammography', 'all', 'trend'), /^Poucos exames aqui e na região/);
  assert.match(explanation('hpv', 'all', 'status'), /^A população de 9–14 anos é insuficiente/);
  assert.match(explanation('mortality', 'all', 'trend'), /^Poucos óbitos aqui e na região/);
});

test('prostate keeps its caveat in full, with no comparison to the law', () => {
  const entry = { ...balsas, quality_band: 'B' };
  const result = panelResult(place, profile({ within_60_days: { prostate: treatment({ '210140': entry }, { has_status: false, reference: null, period: POOLED }) } }), { ...TREND, cancerType: 'prostate' }, undefined);
  assert.equal(phraseText(result.phrase), '69% dos casos começaram o tratamento em até 60 dias.');
  assert.match(result.basis, /2022–2024\.$/);
  assert.deepEqual(readings(result), ['Tendência 2015–2024: Sem direção clara'], 'no Situação');
  assert.match(result.caveat, /^Na próstata, acompanhar o câncer antes de tratar \(vigilância ativa\)/);
  assert.equal(result.warning, null);
});

test('other indicators name what they measure, and only the 60 dias has the band and the missing information', () => {
  const entry = { ...balsas, value: .21611, status: 'below_25' };
  const mammography = panelResult(place, profile({ mammography: { all: treatment({ '210140': entry }, { period: { ...PERIOD, latest: 2025, trend: [2016, 2025] }, reference: { value: 1, label: 'meta' } }) } }), { indicator: 'mammography', cancerType: 'all', mode: 'status' }, undefined);
  assert.equal(phraseText(mammography.phrase), 'Foram feitas 22% das mamografias esperadas.');
  assert.equal(mammography.basis, 'Dado do próprio município. Período: 2025.');
  assert.deepEqual(readings(mammography), ['Situação: Menos de 25%', 'Tendência 2016–2025: Sem direção clara']);
  assert.equal(mammography.withoutInformation, null);
  assert.equal(mammography.warning, null);
  assert.doesNotMatch(mammography.readings[0].swatch, /repeating-linear-gradient/);
  const mortality = panelResult(place, profile({ mortality: { all: treatment({ '210140': { ...entry, value: 78.324, trend: 'worsening', status: null } }, { has_status: false, reference: null }) } }), { indicator: 'mortality', cancerType: 'all', mode: 'trend' }, undefined);
  assert.equal(mortality.phrase.figure, '78,32 por 100 mil');
  assert.equal(mortality.question, null);
  assert.deepEqual(readings(mortality), ['Tendência 2015–2024: Piorando']);
});

test('HPV has only Situação, and explains the short series in place of the Tendência', () => {
  const hpv = panelResult(place, profile({ hpv: { all: treatment({ '210140': { ...balsas, value: 71.2, trend: null, status: 'from_50_to_reference', quality_band: null } }, { period: { ...PERIOD, trend: [] }, reference: { value: 90, label: 'meta para 2030' } }) } }), { indicator: 'hpv', cancerType: 'all', mode: 'status' }, undefined);
  assert.equal(phraseText(hpv.phrase), '71% das crianças e adolescentes de 9 a 14 anos receberam a vacina. A meta é 90%.');
  assert.deepEqual(readings(hpv), ['Situação: 50% até a meta', 'Tendência: Série curta, ainda sem direção']);
  assert.equal(hpv.readings[1].swatch, null, 'no class, no color');
});

const ADJUSTMENT = { origin: 'immediate_region', adjustment_note: 'not_calculable', value: 6.04, trend: null, status: null, status_note: null, without_treatment_info: null, quality_band: null, series_id: null };
const cervixMortality = entry => profile({ mortality: { cervix: treatment({ '210140': entry }, { has_status: false, reference: null }) } });
const CERVIX = { indicator: 'mortality', cancerType: 'cervix', mode: 'trend' };

test('a mortality adjustment that cannot be calculated keeps its number and origin and is not called Dado insuficiente', () => {
  const result = panelResult(place, cervixMortality(ADJUSTMENT), CERVIX, 'São Luís');
  assert.equal(result.kind, 'value');
  assert.equal(result.phrase.figure, '6,04 por 100 mil');
  assert.deepEqual(readings(result), ['Tendência 2015–2024: Ajuste não calculável']);
  assert.equal(result.notice, 'Poucos óbitos no seu município. Este dado é de toda a região de São Luís.');
  assert.match(result.explanation, /faltam registros para estimar a redistribuição do C55/);
  assert.doesNotMatch(result.readings[0].swatch, /radial-gradient/, 'the dots are only for Dado insuficiente');
  const line = axisResults(place, cervixMortality(ADJUSTMENT), CERVIX).panorama[0];
  assert.equal(line.text, 'Dado da região: 6,04 por 100 mil · Ajuste não calculável');
  assert.doesNotMatch(line.swatch, /radial-gradient/);
});

test('an adjustment with a Tendência keeps its class', () => {
  const result = panelResult(place, cervixMortality({ ...ADJUSTMENT, trend: 'stable' }), CERVIX, 'São Luís');
  assert.equal(result.readings[0].label, 'Estável');
  assert.match(result.readings[0].swatch, /var\(--trend-stable\)/);
});

test('an adjustment with no number says so in its place, without the dots', () => {
  const entry = { ...ADJUSTMENT, origin: 'insufficient', value: null };
  const result = panelResult(place, cervixMortality(entry), CERVIX, undefined);
  assert.equal(result.kind, 'adjustment');
  assert.equal(result.headline.label, 'Ajuste não calculável');
  assert.equal(result.phrase, null);
  assert.doesNotMatch(result.headline.swatch, /radial-gradient/);
  assert.equal(axisResults(place, cervixMortality(entry), CERVIX).panorama[0].text, 'Ajuste não calculável');
});

test('a selection without published data says so and keeps its name', () => {
  const result = panelResult(place, profile({}), { indicator: 'hpv', cancerType: 'cervix', mode: 'status' }, undefined);
  assert.equal(result.kind, 'unavailable');
  assert.equal(result.headline.label, 'Sem dado neste recorte');
  assert.match(result.explanation, /Cobertura da vacina HPV \(9–14 anos\): dados indisponíveis para Colo do útero/);
  assert.doesNotMatch(result.headline.swatch, /radial-gradient/, 'missing publication is not Dado insuficiente');
});

test('a value without a class in the reading shown keeps the value and says the class is missing', () => {
  const result = panelResult(place, profile({ within_60_days: { all: treatment({ '210140': { ...balsas, trend: null } }) } }), TREND, undefined);
  assert.equal(result.kind, 'value');
  assert.equal(result.phrase.figure, '69%');
  assert.equal(result.readings[0].label, 'Dado insuficiente');
  assert.doesNotMatch(result.readings[0].swatch, /repeating-linear-gradient/, 'dots and hatching never overlap');
  assert.equal(result.warning, `Faixa C. ${WARNING}`, 'the number is still there to be qualified');
});

test('closed Eixos carry their results: the applicable indicators, in the reading of the map', () => {
  const lines = axisResults(place, profile({
    within_60_days: { all: treatment({ '210140': balsas }, { period: POOLED }) },
    mammography: { all: treatment({ '210140': { ...balsas, value: .21611, quality_band: null } }) },
    cytopathology: { all: treatment({ '210140': { ...balsas, value: .37262, quality_band: null, trend: 'stable' } }) },
    hpv: { all: treatment({ '210140': { ...balsas, value: 71.2, trend: null, status: 'from_50_to_reference', quality_band: null } }) },
    mortality: { all: treatment({ '210140': { ...balsas, value: 78.324, trend: 'worsening', status: null, quality_band: null } }, { has_status: false }) },
    smoking: { all: { value: 9.14, status: 'above_reference', trend: { trend_class: 'improving' }, capital_name: 'São Luís' } },
    estimated_cases: { all: { state_cases: 9630 } },
  }), TREND);
  assert.deepEqual(lines.acesso.map(line => [line.label, line.text, line.current]), [['Até 60 dias', '69% em 2022–2024 · Sem direção clara', true]]);
  assert.match(lines.acesso[0].swatch, /repeating-linear-gradient/, 'the band C texture only on the 60 dias');
  assert.deepEqual(lines.deteccao.map(line => [line.label, line.text]), [['Mamografias', '22% · Sem direção clara'], ['Papanicolau', '37% · Estável']]);
  assert.doesNotMatch(lines.deteccao[0].swatch, /repeating-linear-gradient/);
  assert.deepEqual(lines.prevencao.map(line => [line.label, line.text]), [['Vacina HPV', '71% · 50% até a meta'], ['Fumantes na capital', '9,1% · Melhorando']]);
  assert.deepEqual(lines.panorama.map(line => [line.label, line.text]), [['Mortalidade', '78,32 por 100 mil · Piorando'], ['Casos estimados na UF', '9.630 por ano']]);
});

test('an Eixo title leaves out what does not apply to the cancer type and marks insufficient data', () => {
  const lines = axisResults(place, profile({
    within_60_days: { prostate: treatment({ '210140': { ...balsas, origin: 'insufficient', value: null, trend: null, status: null } }, { has_status: false }) },
    mortality: { prostate: treatment({}) },
  }), { ...TREND, cancerType: 'prostate' });
  assert.deepEqual(lines.acesso.map(line => line.text), ['Dado insuficiente']);
  assert.doesNotMatch(lines.acesso[0].swatch, /repeating-linear-gradient/);
  assert.deepEqual(lines.deteccao, [], 'an Eixo with only guidance has no result to show');
  assert.deepEqual(lines.prevencao, []);
  assert.deepEqual(lines.panorama.map(line => line.text), ['Sem dado neste recorte']);
  assert.doesNotMatch(lines.panorama[0].swatch, /radial-gradient/);
});

test('the four classes read as percentages, and the last one names the goal of each indicator', () => {
  const label = (indicator, status) => panelResult(place, profile({ [indicator]: { all: treatment({ '210140': { ...balsas, status } }) } }),
    { indicator, cancerType: 'all', mode: 'status' }, undefined).readings[0].label;
  for (const indicator of ['within_60_days', 'mammography', 'cytopathology', 'hpv']) {
    assert.deepEqual(['below_25', 'from_25_to_50', 'from_50_to_reference'].map(status => label(indicator, status)),
      ['Menos de 25%', '25% a 50%', '50% até a meta'], indicator);
  }
  assert.deepEqual(['within_60_days', 'mammography', 'cytopathology', 'hpv'].map(indicator => label(indicator, 'reached')),
    ['100% no prazo', '100% ou mais', '100% ou mais', 'Atingiu a meta (90%)']);
});

test('smoking only reaches the goal or stays above it, without a color of the percentage classes', () => {
  const line = status => axisResults(place, profile({ smoking: { all: { value: 6, status, trend: null, capital_name: 'São Luís' } } }), { ...TREND, mode: 'status' })
    .prevencao.find(({ label }) => label === 'Fumantes na capital');
  assert.equal(line('reached').text, '6,0% · Atingiu a meta');
  assert.equal(line('above_reference').text, '6,0% · Acima da meta');
  assert.doesNotMatch(line('above_reference').swatch, /--status-/);
});

test('a value above what is possible keeps its number and the published note', () => {
  const note = 'valor acima do esperado, provavelmente erro no registro ou na estimativa de população';
  const result = panelResult(place, profile({ hpv: { all: treatment({ '210140': { ...balsas, value: 142.3, trend: null, status: 'reached', status_note: note, quality_band: null } }, { period: { ...PERIOD, trend: [] }, reference: { value: 90, label: 'meta' } }) } }), { indicator: 'hpv', cancerType: 'all', mode: 'status' }, undefined);
  assert.equal(result.phrase.figure, '142%');
  assert.equal(result.note, note);
});

test('a closed Eixo title says when the value is of the region, before the value', () => {
  const lines = axisResults(place, profile({
    within_60_days: { all: treatment({ '210140': { ...balsas, origin: 'immediate_region' } }, { period: POOLED }) },
    mammography: { all: treatment({ '210140': { ...balsas, value: .21611, quality_band: null } }) },
  }), TREND);
  assert.equal(lines.acesso[0].text, 'Dado da região: 69% em 2022–2024 · Sem direção clara');
  assert.equal(lines.deteccao[0].text, '22% · Sem direção clara');
});

/** What the panel says of the Fluxo de tratamento of Balsas, from published documents. */
function flowOf(chosen, all = chosen) {
  const document = (cancer_type, entry) => ({ cancer_type, period: { value_years: [2022, 2024], value_cases: 'chemo_radio' }, municipalities: { 210140: entry }, immediate_regions: { 1: REGION } });
  const names = { 210140: { name: 'Balsas', uf: 'MA', immediate_region: '1' }, 210530: { name: 'Imperatriz', uf: 'MA' } };
  return flowResult(presentTreatmentFlow('210140', { chosen: document('lung', chosen), all: document('all', all) }, names, 'Balsas'));
}
const REGION = { typical_distance_km: 310.2, distance_band: 'over_200', volume_band: 'under_50', destinations: [{ municipality: '210530', percent: 80, distance_km: 280, on_national_map: true }], others: { less_than: 21 } };
const REGIONAL = { origin: 'immediate_region', immediate_region: '1' };

const VOLUME = 'Na região, menos de 50 casos por ano começaram o tratamento a mais de 50 km.';
const TYPICAL = 'Distância típica: 300 km. Metade dos casos começou o tratamento a essa distância ou mais, em linha reta.';

test('the Fluxo de tratamento takes the place of the number: question, typical distance, destinations, origin and period', () => {
  const result = flowOf({ origin: 'municipality', typical_distance_km: 299.6, distance_band: 'over_200', destinations: [{ municipality: '210530', percent: 65, distance_km: 299.6 }, { municipality: '210140', percent: 33, distance_km: 0 }], others: { less_than: 3 } });
  assert.equal(result.kind, 'value');
  assert.equal(result.question, 'Onde os moradores daqui começam o tratamento?');
  assert.deepEqual(result.destinations, [
    { name: 'Imperatriz (MA)', distance: '300 km', percent: '65%' }, { name: 'Balsas (MA), seu município', distance: null, percent: '33%' }, { name: 'Outros municípios', distance: null, percent: 'menos de 3%' },
  ]);
  assert.equal(result.notice, null);
  assert.equal(result.basis, 'Dado do próprio município. Casos tratados com quimioterapia ou radioterapia em 2022–2024.');
  assert.equal(phraseText(result.phrase), TYPICAL, 'nothing of the 60 dias');
  assert.equal(result.volume, VOLUME, 'of the region, beside the distance of the municipality');
  assert.deepEqual(result.readings, []);
  assert.equal(result.band.label, 'Mais de 200 km');
  assert.equal(result.warning, null);
  assert.equal(spokenResult('Balsas (MA)', result), `Balsas (MA): ${TYPICAL} Faixa de distância: Mais de 200 km. ${VOLUME} Imperatriz (MA), a 300 km: 65%. Balsas (MA), seu município: 33%. Outros municípios: menos de 3%. Dado do próprio município. Casos tratados com quimioterapia ou radioterapia em 2022–2024.`);
});

test('a regional flow and one of "Todos os cânceres" say so before the destinations', () => {
  assert.equal(flowOf(REGIONAL).notice, 'Poucos casos no seu município. Este dado é de toda a região de Balsas.');
  const result = flowOf({ origin: 'insufficient' }, REGIONAL);
  assert.equal(result.notice, 'Poucos casos neste tipo de câncer (Pulmão). Estes dados são de “Todos os cânceres”. Poucos casos no seu município. Este dado é de toda a região de Balsas.');
  assert.equal(result.phrase.figure, '310 km');
  assert.equal(result.distanceNote, 'As distâncias dos destinos são medidas do centro da região, e não do seu município.');
  assert.deepEqual(result.destinations[0], { name: 'Imperatriz (MA)', distance: '280 km', percent: '80%' });
  assert.equal(result.basis, 'Casos tratados com quimioterapia ou radioterapia em 2022–2024.', 'the origin is not said twice');
});

test('the caveat of the band C, which the Deslocamento does not hatch, is said in text and only over a result', () => {
  const names = { 210140: { name: 'Balsas', uf: 'MA', immediate_region: '1' }, 210530: { name: 'Imperatriz', uf: 'MA' } };
  const document = entry => ({ cancer_type: 'all', period: { value_years: [2022, 2024], value_cases: 'chemo_radio' }, municipalities: { 210140: entry }, immediate_regions: { 1: REGION } });
  const shown = entry => presentTreatmentFlow('210140', { chosen: document(entry), all: document(entry) }, names, 'Balsas');
  assert.match(flowResult(shown(REGIONAL), 'C').warning, /^Faixa C\. Muitos casos estão sem informação de tratamento/);
  assert.equal(flowResult(shown(REGIONAL), 'B').warning, null);
  assert.equal(flowResult(shown({ origin: 'insufficient' }), 'C').warning, null);
});

test('a flow without data in either type shows Dado insuficiente and explains it', () => {
  const result = flowOf({ origin: 'insufficient' });
  assert.equal(result.kind, 'insufficient');
  assert.equal(result.headline.label, 'Dado insuficiente');
  assert.equal(result.question, 'Onde os moradores daqui começam o tratamento?');
  assert.match(result.explanation, /não é um problema do seu município/);
  assert.deepEqual(result.destinations, []);
});

/** What the panel says of Gravatá, 50.01 km from the nearest service and with a destination published at 50 km. */
function displacementOf(entry, services) {
  const document = { cancer_type: 'all', period: { value_years: [2022, 2024], value_cases: 'chemo_radio' }, municipalities: { 260640: entry }, immediate_regions: { 1: REGION } };
  const names = { 260640: { name: 'Gravatá', uf: 'PE', immediate_region: '1' }, 260410: { name: 'Caruaru', uf: 'PE' }, 210530: { name: 'Imperatriz', uf: 'MA' } };
  const { shown, nearest } = presentDisplacement('260640', { chosen: document, all: document, services }, names, 'Caruaru');
  return flowResult(shown, null, nearest);
}
const FAR_SERVICE = { municipalities: { 260640: { distance_km: 50.01, up_to_50_km: false, radiotherapy_distance_km: 50.01 } } };
const GRAVATA = { origin: 'municipality', typical_distance_km: 50, distance_band: 'up_to_50', destinations: [{ municipality: '260410', percent: 100, distance_km: 50 }], others: null };

test('the block says whether there is a service nearby, and no destination contradicts it', () => {
  const result = displacementOf(GRAVATA, FAR_SERVICE);
  assert.equal(result.service, 'Não há serviço habilitado a até 50 km. O mais próximo fica a pouco mais de 50 km.');
  assert.equal(result.serviceNote, null);
  assert.equal(result.destinations[0].distance, 'pouco mais de 50 km');
  assert.match(spokenResult('Gravatá (PE)', result), /Faixa de distância: Até 50 km\. Não há serviço habilitado a até 50 km\. O mais próximo fica a pouco mais de 50 km\. Na região, /);
});

test('the service is of the municipality itself: regional data says so, and Dado insuficiente keeps it', () => {
  assert.equal(displacementOf(REGIONAL, FAR_SERVICE).serviceNote, 'A distância do serviço é a do seu município; os casos são de toda a região.');
  const insufficient = displacementOf({ origin: 'insufficient' }, FAR_SERVICE);
  assert.equal(insufficient.kind, 'insufficient');
  assert.match(insufficient.service, /^Não há serviço habilitado a até 50 km\./);
  assert.match(spokenResult('Gravatá (PE)', insufficient), /Não há serviço habilitado/);
});

test('without the document of the services the block says the rest and nothing of them', () => {
  const result = displacementOf(GRAVATA, undefined);
  assert.equal(result.service, null);
  assert.equal(result.serviceNote, null);
  assert.equal(result.phrase.figure, '50 km');
});
