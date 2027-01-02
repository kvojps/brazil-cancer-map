import {
  CANCER_TYPES, formatPercent, INDICATORS, INSUFFICIENT_CSS, NO_STATUS_NOTE, QUALITY_WARNING,
  TREND_LABELS, valuePeriodText,
  type MunicipalityIndicator, type QualityBand,
} from '../map/indicator-layer.ts';
import type { MunicipalityListing } from '../../shared/municipalities.ts';
import type { MapState } from '../map/map-state.ts';
import { ADJUSTMENT_LABEL, figureText, missingTreatmentText, NO_CLASS_SWATCH, phraseText, present, REGIONAL_MARK, UNAVAILABLE_LABEL, type IndicatorData as SharedData, type Phrase, type Reading } from '../map/presentation.ts';
import type { NearestServicePresentation } from '../map/nearest-service.ts';
import { awayText, DISTANCE_BAND_NAME, DISTANCE_LABELS, distanceSwatch, TREATMENT_FLOW_QUESTION, type TreatmentFlowPresentation } from '../map/treatment-flow.ts';
import { smokingReadings } from './prevention-rows.ts';
import type { UfProfile } from './profile.ts';

type Place = MunicipalityListing['municipalities'][number];

/** What the panel says first, the same with the sheet collapsed or open. */
export interface PanelResult {
  kind: 'value' | 'insufficient' | 'adjustment' | 'unavailable' | 'loading';
  /** That the data is of the whole region, before anything else. */
  notice: string | null;
  question: string | null;
  phrase: Phrase | null;
  /** The band of the typical distance, with its color on the map, in the reading of the Deslocamento. */
  band: { label: string; swatch: string } | null;
  /** Whether there is a qualified service near the municipality, in the reading of the Deslocamento; null while its document is missing. */
  service: string | null;
  /** Whose the distance of the service is, when the typical one is of the region. */
  serviceNote: string | null;
  /** How many cases a year of the region start treatment far from home, in a band, under the typical distance. */
  volume: string | null;
  /** Where the residents start treatment, under the typical distance, in the reading of the Fluxo de tratamento. */
  destinations: { name: string; distance: string | null; percent: string }[];
  /** Where those distances start, when it is not the municipality. */
  distanceNote: string | null;
  /** What takes the place of the number. */
  headline: { label: string; swatch: string } | null;
  readings: Reading[];
  /** Why there is no number, or what a C55 adjustment that cannot be calculated means for it. */
  explanation: string | null;
  /** The published note on a value above what is possible. */
  note: string | null;
  /** Whose data it is, unless the notice says it, the period and the cases. */
  basis: string | null;
  /** How many cases have no treatment on record, over the same period. */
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
const BAND_C_WARNING = `Faixa C. ${QUALITY_WARNING}`;
const EMPTY = {
  notice: null, question: null, phrase: null, band: null, service: null, serviceNote: null, volume: null, destinations: [], distanceNote: null, headline: null, readings: [], explanation: null, note: null,
  basis: null, withoutInformation: null, warning: null, caveat: null,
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
    band: null,
    service: null,
    serviceNote: null,
    volume: null,
    destinations: [],
    distanceNote: null,
    headline: null,
    readings: shown.readings,
    explanation: shown.adjustment,
    note: entry.status_note,
    basis: sentences(shown.regional ? null : shown.origin, shown.basis),
    withoutInformation: treatment ? missingTreatmentText(entry) : null,
    warning: treatment && entry.quality_band === 'C' ? BAND_C_WARNING : null,
    caveat,
  };
}

/** Shown while the documents of the Fluxo de tratamento load. */
export const FLOW_LOADING: PanelResult = { ...EMPTY, kind: 'loading', explanation: 'Carregando os destinos do tratamento…' };

/** The quality of the treatment records behind a published flow, which shares the cases of the 60 dias. */
export function flowQuality(place: Place, profile: UfProfile, { cancerType }: Pick<TreatmentFlowPresentation, 'cancerType'>): QualityBand | null {
  return indicatorData(profile, TREATMENT, cancerType)?.municipalities[place.code]?.quality_band ?? null;
}

/** The result in the reading of the Deslocamento, with the texts of the ficha and the caveat of the band C, which the map does not hatch. */
export function flowResult(shown: TreatmentFlowPresentation, quality: QualityBand | null = null, nearest: NearestServicePresentation | null = null): PanelResult {
  const result = { ...EMPTY, question: TREATMENT_FLOW_QUESTION, service: nearest?.sentence ?? null, serviceNote: nearest?.note ?? null };
  if (!shown.destinations.length) return {
    ...result, kind: 'insufficient', headline: { label: TREND_LABELS.insufficient, swatch: INSUFFICIENT_CSS },
    explanation: shown.origin, basis: shown.basis,
  };
  return {
    ...result, kind: 'value',
    notice: sentences(shown.substitution, shown.regional ? shown.origin : null),
    phrase: shown.distance,
    band: shown.band && { label: DISTANCE_LABELS[shown.band], swatch: distanceSwatch(shown.band) },
    warning: quality === 'C' ? BAND_C_WARNING : null,
    volume: shown.volume,
    destinations: shown.destinations.map(({ name, distance, percent }) => ({ name, distance, percent })),
    distanceNote: shown.distanceNote,
    basis: sentences(shown.regional ? null : shown.origin, shown.basis),
  };
}

/** What a screen reader hears when the result arrives. */
export function spokenResult(name: string, result: PanelResult): string {
  const parts = [
    result.notice, result.phrase && phraseText(result.phrase), result.band && `${DISTANCE_BAND_NAME}: ${result.band.label}`, result.phrase && result.service, result.serviceNote, result.volume, ...result.destinations.map(({ name, distance, percent }) => `${name}${awayText({ distance })}: ${percent}`), result.distanceNote, result.headline?.label, result.note,
    ...result.readings.map(reading => `${reading.name}: ${reading.label}`), result.explanation, result.phrase ? null : result.service, (result.phrase || result.destinations.length) ? result.basis : null, result.warning,
  ];
  return `${name}: ${parts.filter(part => part !== null && part !== undefined).map(part => part.endsWith('.') ? part : `${part}.`).join(' ')}`;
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
  const { label, swatch } = smokingReadings(data)[state.mode === 'treatment_flow' ? 'status' : state.mode];
  return [{
    label: 'Fumantes na capital',
    text: `${formatPercent(data.value)} · ${label}`,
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
