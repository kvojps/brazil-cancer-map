import { CANCER_TYPES } from '../map/indicator-layer.ts';
import { REGIONAL_MARK } from '../map/presentation.ts';
import type { TreatmentFlowPresentation } from '../map/treatment-flow.ts';
import type { WhereToTreat } from './profile.ts';
import { INSUFFICIENT_LINE, type RowLine } from './row-line.ts';

/** The closed row of the Fluxo de tratamento: the typical distance and the main destination, with its percentage. */
export function flowLine({ distanceLine, destinations: [main], substitution, regional, cancerType }: TreatmentFlowPresentation): RowLine {
  if (!distanceLine || !main) return INSUFFICIENT_LINE;
  return {
    figure: distanceLine.figure,
    notes: [
      { text: distanceLine.label },
      ...(substitution ? [{ text: CANCER_TYPES[cancerType]! }] : []),
      ...(regional ? [{ text: REGIONAL_MARK }] : []),
      { text: `${main.name}: ${main.percent}` },
    ],
  };
}

/**
 * The habilitations that include radiotherapy, as the pipeline defines them (`RADIOTHERAPY` in
 * `pipeline/sources/cnes/compute.py`): every CACON, and a UNACON only when habilitated for it.
 */
const RADIOTHERAPY = new Set(['1704', '1707', '1712', '1713', '1715']);

/** How many of the nearest services appear before the others. */
const NEAREST = 3;

export interface NearbyService {
  facility: WhereToTreat['facilities'][string];
  /** The distance as a person reads it, or that the service is in the municipality itself. */
  distance: string;
  radiotherapy: boolean;
}

/** The services of a municipality, nearest first: the ones in sight, with at least one of radiotherapy when there is any, and the others. */
export function nearbyServices(services: WhereToTreat | undefined, code: string): { shown: NearbyService[]; others: NearbyService[] } {
  const all = (services?.municipalities[code] ?? []).map(({ cnes, distance_km }) => {
    const facility = services!.facilities[cnes]!;
    return {
      facility,
      distance: facility.municipality === code ? 'No seu município' : `${distance_km.toLocaleString('pt-BR')} km`,
      radiotherapy: facility.habilitations.some(({ code }) => RADIOTHERAPY.has(code)),
    };
  });
  const shown = all.slice(0, NEAREST);
  if (!shown.some(({ radiotherapy }) => radiotherapy)) shown.push(...all.filter(({ radiotherapy }) => radiotherapy).slice(0, 1));
  return { shown, others: all.filter(service => !shown.includes(service)) };
}

/** The closed row of Onde se tratar: the nearest service and its distance. */
export function servicesLine(services: WhereToTreat | undefined, code: string): RowLine {
  const [nearest] = nearbyServices(services, code).shown;
  return nearest ? { figure: nearest.distance, notes: [{ text: nearest.facility.name }] } : { figure: 'Lista indisponível', notes: [] };
}
