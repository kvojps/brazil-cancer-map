/**
 * What the map draws of the Fluxo de tratamento (spec, section 11.1): the published flow, the points of the mesh
 * and the selection come in, and arrows and markers come out, without WebGL. Every percentage and the choice of the
 * destinations on the map of Brazil arrive ready from the pipeline.
 */
import type { Point, Territories } from './territories.ts';
import type { FlowDocuments } from './treatment-flow-documents.ts';
import { publishedFlow } from './treatment-flow.ts';

export type FlowPoints = Pick<Territories, 'regionOf' | 'municipalityPoint' | 'regionPoint' | 'municipalityLand' | 'regionLand'>;

/** Without a selection every mark is normal; with one, its marks are highlighted and the others fade. */
export type Emphasis = 'normal' | 'highlighted' | 'faded';

interface FlowMark {
  /** The immediate region whose residents start treatment at the destination; none when they are of a single municipality. */
  region?: string;
  destination: string;
  percent: number;
  emphasis: Emphasis;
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

/** A destination in the region the residents live in or, for the data of one municipality, itself. */
export interface FlowMarker extends FlowMark { at: Point; radius: number }

interface FlowMarks { arrows: FlowArrow[]; markers: FlowMarker[] }

export interface FlowDrawing extends FlowMarks {
  /** The immediate region to outline whole, whose data the selection shows. */
  region?: string;
}

/** What a selected municipality highlights. */
export interface SelectedFlow extends FlowMarks {
  /** The immediate region whose data it is; none with the municipality's own. */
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

/** The marks of one origin, a region or a municipality. A destination within it is a marker, never an arrow to itself. */
function marksOf(
  origin: { region: string } | { municipality: string }, destinations: { municipality: string; percent: number }[],
  emphasis: Emphasis, points: FlowPoints,
): FlowMarks {
  const region = 'region' in origin ? origin.region : undefined;
  const from = 'region' in origin ? points.regionPoint(origin.region) : points.municipalityPoint(origin.municipality);
  const within = (destination: string) => 'region' in origin ? points.regionOf(destination) === origin.region : destination === origin.municipality;
  const arrows: FlowArrow[] = [];
  const markers: FlowMarker[] = [];
  for (const { municipality: destination, percent } of destinations) {
    const to = points.municipalityPoint(destination);
    if (!from || !to) continue;
    const mark = { region, destination, percent, emphasis };
    if (within(destination)) markers.push({ ...mark, at: to, radius: markerRadius(percent) });
    else arrows.push({ ...mark, from, to, bearing: bearingOf(from, to), width: arrowWidth(percent), toMarker: false });
  }
  return { arrows, markers };
}

/** The destinations of a municipality on the map, of "Todos os cânceres" when the chosen type has none; undefined without data in either. */
export function selectedFlow(code: string, flows: FlowDocuments, points: FlowPoints): SelectedFlow | undefined {
  const { entry, shares } = publishedFlow(code, flows);
  if (!shares) return undefined;
  const region = entry.origin === 'immediate_region' ? entry.immediate_region : undefined;
  const marks = marksOf(region === undefined ? { municipality: code } : { region }, shares.destinations, 'highlighted', points);
  const land = region === undefined ? points.municipalityLand(code) : points.regionLand(region);
  return { ...marks, region, extent: [...land ?? [], ...marks.arrows.map(({ to }) => to), ...marks.markers.map(({ at }) => at)] };
}

/** The arrows of Brazil and, on top of them, those of the selection; among each, the main destinations on top. */
export function drawTreatmentFlow({ flows, points, selection }: { flows: FlowDocuments; points: FlowPoints; selection?: string }): FlowDrawing {
  const selected = selection === undefined ? undefined : selectedFlow(selection, flows, points);
  const arrows = [...selected?.arrows ?? []];
  const markers = [...selected?.markers ?? []];
  for (const [region, { destinations }] of Object.entries(flows.chosen.immediate_regions)) {
    // The selection already shows these, with every destination.
    if (region === selected?.region) continue;
    const marks = marksOf({ region }, destinations.filter(({ on_national_map }) => on_national_map),
      selection === undefined ? 'normal' : 'faded', points);
    arrows.push(...marks.arrows);
    markers.push(...marks.markers);
  }
  const marked = new Set(markers.map(({ destination }) => destination));
  for (const arrow of arrows) arrow.toMarker = marked.has(arrow.destination);
  const onTop = (a: FlowMark, b: FlowMark) => Number(a.emphasis === 'highlighted') - Number(b.emphasis === 'highlighted') || a.percent - b.percent;
  return { arrows: arrows.sort(onTop), markers: markers.sort(onTop), region: selected?.region };
}
