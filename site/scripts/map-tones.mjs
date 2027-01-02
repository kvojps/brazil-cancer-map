// Checks the map tones of src/shared/theme.css against the distances of the visual
// foundations decision (docs/cancer/ui-contract.md, section Fundamentos visuais).
// Run with `npm run check:tones`.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * Target distance between two classes, and the floor when a texture or label also tells them apart:
 * the rule of the approved prototype (commit 0b0ff2c, /prototipo-fundamentos/).
 */
const TARGET_DISTANCE = 8;
const TEXTURED_FLOOR = 6;

const TREND_TOKENS = ['--trend-improving', '--trend-worsening', '--trend-stable', '--trend-no-clear-direction', '--insufficient'];
const STATUS_TOKENS = ['--status-below-25', '--status-from-25-to-50', '--status-from-50-to-reference', '--status-reached', '--insufficient'];
/** The bands of the Deslocamento: a scale that also keeps apart from the amber and the yellow of the other readings, its neighbours in hue. */
const DISTANCE_TOKENS = ['--distance-up-to-50', '--distance-from-50-to-100', '--distance-from-100-to-200', '--distance-over-200'];
/** What the filters leave out must not read as any class or band of its reading. The Tendência, with two grays among its classes, has a tone of its own. */
const DIMMED_TOKEN = '--dimmed';
const TREND_DIMMED_TOKEN = '--trend-dimmed';
/** The ground of the map, which the darker tone of the Tendência also keeps the shape of the country apart from. */
const GROUND_TOKEN = '--mesh';
/** The two readings share a page over time: "menos de 25%" must not read as "piorando" after a mode change. */
const ACROSS_READINGS = ['--status-below-25', '--trend-worsening'];
/** Insufficient data always carries its dots, so it may sit on the floor. */
const TEXTURED_TOKEN = '--insufficient';
const classesOf = tokens => tokens.filter(name => name !== TEXTURED_TOKEN);
/**
 * The band C hatch crosses every class except insufficient data, which keeps only its dots.
 * Its dark line keeps the target distance from the class under it. Because the distance
 * overstates differences between very dark tones, the stronger of its two lines must also
 * reach this contrast ratio.
 */
const HATCH_TOKEN = '--quality-hatch';
const HATCH_EDGE_TOKEN = '--quality-hatch-edge';
const HATCH_CONTRAST = 2;

/** The arrows cross every band. Whichever stands out more, the arrow or its outline, must reach this contrast ratio. */
const ARROW_TOKENS = ['--flow-arrow', '--flow-arrow-edge'];
const ARROW_CONTRAST = 4.5;
/** So do the points of the services, blue over any band: the point or its outline must reach the contrast of a graphic. */
const SERVICE_TOKENS = ['--service', '--service-edge'];
const SERVICE_CONTRAST = 3;

/** Machado, Oliveira and Fernandes (2009), severity 1, applied to linear RGB. */
const VISION_MATRICES = {
  protanopia: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deuteranopia: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
};

function linearRgb(hex) {
  const digits = hex.slice(1);
  const full = digits.length === 3 ? [...digits].map(digit => digit + digit).join('') : digits;
  return [0, 2, 4].map(start => {
    const channel = Number.parseInt(full.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
}

function oklab([r, g, b]) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** Oklab distance times 100, under normal vision or a simulated color-vision deficiency. */
export function toneDistance(first, second, vision) {
  const point = hex => {
    const rgb = linearRgb(hex);
    const matrix = VISION_MATRICES[vision];
    return oklab(matrix ? matrix.map(row => Math.max(0, row[0] * rgb[0] + row[1] * rgb[1] + row[2] * rgb[2])) : rgb);
  };
  const [a, b] = [point(first), point(second)];
  return 100 * Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/** The opaque color seen where an `rgba()` line crosses a hex color. */
function paintedOver(line, hex) {
  const [red, green, blue, alpha] = line.match(/[\d.]+/g).map(Number);
  const digits = hex.length === 4 ? [...hex.slice(1)].map(digit => digit + digit).join('') : hex.slice(1);
  return '#' + [red, green, blue].map((channel, index) => {
    const below = Number.parseInt(digits.slice(2 * index, 2 * index + 2), 16);
    return Math.round(channel * alpha + below * (1 - alpha)).toString(16).padStart(2, '0');
  }).join('');
}

/** WCAG contrast ratio. */
export function contrastRatio(first, second) {
  const luminance = hex => {
    const [r, g, b] = linearRgb(hex);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [high, low] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (high + 0.05) / (low + 0.05);
}

function declarations(block) {
  return Object.fromEntries([...block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map(match => [match[1], match[2].trim()]));
}

function ruleBody(css, selector) {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`theme.css has no rule for ${selector}`);
  const open = css.indexOf('{', start);
  return css.slice(open + 1, css.indexOf('}', open));
}

/** The tokens of each theme: light, explicit dark and dark by system preference. */
export function parseThemeTokens(css) {
  const light = declarations(ruleBody(css, ':root'));
  return {
    light,
    dark: { ...light, ...declarations(ruleBody(css, ':root[data-theme="dark"]')) },
    systemDark: { ...light, ...declarations(ruleBody(css, ':root:not([data-theme="light"])')) },
  };
}

/** The value behind a `var(--token)`, as the browser would resolve it for that theme. */
export function resolveToken(value, tokens) {
  const name = value.match(/^var\((--[\w-]+)\)$/)?.[1];
  if (!name) return value;
  if (!(name in tokens)) throw new Error(`unknown token ${name}`);
  return tokens[name];
}

/** The classes the band C hatch does not stand out from. */
function checkHatch(tokens) {
  const failures = [];
  for (const token of classesOf([...TREND_TOKENS, ...STATUS_TOKENS])) {
    const [dark, light] = [HATCH_TOKEN, HATCH_EDGE_TOKEN].map(line => paintedOver(tokens[line], tokens[token]));
    for (const vision of [undefined, 'protanopia', 'deuteranopia']) {
      const distance = toneDistance(dark, tokens[token], vision);
      if (distance < TARGET_DISTANCE) {
        failures.push(`${HATCH_TOKEN} over ${token} (${vision ?? 'normal vision'}): ${distance.toFixed(1)} < ${TARGET_DISTANCE}`);
      }
    }
    const contrast = Math.max(contrastRatio(dark, tokens[token]), contrastRatio(light, tokens[token]));
    if (contrast < HATCH_CONTRAST) {
      failures.push(`${HATCH_TOKEN} over ${token} (contrast): ${contrast.toFixed(2)} < ${HATCH_CONTRAST}`);
    }
  }
  return failures;
}

/** The bands where neither a mark nor its outline stands out. */
function checkMark(tokens, mark, minimum) {
  return DISTANCE_TOKENS.flatMap(token => {
    const contrast = Math.max(...mark.map(color => contrastRatio(tokens[color], tokens[token])));
    return contrast < minimum ? [`${mark[0]} over ${token} (contrast): ${contrast.toFixed(2)} < ${minimum}`] : [];
  });
}

/**
 * Every tone that falls short of the decision: classes shown together, the yellow against
 * the amber, each band against both, the tones of the filters against the classes, the bands and the insufficient data of their readings, the hatch over each class,
 * the arrows and the services over each band and these two against each other. Empty when all pass.
 */
export function checkMapTones(tokens) {
  const failures = [...checkHatch(tokens), ...checkMark(tokens, ARROW_TOKENS, ARROW_CONTRAST), ...checkMark(tokens, SERVICE_TOKENS, SERVICE_CONTRAST)];
  const groups = [TREND_TOKENS, STATUS_TOKENS, ACROSS_READINGS, [SERVICE_TOKENS[0], ARROW_TOKENS[0]], [...DISTANCE_TOKENS, TEXTURED_TOKEN],
    ...DISTANCE_TOKENS.map(token => [token, '--status-below-25']), ...DISTANCE_TOKENS.map(token => [token, '--trend-worsening']),
    ...[...DISTANCE_TOKENS, ...STATUS_TOKENS].map(token => [DIMMED_TOKEN, token]),
    ...[...TREND_TOKENS, GROUND_TOKEN].map(token => [TREND_DIMMED_TOKEN, token])];
  for (const group of groups) {
    group.forEach((first, index) => {
      for (const second of group.slice(index + 1)) {
        const minimum = first === TEXTURED_TOKEN || second === TEXTURED_TOKEN ? TEXTURED_FLOOR : TARGET_DISTANCE;
        for (const vision of [undefined, 'protanopia', 'deuteranopia']) {
          const distance = toneDistance(tokens[first], tokens[second], vision);
          if (distance < minimum) {
            failures.push(`${first} × ${second} (${vision ?? 'normal vision'}): ${distance.toFixed(1)} < ${minimum}`);
          }
        }
      }
    });
  }
  return failures;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const themes = parseThemeTokens(readFileSync(new URL('../src/shared/theme.css', import.meta.url), 'utf8'));
  let failed = false;
  for (const theme of ['light', 'dark']) {
    const failures = checkMapTones(themes[theme]);
    console.log(failures.length ? `${theme}: ${failures.length} failure(s)` : `${theme}: all distances met`);
    for (const failure of failures) console.log(`  ${failure}`);
    failed ||= failures.length > 0;
  }
  process.exitCode = failed ? 1 : 0;
}
