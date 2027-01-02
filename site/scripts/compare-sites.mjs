// Compares the pages of two generated sites: addresses, metadata, text, links, anchors and attributes.
// Only the differences of a list written beforehand pass (site/tests/README.md, section Comparar dois sites gerados).
// Run with `node site/scripts/compare-sites.mjs <before> <after> [expected.json]`.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

/** What a page is made of here. `page` and `file` are addresses of the site itself. */
const PAGE_ITEMS = ['title', 'description', 'text', 'hidden-text', 'label', 'link', 'anchor', 'attribute', 'meta'];
const SITE_ITEMS = ['page', 'file'];

const LABEL_ATTRIBUTES = new Set(['aria-label', 'aria-description', 'alt', 'placeholder', 'title']);
const LINK_ATTRIBUTES = new Set(['href', 'xlink:href', 'src', 'srcset', 'action', 'formaction', 'poster']);
/** Attributes about the looks only, or that Astro names after the file of the component. All the others are compared. */
const IGNORED_ATTRIBUTE = /^(class|style|data-astro-cid-.+)$/;
/** In a drawing the attributes are geometry and paint, except these. */
const DRAWING_ATTRIBUTE = /^(data-.+|aria-.+|role)$/;
/** Elements that do not interrupt the sentence they are in. A link does, so that its text is an item of its own. */
const INLINE_ELEMENTS = new Set(['abbr', 'b', 'bdi', 'br', 'cite', 'code', 'data', 'del', 'dfn', 'em', 'i', 'ins', 'kbd', 'mark', 'q', 's', 'samp', 'script', 'small', 'span', 'strong', 'style', 'sub', 'sup', 'time', 'tspan', 'u', 'var', 'wbr']);
/** Elements that are items of their own but sit in the line, where the space around them shows. */
const LINE_ELEMENTS = new Set(['a', 'audio', 'button', 'canvas', 'iframe', 'img', 'input', 'label', 'meter', 'object', 'picture', 'progress', 'select', 'svg', 'textarea', 'video']);
/** Those whose content belongs to the same line; the others are a box, and the space at its inner edges does not show. */
const OPEN_LINE_ELEMENTS = new Set(['a', 'label']);
const VOID_ELEMENTS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);

/** The names Astro gives to its styles and scripts carry a hash and the name of the component. */
const INTERNAL_ASSET = /^\/_astro\/[^/]+\.[\w-]{8}\.(css|m?js)$/;

const TAG = /<!--[\s\S]*?-->|<![^>]*>|<(\/?)([a-zA-Z][^\s/>]*)((?:[^>"']+|"[^"]*"|'[^']*')*)>/g;
const ATTRIBUTE = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };
const decode = text => text.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (entity, hex, decimal, name) =>
  hex || decimal ? String.fromCodePoint(hex ? parseInt(hex, 16) : Number(decimal)) : ENTITIES[name] ?? entity);
/** Unlike `\s`, leaves the non-breaking space alone. */
const collapse = text => text.replace(/[ \t\r\n\f]+/g, ' ');

/** Everything the comparison sees in a page, in document order. */
function readPage(html) {
  const items = [];
  const open = [];
  let run = '';
  let followsLine = false;
  const isHidden = () => open.at(-1)?.hidden ?? false;
  const isDrawing = () => open.some(({ name }) => name === 'svg');
  const add = (item, value) => items.push({ item, value });

  /**
   * Ends a stretch of text. The space at each of its edges counts only next to something in the same line:
   * `precedesLine` says so of what comes after this stretch, and `opensLine` of what comes before the next one.
   */
  function endRun(precedesLine, opensLine) {
    let text = collapse(decode(run));
    if (!followsLine) text = text.replace(/^ /, '');
    if (!precedesLine) text = text.replace(/ $/, '');
    if (text) add(open.at(-1)?.name === 'title' && !isDrawing() ? 'title' : isHidden() ? 'hidden-text' : 'text', text);
    run = '';
    followsLine = opensLine;
  }

  function readMeta(attributes) {
    const key = ['name', 'property', 'http-equiv', 'itemprop', 'charset'].find(candidate => attributes.has(candidate));
    const [name, content] = [attributes.get(key), attributes.get('content') ?? ''];
    if (name === 'description') add('description', content);
    else add('meta', key === 'charset' ? `charset=${name}` : `${name}=${content}`);
    readAttributes('meta', [...attributes].filter(([attribute]) => attribute !== key && attribute !== 'content'));
  }

  function readAttributes(name, attributes) {
    const drawing = name === 'svg' || isDrawing();
    for (const [attribute, value] of attributes) {
      if (IGNORED_ATTRIBUTE.test(attribute)) continue;
      if (attribute === 'id' || (attribute === 'name' && name === 'a')) add('anchor', value);
      else if (LABEL_ATTRIBUTES.has(attribute)) add('label', value);
      else if (LINK_ATTRIBUTES.has(attribute) || /^data-(.+-)?(url|href|src)$/.test(attribute) || /^\.{0,2}\//.test(value)) {
        add('link', value.replace(INTERNAL_ASSET, '/_astro/($1)'));
      } else if (!drawing || DRAWING_ATTRIBUTE.test(attribute)) add('attribute', `${name} ${attribute}=${value}`);
    }
  }

  let position = 0;
  TAG.lastIndex = 0;
  for (let tag; (tag = TAG.exec(html));) {
    run += html.slice(position, tag.index);
    position = TAG.lastIndex;
    if (!tag[2]) continue;
    const name = tag[2].toLowerCase();
    const boundary = !INLINE_ELEMENTS.has(name);
    const inner = !boundary || OPEN_LINE_ELEMENTS.has(name);
    const outer = inner || LINE_ELEMENTS.has(name);
    if (tag[1]) {
      const index = open.findLastIndex(element => element.name === name);
      if (index === -1) continue;
      if (boundary || open[index].hidden !== (open[index - 1]?.hidden ?? false)) endRun(inner, outer);
      open.length = index;
      continue;
    }
    const attributes = new Map(Array.from(tag[3].matchAll(ATTRIBUTE), ([, key, double, single, bare]) => [key.toLowerCase(), decode(double ?? single ?? bare ?? '')]));
    const hidden = isHidden() || attributes.has('hidden') || name === 'template';
    if (boundary || hidden !== isHidden()) endRun(outer, VOID_ELEMENTS.has(name) ? outer : inner);
    if (name === 'br') run += ' ';
    if (name === 'meta') readMeta(attributes);
    else readAttributes(name, attributes);
    if (name === 'script' || name === 'style') {
      const end = html.indexOf(`</${name}`, position);
      position = TAG.lastIndex = end === -1 ? html.length : end;
    }
    if (!VOID_ELEMENTS.has(name) && !tag[3].endsWith('/')) open.push({ name, hidden });
  }
  run += html.slice(position);
  endRun(false, false);
  return items;
}

/** What `*` stands for in the pattern, `''` when it has none, or undefined when the value does not match. */
function match(pattern, value) {
  const star = pattern.indexOf('*');
  if (star === -1) return pattern === value ? '' : undefined;
  const [start, end] = [pattern.slice(0, star), pattern.slice(star + 1)];
  const matches = value.length >= start.length + end.length && value.startsWith(start) && value.endsWith(end);
  return matches ? value.slice(start.length, value.length - end.length) : undefined;
}

const quote = value => JSON.stringify(value).replaceAll('\u00a0', '\\u00a0');
function describe({ item, page, before, after }) {
  const change = before === undefined ? `+ ${quote(after)}` : after === undefined ? `- ${quote(before)}` : `${quote(before)} → ${quote(after)}`;
  return `${item}${page === undefined ? '' : ` in ${page}`} ${change}`;
}

function readExpected(path) {
  const list = JSON.parse(readFileSync(path, 'utf8'));
  if (!Array.isArray(list)) throw new Error('The expected differences must be a list.');
  return list.map((entry, index) => {
    const refuse = reason => { throw new Error(`Expected differences, entry ${index + 1}: ${reason}.`); };
    const { item, page, before, after, ...unknown } = entry;
    const stars = value => (value ?? '').split('*').length - 1;
    if (Object.keys(unknown).length) refuse(`unknown field ${Object.keys(unknown).join(', ')}`);
    if (![...PAGE_ITEMS, ...SITE_ITEMS].includes(item)) refuse(`"item" must be one of ${[...PAGE_ITEMS, ...SITE_ITEMS].join(', ')}`);
    if ([page, before, after].some(value => value !== undefined && typeof value !== 'string')) refuse('"page", "before" and "after" must be texts');
    if (PAGE_ITEMS.includes(item) !== (page !== undefined)) refuse(`"page" is ${page === undefined ? 'required' : 'not used'} for ${item}`);
    if (before === undefined && after === undefined) refuse('"before", "after" or both are required');
    if ([page, before, after].some(value => stars(value) > 1)) refuse('only one * is allowed in each field');
    if (before !== undefined && stars(after) > stars(before)) refuse('"after" has a * that "before" does not');
    return { ...entry, times: 0, pages: new Set() };
  });
}

/** The entry that says how this value, of the site before, changes. */
const findChange = (entries, item, value) => entries.find(entry => entry.item === item && entry.before !== undefined && match(entry.before, value) !== undefined);
/** The entry that lets this value, of the site after, be there without having been before. */
const findAddition = (entries, item, value) => entries.find(entry => entry.item === item && entry.before === undefined && match(entry.after, value) !== undefined);
/** What the value becomes, or undefined when the entry removes it. */
const applyChange = (entry, value) => entry.after?.replace('*', () => match(entry.before, value));

/**
 * Walks two lists of items and reports what is not in both. The entries first turn the old list
 * into the one expected now, so an item that should have changed and did not is also reported.
 */
function compareItems(old, current, entries, { use, report }) {
  const added = ({ item, value }) => findAddition(entries, item, value);
  const expected = old.flatMap(({ item, value }) => {
    const entry = findChange(entries, item, value);
    const target = entry ? applyChange(entry, value) : value;
    if (target !== undefined) return [{ item, value: target, old: value, entry }];
    use(entry);
    return [];
  });
  const same = (i, j) => expected[i].value === current[j].value && expected[i].item === current[j].item;

  /** How many items to leave behind on each side until the two lists agree again. */
  function distanceToAgreement(i, j) {
    const [left, right] = [expected.length - i, current.length - j];
    for (let total = 1; total <= 200; total++) {
      for (let skipped = Math.max(0, total - right + 1); skipped <= Math.min(total, left - 1); skipped++) {
        if (same(i + skipped, j + total - skipped)) return [skipped, total - skipped];
      }
    }
    return left && right ? [1, 1] : [left, right];
  }

  let [i, j] = [0, 0];
  while (i < expected.length || j < current.length) {
    if (i < expected.length && j < current.length && same(i, j)) {
      if (expected[i].entry) use(expected[i].entry);
      i++;
      j++;
      continue;
    }
    const entry = j < current.length ? added(current[j]) : undefined;
    if (entry) {
      use(entry);
      j++;
      continue;
    }
    const [removals, additions] = distanceToAgreement(i, j);
    const unexpected = current.slice(j, j + additions).filter(item => {
      const addition = added(item);
      if (addition) use(addition);
      return !addition;
    });
    for (const removal of expected.slice(i, i + removals)) {
      const pair = unexpected.findIndex(({ item }) => item === removal.item);
      report(removal, pair === -1 ? undefined : unexpected.splice(pair, 1)[0]);
    }
    for (const addition of unexpected) report(undefined, addition);
    i += removals;
    j += additions;
  }
}

/** The stretch of a long text around the point where it starts to differ. */
function excerpt(value, other) {
  let start = 0;
  while (start < value.length && value[start] === other?.[start]) start++;
  start = value.length > 160 ? Math.max(0, start - 60) : 0;
  const end = start + 160;
  return quote(`${start ? '…' : ''}${value.slice(start, end)}${end < value.length ? '…' : ''}`);
}

function readSite(root) {
  const addresses = readdirSync(root, { recursive: true, withFileTypes: true }).filter(entry => !entry.isDirectory())
    .map(entry => `/${relative(root, join(entry.parentPath, entry.name)).split(sep).join('/')}`).sort();
  const pages = new Map(addresses.filter(address => address.endsWith('.html')).map(address => [address.replace(/\/index\.html$/, '/'), join(root, address)]));
  if (!pages.size) throw new Error(`No pages found in ${root}.`);
  return { pages, files: addresses.filter(address => !address.endsWith('.html') && !INTERNAL_ASSET.test(address)) };
}

/** Kinds of difference kept to be shown. The others are only counted, so that two unrelated sites fit in memory. */
const SHOWN_LIMIT = 500;

function compareSites(before, after, entries) {
  const [old, current] = [readSite(before), readSite(after)];
  const result = { pages: 0, differences: 0, hiddenDifferences: 0, groups: new Map() };
  const on = address => ({
    use(entry) {
      entry.times++;
      if (address) entry.pages.add(address);
    },
    report(removal, addition) {
      result.differences++;
      const lines = [];
      if (removal) lines.push(`- ${removal.item} ${excerpt(removal.old, addition?.value)}${removal.value === removal.old ? '' : ` (expected ${excerpt(removal.value, addition?.value)})`}`);
      if (addition) lines.push(`+ ${addition.item} ${excerpt(addition.value, removal?.value)}`);
      const key = lines.join('\n  ');
      if (!result.groups.has(key) && result.groups.size === SHOWN_LIMIT) {
        result.hiddenDifferences++;
        return;
      }
      if (!result.groups.has(key)) result.groups.set(key, new Set());
      if (address) result.groups.get(key).add(address);
    },
  });

  const moved = new Map();
  for (const [item, olds, currents] of [['page', [...old.pages.keys()], [...current.pages.keys()]], ['file', old.files, current.files]]) {
    const remaining = new Set(currents);
    const missing = [];
    for (const value of olds) {
      const entry = findChange(entries, item, value);
      const target = entry ? applyChange(entry, value) : value;
      if (target === undefined) on().use(entry);
      else if (remaining.delete(target)) {
        if (entry) on().use(entry);
        if (item === 'page') moved.set(value, target);
      } else missing.push({ item, value: target, old: value });
    }
    for (const removal of missing) on().report(removal);
    for (const value of remaining) {
      const entry = findAddition(entries, item, value);
      if (entry) on().use(entry);
      else on().report(undefined, { item, value });
    }
  }

  for (const [address, target] of moved) {
    result.pages++;
    compareItems(readPage(readFileSync(old.pages.get(address), 'utf8')), readPage(readFileSync(current.pages.get(target), 'utf8')),
      entries.filter(({ page }) => page !== undefined && match(page, address) !== undefined), on(target));
  }
  return result;
}

const count = (number, noun) => `${number} ${noun}${number === 1 ? '' : 's'}`;

function main([before, after, list]) {
  if (!before || !after) throw new Error('Usage: node site/scripts/compare-sites.mjs <before> <after> [expected.json]');
  const entries = list ? readExpected(list) : [];
  const { pages, differences, hiddenDifferences, groups } = compareSites(before, after, entries);
  for (const [lines, addresses] of groups) {
    const shown = [...addresses].slice(0, 3).join(', ');
    console.log(`${shown}${addresses.size > 3 ? ` and ${count(addresses.size - 3, 'more page')}` : ''}${shown ? '\n  ' : ''}${lines}\n`);
  }
  if (hiddenDifferences) console.log(`${count(hiddenDifferences, 'more difference')} not shown.\n`);
  if (entries.length) {
    console.log('Expected differences:');
    for (const entry of entries) {
      const usage = entry.times ? `${count(entry.times, 'time')}${entry.pages.size ? ` in ${count(entry.pages.size, 'page')}` : ''}` : 'never used';
      console.log(`  ${usage}: ${describe(entry)}`);
    }
    console.log();
  }
  console.log(`${count(pages, 'page')} compared, ${count(differences, 'difference')}${entries.length ? ' outside the list' : ''}.`);
  process.exitCode = differences ? 1 : 0;
}

try {
  main(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
