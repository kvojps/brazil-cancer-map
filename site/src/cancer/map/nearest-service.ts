import type { MunicipalityNames } from './indicator-layer.ts';
import { BAND_STARTS, distanceText } from './distance.ts';
import { presentTreatmentFlow, type DistanceBand, type FlowDocuments, type TreatmentFlowPresentation } from './treatment-flow.ts';

/**
 * How far a municipality is from the nearest qualified service, isolated radiotherapy included, and from the nearest
 * one with radiotherapy. `up_to_50_km` comes from the distance before it was rounded.
 */
export interface NearestService { distance_km: number; up_to_50_km: boolean; radiotherapy_distance_km: number }

/** `nearest_services.json`, the same for every cancer type and always of the municipality itself (cancer spec, section 15). */
export interface NearestServices {
  source: { name: string; url: string; conditions: string };
  /** The month of the CNES, as `YYYYMM`. */
  period: string;
  extracted_at: string;
  municipalities_with_service: string[];
  municipalities: Record<string, NearestService>;
}

/** What the Deslocamento shows: its flow and, unless they failed to load, the services. */
export interface DisplacementDocuments extends FlowDocuments { services?: NearestServices }

export interface NearestServicePresentation {
  /** Whether there is a service nearby and how far the nearest is. States the facts, never why people travel. */
  sentence: string;
  radiotherapy: string;
  /** Says whose the distance is when the typical one is of the whole region. */
  note: string | null;
}

const NEARBY: DistanceBand = 'up_to_50';

/** The cut that every service of a municipality without one nearby is beyond. */
export const serviceCut = ({ up_to_50_km }: Pick<NearestService, 'up_to_50_km'>) => up_to_50_km ? 0 : BAND_STARTS.from_50_to_100;

/** The month of the CNES, `YYYYMM`, as the public reads it. */
export const cnesPeriodText = (period: string) => `${period.slice(4)}/${period.slice(0, 4)}`;

/**
 * The one presentation of the nearest service, beside the typical distance of `flow`. Beside regional data the sentence
 * itself says that the distance is of the municipality: the tooltip and the collapsed summary show it without the note.
 */
export function presentNearestService(service: NearestService, { band, regional }: Pick<TreatmentFlowPresentation, 'band' | 'regional'>): NearestServicePresentation {
  const text = (km: number) => distanceText(km, { beyond: serviceCut(service) });
  const where = service.distance_km === 0 ? 'no seu município' : `a ${text(service.distance_km)}`;
  const from = regional ? ' do município' : '';
  const farther = band !== null && band !== NEARBY;
  return {
    sentence: service.up_to_50_km
      ? `Há serviço habilitado ${where}${service.distance_km === 0 ? '' : from}${farther ? ', mas pelo menos metade dos casos começou o tratamento a mais de 50 km' : ''}.`
      : `Não há serviço habilitado a até 50 km${from}. O mais próximo fica ${where}.`,
    radiotherapy: service.radiotherapy_distance_km === 0
      ? 'Há radioterapia habilitada no seu município.'
      : `A radioterapia mais próxima fica a ${text(service.radiotherapy_distance_km)} do seu município.`,
    note: regional ? 'A distância do serviço é a do seu município; os casos são de toda a região.' : null,
  };
}

/** The Deslocamento of a municipality and its nearest service, null without the document of the services: what the panel, the tooltip and the List say. */
export function presentDisplacement(
  code: string, documents: DisplacementDocuments, municipalities: MunicipalityNames, region: string | undefined,
): { shown: TreatmentFlowPresentation; nearest: NearestServicePresentation | null } {
  const service = documents.services?.municipalities[code];
  const shown = presentTreatmentFlow(code, documents, municipalities, region, service);
  return { shown, nearest: service ? presentNearestService(service, shown) : null };
}
