import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { checkMapTones, contrastRatio, parseThemeTokens, resolveToken, toneDistance } from '../../../scripts/map-tones.mjs';
import { DISTANCE_COLORS } from '../../../src/cancer/map/treatment-flow.ts';
import { DIMMED_COLORS, FLOW_COLORS, SERVICE_COLORS, HATCH, INSUFFICIENT_DOTS, STATUS_COLORS, TREND_COLORS } from '../../../src/cancer/map/indicator-layer.ts';

const themes = parseThemeTokens(readFileSync(new URL('../../../src/shared/theme.css', import.meta.url), 'utf8'));

// The tables of the visual foundations decision (docs/ui-contract.md and docs/cancer/ui-contract.md, section Fundamentos visuais).
const DECISION = {
  light: {
    improving: '#0f6e6b', worsening: '#d68f10', stable: '#9aa0a9', no_clear_direction: '#d9dde2', insufficient: '#f3f2ec',
    below_25: '#f7de72', from_25_to_50: '#e09bb5', from_50_to_reference: '#1f6fb5', reached: '#2a0d4f',
    distances: ['#f9cdb4', '#f79f6c', '#bd5700', '#5f2901'], dimmed: '#d7dff4', trendDimmed: '#b2c0d2', service: '#0b4f8a',
    dots: '#8a9099', hatch: ['rgba(0, 0, 0, .6)', 'rgba(255, 255, 255, .4)'], background: '#f6f7f9', outline: '#fff',
    page: '#f5f5f5', surface: '#fff', soft: '#efefef', border: '#d4d4d4', text: '#171717', muted: '#525252',
    link: '#1a56b0', focus: '#1a56b0', noticeBg: '#171717', noticeText: '#fafafa', selection: '#000',
  },
  dark: {
    improving: '#35bdb6', worsening: '#e3a42c', stable: '#79818c', no_clear_direction: '#38414b', insufficient: '#1e242b',
    below_25: '#ecd660', from_25_to_50: '#e09bb5', from_50_to_reference: '#3f86d6', reached: '#e6d6ff',
    distances: ['#4d2a14', '#8b4b24', '#db804a', '#ffd8c3'], dimmed: '#35414d', trendDimmed: '#4c5a6b', service: '#7cc0ff',
    dots: '#8a9099', hatch: ['rgba(0, 0, 0, .6)', 'rgba(255, 255, 255, .4)'], background: '#12171d', outline: '#12171d',
    page: '#0a0a0a', surface: '#1a1a1a', soft: '#2a2a2a', border: '#333', text: '#f5f5f5', muted: '#a3a3a3',
    link: '#8ab4f8', focus: '#8ab4f8', noticeBg: '#f5f5f5', noticeText: '#171717', selection: '#fff',
  },
};

for (const theme of ['light', 'dark']) {
  const tone = value => resolveToken(value, themes[theme]);
  const expected = DECISION[theme];

  test(`trend, status and textures follow the decision in the ${theme} theme`, () => {
    for (const state of ['improving', 'worsening', 'stable', 'no_clear_direction', 'insufficient']) {
      assert.equal(tone(TREND_COLORS[state]), expected[state], state);
    }
    for (const state of ['below_25', 'from_25_to_50', 'from_50_to_reference', 'reached']) assert.equal(tone(STATUS_COLORS[state]), expected[state], state);
    assert.equal(tone(STATUS_COLORS.insufficient), expected.insufficient);
    assert.deepEqual(['up_to_50', 'from_50_to_100', 'from_100_to_200', 'over_200'].map(band => tone(DISTANCE_COLORS[band])), expected.distances);
    assert.equal(tone(DISTANCE_COLORS.insufficient), expected.insufficient);
    assert.deepEqual(['status', 'trend', 'treatment_flow'].map(mode => tone(DIMMED_COLORS[mode])), [expected.dimmed, expected.trendDimmed, expected.dimmed]);
    assert.equal(tone(SERVICE_COLORS.point), expected.service);
    assert.equal(tone(INSUFFICIENT_DOTS.color), expected.dots);
    assert.deepEqual(HATCH.lines.map(line => tone(line.color)), expected.hatch);
  });

  test(`surfaces and map base follow the decision in the ${theme} theme`, () => {
    const tokens = themes[theme];
    const actual = {
      page: tokens['--page'], surface: tokens['--surface'], soft: tokens['--soft'], border: tokens['--border'],
      text: tokens['--text'], muted: tokens['--muted'], link: tokens['--link'], focus: tokens['--focus'],
      noticeBg: tokens['--notice-bg'], noticeText: tokens['--notice-text'], selection: tokens['--selection'],
      background: tokens['--mesh'], outline: tokens['--mesh-border'],
    };
    for (const [name, value] of Object.entries(actual)) assert.equal(value, expected[name], name);
  });

  test(`the arrows are neutral and stand out from the land, the sea and their outline in the ${theme} theme`, () => {
    const arrow = tone(FLOW_COLORS.arrow);
    const channels = [1, 3, 5].map(start => Number.parseInt(arrow.slice(start, start + 2), 16));
    assert.ok(Math.max(...channels) - Math.min(...channels) <= 32, `${arrow} is a gray`);
    for (const ground of [expected.soft, expected.background, tone(FLOW_COLORS.edge)]) {
      assert.ok(contrastRatio(arrow, ground) >= 4.5, `${arrow} on ${ground}: ${contrastRatio(arrow, ground)}`);
    }
  });

  test(`the ${theme} palette meets the distances of the decision`, () => {
    assert.deepEqual(checkMapTones(themes[theme]), []);
  });
}

test('the dark theme by system preference equals the explicit dark theme', () => {
  assert.deepEqual(themes.systemDark, themes.dark);
});

test('color distance reproduces the figures recorded in the decision', () => {
  // Previous palette, then the two current ones: improving against stable with protanopia.
  assert.equal(toneDistance('#1d8a87', '#80868f', 'protanopia').toFixed(1), '1.5');
  assert.equal(toneDistance('#0f6e6b', '#9aa0a9', 'protanopia').toFixed(1), '19.1');
  assert.equal(toneDistance('#35bdb6', '#79818c', 'protanopia').toFixed(1), '16.3');
});

test('contrast reproduces the costs accepted in the decision', () => {
  const { background } = DECISION.light;
  assert.equal(contrastRatio(DECISION.light.no_clear_direction, background).toFixed(1), '1.3');
  assert.equal(contrastRatio(DECISION.light.insufficient, background).toFixed(2), '1.05');
  assert.equal(contrastRatio(DECISION.light.worsening, background).toFixed(1), '2.5');
});

test('a palette that loses a distance is reported', () => {
  const tokens = { ...themes.light, '--trend-stable': themes.light['--trend-improving'] };
  const failures = checkMapTones(tokens);
  assert.ok(failures.some(failure => failure.includes('improving') && failure.includes('stable')), failures.join('\n'));
});

test('a yellow that could pass for the amber of "piorando" is reported, although the two never share a map', () => {
  const failures = checkMapTones({ ...themes.light, '--status-below-25': themes.light['--trend-worsening'] });
  assert.ok(failures.some(failure => failure.includes('--status-below-25') && failure.includes('--trend-worsening')), failures.join('\n'));
});

test('a band that could pass for Dado insuficiente, for another band or for "piorando" is reported', () => {
  const failing = (theme, token, value) => checkMapTones({ ...themes[theme], [token]: value });
  // The first tones of the prototype, too close to the ground of Dado insuficiente.
  assert.ok(failing('light', '--distance-up-to-50', '#fbe6cf').some(failure => failure.includes('--insufficient')));
  assert.ok(failing('dark', '--distance-up-to-50', '#3a2a20').some(failure => failure.includes('--insufficient')));
  assert.ok(failing('light', '--distance-from-50-to-100', themes.light['--distance-up-to-50']).some(failure => failure.includes('--distance-up-to-50')));
  assert.ok(failing('dark', '--distance-from-100-to-200', '#e08340').some(failure => failure.includes('--trend-worsening')));
});

test('a tone of the filters that could pass for a band or a class of its reading is reported', () => {
  // The band over 200 km under a white veil of 75% reads as the one up to 50 km.
  assert.ok(checkMapTones({ ...themes.light, '--dimmed': '#d7cac0' }).some(failure => failure.includes('--dimmed × --distance-up-to-50')));
  assert.ok(checkMapTones({ ...themes.light, '--dimmed': '#f0dc90' }).some(failure => failure.includes('--dimmed × --status-below-25')));
  // The first tone of the Situação, apart from every class but not from the ground of the dots.
  assert.ok(checkMapTones({ ...themes.light, '--dimmed': '#e4ecf4' }).some(failure => failure.includes('--dimmed × --insufficient')));
  for (const theme of ['light', 'dark']) {
    const tokens = { ...themes[theme], '--trend-dimmed': themes[theme]['--dimmed'] };
    assert.ok(checkMapTones(tokens).some(failure => failure.includes('--trend-dimmed × --trend-no-clear-direction')), 'the tone of the other readings does not serve the Tendência');
  }
});

test('what the filters leave out of the Tendência still shows the shape of the country', () => {
  for (const theme of ['light', 'dark']) {
    assert.ok(checkMapTones({ ...themes[theme], '--trend-dimmed': themes[theme]['--mesh'] }).some(failure => failure.includes('--trend-dimmed × --mesh')));
  }
});

test('an outline that no longer carries the arrows over the darkest band is reported', () => {
  for (const theme of ['light', 'dark']) {
    const failures = checkMapTones({ ...themes[theme], '--flow-arrow-edge': themes[theme]['--flow-arrow'] });
    assert.ok(failures.some(failure => failure.includes('--flow-arrow over --distance-over-200')), failures.join('\n'));
  }
});

test('service points that fade over a band, or that could pass for a destination, are reported', () => {
  for (const theme of ['light', 'dark']) {
    const failing = tokens => checkMapTones({ ...themes[theme], ...tokens });
    assert.ok(failing({ '--service-edge': themes[theme]['--service'] }).some(failure => failure.includes('--service over --distance-over-200')));
    assert.ok(failing({ '--service': themes[theme]['--flow-arrow'] }).some(failure => failure.includes('--service × --flow-arrow')));
  }
});

test('a hatch that fades over a class is reported in either reading', () => {
  const previousDark = checkMapTones({ ...themes.dark, '--quality-hatch': 'rgba(230, 237, 243, .42)' });
  for (const token of ['--status-below-25', '--status-reached', '--trend-improving']) {
    assert.ok(previousDark.some(failure => failure.includes('--quality-hatch') && failure.includes(token)), `${token}\n${previousDark.join('\n')}`);
  }
  const previousLight = checkMapTones({ ...themes.light, '--quality-hatch': 'rgba(31, 41, 51, .55)' });
  assert.ok(previousLight.some(failure => failure.includes('--quality-hatch') && failure.includes('--status-reached')), previousLight.join('\n'));
});

test('a hatch without its light line is reported over the darkest class', () => {
  const failures = checkMapTones({ ...themes.light, '--quality-hatch-edge': 'rgba(255, 255, 255, 0)' });
  assert.ok(failures.some(failure => failure.includes('--quality-hatch') && failure.includes('--status-reached')), failures.join('\n'));
});
