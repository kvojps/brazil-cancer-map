import { INSUFFICIENT } from '../content/indicator-notes.ts';
import {
  CANCER_TYPES, DEFAULT_CANCER_TYPE, INSUFFICIENT_CSS, placeName, TREND_COLORS, TREND_LABELS, valueBasisText, valuePeriodText, type MunicipalityNames, type Origin,
} from './indicator-layer.ts';
import type { NearestService } from './nearest-service.ts';
import { originOf, type Phrase } from './presentation.ts';

/** The Fluxo de tratamento shares the cases and the origins of this indicator. */
const INDICATOR = 'within_60_days';

/** `distance_km` is in a straight line from the municipality or, in regional data, from the center of the region. */
export interface FlowDestination { municipality: string; percent: number; distance_km: number }

/** The bands of the typical distance, decided by the pipeline. */
export type DistanceBand = 'up_to_50' | 'from_50_to_100' | 'from_100_to_200' | 'over_200';

/** What the map shows for a municipality in the Deslocamento: its band, or not enough data. */
export type DistanceState = DistanceBand | 'insufficient';

/** Legend order. */
export const DISTANCE_STATES: DistanceState[] = ['up_to_50', 'from_50_to_100', 'from_100_to_200', 'over_200', 'insufficient'];

export const DISTANCE_LABELS: Record<DistanceState, string> = {
  up_to_50: 'Até 50 km', from_50_to_100: '50 a 100 km', from_100_to_200: '100 a 200 km', over_200: 'Mais de 200 km',
  insufficient: TREND_LABELS.insufficient,
};

/** What precedes the band of a place, never to be read as the Faixa A, B or C of the records. */
export const DISTANCE_BAND_NAME = 'Faixa de distância';

/** A scale of a single hue, apart from the colors of the Situação and the Tendência. */
export const DISTANCE_COLORS: Record<DistanceState, string> = {
  up_to_50: 'var(--distance-up-to-50)', from_50_to_100: 'var(--distance-from-50-to-100)',
  from_100_to_200: 'var(--distance-from-100-to-200)', over_200: 'var(--distance-over-200)',
  insufficient: TREND_COLORS.insufficient,
};

/** What the filters leave out: a neutral of its own, because a band under a veil reads as a lighter band. */
export const DIMMED_COLOR = 'var(--distance-dimmed)';

/** The swatch of a band in the legend and beside a result. */
export const distanceSwatch = (state: DistanceState) => state === 'insufficient' ? INSUFFICIENT_CSS : DISTANCE_COLORS[state];

/** The Deslocamento of an origin. The band comes from the distance before it was rounded. */
export interface Displacement { typical_distance_km: number; distance_band: DistanceBand }

/** The cases a year that start treatment beyond 50 km, in a whole immediate region: only the band is published (ADR 13). */
export type VolumeBand = 'under_50' | 'from_50_to_100' | 'from_100_to_300' | 'from_300';

/** The destinations below the minimum of cases, pooled: their percentage or, when they are too few, only a limit. */
export type FlowOthers = { percent: number } | { less_than: number } | null;

export interface FlowShares<Destination = FlowDestination> extends Displacement { destinations: Destination[]; others: FlowOthers }

/** Destinations of a whole immediate region. The mark of the main ones comes from the time the map of Brazil drew arrows, and stays in the contract. */
export type RegionalFlow = FlowShares<FlowDestination & { on_national_map: boolean }> & { volume_band: VolumeBand };

export type MunicipalFlow =
  | { origin: Extract<Origin, 'municipality'> } & FlowShares
  | { origin: Extract<Origin, 'immediate_region'>; immediate_region: string }
  | { origin: Extract<Origin, 'insufficient'> };

/** `treatment_flow/<type>.json`, with every percentage ready (spec, section 15). */
export interface TreatmentFlow {
  cancer_type: string;
  source: { name: string; url: string; conditions: string; period: string };
  period: { value_years: [number, number]; value_cases: string };
  municipalities: Record<string, MunicipalFlow>;
  immediate_regions: Record<string, RegionalFlow>;
}

/** The documents that answer for a cancer type: its own and the one of "Todos os cânceres", for where the first has no data. */
export interface FlowDocuments { chosen: TreatmentFlow; all: TreatmentFlow }

/** The question of the destinations, in the ficha and in the panel; the reading has `DISPLACEMENT_QUESTION`. */
export const TREATMENT_FLOW_QUESTION = 'Onde os moradores daqui começam o tratamento?';

/** What the destinations do not say, wherever they are listed. */
export const TREATMENT_FLOW_NOTES = [
  'Mostra onde o tratamento começou, com quimioterapia ou radioterapia, e não o percurso inteiro. Cirurgias não entram.',
  'A distância típica é a mediana dos casos: metade começou o tratamento a essa distância ou mais. É medida em linha reta entre os centros dos municípios, e o caminho por estrada ou rio é maior. Não conta quantas viagens foram feitas.',
  'O número de casos por ano é da Região imediata inteira, mesmo quando a distância típica é só do município. É a média dos anos somados e aparece em faixa. Conta os casos registrados que começaram com quimioterapia ou radioterapia, e não quantas pessoas precisam de um serviço.',
  'Os destinos não são indicação de onde se tratar: a regulação define o serviço.',
];

/** The same in one line, under the destinations of Meu município. */
export const TREATMENT_FLOW_NOTE = 'Mostra onde o tratamento começou, sem contar cirurgias. Não é indicação de onde se tratar. O dado não conta quantas viagens foram feitas.';

export interface PresentedDestination { code: string | null; name: string; distance: string | null; percent: string }

/** What the distance of a destination adds to its name. */
export const awayText = ({ distance }: Pick<PresentedDestination, 'distance'>) => distance === null ? '' : `, a ${distance}`;

/** How many destinations a short list shows, the main ones. One more left out would take the line that says so. */
const MAIN_DESTINATIONS = 3;

/** How many destinations fit where only the main ones do, as in the tooltip and the collapsed summary of a phone. */
export const mainDestinations = (total: number) => total - MAIN_DESTINATIONS > 1 ? MAIN_DESTINATIONS : total;

/** What the ficha, the summary and the List say about where the residents of a municipality start treatment. */
export interface TreatmentFlowPresentation {
  /** The type the destinations are of: "all" when the chosen one has no data. */
  cancerType: string;
  /** Says that "Todos os cânceres" took the place of the chosen type. */
  substitution: string | null;
  regional: boolean;
  /** Whose data it is, or why there is none. */
  origin: string;
  /** The typical distance as a sentence; null with Dado insuficiente. */
  distance: Phrase | null;
  /** The band of the typical distance; null with Dado insuficiente. */
  band: DistanceBand | null;
  /** The same in a closed row: the figure and what it is. */
  distanceLine: { figure: string; label: string } | null;
  /** How many cases a year start treatment beyond 50 km, in a band and always of the region; null with Dado insuficiente. */
  volume: string | null;
  /** Where the distances of the destinations start, when it is not the municipality. */
  distanceNote: string | null;
  /** The largest first and the others last; empty with Dado insuficiente. `code` is null for the others, as `distance` is for them and for the municipality itself in its own data. */
  destinations: PresentedDestination[];
  /** The cases and the years the percentages are of. */
  basis: string;
}

/** The period of a flow, as the texts shared with the layers take it. */
const valuePeriod = ({ period }: Pick<TreatmentFlow, 'period'>) => ({ ...period, latest: period.value_years[1] });

/** The years the percentages are of. */
export const flowYears = (flow: Pick<TreatmentFlow, 'period'>) => valuePeriodText(valuePeriod(flow));

function percentText(percent: number, alone: boolean): string {
  if (percent === 0) return 'menos de 1%';
  return percent === 100 && !alone ? 'mais de 99%' : `${percent}%`;
}

const kilometres = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

/** Where each band starts. A distance on the start itself belongs to the band before. */
const BAND_STARTS: Record<DistanceBand, number> = { up_to_50: 0, from_50_to_100: 50, from_100_to_200: 100, over_200: 200 };

/**
 * A distance as the public reads it: whole kilometres, with one decimal only when the whole number would read as not
 * being beyond `start`, the cut that the pipeline says it passed, and in words when even that would.
 */
export function distanceText(km: number, start = 0): string {
  const whole = Math.round(km);
  if (whole > start) return `${kilometres.format(whole)} km`;
  if (start === 0) return km > 0 ? 'menos de 1 km' : '0 km';
  return Math.round(km * 10) / 10 > start ? `${kilometres.format(km)} km` : `pouco mais de ${start} km`;
}

/** The typical distance in words: with half of the cases in the municipality of residence there is no distance to say. */
function typicalDistance({ typical_distance_km: km, distance_band: band }: Displacement): Pick<TreatmentFlowPresentation, 'distance' | 'distanceLine'> {
  if (km === 0) return {
    distance: { before: 'Pelo menos ', figure: 'metade', after: ' dos casos começou o tratamento no próprio município.' },
    distanceLine: { figure: 'No próprio município', label: 'pelo menos metade dos casos' },
  };
  const figure = distanceText(km, BAND_STARTS[band]);
  return {
    distance: { before: 'Distância típica: ', figure, after: '.', detail: ' Metade dos casos começou o tratamento a essa distância ou mais, em linha reta.' },
    distanceLine: { figure, label: 'distância típica' },
  };
}

const VOLUMES: Record<VolumeBand, string> = {
  under_50: 'menos de 50', from_50_to_100: 'de 50 a 100', from_100_to_300: 'de 100 a 300', from_300: '300 ou mais',
};

/** The volume in words, "na região" also where the distance is of the municipality itself. */
const volumeText = ({ volume_band }: Pick<RegionalFlow, 'volume_band'>) => `Na região, ${VOLUMES[volume_band]} casos por ano começaram o tratamento a mais de 50 km.`;

function sharesOf(flow: TreatmentFlow, code: string): FlowShares | undefined {
  const entry = flow.municipalities[code]!;
  if (entry.origin === 'municipality') return entry;
  return entry.origin === 'immediate_region' ? flow.immediate_regions[entry.immediate_region] : undefined;
}

/** The band the map paints a municipality with. The chosen type alone decides: "Todos os cânceres" never fills in for it on the map. */
export const distanceState = (flow: TreatmentFlow, code: string): DistanceState => sharesOf(flow, code)?.distance_band ?? 'insufficient';

/** The flow that answers for a municipality: of the chosen type or, when it has no data there, of "Todos os cânceres". */
export function publishedFlow(code: string, { chosen, all }: FlowDocuments) {
  const substituted = !sharesOf(chosen, code) && sharesOf(all, code) !== undefined;
  const flow = substituted ? all : chosen;
  return { flow, substituted, entry: flow.municipalities[code]!, shares: sharesOf(flow, code) };
}

/**
 * The one presentation of a published flow. `region` is the name of the municipality's immediate region.
 * With `nearest`, a destination of the municipality's own data does not read as being at 50 km where no service is that near.
 */
export function presentTreatmentFlow(
  code: string, flows: FlowDocuments, municipalities: MunicipalityNames, region: string | undefined, nearest?: NearestService,
): TreatmentFlowPresentation {
  const { chosen } = flows;
  const { flow, substituted, entry, shares } = publishedFlow(code, flows);
  const regional = entry.origin === 'immediate_region';
  const noneNearby = !regional && nearest?.up_to_50_km === false;
  const regionalFlow = shares && flow.immediate_regions[municipalities[code]!.immediate_region];
  const destinations: PresentedDestination[] = (shares?.destinations ?? []).map(({ municipality, percent, distance_km }) => {
    const alone = shares!.destinations.length === 1 && !shares!.others;
    const name = placeName(municipalities[municipality]!) + (municipality === code ? ', seu município' : '');
    // Data of the municipality itself: "seu município" already says that nobody left it.
    const distance = municipality === code && !regional ? null : distanceText(distance_km, noneNearby && distance_km >= 50 ? 50 : 0);
    return { code: municipality, name, distance, percent: percentText(percent, alone) };
  });
  const others = shares?.others;
  if (others) destinations.push({
    code: null, name: destinations.length ? 'Outros municípios' : 'Vários municípios, com poucos casos em cada um', distance: null,
    percent: 'less_than' in others ? `menos de ${others.less_than}%` : percentText(others.percent, destinations.length === 0),
  });
  const origin = originOf(INDICATOR, entry, region)!;
  return {
    cancerType: substituted ? DEFAULT_CANCER_TYPE : chosen.cancer_type,
    substitution: substituted ? `Poucos casos neste tipo de câncer (${CANCER_TYPES[chosen.cancer_type]}). Estes dados são de “${CANCER_TYPES[DEFAULT_CANCER_TYPE]}”.` : null,
    regional,
    origin: shares ? origin : `${origin} ${INSUFFICIENT[INDICATOR]!.reassurance}`,
    ...(shares ? typicalDistance(shares) : { distance: null, distanceLine: null }),
    band: shares?.distance_band ?? null,
    volume: regionalFlow ? volumeText(regionalFlow) : null,
    distanceNote: regional && shares?.destinations.length ? 'As distâncias dos destinos são medidas do centro da região, e não do seu município.' : null,
    destinations,
    basis: valueBasisText(valuePeriod(flow)),
  };
}

/** Says that a type has data in only some immediate regions, so that the others are not read as places where nobody travels. */
export function coverageNotice(flow: TreatmentFlow, regions: number): string | null {
  const shown = Object.keys(flow.immediate_regions).length;
  if (flow.cancer_type === DEFAULT_CANCER_TYPE || shown >= regions) return null;
  return `Neste tipo de câncer, só ${shown} das ${regions} regiões do Brasil têm casos suficientes para mostrar. Nas outras há Dado insuficiente, que não quer dizer distância curta.`;
}
