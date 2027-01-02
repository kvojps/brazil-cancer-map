import {
  formatIndicatorValue, formatPercent, hatchCss, INDICATORS, isHatched, statusLabels, statusState, statusSwatch, TREND_LABELS,
  trendPeriodText, trendState, trendSwatch, valueBasisText,
  type ClassMode, type MapMode, type MunicipalityIndicator, type Period, type StatusClass, type TrendClass,
} from './indicator-layer.ts';
import { INSUFFICIENT } from '../content/indicator-notes.ts';

/** What a layer and a profile both say about an indicator, apart from its municipalities. */
export interface IndicatorData {
  period: Period;
  has_status: boolean;
  reference: { value: number; label: string } | null;
}

/** The sentence of a municipality, with its figure apart so it can stand out. The collapsed summary leaves `detail` for the open one. */
export interface Phrase { before: string; figure: string; after: string; detail?: string }

/** One of the two readings of a result: its name, its class and the color and texture of the map. */
export interface Reading { mode: ClassMode; name: string; label: string; swatch: string | null }

/** What the tooltip, the List, the summary, the panel and the static page all say about a municipality. */
export interface Presentation {
  /** What the phrase answers; null where there is no Situação to ask about. */
  question: string | null;
  /** Null without a number. */
  phrase: Phrase | null;
  /** The Situação and the Tendência, where they exist, the reading of the map first. */
  readings: Reading[];
  /** Whose data it is, or why there is none; null when only the adjustment explains the lack. */
  origin: string | null;
  /** What to add to the reason when there is no data, for the indicators that have it. */
  reassurance: string | null;
  /** Whether the data is of the whole region, which has to be said before the number. */
  regional: boolean;
  /** The C55 adjustment that cannot be calculated, when it is the case. */
  adjustment: string | null;
  /** The period of the number and the cases it is measured on. */
  basis: string;
}

/** Says briefly that a value is of the whole region, where the full origin does not fit. */
export const REGIONAL_MARK = 'Dado da região';
/** Takes the place of a result the profile does not have for a cancer type. */
export const UNAVAILABLE_LABEL = 'Sem dado neste recorte';
export const ADJUSTMENT_LABEL = 'Ajuste não calculável';
const ADJUSTMENT_TEXT = `${ADJUSTMENT_LABEL}: faltam registros para estimar a redistribuição do C55.`;
/** Neither a class nor Dado insuficiente, whose dots mean something else (cancer spec, section 11.1). */
export const NO_CLASS_SWATCH = 'var(--soft)';

/** What the map and the List answer in the Deslocamento para tratamento. */
export const DISPLACEMENT_QUESTION = 'Quanto os moradores se deslocam para começar o tratamento?';

/** The question the map answers in this mode, as its title; null where the name of the indicator says it. */
export function mapQuestion(indicator: string, mode: MapMode): string | null {
  switch (mode) {
    case 'status': return INDICATORS[indicator]!.question ?? null;
    case 'trend': return null;
    case 'treatment_flow': return DISPLACEMENT_QUESTION;
  }
}

/** The class a result is shown by: HPV has only Situação, whatever the map's mode, and mortality only Tendência. The Deslocamento leaves it at the default one. */
export function readingMode(indicator: string, mode: MapMode, data: Pick<IndicatorData, 'has_status'>): ClassMode {
  if (INDICATORS[indicator]!.withoutTrend) return 'status';
  switch (mode) {
    case 'treatment_flow':
    case 'status': return data.has_status ? 'status' : 'trend';
    case 'trend': return 'trend';
  }
}

/** Whether a result carries the band C of the map, which only the treatment indicator has (cancer spec, section 11.1). */
export function showsBandC(indicator: string, entry: MunicipalityIndicator | undefined, mode: ClassMode): boolean {
  return INDICATORS[indicator]!.hasTreatmentQuality && isHatched(entry, mode);
}

/** The value on the scale of the classes: a ratio of exams reads as the percentage of the expected ones. */
function percentOf(indicator: string, value: number): number {
  // Multiplying by 100 leaves binary noise, as in 28.499999999999996, that would round the wrong way.
  return INDICATORS[indicator]?.unit === 'ratio' ? Number((value * 100).toFixed(6)) : value;
}

const whole = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0, useGrouping: false });

/** Where each published class ends. The class comes from the unrounded value, so a figure that gets here was rounded up. */
function classEnd(indicator: string, status: StatusClass | null, reference: { value: number } | null): number {
  if (status === 'below_25') return 25;
  if (status === 'from_25_to_50') return 50;
  return status === 'from_50_to_reference' && reference ? percentOf(indicator, reference.value) : Infinity;
}

function figure(indicator: string, entry: Pick<MunicipalityIndicator, 'value' | 'status'>, reference: { value: number } | null): { qualifier: string; number: string } {
  if (entry.value === null || INDICATORS[indicator]!.unit === 'rate') return { qualifier: '', number: formatIndicatorValue(indicator, entry.value) };
  const value = percentOf(indicator, entry.value);
  const end = classEnd(indicator, entry.status, reference);
  if (Math.round(value) >= end) {
    // With one decimal it may still read as the cut, and the published value may already have been rounded to it.
    return Math.round(Number((value * 10).toFixed(6))) / 10 < end ? { qualifier: '', number: formatPercent(value) } : { qualifier: 'quase ', number: `${whole.format(end)}%` };
  }
  if (value > 0 && Math.round(value) === 0) return { qualifier: 'menos de ', number: '1%' };
  return { qualifier: '', number: `${whole.format(value)}%` };
}

/**
 * The number of a municipality as the public reads it: whole, with one decimal only when rounding would read as
 * another class, and "quase" the cut when even that would. The published class decides; nothing is classified here.
 */
export function figureText(indicator: string, entry: Pick<MunicipalityIndicator, 'value' | 'status'>, reference: { value: number } | null): string {
  const { qualifier, number } = figure(indicator, entry, reference);
  return qualifier + number;
}

/** The Referência on the scale of the phrase: 100% of the expected exams, not a ratio of 1. */
export function referenceText(indicator: string, reference: { value: number }): string {
  return `${whole.format(percentOf(indicator, reference.value))}%`;
}

/** One of the two readings of a result, for where they are not shown together; absent without a Situação. */
export function readingIn(shown: Presentation, mode: ClassMode): Reading | undefined {
  return shown.readings.find(reading => reading.mode === mode);
}

/** How many cases have no treatment on record, beside the value of the 60 dias and over the same years. */
export function missingTreatmentText({ without_treatment_info: percent }: Pick<MunicipalityIndicator, 'without_treatment_info'>): string | null {
  return percent === null ? null : `${formatPercent(percent)} dos casos estão sem informação de tratamento.`;
}

/** The Tendência of the state, the context of a municipality with Dado insuficiente. */
export function stateTrendText({ uf_trend: trend, period }: { uf_trend: TrendClass | null; period: Period }): string {
  return `Tendência no seu estado: ${TREND_LABELS[trend ?? 'insufficient']} (${trendPeriodText(period)}).`;
}

export function phraseText({ before, figure, after, detail = '' }: Phrase): string {
  return before + figure + after + detail;
}

function phraseOf(indicator: string, data: IndicatorData, entry: MunicipalityIndicator): Phrase {
  const { before, after, goal = '' } = INDICATORS[indicator]!.phrase;
  const { qualifier, number } = figure(indicator, entry, data.reference);
  const lead = before + qualifier;
  return {
    before: lead && lead[0]!.toUpperCase() + lead.slice(1),
    figure: number,
    after: after + (data.has_status ? goal : ''),
  };
}

function readingOf(indicator: string, data: IndicatorData, entry: MunicipalityIndicator | undefined, mode: ClassMode): Reading {
  const hatched = (swatch: string) => showsBandC(indicator, entry, mode) ? hatchCss(swatch) : swatch;
  switch (mode) {
    case 'status': {
      const status = statusState(entry);
      return { mode, name: 'Situação', label: statusLabels(indicator)[status], swatch: hatched(statusSwatch(status)) };
    }
    case 'trend': {
      const name = `Tendência ${trendPeriodText(data.period)}`.trim();
      const { withoutTrend } = INDICATORS[indicator]!;
      if (withoutTrend) return { mode, name, label: withoutTrend, swatch: null };
      if (entry?.adjustment_note && !entry.trend) return { mode, name, label: ADJUSTMENT_LABEL, swatch: NO_CLASS_SWATCH };
      const trend = trendState(entry);
      return { mode, name, label: TREND_LABELS[trend], swatch: hatched(trendSwatch(trend)) };
    }
  }
}

type OriginEntry = Pick<MunicipalityIndicator, 'origin' | 'adjustment_note'>;

/** The classes shown together where there is a Situação, by the one that comes first. */
const READING_ORDER: Record<ClassMode, readonly ClassMode[]> = { status: ['status', 'trend'], trend: ['trend', 'status'] };

/** Dado insuficiente, which a C55 adjustment that cannot be calculated is not. */
function lacksData(entry: OriginEntry | undefined): boolean {
  return (entry?.origin ?? 'insufficient') === 'insufficient' && !entry?.adjustment_note;
}

/** Whose data a municipality shows, or why there is none. */
export function originOf(indicator: string, entry: OriginEntry | undefined, region: string | undefined): string | null {
  if (entry?.origin === 'municipality') return 'Dado do próprio município.';
  if (entry?.origin === 'immediate_region') {
    return `${INDICATORS[indicator]!.regionReason} Este dado é de toda a ${region ? `região de ${region}` : 'sua região'}.`;
  }
  return lacksData(entry) ? INSUFFICIENT[indicator]!.reason : null;
}

/**
 * The one presentation of a published result. `region` is the name of the immediate region, and `mode` the reading
 * of the map, which only decides which of the two classes comes first.
 */
export function present(indicator: string, data: IndicatorData, entry: MunicipalityIndicator | undefined, region: string | undefined, mode: MapMode): Presentation {
  const modes = data.has_status ? READING_ORDER[readingMode(indicator, mode, data)] : ['trend'] as const;
  return {
    question: INDICATORS[indicator]!.question ?? null,
    phrase: entry && entry.value !== null ? phraseOf(indicator, data, entry) : null,
    readings: modes.map(reading => readingOf(indicator, data, entry, reading)),
    origin: originOf(indicator, entry, region),
    reassurance: lacksData(entry) ? INSUFFICIENT[indicator]!.reassurance ?? null : null,
    regional: entry?.origin === 'immediate_region',
    adjustment: entry?.adjustment_note ? ADJUSTMENT_TEXT : null,
    basis: valueBasisText(data.period),
  };
}
