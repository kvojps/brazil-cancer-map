import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filterSummary, normalizeMapState, readMapState, writeMapState } from '../../../src/cancer/map/map-state.ts';
import { formatIndicatorValue, INDICATORS, mapOption, readingOptionLabel, cancerTypeNotes } from '../../../src/cancer/map/indicator-layer.ts';

test('mammography is available for breast and all in both modes, formatted as a ratio', () => {
  for (const cancerType of ['all', 'breast']) {
    for (const mode of ['trend', 'status']) {
      assert.deepEqual(normalizeMapState({ indicator: 'mammography', cancerType, mode }),
        { indicator: 'mammography', cancerType, mode });
      assert.equal(mapOption('mammography', cancerType, mode).disabled, false);
    }
  }
  for (const cancerType of ['cervix', 'prostate', 'lung', 'colorectal']) {
    assert.equal(mapOption('mammography', cancerType, 'trend').disabled, true);
    assert.equal(normalizeMapState({ indicator: 'mammography', cancerType }).indicator, 'within_60_days');
  }
  assert.equal(formatIndicatorValue('mammography', 0.8), '0,80');
  assert.equal(formatIndicatorValue('mammography', null), '—');
  assert.equal(formatIndicatorValue('within_60_days', 80), '80,0%');
});

test('a clean link opens the initial map and defaults are omitted', () => {
  const state = readMapState(new URLSearchParams());
  assert.deepEqual(state, { indicator: 'within_60_days', cancerType: 'all', mode: 'status' });
  assert.equal(writeMapState(state).toString(), '');
});

test('invalid fields fall back independently and prostate cannot show status', () => {
  assert.deepEqual(readMapState(new URLSearchParams('indicador=unknown&tipo=prostate&modo=hoje')), {
    indicator: 'within_60_days', cancerType: 'prostate', mode: 'trend',
  });
  assert.deepEqual(readMapState(new URLSearchParams('tipo=unknown&modo=hoje')), {
    indicator: 'within_60_days', cancerType: 'all', mode: 'status',
  });
  assert.deepEqual(readMapState(new URLSearchParams('tipo=breast&modo=unknown')), {
    indicator: 'within_60_days', cancerType: 'breast', mode: 'status',
  });
  assert.deepEqual(readMapState(new URLSearchParams('indicador=toString&tipo=constructor&modo=unknown')), {
    indicator: 'within_60_days', cancerType: 'all', mode: 'status',
  });
});

const catalog = {
  within_60_days: { modes: { all: ['status', 'trend'], breast: ['status', 'trend'], prostate: ['trend'] } },
  mammography: { modes: { all: ['status', 'trend'], breast: ['status', 'trend'] } },
  mortality: { modes: { all: ['trend'] } },
  hpv: { modes: { all: ['status'] } },
};

test('availability controls fallback and single-mode indicators as the catalog grows', () => {
  assert.deepEqual(normalizeMapState({ indicator: 'mammography', cancerType: 'prostate', mode: 'status' }, catalog), {
    indicator: 'within_60_days', cancerType: 'prostate', mode: 'trend',
  });
  assert.deepEqual(readMapState(new URLSearchParams('indicador=mortality&modo=hoje'), catalog), {
    indicator: 'mortality', cancerType: 'all', mode: 'trend',
  });
  const state = readMapState(new URLSearchParams('indicador=hpv'), catalog);
  assert.deepEqual(state, { indicator: 'hpv', cancerType: 'all', mode: 'status' });
  assert.equal(writeMapState(state).toString(), 'indicador=hpv');
});

test('sharing a selection round trips and canonicalization preserves unrelated URL fields', () => {
  const state = { indicator: 'mammography', cancerType: 'breast', mode: 'status' };
  const query = writeMapState(state, new URLSearchParams('source=link&tipo=bad&tipo=all&modo=trend'));
  assert.equal(query.toString(), 'source=link&indicador=mammography&tipo=breast');
  assert.deepEqual(readMapState(query, catalog), state);
});

test('every selection with a Situação opens in Como está hoje; Tendência is named in the address', () => {
  const withStatus = {
    within_60_days: ['all', 'breast', 'cervix', 'colorectal', 'lung'], mammography: ['all', 'breast'], cytopathology: ['all', 'cervix'],
  };
  for (const [indicator, types] of Object.entries(withStatus)) for (const cancerType of types) {
    const query = new URLSearchParams({ indicador: indicator, tipo: cancerType });
    assert.deepEqual(readMapState(query), { indicator, cancerType, mode: 'status' });
    const trend = writeMapState({ indicator, cancerType, mode: 'trend' });
    assert.equal(trend.get('modo'), 'tendencia');
    assert.deepEqual(readMapState(trend), { indicator, cancerType, mode: 'trend' });
    assert.equal(writeMapState({ indicator, cancerType, mode: 'status' }).has('modo'), false);
  }
});

test('Tendência is omitted where it is the only reading, and refused where there is none', () => {
  for (const [indicator, cancerType] of [['mortality', 'all'], ['within_60_days', 'prostate']]) {
    assert.equal(writeMapState({ indicator, cancerType, mode: 'trend' }).has('modo'), false);
  }
  assert.equal(readMapState(new URLSearchParams('indicador=hpv&modo=tendencia')).mode, 'status');
});

test('an old modo=hoje link still opens in Como está hoje', () => {
  assert.deepEqual(readMapState(new URLSearchParams('indicador=mammography&tipo=breast&modo=hoje')),
    { indicator: 'mammography', cancerType: 'breast', mode: 'status' });
});

test('cytopathology is selectable for cervix and all, in both modes, as a ratio', () => {
  for (const cancerType of ['all', 'cervix']) {
    for (const mode of ['trend', 'status']) {
      assert.deepEqual(normalizeMapState({ indicator: 'cytopathology', cancerType, mode }),
        { indicator: 'cytopathology', cancerType, mode });
      assert.equal(mapOption('cytopathology', cancerType, mode).disabled, false);
    }
  }
  for (const cancerType of ['breast', 'prostate', 'lung', 'colorectal']) {
    assert.equal(mapOption('cytopathology', cancerType, 'trend').disabled, true);
  }
  assert.equal(formatIndicatorValue('cytopathology', 0.8), '0,80');
});

test('the map calls the cervical screening exam Papanicolau in the selector and in the summary', () => {
  const state = { indicator: 'cytopathology', cancerType: 'cervix', mode: 'status' };
  assert.match(mapOption('cytopathology', 'cervix', 'status').label, /^Papanicolau \(25–64 anos; série até 2025\)/);
  assert.equal(filterSummary(state), 'Papanicolau · Colo do útero · Como está hoje');
  assert.match(INDICATORS.cytopathology.worsening, /; menos Papanicolaus não quer dizer menos cuidado com a transição para DNA-HPV\.$/);
});

test('mortality is trend-only for every cancer type and rates never use percent units', () => {
  for (const cancerType of ['all', 'breast', 'cervix', 'prostate', 'lung', 'colorectal']) {
    assert.deepEqual(normalizeMapState({ indicator: 'mortality', cancerType, mode: 'status' }),
      { indicator: 'mortality', cancerType, mode: 'trend' });
    assert.equal(mapOption('mortality', cancerType, 'status').disabled, true);
  }
  assert.equal(formatIndicatorValue('mortality', 4.75), '4,75 por 100 mil');
  const notes = cancerTypeNotes({ indicator: 'mortality', cancer_type: 'prostate', has_status: false }).join(' ');
  assert.match(notes, /mortalidade tem só Tendência.*“Como está hoje” não está disponível.*não comparar taxas entre municípios/);
  assert.doesNotMatch(notes, /vigilância ativa/);
});

test('HPV opens status for all and cervix and explains its short series', () => {
  for (const cancerType of ['all', 'cervix']) {
    assert.deepEqual(normalizeMapState({ indicator: 'hpv', cancerType, mode: 'trend' }),
      { indicator: 'hpv', cancerType, mode: 'status' });
    assert.equal(mapOption('hpv', cancerType, 'trend').disabled, true);
    const notes = cancerTypeNotes({ indicator: 'hpv', cancer_type: cancerType, has_status: true }).join(' ');
    assert.match(notes, /série curta.*dose única.*2024/);
    assert.doesNotMatch(notes, /abre em/);
  }
  assert.equal(mapOption('hpv', 'breast', 'status').disabled, true);
  assert.equal(formatIndicatorValue('hpv', 95), '95,0%');
});

test('the filter summary names the current selection in few words', () => {
  assert.equal(filterSummary({ indicator: 'within_60_days', cancerType: 'all', mode: 'trend' }), 'Até 60 dias · Todos os cânceres · Tendência');
  assert.equal(filterSummary({ indicator: 'mammography', cancerType: 'breast', mode: 'status' }), 'Mamografias · Mama · Como está hoje');
  assert.equal(filterSummary({ indicator: 'hpv', cancerType: 'cervix', mode: 'status' }), 'Vacina HPV · Colo do útero · Como está hoje');
});

test('the Fluxo de tratamento is a reading of the 60 dias for every cancer type, never its default', () => {
  for (const cancerType of ['all', 'breast', 'cervix', 'prostate', 'colorectal', 'lung']) {
    const flow = { indicator: 'within_60_days', cancerType, mode: 'treatment_flow' };
    const written = writeMapState(flow);
    assert.equal(written.get('modo'), 'fluxo');
    assert.deepEqual(readMapState(written), flow);
    assert.equal(mapOption('within_60_days', cancerType, 'treatment_flow').disabled, false);
    assert.notEqual(readMapState(new URLSearchParams({ tipo: cancerType })).mode, 'treatment_flow');
  }
  assert.equal(filterSummary({ indicator: 'within_60_days', cancerType: 'prostate', mode: 'treatment_flow' }), 'Até 60 dias · Próstata · Deslocamento para tratamento');
});

test('another indicator has no Fluxo de tratamento: its default reading takes over and the option says why', () => {
  for (const [indicator, mode] of [['mortality', 'trend'], ['hpv', 'status'], ['mammography', 'status'], ['cytopathology', 'status']]) {
    const state = readMapState(new URLSearchParams({ indicador: indicator, modo: 'fluxo' }));
    assert.deepEqual(state, { indicator, cancerType: 'all', mode });
    assert.equal(writeMapState(state).has('modo'), false);
    assert.equal(mapOption(indicator, 'all', 'treatment_flow').disabled, true);
    assert.equal(readingOptionLabel(indicator, 'treatment_flow'), 'Deslocamento para tratamento — Disponível no indicador Até 60 dias.');
  }
  assert.equal(readingOptionLabel('within_60_days', 'treatment_flow'), 'Deslocamento para tratamento');
  assert.equal(readingOptionLabel('mortality', 'status'), 'Como está hoje');
});

test('the notes beside the cancer type do not explain the classes where the map has none', () => {
  const prostate = { indicator: 'within_60_days', cancer_type: 'prostate', has_status: false };
  assert.match(cancerTypeNotes(prostate).join(' '), /o mapa mostra só a Tendência/);
  assert.deepEqual(cancerTypeNotes(prostate, 'treatment_flow'), []);
});
