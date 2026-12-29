import { hatchCss } from '../map/indicator-layer';
import type { AxisResultLine, PanelResult } from './panel-result';
import { awayText } from '../map/treatment-flow';

function element(tag: string, className: string, text?: string): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  return node;
}

function swatch(background: string): HTMLElement {
  const mark = element('span', 'result-swatch');
  mark.setAttribute('aria-hidden', 'true');
  mark.style.background = background;
  return mark;
}

/** How many destinations the collapsed summary of a phone lists, the main ones. One more left out would take the line that says so. */
const SUMMARY_DESTINATIONS = 3;

/** Fill the result block of the panel. */
export function renderResult(block: HTMLElement, result: PanelResult): void {
  block.dataset.kind = result.kind;
  const children: HTMLElement[] = [];
  const note = (text: string | null, className = 'result-note') => { if (text) children.push(element('p', className, text)); };
  note(result.notice, 'result-notice');
  note(result.question, 'result-question');
  if (result.phrase) {
    const phrase = element('p', 'result-phrase');
    phrase.append(result.phrase.before, element('span', 'result-value', result.phrase.figure), result.phrase.after);
    if (result.phrase.detail) phrase.append(element('span', 'result-extra', result.phrase.detail));
    children.push(phrase);
  }
  note(result.volume, 'result-note result-extra');
  if (result.destinations.length) {
    const list = element('ul', 'flow-destinations');
    const hidden = result.destinations.length - SUMMARY_DESTINATIONS;
    for (const [i, { name, distance, percent }] of result.destinations.entries()) {
      const item = element('li', hidden > 1 && i >= SUMMARY_DESTINATIONS ? 'result-extra' : '');
      const place = element('span', '', name);
      if (distance) place.append(element('span', 'result-extra', awayText({ distance })));
      item.append(place, ' ', element('strong', '', percent));
      list.append(item);
    }
    children.push(list);
    if (hidden > 1) children.push(element('p', 'result-note result-more', `Mais ${hidden} em “Ver detalhes”.`));
    note(result.distanceNote, 'result-note result-extra');
  }
  if (result.headline) {
    const headline = element('p', 'result-headline');
    headline.append(swatch(result.headline.swatch), result.headline.label);
    children.push(headline);
  }
  note(result.note);
  if (result.readings.length) {
    const readings = element('div', 'result-readings');
    for (const { mode, name, label, swatch: color } of result.readings) {
      const reading = element('p', 'result-class');
      reading.dataset.reading = mode;
      reading.append(element('span', 'result-context', `${name}: `));
      const shown = element('span', 'result-label');
      if (color) shown.append(swatch(color));
      shown.append(element('strong', '', label));
      reading.append(shown);
      readings.append(reading);
    }
    children.push(readings);
  }
  note(result.explanation);
  note([result.basis, result.withoutInformation].filter(Boolean).join(' '));
  if (result.warning) {
    const warning = element('p', 'result-warning');
    warning.append(swatch(hatchCss('transparent')), element('span', '', result.warning));
    children.push(warning);
  }
  note(result.caveat, 'result-caveat');
  block.replaceChildren(...children);
}

/** Write the results into the title of an Eixo, visible while it is closed. */
export function renderAxisResults(axis: HTMLDetailsElement, lines: AxisResultLine[]): void {
  const summary = axis.querySelector<HTMLElement>(':scope > summary')!;
  summary.querySelector('.axis-results')?.remove();
  if (!lines.length) return;
  const box = element('span', 'axis-results');
  for (const line of lines) {
    const row = element('span', 'axis-result');
    row.toggleAttribute('data-current', line.current);
    row.append(element('span', 'axis-result-label', line.label), line.swatch ? swatch(line.swatch) : element('span', 'result-swatch-gap'), element('span', 'axis-result-value', line.text));
    box.append(row);
  }
  summary.append(box);
}
