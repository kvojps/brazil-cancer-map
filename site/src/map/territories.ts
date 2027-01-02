/**
 * Which municipalities the map shows as one territory (cancer spec, section 11.1):
 * those that use the data of the same immediate region. Everything derives from
 * the published mesh and the origins of the layer, without WebGL.
 */
import { feature, merge } from "topojson-client";
import type { GeometryCollection, MultiPolygon, Polygon, Topology } from "topojson-specification";
import type { MunicipalityIndicator } from "./indicator-layer.ts";

/** Properties each municipality carries in the TopoJSON exported by the pipeline. */
export interface MunicipalityProperties {
  /** 6-digit IBGE code, the id used by `feature-state`. */
  CD_MUN: string;
  /** Immediate region code. */
  CD_RGI: string;
}

export type MeshTopology = Topology<{
  municipalities: GeometryCollection<MunicipalityProperties>;
}>;

/** What decides the territories: an `IndicatorLayer` or a `TreatmentFlow`, which has no classes and publishes a result for every region it names. */
export type Origins = {
  municipalities: Record<string, Pick<MunicipalityIndicator, "origin"> & Partial<Pick<MunicipalityIndicator, "trend" | "status">>>;
};

export interface Territories {
  /** Every boundary to draw, coastline included; without a layer, those of all the municipalities. */
  boundaries(layer: Origins | undefined): GeoJSON.MultiLineString;
  /** The area that shares the data of a municipality: its territory, or itself alone. */
  territoryOf(code: string, layer: Origins): GeoJSON.MultiPolygon;
  /** The immediate region of a municipality. */
  regionOf(code: string): string | undefined;
  /** A point inside a municipality, on the largest of its lands, so that islands never pull it into the ocean. */
  municipalityPoint(code: string): Point | undefined;
  /** The center of an immediate region, on the largest of its lands. */
  regionPoint(region: string): Point | undefined;
  /** The southwest and northeast corners of the largest land of a municipality, without the islands far from it. */
  municipalityLand(code: string): [Point, Point] | undefined;
  /** The same of an immediate region. */
  regionLand(region: string): [Point, Point] | undefined;
  /** The whole area of an immediate region, whatever data each of its municipalities uses. */
  regionOutline(region: string): GeoJSON.MultiPolygon;
}

export type Point = [longitude: number, latitude: number];

/** Twice the signed area of a ring and its centroid. */
function measure(ring: GeoJSON.Position[]): { area: number; centroid: Point } {
  // Relative to the first point: the products of whole coordinates would lose the area of small places.
  const [[originX, originY]] = ring as [[number, number]];
  let area = 0, x = 0, y = 0;
  for (let i = 1; i < ring.length; i++) {
    const ax = ring[i - 1]![0]! - originX, ay = ring[i - 1]![1]! - originY;
    const bx = ring[i]![0]! - originX, by = ring[i]![1]! - originY;
    const cross = ax * by - bx * ay;
    area += cross;
    x += (ax + bx) * cross;
    y += (ay + by) * cross;
  }
  return { area, centroid: [originX + x / (3 * area), originY + y / (3 * area)] };
}

interface Land { area: number; centroid: Point; rings: GeoJSON.Position[][] }

function largestLand({ coordinates }: GeoJSON.MultiPolygon): Land | undefined {
  let largest: Land | undefined;
  for (const rings of coordinates) {
    const { area, centroid } = measure(rings[0]!);
    if (area && Math.abs(area) > Math.abs(largest?.area ?? 0)) largest = { area, centroid, rings };
  }
  return largest;
}

/** The corners of a land. */
function boxOf({ rings }: Land): [Point, Point] {
  const box: [Point, Point] = [[Infinity, Infinity], [-Infinity, -Infinity]];
  for (const [x, y] of rings[0]! as Point[]) {
    box[0] = [Math.min(box[0][0], x), Math.min(box[0][1], y)];
    box[1] = [Math.max(box[1][0], x), Math.max(box[1][1], y)];
  }
  return box;
}

/** The centroid of a land or, where it falls outside, the middle of its widest stretch at that latitude. */
function pointInside(largest: Land): Point | undefined {
  const [x, y] = largest.centroid;
  const crossings = largest.rings.flatMap(ring => ring.slice(1).flatMap(([bx, by], i) => {
    const [ax, ay] = ring[i]!;
    return ay! > y !== by! > y ? [ax! + (y - ay!) * (bx! - ax!) / (by! - ay!)] : [];
  })).sort((a, b) => a - b);
  let widest: [number, number] | undefined;
  for (let i = 1; i < crossings.length; i += 2) {
    const [west, east] = [crossings[i - 1]!, crossings[i]!];
    if (x > west && x < east) return [x, y];
    if (!widest || east - west > widest[1] - widest[0]) widest = [west, east];
  }
  return widest && [(widest[0] + widest[1]) / 2, y];
}

export function createTerritories(topology: MeshTopology): Territories {
  const municipalities = topology.objects.municipalities;
  const shapes = municipalities.geometries as (Polygon<MunicipalityProperties> | MultiPolygon<MunicipalityProperties>)[];
  const regions = new Map(shapes.map(shape => [shape.properties!.CD_MUN, shape.properties!.CD_RGI]));

  /** The region whose data a municipality shows; a region without a result has none to share. */
  const sharedRegion = (code: string, layer: Origins | undefined): string | undefined => {
    const entry = layer?.municipalities[code];
    const shares = entry?.origin === "immediate_region" && (entry.trend !== null || entry.status !== null);
    return shares ? regions.get(code) : undefined;
  };

  // The municipalities on each side of every arc of the mesh; the coastline has a single one.
  const sides = topology.arcs.map((): string[] => []);
  for (const { arcs, properties } of shapes) {
    for (const arc of (arcs as unknown[]).flat(2) as number[]) sides[arc < 0 ? ~arc : arc]!.push(properties!.CD_MUN);
  }

  // Each place is asked for again on every redraw and never changes.
  const remember = <T>(find: (key: string) => T) => {
    const found = new Map<string, T>();
    return (key: string) => {
      if (!found.has(key)) found.set(key, find(key));
      return found.get(key)!;
    };
  };
  const areaOf = (property: keyof MunicipalityProperties, key: string) =>
    merge(topology, shapes.filter(({ properties }) => properties![property] === key));
  const placeOf = (property: keyof MunicipalityProperties) => remember(key => {
    const land = largestLand(areaOf(property, key));
    return { point: land && pointInside(land), land: land && boxOf(land) };
  });
  const municipalityPlace = placeOf("CD_MUN");
  const regionPlace = placeOf("CD_RGI");

  return {
    regionOf: code => regions.get(code),
    municipalityPoint: code => municipalityPlace(code).point,
    regionPoint: region => regionPlace(region).point,
    municipalityLand: code => municipalityPlace(code).land,
    regionLand: region => regionPlace(region).land,
    regionOutline: region => areaOf("CD_RGI", region),
    boundaries(layer) {
      const kept = sides.flatMap(([a, b], arc) => {
        const region = a !== undefined && b !== undefined ? sharedRegion(a, layer) : undefined;
        return region !== undefined && region === sharedRegion(b!, layer) ? [] : [[arc]];
      });
      // One line per arc: joining them into long lines, as topojson's `mesh` does, holds the page for much longer.
      return feature(topology, { type: "MultiLineString", arcs: kept }).geometry as GeoJSON.MultiLineString;
    },
    territoryOf(code, layer) {
      const region = sharedRegion(code, layer);
      return merge(topology, shapes.filter(({ properties }) => region === undefined
        ? properties!.CD_MUN === code
        : properties!.CD_RGI === region && sharedRegion(properties!.CD_MUN, layer) === region));
    },
  };
}
