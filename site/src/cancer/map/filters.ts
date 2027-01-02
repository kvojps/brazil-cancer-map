import { stateIn, type ClassMode, type IndicatorLayer, type MapMode, type StatusClass, type TrendClass } from './indicator-layer.ts';
import type { MunicipalityListing } from '../../shared/municipalities.ts';
import type { DisplacementDocuments } from './nearest-service.ts';
import { distanceState, type DistanceBand } from './treatment-flow.ts';

/** A class to filter by. Dado insuficiente is not one. */
export type FilterClass = StatusClass | TrendClass;

/**
 * The filters of the municipalities, the same on the map and in the List. They combine; an empty one asks for nothing.
 * Every reading has the UF; the classes are of the Situação or of the Tendência, whichever is on the screen, and only the own
 * data is of both; the bands and the service are of the Deslocamento para tratamento.
 */
export interface MapFilters { classes: FilterClass[]; uf: string; bands: DistanceBand[]; noServiceNearby: boolean; ownDataOnly: boolean }

export const NO_FILTERS: Readonly<MapFilters> = { classes: [], uf: '', bands: [], noServiceNearby: false, ownDataOnly: false };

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

/** How the address names the classes of each reading, in the order of the legend. */
const CLASS_PARAMS: { status: Record<StatusClass, string>; trend: Record<TrendClass, string> } = {
  status: { below_25: 'menos-25', from_25_to_50: '25-50', from_50_to_reference: '50-meta', reached: 'atingiu-meta' },
  trend: { improving: 'melhorando', worsening: 'piorando', stable: 'estavel', no_clear_direction: 'sem-direcao-clara' },
};
/** The classes of a reading with their names in the address; the Deslocamento has none. */
const classesOf = (mode: MapMode) => (mode === 'treatment_flow' ? [] : Object.entries(CLASS_PARAMS[mode])) as [FilterClass, string][];

/** The query parameters that carry the filters; the class and the band repeat. */
export const FILTER_PARAMS = ['classe', 'faixa', 'uf', 'servico', 'dado'] as const;

/** The filters an address asks for in a reading. The ones the reading does not have are left out, and each invalid value is ignored alone. */
export function readFilters(params: URLSearchParams, mode: MapMode): MapFilters {
  const uf = params.get('uf') ?? '';
  const classes = params.getAll('classe');
  const shared = {
    ...NO_FILTERS,
    classes: classesOf(mode).filter(([, param]) => classes.includes(param)).map(([state]) => state),
    uf: UFS.includes(uf) ? uf : '',
  };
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
  for (const [state, param] of classesOf(mode)) if (filters.classes.includes(state)) result.append('classe', param);
  if (ofDisplacement) for (const band of BANDS) if (filters.bands.includes(band)) result.append('faixa', BAND_PARAMS[band]);
  if (filters.uf) result.set('uf', filters.uf);
  if (ofDisplacement && filters.noServiceNearby) result.set('servico', NO_SERVICE_NEARBY);
  if (!ofDisplacement && filters.ownDataOnly) result.set('dado', OWN_DATA);
  return result;
}

export const hasFilters = ({ classes, bands, uf, noServiceNearby, ownDataOnly }: MapFilters): boolean => classes.length > 0 || bands.length > 0 || !!uf || noServiceNearby || ownDataOnly;

/** The classes of a layer, in the Situação or in the Tendência. */
export interface ClassContent { layer: IndicatorLayer; mode: ClassMode }
/** What a reading shows, once loaded: the classes of a layer, or the documents of the Deslocamento. */
export type ReadingContent = ClassContent | { displacement: DisplacementDocuments };

/**
 * The municipalities that match the filters, by code, and how many of them show the data of their Região imediata: the ones
 * the List marks as such, with a class or with "Ajuste não calculável". None in the Deslocamento, whose count does not say it.
 */
export interface Matches { codes: Set<string>; regional: number }

type Place = Pick<MunicipalityListing['municipalities'][number], 'code' | 'uf'>;

/**
 * The municipalities that match, for the map, the List and their count alike; undefined when nothing filters.
 * The filters of the other readings are not asked of this one.
 */
export function matchingMunicipalities(filters: MapFilters, content: ReadingContent, municipalities: Place[]): Matches | undefined {
  const conditions = 'displacement' in content ? displacementConditions(filters, content.displacement) : classConditions(filters, content);
  if (filters.uf) conditions.push(({ uf }) => uf === filters.uf);
  if (!conditions.length) return undefined;
  const codes = municipalities.filter(place => conditions.every(matches => matches(place))).map(({ code }) => code);
  const isRegional = (code: string) => !('displacement' in content) && content.layer.municipalities[code]?.origin === 'immediate_region';
  return { codes: new Set(codes), regional: codes.filter(isRegional).length };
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

/** What the readings with classes ask besides the UF. The class is the one the map paints, own or of the region: Dado insuficiente matches none. */
function classConditions({ classes, ownDataOnly }: MapFilters, content: ClassContent): ((place: Place) => boolean)[] {
  const conditions: ((place: Place) => boolean)[] = [];
  if (classes.length) {
    const asked = new Set<string>(classes);
    conditions.push(({ code }) => asked.has(stateIn(content.layer.municipalities[code], content.mode)));
  }
  if (ownDataOnly) {
    // Dado insuficiente and "Ajuste não calculável" have no result to show.
    conditions.push(({ code }) => {
      const entry = content.layer.municipalities[code];
      return entry?.origin === 'municipality' && stateIn(entry, content.mode) !== 'insufficient';
    });
  }
  return conditions;
}

/** How many municipalities match, in words, and how many of them show the data of the region, when any does. */
export function matchText({ codes, regional }: Matches): string {
  const text = countText(codes.size);
  return regional ? `${text}; ${regionalText(regional)}` : text;
}

export function regionalText(count: number): string {
  return `${count.toLocaleString('pt-BR')} ${count === 1 ? 'mostra' : 'mostram'} o dado da região`;
}

/** How many municipalities match, without the ones of the region. */
export function countText(count: number): string {
  if (count === 0) return 'Nenhum município atende aos filtros';
  return count === 1 ? '1 município atende aos filtros' : `${count.toLocaleString('pt-BR')} municípios atendem aos filtros`;
}
