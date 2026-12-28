import {
  CANCER_TYPES, formatPercent, INDICATORS, INSUFFICIENT_CSS, marginText, NO_STATUS_NOTE, QUALITY_WARNING,
  SMOKING_STATUS_LABELS, statusSwatch, TREND_LABELS, trendSwatch, valuePeriodText,
  type ClassMode, type MunicipalityIndicator, type MunicipalityListing,
} from '../map/indicator-layer.ts';
import type { MapState } from '../map/map-state.ts';
import { ADJUSTMENT_LABEL, figureText, NO_CLASS_SWATCH, present, REGIONAL_MARK, type IndicatorData as SharedData, type Phrase, type Reading } from '../map/presentation.ts';
import type { UfProfile } from './profile.ts';

type Place = MunicipalityListing['municipalities'][number];

/** What the panel says first, the same with the sheet collapsed or open, but for the margin. */
export interface PanelResult {
  kind: 'value' | 'insufficient' | 'adjustment' | 'unavailable';
  /** That the data is of the whole region, before anything else. */
  notice: string | null;
  question: string | null;
  phrase: Phrase | null;
  /** What takes the place of the number. */
  headline: { label: string; swatch: string } | null;
  readings: Reading[];
  /** Why there is no number, or what a C55 adjustment that cannot be calculated means for it. */
  explanation: string | null;
  /** The published note on a value above what is possible. */
  note: string | null;
  /** How far chance could move the value, when it has a margin. */
  margin: string | null;
  /** Whose data it is, unless the notice says it, the period and the cases. */
  basis: string | null;
  withoutInformation: string | null;
  warning: string | null;
  caveat: string | null;
}

/** One line of a closed Eixo's title. Estimated cases have no class, so no swatch. */
export interface AxisResultLine {
  label: string;
  text: string;
  swatch: string | null;
  current: boolean;
}

interface IndicatorData extends SharedData { municipalities: Record<string, MunicipalityIndicator> }
type Indicators = Record<string, Record<string, IndicatorData> | undefined>;

const TREATMENT = 'within_60_days';
const UNAVAILABLE_LABEL = 'Sem dado neste recorte';
const EMPTY = {
  notice: null, question: null, phrase: null, headline: null, readings: [], explanation: null, note: null,
  margin: null, basis: null, withoutInformation: null, warning: null, caveat: null,
} satisfies Omit<PanelResult, 'kind'>;

/** A result that has no number to show, with what takes its place. */
function withoutNumber(entry: MunicipalityIndicator): { kind: 'insufficient' | 'adjustment'; label: string; swatch: string } | null {
  if (entry.adjustment_note) return entry.value === null ? { kind: 'adjustment', label: ADJUSTMENT_LABEL, swatch: NO_CLASS_SWATCH } : null;
  return entry.origin === 'insufficient' ? { kind: 'insufficient', label: TREND_LABELS.insufficient, swatch: INSUFFICIENT_CSS } : null;
}

function indicatorData(profile: UfProfile, indicator: string, cancerType: string): IndicatorData | undefined {
  return (profile.indicators as unknown as Indicators)[indicator]?.[cancerType];
}

const sentences = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join(' ') || null;

export function panelResult(place: Place, profile: UfProfile, state: MapState, region: string | undefined): PanelResult {
  const { indicator, cancerType } = state;
  const data = indicatorData(profile, indicator, cancerType);
  const entry = data?.municipalities[place.code];
  if (!data || !entry) return {
    ...EMPTY, kind: 'unavailable', headline: { label: UNAVAILABLE_LABEL, swatch: NO_CLASS_SWATCH },
    explanation: `${INDICATORS[indicator]!.name}: dados indisponíveis para ${CANCER_TYPES[cancerType]}. Os Eixos abaixo trazem o restante.`,
  };
  const treatment = indicator === TREATMENT;
  const caveat = treatment && !data.has_status ? NO_STATUS_NOTE : null;
  const shown = present(indicator, data, entry, region, state.mode);
  const missing = withoutNumber(entry);
  if (missing) return {
    ...EMPTY, kind: missing.kind, question: shown.question ?? INDICATORS[indicator]!.name, headline: { label: missing.label, swatch: missing.swatch }, caveat,
    explanation: missing.kind === 'adjustment' ? shown.adjustment : sentences(shown.origin, shown.reassurance),
    basis: `Período dos dados: ${data.period.first_year}–${data.period.last_year}. Último ano consolidado: ${data.period.latest}.`,
  };
  return {
    kind: 'value',
    notice: shown.regional ? shown.origin : null,
    question: shown.question,
    phrase: shown.phrase,
    headline: null,
    readings: shown.readings,
    explanation: shown.adjustment,
    note: entry.status_note,
    margin: marginText(entry),
    basis: sentences(shown.regional ? null : shown.origin, shown.basis),
    withoutInformation: treatment ? `Nos mesmos anos, ${formatPercent(entry.without_treatment_info)} de todos os casos estão sem informação de tratamento, o que não significa falta de tratamento.` : null,
    warning: treatment && entry.quality_band === 'C' ? `Faixa C. ${QUALITY_WARNING}` : null,
    caveat,
  };
}

function indicatorLine(place: Place, profile: UfProfile, state: MapState, indicator: string): AxisResultLine[] {
  const text = INDICATORS[indicator]!;
  if (!text.modes[state.cancerType]) return [];
  const line = { label: text.shortName, current: indicator === state.indicator };
  const data = indicatorData(profile, indicator, state.cancerType);
  const entry = data?.municipalities[place.code];
  if (!data || !entry) return [{ ...line, text: UNAVAILABLE_LABEL, swatch: NO_CLASS_SWATCH }];
  const missing = withoutNumber(entry);
  if (missing) return [{ ...line, text: missing.label, swatch: missing.swatch }];
  const { regional, readings } = present(indicator, data, entry, undefined, state.mode);
  const [{ label, swatch }] = readings as [Reading];
  // One year is the rule; a value that pools several says so wherever it appears.
  const pooled = data.period.value_years ? ` em ${valuePeriodText(data.period)}` : '';
  return [{ ...line, text: `${regional ? `${REGIONAL_MARK}: ` : ''}${figureText(indicator, entry, data.reference)}${pooled} · ${label}`, swatch }];
}

function smokingLine(profile: UfProfile, state: MapState): AxisResultLine[] {
  const data = profile.indicators.smoking?.[state.cancerType];
  if (!data) return [];
  const trend = data.trend?.trend_class ?? 'insufficient';
  const classes: Record<ClassMode, { text: string; swatch: string }> = {
    // Above the goal is none of the percentage classes, so it takes none of their colors.
    status: { text: SMOKING_STATUS_LABELS[data.status], swatch: data.status === 'reached' ? statusSwatch('reached') : NO_CLASS_SWATCH },
    trend: { text: TREND_LABELS[trend], swatch: trendSwatch(trend) },
  };
  const { text, swatch } = classes[state.mode === 'treatment_flow' ? 'status' : state.mode];
  return [{
    label: 'Fumantes na capital',
    text: `${formatPercent(data.value)} · ${text}`,
    swatch,
    current: false,
  }];
}

function estimatedCasesLine(profile: UfProfile, state: MapState): AxisResultLine[] {
  const data = profile.indicators.estimated_cases?.[state.cancerType];
  return data ? [{ label: 'Casos estimados na UF', text: `${data.state_cases.toLocaleString('pt-BR')} por ano`, swatch: null, current: false }] : [];
}

/** What each closed Eixo says in its title, by the id of the Eixo. An Eixo with only guidance has no line. */
export function axisResults(place: Place, profile: UfProfile, state: MapState): Record<string, AxisResultLine[]> {
  const lines = (...indicators: string[]) => indicators.flatMap(indicator => indicatorLine(place, profile, state, indicator));
  return {
    acesso: lines(TREATMENT),
    deteccao: lines('mammography', 'cytopathology'),
    prevencao: [...lines('hpv'), ...smokingLine(profile, state)],
    panorama: [...lines('mortality'), ...estimatedCasesLine(profile, state)],
  };
}
