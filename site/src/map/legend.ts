import { mapQuestion, referenceText } from './presentation';
import { FLOW_CAVEAT } from '../content/indicator-notes';
import {
  INDICATORS, measuredCasesText, statusDescriptions, statusLabels, trendDescriptions,
  trendPeriodText, valuePeriodText, type IndicatorLayer, type MapMode, type Origin, type Period, type StatusState, type TrendState,
} from './indicator-layer';
import { flowYears, type TreatmentFlow } from './treatment-flow';

/** How the corner summary reads the color in each reading of the map. */
export const CORNER_CAVEAT: Record<MapMode, string> = {
  trend: 'A cor mostra a mudança, não um ranking.',
  status: 'A cor mostra a porcentagem alcançada, não um ranking.',
  treatment_flow: FLOW_CAVEAT,
};

const displacementTitle = (years: string) => `Distância típica ${years}`;

/** What the legend names in each reading, with its years. */
export function legendTitle(period: Period, mode: MapMode): string {
  switch (mode) {
    case 'trend': return `Tendência ${trendPeriodText(period)}`.trim();
    case 'status': return `Situação em ${valuePeriodText(period)}`;
    case 'treatment_flow': return displacementTitle(valuePeriodText(period));
  }
}

/** The part of the full legend that explains each reading, and the name the legend takes in it. */
const FULL_LEGEND: Record<MapMode, { part: string; name: string }> = {
  trend: { part: '.trend-legend', name: 'Legenda da Tendência' },
  status: { part: '.status-legend', name: 'Legenda da Situação' },
  treatment_flow: { part: '.flow-legend', name: 'Legenda do Deslocamento' },
};

/** A title whose years never part at their dash when it wraps. */
function unbrokenYears(title: string): (string | HTMLElement)[] {
  const start = title.search(/\d{4}–\d{4}$/);
  if (start < 0) return [title];
  const years = document.createElement('span');
  years.style.whiteSpace = 'nowrap';
  years.textContent = title.slice(start);
  return [title.slice(0, start), years];
}

/** The two places of the legend: `corner`, the summary always over the map, and `full`, which opens from it. */
export interface LegendParts { corner: HTMLElement; full: HTMLElement }

/** What depends on the reading alone: which part of the legend shows, its title, the question of the map and what it warns of. */
function showReading({ corner, full }: LegendParts, indicator: string, mode: MapMode, title: string): void {
  for (const list of corner.querySelectorAll<HTMLElement>('[data-corner-mode]')) list.hidden = list.dataset.cornerMode !== mode;
  const question = corner.querySelector<HTMLElement>('.legend-corner-question')!;
  question.textContent = mapQuestion(indicator, mode);
  question.hidden = !question.textContent;
  corner.dataset.reading = mode;
  corner.querySelector('.legend-corner-title')!.replaceChildren(...unbrokenYears(title));
  corner.querySelector('.legend-corner-caveat')!.textContent = CORNER_CAVEAT[mode];
  for (const [reading, { part }] of Object.entries(FULL_LEGEND)) {
    const section = full.querySelector<HTMLElement>(part)!;
    section.hidden = reading !== mode;
    if (reading === mode) section.querySelector('h2')!.textContent = title;
  }
  full.setAttribute('aria-label', FULL_LEGEND[mode].name);
  // The Deslocamento has no hatching, and explains its data in its own part.
  const quality = full.querySelector<HTMLElement>('.quality');
  if (quality) quality.hidden = mode === 'treatment_flow';
  full.querySelector<HTMLElement>('.legend-method')!.hidden = mode === 'treatment_flow';
}

/** The legend of the Deslocamento from its own documents alone: it is on the map even when the layer of the classes fails. */
export function showDisplacementLegend(parts: LegendParts, indicator: string, flow: TreatmentFlow): void {
  showReading(parts, indicator, 'treatment_flow', displacementTitle(flowYears(flow)));
}

/** Keep the reading, the classes, the periods, the units and their meaning in sync with the layer shown. */
export function updateLegend(parts: LegendParts, layer: IndicatorLayer, mode: MapMode): void {
  const { corner, full: root } = parts;
  showReading(parts, layer.indicator, mode, legendTitle(layer.period, mode));
  const labels = statusLabels(layer.indicator);
  for (const label of corner.querySelectorAll<HTMLElement>('[data-status-label]')) label.textContent = labels[label.dataset.statusLabel as StatusState];
  for (const item of corner.querySelectorAll<HTMLElement>('[data-corner-quality]')) item.hidden = !layer.period.quality_years;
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
  if (quality && !layer.period.quality_years) quality.hidden = true;
  const provisional = layer.period.provisional;
  root.querySelector('.note')!.textContent = `Período dos dados: ${layer.period.first_year}–${layer.period.last_year}. ` +
    (provisional.length ? `${provisional.join(' e ')} ainda são provisórios e não entram na Tendência.` : 'Todos os anos estão consolidados.');
}

/** The points of the services are explained only while the map shows them. */
export function updateServiceLegend({ corner, full }: LegendParts, shown: boolean): void {
  for (const part of [corner, full]) for (const element of part.querySelectorAll<HTMLElement>('[data-service-legend]')) element.hidden = !shown;
}

/** The tone of what the filters leave out is explained only while they leave something out. */
export function updateFilterLegend({ corner, full }: LegendParts, shown: boolean): void {
  for (const part of [corner, full]) for (const element of part.querySelectorAll<HTMLElement>('[data-filter-legend]')) element.hidden = !shown;
}

/** The arrows are explained only while a selection draws them, from the `origin` of its data: the municipality or a whole region. */
export function updateFlowLegend({ corner, full }: LegendParts, origin: Origin | undefined): void {
  for (const part of [corner, full]) {
    for (const element of part.querySelectorAll<HTMLElement>('[data-flow-arrows]')) element.hidden = (element.dataset.flowArrows === 'drawn') !== !!origin;
    for (const text of part.querySelectorAll<HTMLElement>('[data-flow-origin]')) text.hidden = text.dataset.flowOrigin !== origin;
  }
}
