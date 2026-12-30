import { stateIn, type ClassMode, type IndicatorLayer, type MapMode, type MunicipalityListing, type Origin } from './indicator-layer.ts';
import type { DisplacementDocuments } from './nearest-service.ts';
import { distanceState, type DistanceBand } from './treatment-flow.ts';

/**
 * The filters of the municipalities, the same on the map and in the List. They combine; an empty one asks for nothing.
 * Every reading has the UF; the bands and the service are of the Deslocamento para tratamento, and only the own data is of the others.
 */
export interface MapFilters { uf: string; bands: DistanceBand[]; noServiceNearby: boolean; ownDataOnly: boolean }

export const NO_FILTERS: Readonly<MapFilters> = { uf: '', bands: [], noServiceNearby: false, ownDataOnly: false };

export const UFS: readonly string[] = [
  'AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT', 'PA', 'PB', 'PE', 'PI', 'PR', 'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO',
];

/** How the address names each band, in the order it writes them. */
const BAND_PARAMS: Record<DistanceBand, string> = {
  up_to_50: 'ate-50', from_50_to_100: '50-100', from_100_to_200: '100-200', over_200: 'mais-200',
};
const BANDS = Object.keys(BAND_PARAMS) as DistanceBand[];
const NO_SERVICE_NEARBY = 'sem-ate-50';
const OWN_DATA = 'municipio';

/** The query parameters that carry the filters; the band repeats. */
export const FILTER_PARAMS = ['faixa', 'uf', 'servico', 'dado'] as const;

/** The filters an address asks for in a reading. The ones the reading does not have are left out, and each invalid value is ignored alone. */
export function readFilters(params: URLSearchParams, mode: MapMode): MapFilters {
  const uf = params.get('uf') ?? '';
  const shared = { ...NO_FILTERS, uf: UFS.includes(uf) ? uf : '' };
  if (mode !== 'treatment_flow') return { ...shared, ownDataOnly: params.get('dado') === OWN_DATA };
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
  if (ofDisplacement) for (const band of BANDS) if (filters.bands.includes(band)) result.append('faixa', BAND_PARAMS[band]);
  if (filters.uf) result.set('uf', filters.uf);
  if (ofDisplacement && filters.noServiceNearby) result.set('servico', NO_SERVICE_NEARBY);
  if (!ofDisplacement && filters.ownDataOnly) result.set('dado', OWN_DATA);
  return result;
}

export const hasFilters = ({ bands, uf, noServiceNearby, ownDataOnly }: MapFilters): boolean => bands.length > 0 || !!uf || noServiceNearby || ownDataOnly;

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

type ClassContent = Exclude<ReadingContent, { displacement: unknown }>;

/** Whether a municipality shows a result of this origin: Dado insuficiente and "Ajuste não calculável" have none to show. */
const showsResultOf = (origin: Origin, { layer, mode }: ClassContent) => ({ code }: Pick<Place, 'code'>): boolean => {
  const entry = layer.municipalities[code];
  return entry?.origin === origin && stateIn(entry, mode) !== 'insufficient';
};

/** What the readings with classes ask besides the UF. */
function classConditions({ ownDataOnly }: MapFilters, content: ClassContent): ((place: Place) => boolean)[] {
  return ownDataOnly ? [showsResultOf('municipality', content)] : [];
}

/** How many of the matches show the data of their Região imediata; none in the Deslocamento, which does not say it. */
export function regionalMatches(matches: Set<string>, content: ReadingContent): number {
  if ('displacement' in content) return 0;
  const isRegional = showsResultOf('immediate_region', content);
  return [...matches].filter(code => isRegional({ code })).length;
}

/** How many municipalities match, in words, and how many of them show the data of the region, when any does. */
export function matchText(count: number, regional = 0): string {
  const text = countText(count);
  return regional ? `${text}; ${regionalText(regional)}` : text;
}

export function regionalText(count: number): string {
  return `${count.toLocaleString('pt-BR')} ${count === 1 ? 'mostra' : 'mostram'} o dado da região`;
}

function countText(count: number): string {
  if (count === 0) return 'Nenhum município atende aos filtros';
  return count === 1 ? '1 município atende aos filtros' : `${count.toLocaleString('pt-BR')} municípios atendem aos filtros`;
}
