import type { MapMode, MunicipalityListing } from './indicator-layer.ts';
import type { DisplacementDocuments } from './nearest-service.ts';
import { distanceState, type DistanceBand } from './treatment-flow.ts';

/** The filters of the Deslocamento para tratamento, the same on the map and in the List. They combine; an empty one asks for nothing. */
export interface DisplacementFilters { bands: DistanceBand[]; uf: string; noServiceNearby: boolean }

export const NO_FILTERS: Readonly<DisplacementFilters> = { bands: [], uf: '', noServiceNearby: false };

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

/** The filters an address asks for in a reading: only the Deslocamento has them, and each invalid value is ignored alone. */
export function readFilters(params: URLSearchParams, mode: MapMode): DisplacementFilters {
  if (mode !== 'treatment_flow') return { ...NO_FILTERS };
  const bands = params.getAll('faixa');
  const uf = params.get('uf') ?? '';
  return {
    bands: BANDS.filter(band => bands.includes(BAND_PARAMS[band])),
    uf: UFS.includes(uf) ? uf : '',
    noServiceNearby: params.get('servico') === NO_SERVICE_NEARBY,
  };
}

/** `params` with the filters of a reading written the one way they are written: defaults are omitted, and other readings carry none. */
export function writeFilters(filters: DisplacementFilters, mode: MapMode, params = new URLSearchParams()): URLSearchParams {
  const result = new URLSearchParams(params);
  for (const key of FILTER_PARAMS) result.delete(key);
  if (mode !== 'treatment_flow') return result;
  for (const band of BANDS) if (filters.bands.includes(band)) result.append('faixa', BAND_PARAMS[band]);
  if (filters.uf) result.set('uf', filters.uf);
  if (filters.noServiceNearby) result.set('servico', NO_SERVICE_NEARBY);
  return result;
}

export const hasFilters = ({ bands, uf, noServiceNearby }: DisplacementFilters): boolean => bands.length > 0 || !!uf || noServiceNearby;

/**
 * The municipalities that match, for the map, the List and their count alike; undefined when nothing filters. The band is the one
 * the map paints, of the chosen type alone: Dado insuficiente matches none, even where the row shows "Todos os cânceres".
 * Without the document of the services, their filter is left out.
 */
export function matchingMunicipalities(
  filters: DisplacementFilters, { chosen, services }: DisplacementDocuments, municipalities: Pick<MunicipalityListing['municipalities'][number], 'code' | 'uf'>[],
): Set<string> | undefined {
  const bands = new Set<string>(filters.bands);
  const farFrom = filters.noServiceNearby ? services : undefined;
  if (!bands.size && !filters.uf && !farFrom) return undefined;
  return new Set(municipalities.filter(({ code, uf }) => (!filters.uf || uf === filters.uf)
    && (!bands.size || bands.has(distanceState(chosen, code)))
    && (!farFrom || farFrom.municipalities[code]?.up_to_50_km === false)).map(({ code }) => code));
}

/** How many municipalities match, in words. */
export function matchText(count: number): string {
  if (count === 0) return 'Nenhum município atende aos filtros';
  return count === 1 ? '1 município atende aos filtros' : `${count.toLocaleString('pt-BR')} municípios atendem aos filtros`;
}
