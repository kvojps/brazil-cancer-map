/**
 * What the map draws of the Fluxo de tratamento (cancer spec, section 11.1): the published flow, the points of the mesh
 * and the selection come in, and arrows and markers come out, without WebGL. Every percentage arrives ready from the
 * pipeline.
 */
import type { Point, Territories } from './territories.ts';
import { publishedFlow, type FlowDocuments } from './treatment-flow.ts';

export type FlowPoints = Pick<Territories, 'regionOf' | 'municipalityPoint' | 'regionPoint' | 'municipalityLand' | 'regionLand'>;

interface FlowMark { destination: string; percent: number }

export interface FlowArrow extends FlowMark {
  from: Point;
  to: Point;
  /** Where the head points on the map, in degrees clockwise from north. */
  bearing: number;
  /** In pixels, on the whole country. */
  width: number;
}

/** A destination in the region the residents live in or, for the data of one municipality, itself. */
export interface FlowMarker extends FlowMark { at: Point; radius: number }

/** What the map draws of a selected municipality, the main destinations last, on top of the others. */
export interface FlowDrawing {
  arrows: FlowArrow[];
  markers: FlowMarker[];
  /** The immediate region whose data it is, to outline whole; none with the municipality's own. */
  region?: string;
  /** The corners of the origin and every destination: what the map has to show. */
  extent: Point[];
}

// The thinnest arrow, of 10%, has to be seen on the whole country; from there, one step for each percentage point.
const arrowWidth = (percent: number) => 0.6 + percent * 0.024;
const markerRadius = (percent: number) => 1.5 + percent * 0.025;

/** The height of a latitude on the map, in the degrees of its longitudes: the Mercator projection. */
const projected = (latitude: number) => Math.log(Math.tan(Math.PI / 4 + latitude * Math.PI / 360)) * 180 / Math.PI;

function bearingOf([fromX, fromY]: Point, [toX, toY]: Point): number {
  return Math.atan2(toX - fromX, projected(toY) - projected(fromY)) * 180 / Math.PI;
}

/**
 * The arrows and markers of the selected municipality, of "Todos os cânceres" when the chosen type has none. Without a
 * selection, or without data in either, the map has no arrows: only the bands. A destination within the origin is a
 * marker, never an arrow to itself.
 */
export function drawTreatmentFlow({ flows, points, selection }: { flows: FlowDocuments; points: FlowPoints; selection: string | undefined }): FlowDrawing | undefined {
  if (selection === undefined) return undefined;
  const { entry, shares } = publishedFlow(selection, flows);
  if (!shares) return undefined;
  const region = entry.origin === 'immediate_region' ? entry.immediate_region : undefined;
  const from = region === undefined ? points.municipalityPoint(selection) : points.regionPoint(region);
  const land = region === undefined ? points.municipalityLand(selection) : points.regionLand(region);
  const within = (destination: string) => region === undefined ? destination === selection : points.regionOf(destination) === region;
  const arrows: FlowArrow[] = [];
  const markers: FlowMarker[] = [];
  for (const { municipality: destination, percent } of shares.destinations.toSorted((a, b) => a.percent - b.percent)) {
    const to = points.municipalityPoint(destination);
    if (!from || !to) continue;
    if (within(destination)) markers.push({ destination, percent, at: to, radius: markerRadius(percent) });
    else arrows.push({ destination, percent, from, to, bearing: bearingOf(from, to), width: arrowWidth(percent) });
  }
  return { arrows, markers, region, extent: [...land ?? [], ...arrows.map(({ to }) => to), ...markers.map(({ at }) => at)] };
}
