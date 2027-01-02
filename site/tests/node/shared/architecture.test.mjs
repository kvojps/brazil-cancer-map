// Dependency rules between the folders of site/src/ (ADR 16). ALLOWED states what each folder may import.
// The pipeline has the same guard in pipeline/tests/test_architecture.py.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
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

/** The text a specifier starts with, when it is known: a template counts up to its first placeholder. */
function literalText(node) {
  if (!node) return [];
  if (ts.isStringLiteralLike(node)) return [node.text];
  if (ts.isTemplateExpression(node)) return [node.head.text];
  if (ts.isArrayLiteralExpression(node)) return node.elements.flatMap(literalText);
  return [];
}

/** Static, type-only, side-effect and dynamic imports, re-exports and `import.meta.glob`. */
function scriptImports(text) {
  const found = [];
  const visit = node => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) found.push(...literalText(node.moduleSpecifier));
    else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) found.push(...literalText(node.argument.literal));
    else if (ts.isCallExpression(node)) {
      const callee = node.expression;
      if (callee.kind === ts.SyntaxKind.ImportKeyword || callee.getText() === 'import.meta.glob') found.push(...literalText(node.arguments[0]));
    }
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile('module.ts', text, ts.ScriptTarget.Latest, true));
  return found;
}

function styleImports(text) {
  const rules = text.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/@import\s+(?:url\(\s*)?(?:"([^"]+)"|'([^']+)'|([^\s"');]+))/gi);
  return [...rules].map(([, double, single, bare]) => double ?? single ?? bare);
}

/** The frontmatter, and the `<script>` and `<style>` blocks of the template. */
function astroImports(text) {
  const [fence = '', frontmatter = ''] = text.match(/^\s*---\r?\n([\s\S]*?)\r?\n---/) ?? [];
  const template = text.slice(fence.length).replace(/<!--[\s\S]*?-->/g, '');
  const found = scriptImports(frontmatter);
  for (const [, tag, attributes, body] of template.matchAll(/<(script|style)\b([^>]*)>([\s\S]*?)<\/\1>/gi)) {
    if (tag.toLowerCase() === 'style') found.push(...styleImports(body));
    else found.push(...scriptImports(body), ...[...attributes.matchAll(/\bsrc=["']([^"']+)["']/g)].map(([, src]) => src));
  }
  return found;
}

function importsOf(name, text) {
  if (/\.astro$/.test(name)) return astroImports(text);
  if (/\.css$/.test(name)) return styleImports(text);
  return /\.[cm]?[jt]sx?$/.test(name) ? scriptImports(text) : [];
}

const filesOf = src => readdirSync(src, { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile())
  .map(entry => relative(src, join(entry.parentPath, entry.name)).split(sep).join('/'))
  .sort();

/** Each import between files of the site, as the importing file and the folder, or the outside path, it reaches. */
function dependencies(site) {
  const src = join(site, 'src');
  return filesOf(src).flatMap(file => importsOf(file, readFileSync(join(src, file), 'utf8'))
    // Packages and virtual modules have no path. Vite reads `/src/` from the root of the site.
    .filter(specifier => /^(\.\.?(\/|$)|\/src\/)/.test(specifier))
    .map(specifier => {
      const target = specifier.startsWith('/') ? join(site, specifier) : resolve(dirname(join(src, file)), specifier);
      const path = relative(src, target).split(sep).join('/');
      return { file, target: path.startsWith('../') ? path.split('/').slice(0, 2).join('/') : path.split('/')[0] };
    }));
}

/** Imports against the direction of the rules. */
const violations = site => dependencies(site)
  .filter(({ file, target }) => target !== PUBLIC && !(ALLOWED[file.split('/')[0]] ?? []).includes(target))
  .map(({ file, target }) => `${file} imports ${target}`);

/** Files outside the known folders, for which no rule was decided. */
const misplaced = site => filesOf(join(site, 'src')).filter(file => !file.includes('/') || !Object.hasOwn(ALLOWED, file.split('/')[0]));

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
    glob: "const all = import.meta.glob(['../cancer/*.ts']);",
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
  for (const rule of ['@import "../cancer/x.css";', "@import '../cancer/x.css' layer(a);", '@import url(../cancer/x.css);', '@import url("../cancer/x.css") print;']) {
    for (const [file, text] of [['shared/a.css', rule], ['shared/a.astro', `<p>a</p>\n<style>\n${rule}\n</style>\n`]]) {
      withSite({ [file]: text }, site => assert.deepEqual(violations(site), [`${file} imports cancer`], `${rule} in ${file}`));
    }
  }
  withSite({ 'shared/a.astro': '<script src="../cancer/x.ts"></script>\n' }, site => {
    assert.deepEqual(violations(site), ['shared/a.astro imports cancer']);
  });
});

test('comments and plain text are not imports', () => {
  withSite({
    'shared/a.ts': "// import x from '../cancer/x';\n/* import '../cancer/x'; */\nconst text = \"import x from '../cancer/x'\";\n",
    'shared/a.css': '/* @import "../cancer/x.css"; */\n',
    'shared/a.astro': "<!-- <script>import '../cancer/x';</script> -->\n<p>import '../cancer/x'</p>\n",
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
