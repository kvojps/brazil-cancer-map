/**
 * What the map draws of the Fluxo de tratamento (spec, section 11.1): the published flow, the points of the mesh
 * and the selection come in, and arrows and markers come out, without WebGL. Every percentage and the choice of the
 * destinations on the map of Brazil arrive ready from the pipeline.
 */
import type { Point, Territories } from './territories.ts';
import type { TreatmentFlow } from './treatment-flow.ts';

export type FlowPoints = Pick<Territories, 'regionOf' | 'municipalityPoint' | 'regionPoint'>;

interface FlowMark {
  /** The immediate region whose residents start treatment at the destination. */
  region: string;
  destination: string;
  percent: number;
  /** Whether these are the destinations of the selected municipality, whose data is of this region. */
  ofSelection: boolean;
}

export interface FlowArrow extends FlowMark {
  from: Point;
  to: Point;
  /** Where the head points on the map, in degrees clockwise from north. */
  bearing: number;
  /** In pixels, on the whole country. */
  width: number;
  /** Whether a marker also stands at the destination. */
  toMarker: boolean;
}

/** A destination in the region the residents live in. */
export interface FlowMarker extends FlowMark { at: Point; radius: number }

export interface FlowDrawing { arrows: FlowArrow[]; markers: FlowMarker[] }

// The thinnest arrow, of 10%, has to be seen on the whole country; from there, one step for each percentage point.
const arrowWidth = (percent: number) => 0.6 + percent * 0.024;
const markerRadius = (percent: number) => 1.5 + percent * 0.025;

/** The height of a latitude on the map, in the degrees of its longitudes: the Mercator projection. */
const projected = (latitude: number) => Math.log(Math.tan(Math.PI / 4 + latitude * Math.PI / 360)) * 180 / Math.PI;

function bearingOf([fromX, fromY]: Point, [toX, toY]: Point): number {
  return Math.atan2(toX - fromX, projected(toY) - projected(fromY)) * 180 / Math.PI;
}

/** The arrows of Brazil, the main destinations and those of the selection on top. */
export function drawTreatmentFlow({ flow, points, selection }: { flow: TreatmentFlow; points: FlowPoints; selection?: string }): FlowDrawing {
  const selected = selection === undefined ? undefined : flow.municipalities[selection];
  const selectedRegion = selected?.origin === 'immediate_region' ? selected.immediate_region : undefined;
  const arrows: FlowArrow[] = [];
  const markers: FlowMarker[] = [];
  for (const [region, { destinations }] of Object.entries(flow.immediate_regions)) {
    for (const { municipality: destination, percent, on_national_map } of destinations) {
      if (!on_national_map) continue;
      const from = points.regionPoint(region);
      const to = points.municipalityPoint(destination);
      if (!from || !to) continue;
      const mark = { region, destination, percent, ofSelection: region === selectedRegion };
      if (points.regionOf(destination) === region) markers.push({ ...mark, at: to, radius: markerRadius(percent) });
      else arrows.push({ ...mark, from, to, bearing: bearingOf(from, to), width: arrowWidth(percent), toMarker: false });
    }
  }
  const marked = new Set(markers.map(({ destination }) => destination));
  for (const arrow of arrows) arrow.toMarker = marked.has(arrow.destination);
  const onTop = (a: FlowMark, b: FlowMark) => Number(a.ofSelection) - Number(b.ofSelection) || a.percent - b.percent;
  return { arrows: arrows.sort(onTop), markers: markers.sort(onTop) };
}
