import type { ClassMode, IndicatorLayer, MapMode, MunicipalityListing } from './indicator-layer.ts';
import type { DisplacementDocuments } from './nearest-service.ts';
import { distanceState, type DistanceBand } from './treatment-flow.ts';

/**
 * The filters of the municipalities, the same on the map and in the List. They combine; an empty one asks for nothing.
 * Every reading has the UF; the bands and the service are of the Deslocamento para tratamento.
 */
export interface MapFilters { uf: string; bands: DistanceBand[]; noServiceNearby: boolean }

export const NO_FILTERS: Readonly<MapFilters> = { uf: '', bands: [], noServiceNearby: false };

export const UFS: readonly string[] = [
  'AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT', 'PA', 'PB', 'PE', 'PI', 'PR', 'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO',
];

/** How the address names each band, in the order it writes them. */
const BAND_PARAMS: Record<DistanceBand, string> = {
  up_to_50: 'ate-50', from_50_to_100: '50-100', from_100_to_200: '100-200', over_200: 'mais-200',
};
const BANDS = Object.keys(BAND_PARAMS) as DistanceBand[];
const NO_SERVICE_NEARBY = 'sem-ate-50';

/** The query parameters that carry the filters; the band repeats. */
export const FILTER_PARAMS = ['faixa', 'uf', 'servico'] as const;

/** The filters an address asks for in a reading. The ones the reading does not have are left out, and each invalid value is ignored alone. */
export function readFilters(params: URLSearchParams, mode: MapMode): MapFilters {
  const uf = params.get('uf') ?? '';
  const shared = { ...NO_FILTERS, uf: UFS.includes(uf) ? uf : '' };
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
  if (ofDisplacement) for (const band of BANDS) if (filters.bands.includes(band)) result.append('faixa', BAND_PARAMS[band]);
  if (filters.uf) result.set('uf', filters.uf);
  if (ofDisplacement && filters.noServiceNearby) result.set('servico', NO_SERVICE_NEARBY);
  return result;
}

export const hasFilters = ({ bands, uf, noServiceNearby }: MapFilters): boolean => bands.length > 0 || !!uf || noServiceNearby;

/** What a reading shows, once loaded: the classes of a layer, or the documents of the Deslocamento. */
export type ReadingContent = { layer: IndicatorLayer; mode: ClassMode } | { displacement: DisplacementDocuments };

type Place = Pick<MunicipalityListing['municipalities'][number], 'code' | 'uf'>;

/**
 * The municipalities that match, for the map, the List and their count alike; undefined when nothing filters.
 * The filters of the other readings are not asked of this one.
 */
export function matchingMunicipalities(filters: MapFilters, content: ReadingContent, municipalities: Place[]): Set<string> | undefined {
  const conditions = 'displacement' in content ? displacementConditions(filters, content.displacement) : [];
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

/** How many municipalities match, in words. */
export function matchText(count: number): string {
  if (count === 0) return 'Nenhum município atende aos filtros';
  return count === 1 ? '1 município atende aos filtros' : `${count.toLocaleString('pt-BR')} municípios atendem aos filtros`;
}
