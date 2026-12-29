import type { ExpressionSpecification, GeoJSONSource, MapLibreMap } from 'maplibre-gl';
import { FLOW_COLORS } from './indicator-layer';
import { onThemeChange, themeColor } from './map-theme';
import type { FlowDrawing } from './treatment-flow-arrows';

const ARROW_SOURCE = 'treatment-flow-arrows';
const HEAD_SOURCE = 'treatment-flow-heads';
const MARKER_SOURCE = 'treatment-flow-markers';
const CASING_LAYER = 'treatment-flow-casing';
const ARROW_LAYER = 'treatment-flow-arrow';
const HEAD_LAYER = 'treatment-flow-head';
const MARKER_CASING_LAYER = 'treatment-flow-marker-casing';
const MARKER_LAYER = 'treatment-flow-marker';
const HEAD_IMAGE = 'treatment-flow-head';
/** The side of the arrow head in its image, which leaves room around it for the outline. */
const HEAD_SIDE = 22;
const HEAD_IMAGE_SIDE = 34;
/** The pixels a distance field spans from nothing to full alpha, as MapLibre reads it. */
const SDF_RADIUS = 8;
/** The outline on each side of an arrow, wide enough to carry it over the darkest band, where the arrow alone would fade. */
const EDGE = 1.5;
/** A marker is a ring, wide enough inside for the point of the service of the same city, which it never covers nor resembles. */
const RING = { inside: 3, width: 2.5 };

const EMPTY: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };

/** A size drawn as given on the whole country on a desktop, smaller on the smaller country of a phone, that grows as the map gets closer. */
const growing = (size: ExpressionSpecification, extra = 0): ExpressionSpecification =>
  ['interpolate', ['linear'], ['zoom'], 2.5, ['+', ['*', size, .7], extra], 3.5, ['+', size, extra], 8, ['+', ['*', size, 2], extra]];

/**
 * An arrow head that points up, as the signed distance field MapLibre colors and outlines at any size:
 * three quarters of full alpha on the edge, and nothing where the outline can no longer reach.
 */
function headImage(): ImageData {
  const image = new ImageData(HEAD_IMAGE_SIDE, HEAD_IMAGE_SIDE);
  const middle = HEAD_IMAGE_SIDE / 2;
  const top = middle - HEAD_SIDE / 2;
  const bottom = middle + HEAD_SIDE / 2;
  const slope = Math.hypot(HEAD_SIDE, HEAD_SIDE / 2);
  for (let y = 0; y < HEAD_IMAGE_SIDE; y++) for (let x = 0; x < HEAD_IMAGE_SIDE; x++) {
    const across = Math.abs(x + .5 - middle);
    const down = y + .5 - top;
    // Outside the slanted sides or below the base, whichever is farther.
    const distance = Math.max((across * HEAD_SIDE - down * HEAD_SIDE / 2) / slope, y + .5 - bottom);
    image.data[(y * HEAD_IMAGE_SIDE + x) * 4 + 3] = Math.round(255 * (.75 - distance / SDF_RADIUS));
  }
  return image;
}

const collection = <Mark>(marks: Mark[], geometry: (mark: Mark) => GeoJSON.Geometry, properties: (mark: Mark) => GeoJSON.GeoJsonProperties): GeoJSON.FeatureCollection =>
  ({ type: 'FeatureCollection', features: marks.map(mark => ({ type: 'Feature', geometry: geometry(mark), properties: properties(mark) })) });

/** Add the layers of the arrows on top of the map, and return how to draw them; without a drawing they are empty. */
export function mountFlowPaint(map: MapLibreMap): (drawing: FlowDrawing | undefined) => void {
  for (const id of [ARROW_SOURCE, HEAD_SOURCE, MARKER_SOURCE]) map.addSource(id, { type: 'geojson', data: EMPTY });
  map.addImage(HEAD_IMAGE, headImage(), { sdf: true });
  const width: ExpressionSpecification = ['get', 'width'];
  // The rules give the marks in drawing order, the main ones on top.
  const order: ExpressionSpecification = ['get', 'order'];
  map.addLayer({ id: CASING_LAYER, type: 'line', source: ARROW_SOURCE, layout: { 'line-cap': 'round', 'line-sort-key': order },
    paint: { 'line-color': themeColor(FLOW_COLORS.edge), 'line-width': growing(width, 2 * EDGE) } });
  map.addLayer({ id: ARROW_LAYER, type: 'line', source: ARROW_SOURCE, layout: { 'line-cap': 'round', 'line-sort-key': order },
    paint: { 'line-color': themeColor(FLOW_COLORS.arrow), 'line-width': growing(width) } });
  map.addLayer({ id: HEAD_LAYER, type: 'symbol', source: HEAD_SOURCE,
    layout: { 'icon-image': HEAD_IMAGE, 'icon-anchor': 'top',
      'icon-offset': [0, -10],
      'icon-rotate': ['get', 'bearing'], 'icon-rotation-alignment': 'map',
      'icon-allow-overlap': true, 'icon-ignore-placement': true, 'symbol-sort-key': order,
      'icon-size': growing(['/', ['+', 4.5, ['*', width, 2]], HEAD_SIDE]) },
    paint: { 'icon-color': themeColor(FLOW_COLORS.arrow), 'icon-halo-color': themeColor(FLOW_COLORS.edge), 'icon-halo-width': EDGE } });
  const ring: ExpressionSpecification = ['+', RING.inside, ['get', 'radius']];
  map.addLayer({ id: MARKER_CASING_LAYER, type: 'circle', source: MARKER_SOURCE, layout: { 'circle-sort-key': order },
    paint: { 'circle-opacity': 0, 'circle-radius': growing(ring),
      'circle-stroke-color': themeColor(FLOW_COLORS.edge), 'circle-stroke-width': RING.width + 2 * EDGE } });
  map.addLayer({ id: MARKER_LAYER, type: 'circle', source: MARKER_SOURCE, layout: { 'circle-sort-key': order },
    paint: { 'circle-opacity': 0, 'circle-radius': growing(ring, EDGE),
      'circle-stroke-color': themeColor(FLOW_COLORS.arrow), 'circle-stroke-width': RING.width } });
  onThemeChange(map, () => {
    for (const [layer, property, color] of [
      [CASING_LAYER, 'line-color', FLOW_COLORS.edge], [ARROW_LAYER, 'line-color', FLOW_COLORS.arrow],
      [HEAD_LAYER, 'icon-color', FLOW_COLORS.arrow], [HEAD_LAYER, 'icon-halo-color', FLOW_COLORS.edge],
      [MARKER_LAYER, 'circle-stroke-color', FLOW_COLORS.arrow], [MARKER_CASING_LAYER, 'circle-stroke-color', FLOW_COLORS.edge],
    ] as const) map.setPaintProperty(layer, property, themeColor(color));
  });
  const draw = (source: string, data: GeoJSON.FeatureCollection) => map.getSource<GeoJSONSource>(source)!.setData(data);
  return drawing => {
    const arrows = (drawing?.arrows ?? []).map((arrow, order) => ({ ...arrow, order }));
    const markers = (drawing?.markers ?? []).map((marker, order) => ({ ...marker, order }));
    draw(ARROW_SOURCE, collection(arrows, ({ from, to }) => ({ type: 'LineString', coordinates: [from, to] }), ({ width, order }) => ({ width, order })));
    draw(HEAD_SOURCE, collection(arrows, ({ to }) => ({ type: 'Point', coordinates: to }), ({ width, bearing, order }) => ({ width, bearing, order })));
    draw(MARKER_SOURCE, collection(markers, ({ at }) => ({ type: 'Point', coordinates: at }), ({ radius, order }) => ({ radius, order })));
  };
}
