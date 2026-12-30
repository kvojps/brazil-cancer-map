import { stateIn, type ClassMode, type IndicatorLayer, type MapMode, type MunicipalityListing, type StatusClass, type TrendClass } from './indicator-layer.ts';
import type { DisplacementDocuments } from './nearest-service.ts';
import { distanceState, type DistanceBand } from './treatment-flow.ts';

/** A class to filter by. Dado insuficiente is not one. */
export type FilterClass = StatusClass | TrendClass;

/**
 * The filters of the municipalities, the same on the map and in the List. They combine; an empty one asks for nothing.
 * Every reading has the UF; the classes are of the Situação or of the Tendência, whichever is on the screen; the bands and
 * the service are of the Deslocamento para tratamento.
 */
export interface MapFilters { classes: FilterClass[]; uf: string; bands: DistanceBand[]; noServiceNearby: boolean }

export const NO_FILTERS: Readonly<MapFilters> = { classes: [], uf: '', bands: [], noServiceNearby: false };

export const UFS: readonly string[] = [
  'AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT', 'PA', 'PB', 'PE', 'PI', 'PR', 'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO',
];

/** How the address names each band, in the order it writes them. */
const BAND_PARAMS: Record<DistanceBand, string> = {
  up_to_50: 'ate-50', from_50_to_100: '50-100', from_100_to_200: '100-200', over_200: 'mais-200',
};
const BANDS = Object.keys(BAND_PARAMS) as DistanceBand[];
const NO_SERVICE_NEARBY = 'sem-ate-50';

/** How the address names the classes of each reading, in the order of the legend. */
const CLASS_PARAMS: { status: Record<StatusClass, string>; trend: Record<TrendClass, string> } = {
  status: { below_25: 'menos-25', from_25_to_50: '25-50', from_50_to_reference: '50-meta', reached: 'atingiu-meta' },
  trend: { improving: 'melhorando', worsening: 'piorando', stable: 'estavel', no_clear_direction: 'sem-direcao-clara' },
};
/** The classes of a reading with their names in the address; the Deslocamento has none. */
const classesOf = (mode: MapMode) => (mode === 'treatment_flow' ? [] : Object.entries(CLASS_PARAMS[mode])) as [FilterClass, string][];

/** The query parameters that carry the filters; the class and the band repeat. */
export const FILTER_PARAMS = ['classe', 'faixa', 'uf', 'servico'] as const;

/** The filters an address asks for in a reading. The ones the reading does not have are left out, and each invalid value is ignored alone. */
export function readFilters(params: URLSearchParams, mode: MapMode): MapFilters {
  const uf = params.get('uf') ?? '';
  const classes = params.getAll('classe');
  const shared = {
    ...NO_FILTERS,
    classes: classesOf(mode).filter(([, param]) => classes.includes(param)).map(([state]) => state),
    uf: UFS.includes(uf) ? uf : '',
  };
  if (mode !== 'treatment_flow') return shared;
  const bands = params.getAll('faixa');
  return {
    ...shared,
    bands: BANDS.filter(band => bands.includes(BAND_PARAMS[band])),
    noServiceNearby: params.get('servico') === NO_SERVICE_NEARBY,
  };
}

/** `params` with the filters of a reading written the one way they are written: defaults and the filters of other readings are omitted. */
export function writeFilters(filters: MapFilters, mode: MapMode, params = new URLSearchParams()): URLSearchParams {
  const result = new URLSearchParams(params);
  for (const key of FILTER_PARAMS) result.delete(key);
  const ofDisplacement = mode === 'treatment_flow';
  for (const [state, param] of classesOf(mode)) if (filters.classes.includes(state)) result.append('classe', param);
  if (ofDisplacement) for (const band of BANDS) if (filters.bands.includes(band)) result.append('faixa', BAND_PARAMS[band]);
  if (filters.uf) result.set('uf', filters.uf);
  if (ofDisplacement && filters.noServiceNearby) result.set('servico', NO_SERVICE_NEARBY);
  return result;
}

export const hasFilters = ({ classes, bands, uf, noServiceNearby }: MapFilters): boolean => classes.length > 0 || bands.length > 0 || !!uf || noServiceNearby;

/** What a reading shows, once loaded: the classes of a layer, or the documents of the Deslocamento. */
export type ReadingContent = { layer: IndicatorLayer; mode: ClassMode } | { displacement: DisplacementDocuments };

type Place = Pick<MunicipalityListing['municipalities'][number], 'code' | 'uf'>;

/**
 * The municipalities that match, for the map, the List and their count alike; undefined when nothing filters.
 * The filters of the other readings are not asked of this one.
 */
export function matchingMunicipalities(filters: MapFilters, content: ReadingContent, municipalities: Place[]): Set<string> | undefined {
  const conditions = 'displacement' in content ? displacementConditions(filters, content.displacement) : classConditions(filters, content);
  if (filters.uf) conditions.push(({ uf }) => uf === filters.uf);
  if (!conditions.length) return undefined;
  return new Set(municipalities.filter(place => conditions.every(matches => matches(place))).map(({ code }) => code));
}

/** The class is the one the map paints, own or of the region: Dado insuficiente matches none. */
function classConditions({ classes }: MapFilters, { layer, mode }: { layer: IndicatorLayer; mode: ClassMode }): ((place: Place) => boolean)[] {
  if (!classes.length) return [];
  const asked = new Set<string>(classes);
  return [({ code }) => asked.has(stateIn(layer.municipalities[code], mode))];
}

/**
 * The band is the one the map paints, of the chosen type alone: Dado insuficiente matches none, even where the row shows
 * "Todos os cânceres". Without the document of the services, their filter is left out.
 */
function displacementConditions({ bands, noServiceNearby }: MapFilters, { chosen, services }: DisplacementDocuments): ((place: Place) => boolean)[] {
  const conditions: ((place: Place) => boolean)[] = [];
  if (bands.length) {
    const asked = new Set<string>(bands);
    conditions.push(({ code }) => asked.has(distanceState(chosen, code)));
  }
  if (noServiceNearby && services) conditions.push(({ code }) => services.municipalities[code]?.up_to_50_km === false);
  return conditions;
}

/** How many municipalities match, in words. */
export function matchText(count: number): string {
  if (count === 0) return 'Nenhum município atende aos filtros';
  return count === 1 ? '1 município atende aos filtros' : `${count.toLocaleString('pt-BR')} municípios atendem aos filtros`;
}
