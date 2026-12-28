import { mapQuestion, referenceText } from './presentation';
import { FLOW_CAVEAT } from '../content/indicator-notes';
import {
  INDICATORS, measuredCasesText, statusDescriptions, statusLabels, trendDescriptions,
  trendPeriodText, valuePeriodText, type IndicatorLayer, type MapMode, type StatusState, type TrendState,
} from './indicator-layer';

/** How the corner summary reads the color in each reading of the map. */
export const CORNER_CAVEAT: Record<MapMode, string> = {
  trend: 'A cor mostra a mudança, não um ranking.',
  status: 'A cor mostra a porcentagem alcançada, não um ranking.',
  treatment_flow: FLOW_CAVEAT,
};

function legendTitle(layer: IndicatorLayer, mode: MapMode): string {
  switch (mode) {
    case 'trend': return `Tendência ${trendPeriodText(layer.period)}`.trim();
    case 'status': return `Situação em ${valuePeriodText(layer.period)}`;
    case 'treatment_flow': return `Primeiro tratamento em ${valuePeriodText(layer.period)}`;
  }
}

/** The part of the full legend that explains each reading, and the name the legend takes in it. */
const FULL_LEGEND: Record<MapMode, { part: string; name: string }> = {
  trend: { part: '.trend-legend', name: 'Legenda da Tendência' },
  status: { part: '.status-legend', name: 'Legenda da Situação' },
  treatment_flow: { part: '.flow-legend', name: 'Legenda das setas' },
};

/** The always-visible summary of the full legend: the question the color answers, period, classes and the reading of the color. */
export function updateLegendCorner(corner: HTMLElement, layer: IndicatorLayer, mode: MapMode): void {
  for (const list of corner.querySelectorAll<HTMLElement>('[data-corner-mode]')) list.hidden = list.dataset.cornerMode !== mode;
  const question = corner.querySelector<HTMLElement>('.legend-corner-question')!;
  question.textContent = mapQuestion(layer.indicator, mode);
  question.hidden = !question.textContent;
  corner.querySelector('.legend-corner-title')!.textContent = legendTitle(layer, mode);
  corner.querySelector('.legend-corner-caveat')!.textContent = CORNER_CAVEAT[mode];
  const labels = statusLabels(layer.indicator);
  for (const label of corner.querySelectorAll<HTMLElement>('[data-status-label]')) label.textContent = labels[label.dataset.statusLabel as StatusState];
  for (const item of corner.querySelectorAll<HTMLElement>('[data-corner-quality]')) item.hidden = !layer.period.quality_years;
}

/** With the own data of a selected municipality, its arrows leave the municipality and not a region. */
export function updateFlowLegend(corner: HTMLElement, ofMunicipality: boolean): void {
  for (const text of corner.querySelectorAll<HTMLElement>('[data-flow-origin]')) text.hidden = (text.dataset.flowOrigin === 'municipality') !== ofMunicipality;
}

/** Keep periods, units and meaning in sync when the indicator changes. */
export function updateLegend(root: HTMLElement, layer: IndicatorLayer, mode: MapMode): void {
  for (const [reading, { part }] of Object.entries(FULL_LEGEND) as [MapMode, { part: string }][]) {
    const section = root.querySelector<HTMLElement>(part)!;
    section.hidden = reading !== mode;
    section.querySelector('h2')!.textContent = legendTitle(layer, reading);
  }
  root.setAttribute('aria-label', FULL_LEGEND[mode].name);
  const reference = layer.reference;
  root.querySelector('.legend-reference')!.textContent = reference
    ? `Referência: ${referenceText(layer.indicator, reference)} — ${reference.label}.` : '';
  const measured = measuredCasesText(layer.period);
  for (const element of root.querySelectorAll('.legend-measured-cases')) element.textContent = measured ? `${measured}.` : '';
  const descriptions = trendDescriptions(INDICATORS[layer.indicator]!);
  for (const element of root.querySelectorAll<HTMLElement>('[data-trend-description]')) {
    element.textContent = descriptions[element.dataset.trendDescription as TrendState];
  }
  const statuses = { labels: statusLabels(layer.indicator), descriptions: statusDescriptions(layer.indicator) };
  for (const element of root.querySelectorAll<HTMLElement>('[data-status-description]')) {
    const state = element.dataset.statusDescription as StatusState;
    element.textContent = statuses.descriptions[state];
    root.querySelector(`.help-trigger[popovertarget="status-legend-${state}"]`)!.textContent = statuses.labels[state];
  }
  const quality = root.querySelector<HTMLElement>('.quality');
  // The arrows have neither the hatching nor the colors that these two explain.
  const arrows = mode === 'treatment_flow';
  if (quality) quality.hidden = arrows || !layer.period.quality_years;
  root.querySelector<HTMLElement>('.legend-method')!.hidden = arrows;
  const provisional = layer.period.provisional;
  root.querySelector('.note')!.textContent = `Período dos dados: ${layer.period.first_year}–${layer.period.last_year}. ` +
    (provisional.length ? `${provisional.join(' e ')} ainda são provisórios e não entram na Tendência.` : 'Todos os anos estão consolidados.');
}
