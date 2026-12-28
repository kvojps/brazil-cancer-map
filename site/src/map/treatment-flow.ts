import { INSUFFICIENT } from '../content/indicator-notes.ts';
import { CANCER_TYPES, DEFAULT_CANCER_TYPE, valueBasisText, type Origin } from './indicator-layer.ts';
import { originOf } from './presentation.ts';

/** The Fluxo de tratamento shares the cases and the origins of this indicator. */
const INDICATOR = 'within_60_days';

export interface FlowDestination { municipality: string; percent: number }

/** The destinations below the minimum of cases, pooled: their percentage or, when they are too few, only a limit. */
export type FlowOthers = { percent: number } | { less_than: number } | null;

export interface FlowShares<Destination = FlowDestination> { destinations: Destination[]; others: FlowOthers }

/** Destinations of a whole immediate region, marked when the map of Brazil draws them. */
export type RegionalFlow = FlowShares<FlowDestination & { on_national_map: boolean }>;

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

export const TREATMENT_FLOW_QUESTION = 'Onde os moradores daqui começam o tratamento?';

/** What the destinations do not say, wherever they are listed. */
export const TREATMENT_FLOW_NOTES = [
  'Mostra onde o tratamento começou, com quimioterapia ou radioterapia, e não o percurso inteiro. Cirurgias não entram.',
  'Os destinos não são indicação de onde se tratar: a regulação define o serviço.',
];

/** What the ficha, the summary and the List say about where the residents of a municipality start treatment. */
export interface TreatmentFlowPresentation {
  /** The type the destinations are of: "all" when the chosen one has no data. */
  cancerType: string;
  /** Says that "Todos os cânceres" took the place of the chosen type. */
  substitution: string | null;
  regional: boolean;
  /** Whose data it is, or why there is none. */
  origin: string;
  /** The largest first and the others last; empty with Dado insuficiente. `code` is null for the others. */
  destinations: { code: string | null; name: string; percent: string }[];
  /** The cases and the years the percentages are of. */
  basis: string;
}

function percentText(percent: number, alone: boolean): string {
  if (percent === 0) return 'menos de 1%';
  return percent === 100 && !alone ? 'mais de 99%' : `${percent}%`;
}

function sharesOf(flow: TreatmentFlow, code: string): FlowShares | undefined {
  const entry = flow.municipalities[code]!;
  if (entry.origin === 'municipality') return entry;
  return entry.origin === 'immediate_region' ? flow.immediate_regions[entry.immediate_region] : undefined;
}

/** The flow that answers for a municipality: of the chosen type or, when it has no data there, of "Todos os cânceres". */
export function publishedFlow(code: string, { chosen, all }: { chosen: TreatmentFlow; all: TreatmentFlow }) {
  const substituted = !sharesOf(chosen, code) && sharesOf(all, code) !== undefined;
  const flow = substituted ? all : chosen;
  return { flow, substituted, entry: flow.municipalities[code]!, shares: sharesOf(flow, code) };
}

/**
 * The one presentation of a published flow. `chosen` is the document of the chosen type and `all`, the one of "Todos
 * os cânceres", shown when the chosen one is insufficient. `region` is the name of the municipality's immediate region.
 */
export function presentTreatmentFlow(
  code: string, flows: { chosen: TreatmentFlow; all: TreatmentFlow },
  municipalities: Record<string, { name: string; uf: string }>, region: string | undefined,
): TreatmentFlowPresentation {
  const { chosen } = flows;
  const { flow, substituted, entry, shares } = publishedFlow(code, flows);
  const destinations: TreatmentFlowPresentation['destinations'] = (shares?.destinations ?? []).map(({ municipality, percent }) => {
    const { name, uf } = municipalities[municipality]!;
    const alone = shares!.destinations.length === 1 && !shares!.others;
    return { code: municipality, name: `${name} (${uf})${municipality === code ? ', seu município' : ''}`, percent: percentText(percent, alone) };
  });
  const others = shares?.others;
  if (others) destinations.push({
    code: null, name: destinations.length ? 'Outros municípios' : 'Vários municípios, com poucos casos em cada um',
    percent: 'less_than' in others ? `menos de ${others.less_than}%` : percentText(others.percent, destinations.length === 0),
  });
  const origin = originOf(INDICATOR, entry, region)!;
  return {
    cancerType: substituted ? DEFAULT_CANCER_TYPE : chosen.cancer_type,
    substitution: substituted ? `Poucos casos neste tipo de câncer (${CANCER_TYPES[chosen.cancer_type]}). Estes destinos são de “${CANCER_TYPES[DEFAULT_CANCER_TYPE]}”.` : null,
    regional: entry.origin === 'immediate_region',
    origin: shares ? origin : `${origin} ${INSUFFICIENT[INDICATOR]!.reassurance}`,
    destinations,
    basis: valueBasisText({ ...flow.period, latest: flow.period.value_years[1] }),
  };
}

/** Says that a type has data in only some immediate regions, so that the empty ones are not read as places without treatment. */
export function coverageNotice(flow: TreatmentFlow, regions: number): string | null {
  const shown = Object.keys(flow.immediate_regions).length;
  if (flow.cancer_type === DEFAULT_CANCER_TYPE || shown >= regions) return null;
  return `Neste tipo de câncer, só ${shown} das ${regions} regiões do Brasil têm casos suficientes para mostrar. As outras ficam sem seta nem ponto.`;
}
