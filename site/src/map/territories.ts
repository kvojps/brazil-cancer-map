/**
 * Which municipalities the map shows as one territory (spec, section 11.1):
 * those that use the data of the same immediate region. Everything derives from
 * the published mesh and the origins of the layer, without WebGL.
 */
import { merge, mesh } from "topojson-client";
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

/** The part of an `IndicatorLayer` that decides the territories. */
type Origins = {
  municipalities: Record<string, Pick<MunicipalityIndicator, "origin" | "trend" | "status">>;
};

export interface Territories {
  /** Every boundary to draw, coastline included; without a layer, those of all the municipalities. */
  boundaries(layer: Origins | undefined): GeoJSON.MultiLineString;
  /** The area that shares the data of a municipality: its territory, or itself alone. */
  territoryOf(code: string, layer: Origins): GeoJSON.MultiPolygon;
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

  return {
    boundaries(layer) {
      const shared = new Map(shapes.map(shape => [shape as unknown, sharedRegion(shape.properties!.CD_MUN, layer)]));
      // An arc of a single municipality, the coastline, arrives with the same shape on both sides.
      return mesh(topology, municipalities, (a, b) => {
        const region = shared.get(a);
        return a === b || region === undefined || region !== shared.get(b);
      });
    },
    territoryOf(code, layer) {
      const region = sharedRegion(code, layer);
      return merge(topology, shapes.filter(({ properties }) => region === undefined
        ? properties!.CD_MUN === code
        : properties!.CD_RGI === region && sharedRegion(properties!.CD_MUN, layer) === region));
    },
  };
}
