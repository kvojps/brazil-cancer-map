// Dependency rules between the folders of site/src/ (ADR 16). ALLOWED states what each folder may import.
// A test of the common part never imports an Observatory either.
// The pipeline has the same guard in pipeline/tests/test_architecture.py.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const SITE = fileURLToPath(new URL('../../..', import.meta.url));
const OBSERVATORIES = ['cancer', 'heart-stroke'];

/** Every folder of src/, with the folders it may import. Nothing imports a page. */
const ALLOWED = {
  shared: ['shared'],
  ...Object.fromEntries(OBSERVATORIES.map(name => [name, ['shared', name]])),
  pages: ['shared', ...OBSERVATORIES],
};
/** The only place outside src/ that the code may import from: the published data. */
const PUBLIC = '../public';

/** The parser that Astro itself uses, so it is found through Astro. */
const { parse: parseAstro } = createRequire(createRequire(import.meta.url).resolve('astro/package.json'))('@astrojs/compiler-rs');

/** Every string of the code. A template counts up to its first placeholder. */
function scriptStrings(text) {
  const found = [];
  const visit = node => {
    if (ts.isStringLiteralLike(node) || ts.isTemplateHead(node)) found.push(node.text);
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile('module.ts', text, ts.ScriptTarget.Latest, true));
  return found;
}

/** Every quoted or `url()` value. Comments are matched first, so what they hold is skipped. */
function styleStrings(text) {
  const tokens = text.matchAll(/\/\*[\s\S]*?\*\/|"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'|url\(\s*([^\s"')]+)/gi);
  return [...tokens].map(([, double, single, bare]) => double ?? single ?? bare).filter(Boolean);
}

/** Every string of the frontmatter, the attributes, the expressions, and the `<script>` and `<style>` blocks. Page text is none of them. */
function astroStrings(text) {
  // The parser takes a fence after a comment for page text.
  const { ast, diagnostics } = parseAstro(text.replace(/^(\s*<!--[\s\S]*?-->)+/, ''));
  const error = diagnostics.find(({ severity }) => severity === 'error');
  if (error) throw new Error(`Astro file not read: ${error.text}`);
  const found = [];
  const visit = node => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'Literal' && typeof node.value === 'string') found.push(node.value);
    if (node.type === 'TemplateLiteral') found.push(node.quasis[0].value.cooked);
    if (node.type === 'JSXElement' && node.openingElement.name.name === 'style') {
      for (const child of node.children) if (child.type === 'JSXText') found.push(...styleStrings(child.value));
    }
    Object.values(node).forEach(visit);
  };
  visit(ast);
  return found;
}

/** The reader of each kind of file. A kind without one is rejected, so that its imports never pass unnoticed. */
const READERS = { '.astro': astroStrings, '.css': styleStrings, '.ts': scriptStrings, '.js': scriptStrings, '.mjs': scriptStrings, '.json': () => [] };

const filesOf = src => readdirSync(src, { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile())
  .map(entry => relative(src, join(entry.parentPath, entry.name)).split(sep).join('/'))
  .sort();

/** Files of a kind that has no reader. */
const unread = folder => filesOf(folder).filter(file => !Object.hasOwn(READERS, extname(file)));

/**
 * The paths inside the site that a file names, from the root of the site. Any string that is a relative path or
 * starts with `/src/` counts, whatever the import form around it: packages and page URLs have neither shape.
 */
function pathsNamedIn(site, file) {
  const strings = READERS[extname(file)]?.(readFileSync(join(site, file), 'utf8')) ?? [];
  return strings.filter(text => /^(\.\.?\/|\.\.$|\/src\/)/.test(text))
    // Vite reads `/src/` from the root of the site.
    .map(text => relative(site, text.startsWith('/') ? join(site, text) : resolve(site, dirname(file), text)).split(sep).join('/'));
}

/** Each import between files of the site, as the importing file and the folder, or the outside path, it reaches. */
const dependencies = site => filesOf(join(site, 'src')).flatMap(file => pathsNamedIn(site, `src/${file}`).map(path => {
  const [root, folder = ''] = path.split('/');
  return { file, target: root === 'src' ? folder : `../${root}` };
}));

/** Imports against the direction of the rules. */
const violations = site => dependencies(site)
  .filter(({ file, target }) => target !== PUBLIC && !(ALLOWED[file.split('/')[0]] ?? []).includes(target))
  .map(({ file, target }) => `${file} imports ${target}`);

/** Files outside the known folders, for which no rule was decided. */
const misplaced = site => filesOf(join(site, 'src')).filter(file => !file.includes('/') || !Object.hasOwn(ALLOWED, file.split('/')[0]));

/** This file names forbidden paths as examples, in strings that the guard would take for imports. */
const EXAMPLES = 'node/shared/architecture.test.mjs';

/** Tests of the common part that reach an Observatory, in src/ or in the folders of the tests. */
const testViolations = site => filesOf(join(site, 'tests'))
  .filter(file => file.split('/')[1] === 'shared' && file !== EXAMPLES)
  .flatMap(file => pathsNamedIn(site, `tests/${file}`).flatMap(path => {
    const folders = path.split('/');
    const index = folders.findIndex(folder => OBSERVATORIES.includes(folder));
    return index < 0 ? [] : [`${file} imports ${folders.slice(0, index + 1).join('/')}`];
  }));

/** Checks a temporary site with these files in src/. */
function withSite(files, check) {
  const site = mkdtempSync(join(tmpdir(), 'site-architecture-'));
  try {
    for (const [name, text] of Object.entries(files)) {
      const path = join(site, 'src', name);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, text);
    }
    check(site);
  } finally {
    rmSync(site, { recursive: true, force: true });
  }
}

test('the site follows the dependency rules', () => {
  assert.deepEqual(violations(SITE), []);
});

test('every file of the site is in a known folder', () => {
  assert.deepEqual(misplaced(SITE), []);
});

test('every file of the site is of a kind read for imports', () => {
  assert.deepEqual(unread(join(SITE, 'src')), []);
});

test('no test of the common part imports an Observatory', () => {
  assert.deepEqual(testViolations(SITE), []);
  assert.deepEqual(unread(join(SITE, 'tests')).filter(file => file.split('/')[1] === 'shared'), []);
});

test('the dependency rules reach the code of the site', () => {
  const edges = new Set(dependencies(SITE).map(({ file, target }) => `${file} → ${target}`));
  for (const edge of [
    'shared/Base.astro → shared',
    'cancer/Layout.astro → shared',
    'cancer/components/MapExperience.astro → ../public',
    'cancer/map/municipality-map.ts → cancer',
    'pages/index.astro → cancer',
  ]) assert.ok(edges.has(edge), edge);
});

test('an import against the direction is a violation', () => {
  for (const [file, specifier, target] of [
    ['cancer/map/view.ts', '../../heart-stroke/map/view', 'heart-stroke'],
    ['heart-stroke/map/view.ts', '../../cancer/map/view', 'cancer'],
    ['shared/menu.ts', '../cancer/observatory', 'cancer'],
    ['shared/menu.ts', '../heart-stroke/observatory', 'heart-stroke'],
    ['shared/menu.ts', '../pages/index.astro', 'pages'],
    ['cancer/menu.ts', '../pages/index.astro', 'pages'],
    ['heart-stroke/menu.ts', '../pages/index.astro', 'pages'],
    ['pages/index.ts', './metodologia.astro', 'pages'],
    ['shared/menu.ts', '/src/cancer/observatory', 'cancer'],
    ['cancer/menu.ts', '../components/Menu.astro', 'components'],
    ['cancer/menu.ts', '../../tests/helpers', '../tests'],
  ]) withSite({ [file]: `import x from '${specifier}';\n` }, site => {
    assert.deepEqual(violations(site), [`${file} imports ${target}`]);
  });
});

test('an import along the direction is accepted', () => {
  withSite({
    'shared/menu.ts': "import './theme.css';\nimport { x } from './components/x';\nimport data from '../../public/dados/municipalities.json';\n",
    'cancer/map/view.ts': "import { x } from '../../shared/menu';\nimport { y } from '../profile/y';\nimport { feature } from 'topojson-client';\n",
    'heart-stroke/observatory.ts': "import { x } from '../shared/menu';\nimport { y } from './map/view';\n",
    'pages/index.astro': "---\nimport A from '../shared/Base.astro';\nimport B from '../cancer/Layout.astro';\nimport C from '../heart-stroke/Layout.astro';\n---\n<A />\n",
  }, site => {
    assert.deepEqual(violations(site), []);
    assert.deepEqual(misplaced(site), []);
  });
});

test('every import form is checked, in every kind of file', () => {
  const forms = {
    static: "import { x } from '../cancer/x';",
    'multi-line': "import {\n  x,\n  type Y,\n} from '../cancer/x';",
    'type-only': "import type { X } from '../cancer/x';",
    'type expression': "type X = import('../cancer/x').X;",
    'side-effect': "import '../cancer/x';",
    're-export': "export { x } from '../cancer/x';",
    're-export of everything': "export * from '../cancer/x';",
    dynamic: "const late = async () => { await import('../cancer/x'); };",
    'dynamic with a template': 'const late = name => import(`../cancer/${name}.ts`);',
    'dynamic with a sum': "const late = name => import('../cancer/' + name);",
    glob: "const all = import.meta.glob(['../cancer/*.ts']);",
    url: "const worker = new URL('../cancer/w.ts', import.meta.url);",
    require: "import x = require('../cancer/x');",
  };
  for (const [form, code] of Object.entries(forms)) {
    for (const [file, text] of [
      ['shared/a.ts', code],
      ['shared/a.astro', `---\n${code}\n---\n<p>a</p>\n`],
      ['shared/b.astro', `<p>a</p>\n<script>\n${code}\n</script>\n`],
    ]) withSite({ [file]: text }, site => {
      assert.deepEqual(violations(site), [`${file} imports cancer`], `${form} in ${file}`);
    });
  }
  for (const rule of ['@import "../cancer/x.css";', "@import '../cancer/x.css' layer(a);", '@import url(../cancer/x.css);', '@import url("../cancer/x.css") print;',
    '@import"../cancer/x.css";', '.a { composes: b from "../cancer/x.css"; }', '.a { background: url(../cancer/x.svg); }']) {
    for (const [file, text] of [['shared/a.css', rule], ['shared/a.astro', `<p>a</p>\n<style>\n${rule}\n</style>\n`]]) {
      withSite({ [file]: text }, site => assert.deepEqual(violations(site), [`${file} imports cancer`], `${rule} in ${file}`));
    }
  }
  for (const text of [
    "--- \nimport x from '../cancer/x';\n--- \n<p>a</p>\n",
    "<!-- a -->\n---\nimport x from '../cancer/x';\n---\n<p>a</p>\n",
    "<p>{(await import('../cancer/x')).name}</p>\n",
    '<script src="../cancer/x.ts"></script>\n',
    '<script src = "../cancer/x.ts"></script>\n',
    '<script src={"../cancer/x.ts"}></script>\n',
    '<link rel="stylesheet" href="/src/cancer/x.css">\n',
  ]) withSite({ 'shared/a.astro': text }, site => {
    assert.deepEqual(violations(site), ['shared/a.astro imports cancer'], text);
  });
});

test('comments and plain text are not imports', () => {
  withSite({
    'shared/a.ts': "// import x from '../cancer/x';\n/* import '../cancer/x'; */\nconst text = \"import x from '../cancer/x'\";\n",
    'shared/a.css': '/* @import "../cancer/x.css"; url(../cancer/x.svg) */\n',
    'shared/a.astro': "---\n// '../cancer/x'\n---\n<!-- <script>import '../cancer/x';</script> -->\n<p>import '../cancer/x'</p>\n{/* '../cancer/x' */}\n",
    'pages/index.astro': '<a href="/municipios/">See the municipalities.</a>\n<a href="https://example.org/src/cancer/x">a</a>\n{["a", "b"].join(".")}\n',
  }, site => assert.deepEqual(violations(site), []));
});

test('a file outside the known folders is misplaced', () => {
  withSite({
    'cancer/map/view.ts': '',
    'cancer.ts': '',
    'components/Menu.astro': '',
    'heart_stroke/observatory.ts': '',
    'heart-stroke/observatory.ts': '',
    'pages/index.astro': '',
    'shared/theme.css': '',
  }, site => assert.deepEqual(misplaced(site), ['cancer.ts', 'components/Menu.astro', 'heart_stroke/observatory.ts']));
});

test('a file of a kind that is not read for imports is reported', () => {
  withSite({ 'shared/a.scss': '', 'shared/b.mdx': '', 'cancer/c.tsx': '', 'shared/d.ts': '', 'shared/e.js': '', 'shared/f.css': '', 'shared/g.astro': '' }, site => {
    assert.deepEqual(unread(join(site, 'src')), ['cancer/c.tsx', 'shared/a.scss', 'shared/b.mdx']);
  });
});

test('a test of the common part that imports an Observatory is a violation', () => {
  withSite({
    '../tests/node/shared/a.test.mjs': "import { x } from '../../../src/shared/x.ts';\nimport { cancer } from '../../../src/cancer/observatory.ts';\n",
    '../tests/browser/shared/b.test.mjs': "const late = await import('../../../src/heart-stroke/observatory.ts');\n",
    '../tests/integration/shared/deep/c.test.mjs': "import { helper } from '../../cancer/helper.mjs';\n",
    '../tests/node/shared/d.test.mjs': "import { x } from '../../../src/shared/x.ts';\nimport { run } from '../../../scripts/run.mjs';\n",
    '../tests/node/cancer/e.test.mjs': "import { cancer } from '../../../src/cancer/observatory.ts';\n",
  }, site => assert.deepEqual(testViolations(site), [
    'browser/shared/b.test.mjs imports src/heart-stroke',
    'integration/shared/deep/c.test.mjs imports tests/integration/cancer',
    'node/shared/a.test.mjs imports src/cancer',
  ]));
});
