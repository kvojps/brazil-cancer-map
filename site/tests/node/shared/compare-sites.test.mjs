import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../../scripts/compare-sites.mjs', import.meta.url));

/** Writes two generated sites, and the list of expected differences if any, and runs the command on them. */
function compare(before, after, expected) {
  const root = mkdtempSync(join(tmpdir(), 'compare-sites-'));
  try {
    for (const [name, files] of Object.entries({ before, after })) {
      mkdirSync(join(root, name));
      for (const [path, content] of Object.entries(files)) {
        mkdirSync(dirname(join(root, name, path)), { recursive: true });
        writeFileSync(join(root, name, path), content);
      }
    }
    const list = expected ? [join(root, 'expected.json')] : [];
    if (expected) writeFileSync(list[0], JSON.stringify(expected));
    const { status, stdout, stderr } = spawnSync(process.execPath, [script, join(root, 'before'), join(root, 'after'), ...list], { encoding: 'utf8' });
    return { status, output: stdout + stderr };
  } finally {
    rmSync(root, { recursive: true });
  }
}

const page = (body, { title = 'Recife (PE)', description = 'O cuidado com o câncer.' } = {}) =>
  `<!DOCTYPE html><html><head><title>${title}</title><meta name="description" content="${description}"></head><body>${body}</body></html>`;

test('the same site twice has no differences', () => {
  const site = { 'index.html': page('<h1>Mapa</h1>'), 'municipio/261160-recife/index.html': page('<p>62% em até 60 dias</p>') };
  const { status, output } = compare(site, site);
  assert.equal(status, 0, output);
  assert.match(output, /2 pages compared/);
  assert.match(output, /0 differences/);
});

test('an unexpected change of text fails, naming the page and the excerpt', () => {
  const { status, output } = compare(
    { 'index.html': page('<h1>Mapa</h1>'), 'municipio/261160-recife/index.html': page('<p>62% em até 60 dias</p>') },
    { 'index.html': page('<h1>Mapa</h1>'), 'municipio/261160-recife/index.html': page('<p>63% em até 60 dias</p>') },
  );
  assert.equal(status, 1, output);
  assert.match(output, /1 difference\b/);
  assert.match(output, /\/municipio\/261160-recife\//);
  assert.match(output, /- text "62% em até 60 dias"/);
  assert.match(output, /\+ text "63% em até 60 dias"/);
});

test('every kind of compared content is caught', () => {
  const cases = [
    ['link', '<a href="/metodologia/#hpv">Como calculamos</a>', '<a href="/metodologia/#mama">Como calculamos</a>'],
    ['link', '<script src="/dados/a.js"></script>', '<script src="/dados/b.js"></script>'],
    ['link', '<div data-mesh-url="/dados/a.topojson"></div>', '<div data-mesh-url="/dados/b.topojson"></div>'],
    ['anchor', '<h2 id="hpv">HPV</h2>', '<h2 id="vacina">HPV</h2>'],
    ['label', '<button aria-label="De 5 > 3">ⓘ</button>', '<button aria-label="De 5 > 4">ⓘ</button>'],
    ['text', '<p>Até <strong>60</strong> dias</p>', '<p>Até <strong>60</strong>dias</p>'],
    ['text', '<p>62%<!-- note --> hoje</p>', '<p>63%<!-- note --> hoje</p>'],
    ['text', '<a href="/">A</a><a href="/">B</a>', '<a href="/">A</a> <a href="/">B</a>'],
    ['text', '<a href="/">A</a><a href="/">B</a>', '<a href="/">A</a>&nbsp;<a href="/">B</a>'],
    ['text', '<a href="/">A</a> <a href="/">B</a>', '<a href="/">A</a>&nbsp;<a href="/">B</a>'],
    ['text', '<a href="/">A</a><a href="/">B</a>', '<a href="/">A</a><script>1</script> <a href="/">B</a>'],
    ['text', '<button>A</button><meter></meter>', '<button>A</button> <meter></meter>'],
    ['text', '<img alt="A"><input>', '<img alt="A"> <input>'],
    ['hidden-text', '<p>Sem dado</p>', '<p hidden>Sem dado</p>'],
  ];
  for (const [item, before, after] of cases) {
    const { status, output } = compare({ 'index.html': page(before) }, { 'index.html': page(after) });
    assert.equal(status, 1, `${after}\n${output}`);
    assert.match(output, new RegExp(`\\+ ${item} "`), after);
  }
  for (const [before, after] of [
    ['<meter value="62"></meter>', '<meter value="63"></meter>'],
    ['<progress max="100"></progress>', '<progress max="10"></progress>'],
    ['<option value="all">Todos</option>', '<option value="mama">Todos</option>'],
    ['<optgroup label="Norte"></optgroup>', '<optgroup label="Sul"></optgroup>'],
    ['<input type="checkbox" value="a">', '<input type="checkbox" value="b">'],
    ['<input type="checkbox">', '<input type="checkbox" checked>'],
    ['<button value="a">Ver</button>', '<button value="b">Ver</button>'],
    ['<div data-code="261160"></div>', '<div data-code="260960"></div>'],
    ['<svg><text data-series-end>62%</text></svg>', '<svg><text data-other>62%</text></svg>'],
    ['<p aria-labelledby="a">x</p>', '<p aria-labelledby="b">x</p>'],
    ['<button popovertarget="a">x</button>', '<button popovertarget="b">x</button>'],
    ['<label for="a">x</label>', '<label for="b">x</label>'],
    ['<div></div>', '<div hidden></div>'],
    ['<meta name="theme-color" content="red" media="print">', '<meta name="theme-color" content="red" media="screen">'],
  ]) {
    const { status, output } = compare({ 'index.html': page(before) }, { 'index.html': page(after) });
    assert.equal(status, 1, `${after}\n${output}`);
    assert.match(output, /\+ attribute "/, after);
  }
  for (const [before, after] of [
    ['<meta name="robots" content="index">', '<meta name="robots" content="noindex">'],
    ['<meta property="og:title" content="A">', '<meta property="og:title" content="B">'],
    ['<meta http-equiv="refresh" content="0; url=/a">', '<meta http-equiv="refresh" content="0; url=/b">'],
  ]) {
    const { status, output } = compare({ 'index.html': page(before) }, { 'index.html': page(after) });
    assert.equal(status, 1, `${after}\n${output}`);
    assert.match(output, /1 difference\b/);
    assert.match(output, /\+ meta "/, after);
  }
  for (const head of [{ title: 'Olinda (PE)' }, { description: 'Outra.' }]) {
    const { status, output } = compare({ 'index.html': page('') }, { 'index.html': page('', head) });
    assert.equal(status, 1, output);
    assert.ok(output.includes(`+ ${Object.keys(head)[0]} "${Object.values(head)[0]}"`), output);
  }
});

test('comments, indentation and script code are not differences', () => {
  const { status, output } = compare(
    { 'index.html': page('<!-- a --><ul><li>Mapa</li><li>Dados</li></ul><script>const a = "<p>1</p>";</script>') },
    { 'index.html': page('<ul>\n  <li>\n Mapa</li>\n  <li>Dados</li>\n</ul><script>const b = "<p>2</p>";</script>') },
  );
  assert.equal(status, 0, output);
});

test('space between blocks and inside a button, classes, styles, drawings and the scopes of Astro are not differences', () => {
  const { status, output } = compare(
    { 'index.html': page('<section><h2>A</h2><p><a href="/">B</a></p><button>C</button></section><div><button>D</button></div><svg viewBox="0 0 1 1"><path d="M0 0"/></svg>') },
    { 'index.html': page('<section class="a" data-astro-cid-77qc4tpx>\n <h2>A</h2>\n <p style="color: red">\n<a href="/">B</a>\n</p>\n <button>\n C\n </button>\n</section>\n<div>\n<button>D</button>\n</div>\n<svg viewBox="0 0 2 2">\n<path d="M1 1"/></svg>') },
  );
  assert.equal(status, 0, output);
});

test('a changed attribute passes when the list expects it', () => {
  const { status, output } = compare({ 'index.html': page('<meter value="62"></meter>') }, { 'index.html': page('<meter value="63"></meter>') },
    [{ item: 'attribute', page: '/', before: 'meter value=62', after: 'meter value=63' }]);
  assert.equal(status, 0, output);
});

test('only the names of the internal styles and scripts are ignored', () => {
  const site = (body, files = {}) => ({ 'index.html': page(body), ...files });
  const before = '<link rel="stylesheet" href="/_astro/Map.Dfy_f_bQ.css"><script src="/_astro/Base.astro_lang.DHTgWYGK.js"></script>';
  const after = '<link rel="stylesheet" href="/_astro/Cancer.CSBuIml0.css"><script src="/_astro/Shared.C45FplcD.js"></script>';
  const renamed = compare(site(before, { '_astro/Map.Dfy_f_bQ.css': 'a' }), site(after, { '_astro/Cancer.CSBuIml0.css': 'b' }));
  assert.equal(renamed.status, 0, renamed.output);
  const lost = compare(site(before), site(after.replace(/<script.*/, '')));
  assert.equal(lost.status, 1, lost.output);
  const image = compare(site('<img src="/_astro/a.Dfy_f_bQ.png">'), site('<img src="/_astro/b.Dfy_f_bQ.png">'));
  assert.equal(image.status, 1, image.output);
});

test('a page or file that is missing or left over is a difference', () => {
  const { status, output } = compare(
    { 'index.html': page(''), 'metodologia/index.html': page(''), 'fonts/OFL.txt': 'OFL' },
    { 'index.html': page(''), 'sobre/index.html': page('') },
  );
  assert.equal(status, 1, output);
  assert.match(output, /- page "\/metodologia\/"/);
  assert.match(output, /\+ page "\/sobre\/"/);
  assert.match(output, /- file "\/fonts\/OFL.txt"/);
  assert.match(output, /3 differences/);
});

test('an empty folder fails instead of comparing nothing', () => {
  const { status, output } = compare({ 'index.html': page('') }, {});
  assert.equal(status, 1, output);
  assert.match(output, /no pages/i);
});

const header = (prefix, extra = '') => `<nav>${extra}<a href="${prefix}/">Mapa</a><a href="${prefix}/metodologia/">Como calculamos</a></nav>`;
const MOVE = [
  { item: 'page', before: '/*', after: '/cancer/*' },
  { item: 'page', after: '/' },
  { item: 'link', page: '*', before: '/', after: '/cancer/' },
  { item: 'link', page: '*', before: '/metodologia/*', after: '/cancer/metodologia/*' },
  { item: 'link', page: '*', after: '/' },
  { item: 'text', page: '*', after: 'Observatórios do Brasil' },
  { item: 'text', page: '/metodologia/', before: 'run --source sim', after: 'run --source cancer/sim' },
  { item: 'text', page: '/metodologia/', before: 'Nunca escrito', after: 'Nada' },
];
const old = { 'index.html': page(header('')), 'metodologia/index.html': page(`${header('')}<code>run --source sim</code>`) };
const home = '<a href="/">Observatórios do Brasil</a>';
const moved = {
  'index.html': page('<h1>Observatórios do Brasil</h1>'),
  'cancer/index.html': page(header('/cancer', home)),
  'cancer/metodologia/index.html': page(`${header('/cancer', home)}<code>run --source cancer/sim</code>`),
};

test('expected differences pass, and the command shows which entries were used', () => {
  const { status, output } = compare(old, moved, MOVE);
  assert.equal(status, 0, output);
  assert.match(output, /2 times.* page "\/\*" → "\/cancer\/\*"/);
  assert.match(output, /2 times in 2 pages.* text in \* \+ "Observatórios do Brasil"/);
  assert.match(output, /1 time in 1 page\b.* text in \/metodologia\/ "run --source sim" → "run --source cancer\/sim"/);
  assert.match(output, /never used.* "Nunca escrito"/);
});

test('a difference outside the list still fails next to the expected ones', () => {
  const unlisted = compare(old, { ...moved, 'cancer/index.html': moved['cancer/index.html'].replace('>Mapa<', '>O mapa<') }, MOVE);
  assert.equal(unlisted.status, 1, unlisted.output);
  assert.match(unlisted.output, /1 difference\b/);
  assert.match(unlisted.output, /\/cancer\/\n\s+- text "Mapa"\n\s+\+ text "O mapa"/);

  // The entry of the methodology does not reach the other pages.
  const elsewhere = compare({ 'index.html': page('<p>run --source sim</p>') }, { 'index.html': page('<p>run --source cancer/sim</p>') }, [MOVE[6]]);
  assert.equal(elsewhere.status, 1, elsewhere.output);
});

test('a link that the list expected to move and stayed behind fails', () => {
  const { status, output } = compare(old, { ...moved, 'cancer/index.html': moved['cancer/index.html'].replace('/cancer/metodologia/', '/metodologia/') }, MOVE);
  assert.equal(status, 1, output);
  assert.match(output, /- link "\/metodologia\/" \(expected "\/cancer\/metodologia\/"\)\n\s+\+ link "\/metodologia\/"/);
});

test('an expected removal passes', () => {
  const { status, output } = compare({ 'index.html': page('<p>Aviso</p><p>Mapa</p>') }, { 'index.html': page('<p>Mapa</p>') },
    [{ item: 'text', page: '/', before: 'Aviso' }]);
  assert.equal(status, 0, output);
});

test('a list with a mistake is refused', () => {
  for (const entry of [{ item: 'txt', page: '*', before: 'a' }, { item: 'text', before: 'a' }, { item: 'text', page: '*' }, { item: 'link', page: '*', before: '/a', after: '/b*' }]) {
    const { status, output } = compare(old, old, [entry]);
    assert.equal(status, 1, JSON.stringify(entry));
    assert.match(output, /entry 1/i);
  }
});

test('the same difference in many pages is reported once, with its pages', () => {
  const site = word => Object.fromEntries(Array.from({ length: 30 }, (_, index) => [`municipio/${index}/index.html`, page(`<p>${word}</p>`)]));
  const { status, output } = compare(site('antes'), site('depois'));
  assert.equal(status, 1);
  assert.match(output, /30 differences/);
  assert.equal(output.match(/- text "antes"/g).length, 1);
  assert.match(output, /\/municipio\/0\/.*and 27 more pages/);
});
