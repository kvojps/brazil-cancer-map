import {
  LngLatBounds,
  AttributionControl,
  MapLibreMap,
  NavigationControl,
  Popup,
  setWorkerCount,
  setWorkerUrl,
  type ExpressionSpecification,
  type FilterSpecification,
  type GeoJSONSource,
  type LngLatBoundsLike,
  type LngLat,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { feature } from "topojson-client";
import {
  CANCER_TYPES,
  DIMMED_COLORS,
  STATUS_COLORS,
  type ClassMode,
  type MapMode,
  HATCH,
  INDICATORS,
  INSUFFICIENT_DOTS,
  SERVICE_COLORS,
  TREND_COLORS,
  TREND_LABELS,
  QUALITY_WARNING,
  formatPercent,
  immediateRegionName,
  isHatched,
  qualityPeriodText,
  qualityText,
  stateIn,
  statusState,
  trendState,
  ufQuality,
  type IndicatorLayer,
} from "./indicator-layer";
import { placeName, type MunicipalityListing } from "../../shared/municipalities";
import { onThemeChange, themeColor } from "./map-theme";
import { phraseText, present } from "./presentation";
import { roomyPaddings, type Padding } from "./framing";
import { createViewMemory, type CameraRenderer, type ViewMemory } from "./camera";
import { createTerritories, type MeshTopology, type Origins, type Point, type Territories } from "./territories";
import {
  DISTANCE_BAND_NAME, DISTANCE_COLORS, DISTANCE_LABELS, distanceState, mainDestinations, presentTreatmentFlow, type FlowDocuments,
} from "./treatment-flow";
import { presentDisplacement, type DisplacementDocuments, type NearestServices } from "./nearest-service";
import { drawTreatmentFlow } from "./treatment-flow-arrows";
import { mountFlowLabels } from "./flow-labels-view";
import { mountFlowPaint } from "./treatment-flow-map";

const meshes = new WeakMap<MapLibreMap, GeoJSON.FeatureCollection>();
const meshTerritories = new WeakMap<MapLibreMap, Territories>();
const selectionPoints = new WeakMap<MapLibreMap, { code: string; point: LngLat }>();

/** Where the country was last fitted on a desktop, to tell whether the map still shows it as it was. */
const countryViews = new WeakMap<MapLibreMap, { center: LngLat; zoom: number }>();
const rememberCountry = (map: MapLibreMap) => { countryViews.set(map, { center: map.getCenter(), zoom: map.getZoom() }); };

const NO_TERRITORY: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

export const SOURCE_ID = "municipalities";
const FILL_LAYER = "municipality-fill";
const DOTS_LAYER = "municipality-insufficient";
const BORDER_LAYER = "municipality-border";
const BORDER_SOURCE = "municipality-borders";
const HOVER_LAYER = "municipality-hover";
const HOVER_CASING_LAYER = "municipality-hover-casing";
const HOVER_SOURCE = "hovered-territory";
const DOTS_IMAGE = "insufficient-dots";
const HATCH_LAYER = "municipality-quality-c";
const HATCH_IMAGE = "quality-c-hatch";
const SERVICE_LAYER = "municipality-service";
const SERVICE_SOURCE = "municipality-services";
const SELECTED_LAYER = "municipality-selected";
const SELECTED_CASING_LAYER = "municipality-selected-casing";
const REGION_SOURCE = "selected-region";
const REGION_LAYER = "selected-region";
const REGION_CASING_LAYER = "selected-region-casing";

/** Fill by the `trend` feature-state; anything else (no class) is "dado insuficiente". */
const trendFill = (): ExpressionSpecification => [
  "match",
  ["coalesce", ["feature-state", "trend"], "insufficient"],
  "improving",
  themeColor(TREND_COLORS.improving),
  "worsening",
  themeColor(TREND_COLORS.worsening),
  "stable",
  themeColor(TREND_COLORS.stable),
  "no_clear_direction",
  themeColor(TREND_COLORS.no_clear_direction),
  themeColor(TREND_COLORS.insufficient),
];

const statusFill = (): ExpressionSpecification => [
  "match", ["coalesce", ["feature-state", "status"], "insufficient"],
  "below_25", themeColor(STATUS_COLORS.below_25),
  "from_25_to_50", themeColor(STATUS_COLORS.from_25_to_50),
  "from_50_to_reference", themeColor(STATUS_COLORS.from_50_to_reference),
  "reached", themeColor(STATUS_COLORS.reached),
  themeColor(STATUS_COLORS.insufficient),
];

/** The band of the typical distance, in the Deslocamento para tratamento. */
const distanceFill = (): ExpressionSpecification => [
  "match", ["coalesce", ["feature-state", "distance"], "insufficient"],
  "up_to_50", themeColor(DISTANCE_COLORS.up_to_50),
  "from_50_to_100", themeColor(DISTANCE_COLORS.from_50_to_100),
  "from_100_to_200", themeColor(DISTANCE_COLORS.from_100_to_200),
  "over_200", themeColor(DISTANCE_COLORS.over_200),
  themeColor(DISTANCE_COLORS.insufficient),
];

const MODE_FILLS: Record<MapMode, () => ExpressionSpecification> = { trend: trendFill, status: statusFill, treatment_flow: distanceFill };

/** The fill of the municipalities in a reading, with one tone for the ones its filters leave out. */
const readingFill = (mode: MapMode): ExpressionSpecification =>
  ["case", ["boolean", ["feature-state", "dimmed"], false], themeColor(DIMMED_COLORS[mode]), MODE_FILLS[mode]()];

// MapLibre looks for its worker next to its own module, which the bundler
// does not emit; point it at the copy Vite publishes.
setWorkerUrl(workerUrl);
// Outside Safari MapLibre starts a single worker, where the municipalities would wait for the boundaries to be cut.
setWorkerCount(2);

const BRAZIL_BOUNDS: LngLatBoundsLike = [
  [-74.1, -33.8],
  [-28.8, 5.3],
];
/** A phone stops at Fernando de Noronha, not at Trindade, for the country to be larger. */
const PHONE_BRAZIL_BOUNDS: [[number, number], [number, number]] = [
  [-74.1, -33.8],
  [-32.2, 5.3],
];
const FOCUS_MARGIN = 24;
const PHONE_COUNTRY_MARGIN = 8;
/** Leaves room for the names of the destinations around their cities. */
const FLOW_MARGIN = 44;
const isPhone = () => matchMedia("(max-width: 767px)").matches;

/**
 * Mount the home map: the municipalities of the IBGE mesh, with no base map.
 * The source promotes `CD_MUN` to the feature id, so indicators can be painted
 * later with `map.setFeatureState({ source: SOURCE_ID, id: code }, state)`.
 */
export async function mountMunicipalityMap(
  container: HTMLElement,
  meshUrl: string,
): Promise<MapLibreMap> {
  const map = new MapLibreMap({
    container,
    style: {
      version: 8,
      sources: {},
      layers: [
        { id: "background", type: "background", paint: { "background-color": themeColor("var(--mesh)") } },
      ],
    },
    bounds: isPhone() ? PHONE_BRAZIL_BOUNDS : BRAZIL_BOUNDS,
    fitBoundsOptions: { padding: 16 },
    attributionControl: false,
    dragRotate: false,
    pitchWithRotate: false,
  });
  try {
    rememberCountry(map);
    keepCountryInHeight(map);
    map.touchZoomRotate.disableRotation();
    map.addControl(new NavigationControl({ showCompass: false }));
    map.addControl(
      new AttributionControl({ compact: true, customAttribution: "Malha: IBGE 2025" }),
    );

    const [topology] = await Promise.all([
      fetch(meshUrl).then((response) => {
        if (!response.ok) throw new Error(`mesh request failed (${response.status})`);
        return response.json() as Promise<MeshTopology>;
      }),
      map.once("load"),
    ]);

    const mesh = feature(topology, topology.objects.municipalities);
    const territories = createTerritories(topology);
    meshes.set(map, mesh);
    meshTerritories.set(map, territories);
    // MapLibre simplifies each polygon on its own, which opens gaps between neighbours, visible wherever no
    // boundary is drawn on top. This tolerance, in pixels, closes them and still paints fast; the default is 0.375.
    map.addSource(SOURCE_ID, {
      type: "geojson",
      data: mesh,
      promoteId: "CD_MUN",
      tolerance: 0.15,
    });
    map.addSource(BORDER_SOURCE, { type: "geojson", data: NO_TERRITORY });
    map.addSource(HOVER_SOURCE, { type: "geojson", data: NO_TERRITORY });
    map.addLayer({
      id: FILL_LAYER,
      type: "fill",
      source: SOURCE_ID,
      paint: { "fill-color": trendFill() },
    });
    map.addLayer({
      id: BORDER_LAYER,
      type: "line",
      source: BORDER_SOURCE,
      paint: {
        "line-color": themeColor("var(--mesh-border)"),
        "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.3, 8, 1.2],
      },
    });

    // As in the selection, an outer border keeps the outline apart from the darkest fills.
    map.addLayer({ id: HOVER_CASING_LAYER, type: "line", source: HOVER_SOURCE, paint: { "line-color": themeColor("var(--surface)"), "line-width": 4 } });
    map.addLayer({
      id: HOVER_LAYER,
      type: "line",
      source: HOVER_SOURCE,
      paint: { "line-color": themeColor("var(--selection)"), "line-width": 2 },
    });

    // The region whose data the selection shows, thinner than the municipality selected in it.
    map.addSource(REGION_SOURCE, { type: "geojson", data: NO_TERRITORY });
    map.addLayer({ id: REGION_CASING_LAYER, type: "line", source: REGION_SOURCE, paint: { "line-color": themeColor("var(--surface)"), "line-width": 4 } });
    map.addLayer({ id: REGION_LAYER, type: "line", source: REGION_SOURCE, paint: { "line-color": themeColor("var(--selection)"), "line-width": 1.75 } });
    // An outer border in the color of the surface keeps the outline apart from any fill and from what floats over it.
    map.addLayer({ id: SELECTED_CASING_LAYER, type: "line", source: SOURCE_ID,
      filter: codeFilter([]), paint: { "line-color": themeColor("var(--surface)"), "line-width": 6 } });
    map.addLayer({ id: SELECTED_LAYER, type: "line", source: SOURCE_ID,
      filter: codeFilter([]), paint: { "line-color": themeColor("var(--selection)"), "line-width": 3 } });
    const syncTheme = () => {
      map.setPaintProperty('background', 'background-color', themeColor('var(--mesh)'));
      map.setPaintProperty(BORDER_LAYER, 'line-color', themeColor('var(--mesh-border)'));
      for (const layer of [HOVER_CASING_LAYER, REGION_CASING_LAYER, SELECTED_CASING_LAYER]) map.setPaintProperty(layer, 'line-color', themeColor('var(--surface)'));
      for (const layer of [HOVER_LAYER, REGION_LAYER, SELECTED_LAYER]) {
        map.setPaintProperty(layer, 'line-color', themeColor('var(--selection)'));
      }
    };
    onThemeChange(map, syncTheme);
    return map;
  } catch (error) {
    map.remove();
    throw error;
  }
}

export interface IndicatorPaint {
  /** Shows a layer in one of the Leituras, or a neutral map without one. */
  show(layer: IndicatorLayer | undefined, mode: MapMode): void;
  /** Paints the bands of the Deslocamento and draws the arrows of the municipality now selected, if any; without documents the map stays neutral. */
  showFlow(documents: FlowDocuments | undefined, selection?: string): void;
  /** Marks the municipalities with a qualified service; none without their document. */
  showServices(services: NearestServices | undefined): void;
  /** Dims every municipality but the ones that match the filters, one by one even inside a territory; none without a match list. */
  showMatches(matches: Set<string> | undefined): void;
  /** What the map has to show of a municipality in the flow shown now: its origin and destinations, if it has any. */
  flowExtent(code: string): Point[] | undefined;
}

/**
 * Prepare the paint of the Leituras and the tooltip, and return how to show a layer:
 * each call repaints every municipality through `feature-state` and moves the
 * dots, the hatching and the boundaries to the layer's municipalities, so
 * switching the cancer type never rebuilds the map.
 */
export function mountIndicatorPaint(
  map: MapLibreMap,
  listing: MunicipalityListing,
  overlays: MapOverlays,
): IndicatorPaint {
  addInsufficientDots(map);
  addQualityHatch(map);
  const paintServices = addServicePoints(map);
  const paintFlow = mountFlowPaint(map);
  const labelDestinations = mountFlowLabels(map, () => [
    ...presentBoxes(overlays), ...[...map.getContainer().querySelectorAll('.maplibregl-ctrl')].map(control => control.getBoundingClientRect()),
  ]);

  let current: IndicatorLayer | undefined;
  let currentMode: MapMode = "status";
  let currentFlow: FlowDocuments | undefined;
  let currentServices: NearestServices | undefined;
  let currentMatches: Set<string> | undefined;
  const isShown = (code: string) => !currentMatches || currentMatches.has(code);
  const places = new Map(listing.municipalities.map((m) => [m.code, m]));
  const names = Object.fromEntries(places);
  const popup = new Popup({ closeButton: false, closeOnClick: false, maxWidth: "26rem", className: 'municipality-tooltip' });
  let mouseHover = false;
  const territories = meshTerritories.get(map)!;
  const boundarySource = map.getSource<GeoJSONSource>(BORDER_SOURCE)!;
  const hoverSource = map.getSource<GeoJSONSource>(HOVER_SOURCE)!;
  let hovered: string | undefined;
  const clearHover = () => {
    popup.remove();
    if (hovered !== undefined) hoverSource.setData(NO_TERRITORY);
    hovered = undefined;
  };
  // Pointer events precede compatibility mouse events, including those generated by touch.
  // Track the actual input so a hybrid device can return to mouse hover immediately.
  const trackPointer = (event: PointerEvent) => {
    mouseHover = event.pointerType === 'mouse' && event.buttons === 0;
    if (!mouseHover) clearHover();
  };
  const canvas = map.getCanvas();
  canvas.addEventListener('pointerdown', trackPointer);
  canvas.addEventListener('pointermove', trackPointer);
  map.on('remove', () => {
    canvas.removeEventListener('pointerdown', trackPointer);
    canvas.removeEventListener('pointermove', trackPointer);
  });
  map.on("mousemove", FILL_LAYER, (event) => {
    if (!mouseHover) return;
    const id = event.features?.[0]?.id;
    const origins = shownOrigins();
    if (id === undefined || !origins) return;
    const code = String(id);
    if (hovered !== code) {
      hovered = code;
      hoverSource.setData(territories.territoryOf(code, origins));
    }
    popup
      .setLngLat(event.lngLat)
      .setDOMContent(currentMode === "treatment_flow" ? flowTooltip(currentFlow && { ...currentFlow, services: currentServices }, code, names, listing, current) : tooltip(current!, code, places, listing, currentMode))
      .addTo(map);
  });
  map.on("mouseleave", FILL_LAYER, clearHover);

  // The layer and the flow share the origins, so the bands keep their territories when the layer fails.
  const shownOrigins = (): Origins | undefined => current ?? (currentMode === "treatment_flow" ? currentFlow?.chosen : undefined);
  // What gave the boundaries on the map; null before the first drawing.
  let drawn: Origins | undefined | null = null;
  // Changing the mode clears the layer and shows the same one again, with the same origins and territories.
  // Drawing in the next frame, by what is shown then, spares two redraws and a flash of every boundary.
  const drawBoundaries = () => {
    const origins = shownOrigins();
    if (drawn === origins) return;
    drawn = origins;
    boundarySource.setData(territories.boundaries(origins));
  };

  // Without its data the mesh stays neutral: no tone may suggest a class or a distance.
  const shownFill = () => {
    const loaded = currentMode === "treatment_flow" ? currentFlow : current;
    return loaded && readingFill(currentMode);
  };
  const paintFill = () => map.setPaintProperty(FILL_LAYER, "fill-color", shownFill() ?? themeColor("var(--soft)"));
  // Only the readings with classes hatch the band C: the Deslocamento says it in text.
  const paintTextures = () => {
    const insufficient: string[] = [];
    const hatched: string[] = [];
    if (currentMode === "treatment_flow") {
      for (const code of Object.keys(currentFlow?.chosen.municipalities ?? {})) {
        if (isShown(code) && distanceState(currentFlow!.chosen, code) === "insufficient") insufficient.push(code);
      }
    } else for (const [code, entry] of Object.entries(current?.municipalities ?? {})) {
      if (!isShown(code)) continue;
      if (stateIn(entry, currentMode) === "insufficient") insufficient.push(code);
      if (isHatched(entry, currentMode)) hatched.push(code);
    }
    map.setFilter(DOTS_LAYER, codeFilter(insufficient));
    map.setFilter(HATCH_LAYER, codeFilter(hatched));
  };
  onThemeChange(map, () => {
    paintFill();
    map.updateImage(DOTS_IMAGE, insufficientDotsImage());
    map.updateImage(HATCH_IMAGE, qualityHatchImage());
  });

  const show = (layer: IndicatorLayer | undefined, mode: MapMode) => {
    clearHover();
    requestAnimationFrame(drawBoundaries);
    currentMode = mode;
    current = layer;
    paintFill();
    if (!layer) {
      for (const item of meshes.get(map)?.features ?? []) {
        // The band of the Deslocamento stays: its documents may be there without the layer.
        map.setFeatureState({ source: SOURCE_ID, id: String(item.properties?.CD_MUN) }, { trend: null, status: null });
      }
    }
    for (const [code, entry] of Object.entries(layer?.municipalities ?? {})) {
      map.setFeatureState({ source: SOURCE_ID, id: code }, { trend: trendState(entry), status: statusState(entry) });
    }
    paintTextures();
  };
  const showBands = (documents: FlowDocuments | undefined) => {
    clearHover();
    currentFlow = documents;
    for (const code of Object.keys(documents?.chosen.municipalities ?? {})) {
      map.setFeatureState({ source: SOURCE_ID, id: code }, { distance: distanceState(documents!.chosen, code) });
    }
    paintFill();
    paintTextures();
    requestAnimationFrame(drawBoundaries);
  };
  const showPoints = () => paintServices((currentServices?.municipalities_with_service ?? []).flatMap(code => {
    const at = territories.municipalityPoint(code);
    return at ? [{ at, dimmed: !isShown(code) }] : [];
  }));
  return {
    show,
    showMatches(matches) {
      if (matches === currentMatches) return;
      const before = currentMatches;
      currentMatches = matches;
      for (const { code } of listing.municipalities) {
        const dimmed = !isShown(code);
        if (dimmed !== !!(before && !before.has(code))) map.setFeatureState({ source: SOURCE_ID, id: code }, { dimmed });
      }
      paintTextures();
      showPoints();
    },
    showFlow(documents, selection) {
      if (!documents && !currentFlow) return;
      if (documents !== currentFlow) showBands(documents);
      const drawing = documents && drawTreatmentFlow({ flows: documents, points: territories, selection });
      paintFlow(drawing);
      map.getSource<GeoJSONSource>(REGION_SOURCE)!.setData(drawing?.region ? territories.regionOutline(drawing.region) : NO_TERRITORY);
      const destinations = documents && selection ? presentTreatmentFlow(selection, documents, names, undefined).destinations : [];
      labelDestinations(destinations.flatMap(({ code, percent }) => {
        const at = code && territories.municipalityPoint(code);
        return at ? [{ at, name: placeName(names[code]!), percent }] : [];
      }));
    },
    showServices(services) {
      if (services === currentServices) return;
      clearHover();
      currentServices = services;
      showPoints();
    },
    flowExtent: code => currentFlow && drawTreatmentFlow({ flows: currentFlow, points: territories, selection: code })?.extent,
  };
}

/** Only the listed municipalities: pattern layers cannot read feature-state. */
function codeFilter(codes: string[]): FilterSpecification {
  return ["in", ["get", "CD_MUN"], ["literal", codes]];
}

function tooltip(
  layer: IndicatorLayer,
  code: string,
  places: Map<string, MunicipalityListing["municipalities"][number]>,
  listing: MunicipalityListing,
  mode: ClassMode,
): HTMLElement {
  const entry = layer.municipalities[code];
  const place = places.get(code);
  const indicator = INDICATORS[layer.indicator]?.name ?? layer.indicator;
  const lines: [string, string][] = [
    ["strong", place ? placeName(place) : code],
    ["span", `${indicator} · ${CANCER_TYPES[layer.cancer_type] ?? layer.cancer_type}`],
  ];
  const shown = present(layer.indicator, layer, entry, immediateRegionName(place, listing), mode);
  if (shown.regional) lines.push(["span", shown.origin!]);
  if (shown.phrase) lines.push(["strong", phraseText(shown.phrase)]);
  if (entry?.status_note) lines.push(["em", entry.status_note]);
  for (const { name, label } of shown.readings) lines.push(["span", `${name}: ${label}`]);
  if (shown.adjustment) lines.push(["span", shown.adjustment]);
  if (!shown.regional && shown.origin) lines.push(["span", shown.origin]);
  if (shown.phrase) {
    lines.push(["span", shown.basis]);
    if (INDICATORS[layer.indicator]!.hasTreatmentQuality) lines.push(['span',
      `${formatPercent(entry!.without_treatment_info)} de todos os casos diagnosticados sem informação de tratamento, no mesmo período`]);
  }
  const qualityPeriod = qualityPeriodText(layer.period);
  const quality = ufQuality(layer, code);
  if (qualityPeriod && quality?.band) {
    lines.push([
      "span",
      `Qualidade do registro ${place ? `em ${place.uf} ` : ""}(${qualityPeriod}): ${qualityText(quality)}`,
    ]);
  }
  if (isHatched(entry, mode)) lines.push(["em", QUALITY_WARNING]);
  return tooltipBox(lines);
}

/**
 * The typical distance of a municipality, its band, the nearest service and the main destinations, as the ficha says them; only its name
 * while the flow is not there. The layer brings the band C of the records, which the map does not hatch here.
 */
function flowTooltip(
  documents: DisplacementDocuments | undefined, code: string, places: Record<string, MunicipalityListing["municipalities"][number]>,
  listing: MunicipalityListing, layer: IndicatorLayer | undefined,
): HTMLElement {
  const place = places[code];
  const lines: [string, string][] = [["strong", place ? placeName(place) : code]];
  if (documents) {
    const { shown, nearest } = presentDisplacement(code, documents, places, immediateRegionName(place, listing));
    lines.push(["span", CANCER_TYPES[shown.cancerType]!]);
    if (shown.substitution) lines.push(["em", shown.substitution]);
    if (!shown.band) lines.push(["strong", TREND_LABELS.insufficient]);
    if (!shown.band || shown.regional) lines.push(["span", shown.origin]);
    if (shown.distance) lines.push(["strong", phraseText({ ...shown.distance, detail: "" })]);
    if (shown.band) lines.push(["span", `${DISTANCE_BAND_NAME}: ${DISTANCE_LABELS[shown.band]}`]);
    if (nearest) lines.push(["span", nearest.sentence]);
    const main = mainDestinations(shown.destinations.length);
    for (const { name, percent } of shown.destinations.slice(0, main)) lines.push(["span", `${name}: ${percent}`]);
    if (main < shown.destinations.length) lines.push(["span", `Mais ${shown.destinations.length - main} ao escolher o município.`]);
    if (shown.band && !shown.regional) lines.push(["span", shown.origin]);
    lines.push(["span", shown.basis]);
    // The layer is of the chosen type: it says nothing of the records of "Todos os cânceres".
    if (shown.band && !shown.substitution && layer?.municipalities[code]?.quality_band === "C") lines.push(["em", `Faixa C. ${QUALITY_WARNING}`]);
  }
  return tooltipBox(lines);
}

function tooltipBox(lines: [string, string][]): HTMLElement {
  const box = document.createElement("div");
  box.className = "map-tooltip";
  for (const [tag, text] of lines) {
    const line = document.createElement(tag);
    line.textContent = text;
    box.append(line);
  }
  return box;
}

/** One tile of the "dado insuficiente" pattern, in the colors of the theme in force. */
function insufficientDotsImage(): ImageData {
  const size = INSUFFICIENT_DOTS.spacing;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d")!;
  context.fillStyle = themeColor(TREND_COLORS.insufficient);
  context.fillRect(0, 0, size, size);
  context.fillStyle = themeColor(INSUFFICIENT_DOTS.color);
  context.beginPath();
  context.arc(size / 2, size / 2, INSUFFICIENT_DOTS.radius, 0, 2 * Math.PI);
  context.fill();
  return context.getImageData(0, 0, size, size);
}

/**
 * Cover the "dado insuficiente" municipalities with dots (cancer spec, section 11.1).
 * `fill-pattern` cannot read feature-state, so a second layer draws the pattern,
 * filtered to the codes of the layer shown.
 */
function addInsufficientDots(map: MapLibreMap): void {
  map.addImage(DOTS_IMAGE, insufficientDotsImage());
  map.addLayer(
    {
      id: DOTS_LAYER,
      type: "fill",
      source: SOURCE_ID,
      filter: codeFilter([]),
      paint: { "fill-pattern": DOTS_IMAGE },
    },
    BORDER_LAYER,
  );
}

/**
 * One tile of the band C hatching. It is transparent between the lines, so the
 * class color shows through, and its segments join across tiles into
 * continuous diagonals.
 */
function qualityHatchImage(): ImageData {
  const size = HATCH.tile;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d")!;
  let start = 0;
  for (const { color, width } of HATCH.lines) {
    context.strokeStyle = themeColor(color);
    context.lineWidth = width;
    context.beginPath();
    // Widths run across the lines; along the side of the tile the same distance is √2 longer.
    const shift = (start + width / 2) * Math.SQRT2;
    for (const offset of [-2 * size, -size, 0, size]) {
      // One tile longer at both ends, so no line stops at the edge of the tile.
      context.moveTo(offset + shift - size, 2 * size);
      context.lineTo(offset + shift + 2 * size, -size);
    }
    context.stroke();
    start += width;
  }
  return context.getImageData(0, 0, size, size);
}

/**
 * Hatch the municipalities of the UFs in band C (cancer spec, section 11.1), like the
 * dots: a pattern layer filtered to the codes of the layer shown.
 */
function addQualityHatch(map: MapLibreMap): void {
  map.addImage(HATCH_IMAGE, qualityHatchImage());
  map.addLayer(
    {
      id: HATCH_LAYER,
      type: "fill",
      source: SOURCE_ID,
      filter: codeFilter([]),
      // Antialiasing outlines each polygon with the translucent pattern again, a seam between joined municipalities.
      paint: { "fill-pattern": HATCH_IMAGE, "fill-antialias": false },
    },
    BORDER_LAYER,
  );
}

/**
 * The points of the qualified services, over the fills and their boundaries and under every outline and arrow, for a
 * selection to stay on top. Clicks and the mouse belong to the fill, so a point never stands in their way.
 * The point of a municipality left out by the filters fades with it.
 */
function addServicePoints(map: MapLibreMap): (points: { at: Point; dimmed: boolean }[]) => void {
  const opacity: ExpressionSpecification = ["case", ["get", "dimmed"], .35, 1];
  map.addSource(SERVICE_SOURCE, { type: "geojson", data: NO_TERRITORY });
  map.addLayer({
    id: SERVICE_LAYER, type: "circle", source: SERVICE_SOURCE,
    paint: {
      "circle-color": themeColor(SERVICE_COLORS.point), "circle-stroke-color": themeColor(SERVICE_COLORS.edge),
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 3, 2.4, 8, 7], "circle-stroke-width": 1,
      "circle-opacity": opacity, "circle-stroke-opacity": opacity,
    },
  }, HOVER_CASING_LAYER);
  onThemeChange(map, () => {
    map.setPaintProperty(SERVICE_LAYER, "circle-color", themeColor(SERVICE_COLORS.point));
    map.setPaintProperty(SERVICE_LAYER, "circle-stroke-color", themeColor(SERVICE_COLORS.edge));
  });
  return points => map.getSource<GeoJSONSource>(SERVICE_SOURCE)!.setData({
    type: "FeatureCollection",
    features: points.map(({ at, dimmed }) => ({ type: "Feature", properties: { dimmed }, geometry: { type: "Point", coordinates: at } })),
  });
}

/** What covers part of the map and should stay outside the framed territory. */
export interface MapOverlays { legend: HTMLElement | null; note: HTMLElement | null; controls: HTMLElement | null; floor?: (HTMLElement | null)[] }

function overlayBoxes({ legend, note, controls, floor = [] }: MapOverlays) {
  return {
    legend: legend?.getBoundingClientRect(),
    note: note?.getBoundingClientRect(),
    controls: controls?.getBoundingClientRect(),
    floor: floor.map(element => element?.getBoundingClientRect()),
  };
}

const presentBoxes = (overlays: MapOverlays) => {
  const { legend, note, controls, floor } = overlayBoxes(overlays);
  return [legend, note, controls, ...floor].filter((box): box is DOMRect => !!box && box.right > box.left && box.bottom > box.top);
};

/** Fit `bounds` clear of the overlays, on the side that costs the least zoom. */
function fitClearOfOverlays(map: MapLibreMap, bounds: LngLatBounds, overlays: MapOverlays, margin = FOCUS_MARGIN): void {
  const paddings = roomyPaddings(map.getContainer().getBoundingClientRect(), overlayBoxes(overlays), margin);
  let padding: Padding | number = margin; // A map too small to spare their area still shows the territory under them.
  let zoom = -Infinity;
  for (const candidate of paddings) {
    const camera = map.cameraForBounds(bounds, { padding: candidate });
    if (camera?.zoom !== undefined && camera.zoom > zoom) { padding = candidate; zoom = camera.zoom; }
  }
  map.fitBounds(bounds, { padding, duration: 0 });
}

/** Where a point falls on the map, and what floats over the map now. */
function overlaidPoint(map: MapLibreMap, point: LngLat, overlays: MapOverlays) {
  const mapBox = map.getContainer().getBoundingClientRect();
  const projected = map.project(point);
  const boxes = presentBoxes(overlays).filter(box => box.left < mapBox.right && box.right > mapBox.left && box.top < mapBox.bottom && box.bottom > mapBox.top);
  const covered = (x: number, y: number) => boxes.some(box => x >= box.left - mapBox.left && x <= box.right - mapBox.left
    && y >= box.top - mapBox.top && y <= box.bottom - mapBox.top);
  return { mapBox, projected, boxes, covered };
}

/** Reveal the selected point by the shortest pan out of the actual overlay rectangles. */
function revealSelection(map: MapLibreMap, point: LngLat, overlays: MapOverlays, revealOutside: boolean): void {
  const { mapBox, projected, boxes, covered } = overlaidPoint(map, point, overlays);
  const outside = projected.x < 0 || projected.x >= mapBox.width || projected.y < 0 || projected.y >= mapBox.height;
  if (!covered(projected.x, projected.y) && (!outside || !revealOutside)) return;
  const xs = [1, mapBox.width - 1, projected.x, ...boxes.flatMap(box => [box.left - mapBox.left - 1, box.right - mapBox.left + 1])];
  const ys = [1, mapBox.height - 1, projected.y, ...boxes.flatMap(box => [box.top - mapBox.top - 1, box.bottom - mapBox.top + 1])];
  let distance = Infinity;
  let offset: [number, number] = [0, 0];
  for (const x of xs) for (const y of ys) {
    if (x < 0 || x >= mapBox.width || y < 0 || y >= mapBox.height || covered(x, y)) continue;
    const dx = projected.x - x;
    const dy = projected.y - y;
    if (Math.hypot(dx, dy) < distance) { distance = Math.hypot(dx, dy); offset = [dx, dy]; }
  }
  if (distance < Infinity) map.panBy(offset, { duration: 0 });
}

/** On a phone, frame the country clear of what floats over the map. Larger screens keep the constructor's fit. */
function frameCountry(map: MapLibreMap, overlays: MapOverlays): void {
  // No municipality is selected here: the buttons that stay at the bottom never kept the country from growing.
  if (isPhone()) fitClearOfOverlays(map, LngLatBounds.convert(PHONE_BRAZIL_BOUNDS), { ...overlays, floor: [] }, PHONE_COUNTRY_MARGIN);
}

/** Restart deliberate exploration on either layout, independently of selection clearing. */
function resetCountry(map: MapLibreMap, overlays: MapOverlays): void {
  map.resize();
  if (isPhone()) frameCountry(map, overlays);
  else fitCountry(map);
}

function fitCountry(map: MapLibreMap): void {
  map.fitBounds(BRAZIL_BOUNDS, { padding: 16, duration: 0 });
  rememberCountry(map);
}

/**
 * On a narrow window the filters take more rows in some readings, and their height from the map: a country nobody moved
 * is fitted again, not cut.
 * A change of width is another matter, as when the panel of a selection opens beside the map and the zoom must stay.
 */
function keepCountryInHeight(map: MapLibreMap): void {
  const size = () => ({ width: map.getContainer().clientWidth, height: map.getContainer().clientHeight });
  let last = size();
  map.on('resize', () => {
    const before = last;
    last = size();
    const country = countryViews.get(map);
    if (isPhone() || !last.width || last.width !== before.width || last.height === before.height || !country) return;
    const { lng, lat } = map.getCenter();
    const still = Math.abs(lng - country.center.lng) < 1e-6 && Math.abs(lat - country.center.lat) < 1e-6 && Math.abs(map.getZoom() - country.zoom) < 1e-6;
    if (still) fitCountry(map);
  });
}

function municipalityBounds(map: MapLibreMap, code: string): LngLatBounds {
  const bounds = new LngLatBounds();
  for (const item of meshes.get(map)?.features ?? []) {
    if (String(item.properties?.CD_MUN) !== code) continue;
    const visit = (coordinates: unknown): void => {
      if (!Array.isArray(coordinates)) return;
      if (typeof coordinates[0] === 'number' && typeof coordinates[1] === 'number') {
        bounds.extend([coordinates[0], coordinates[1]]);
      } else coordinates.forEach(visit);
    };
    if ('coordinates' in item.geometry) visit(item.geometry.coordinates);
  }
  return bounds;
}

/** Where the selection was clicked, or the middle of a municipality selected elsewhere. */
function selectionPoint(map: MapLibreMap, code: string, bounds: LngLatBounds): LngLat {
  const clicked = selectionPoints.get(map);
  return clicked?.code === code ? clicked.point : bounds.getCenter();
}

const canvasSize = (map: MapLibreMap) => `${map.getContainer().clientWidth}x${map.getContainer().clientHeight}`;

/** Remember the view at the size of the canvas now. */
function settleView(map: MapLibreMap, memory: ViewMemory, code: string | undefined, overlays: MapOverlays, restart: boolean): void {
  const bounds = code ? municipalityBounds(map, code) : undefined;
  let covered = false;
  if (code && bounds && !bounds.isEmpty()) {
    const { projected, covered: isCovered } = overlaidPoint(map, selectionPoint(map, code, bounds), overlays);
    covered = isCovered(projected.x, projected.y);
  }
  memory.settle(code, canvasSize(map), { center: map.getCenter().toArray(), zoom: map.getZoom(), covered }, { restart });
}

/** Frame a municipality on arrival, with its destinations if the map shows them; canvas exploration only reveals the selected point if covered. */
function focusMunicipality(map: MapLibreMap, memory: ViewMemory, code: string, overlays: MapOverlays,
  { preserveCamera, revealOutside, flowExtent }: { preserveCamera: boolean; revealOutside: boolean; flowExtent: Point[] | undefined }): void {
  const bounds = municipalityBounds(map, code);
  map.resize();
  if (!bounds.isEmpty() && map.getContainer().clientWidth) {
    if (preserveCamera) {
      const view = revealOutside ? undefined : memory.at(code, canvasSize(map));
      const { lng, lat } = map.getCenter();
      if (view && (view.zoom !== map.getZoom() || view.center[0] !== lng || view.center[1] !== lat)) map.jumpTo({ center: view.center, zoom: view.zoom });
      if (!view?.covered) revealSelection(map, selectionPoint(map, code, bounds), overlays, revealOutside);
    } else if (flowExtent) fitClearOfOverlays(map, flowExtent.reduce((extent, point) => extent.extend(point), new LngLatBounds()), overlays, FLOW_MARGIN);
    else fitClearOfOverlays(map, bounds, overlays);
    settleView(map, memory, code, overlays, !preserveCamera);
  }
  highlightMunicipality(map, code);
}

/** Update the selected outline without moving a camera the user has already taken over. */
function highlightMunicipality(map: MapLibreMap, code: string | undefined): void {
  for (const layer of [SELECTED_CASING_LAYER, SELECTED_LAYER]) map.setFilter(layer, codeFilter(code ? [code] : []));
}

function clearMunicipality(map: MapLibreMap): void {
  for (const layer of [SELECTED_CASING_LAYER, SELECTED_LAYER]) map.setFilter(layer, codeFilter([]));
  map.resize();
}

/** The camera's view of a mounted map: overlays are measured and the clicked point remembered here; `flowExtent` as in `IndicatorPaint`. */
export function createCameraRenderer(map: MapLibreMap, overlays: MapOverlays, flowExtent: IndicatorPaint['flowExtent']): CameraRenderer {
  let selected: string | undefined;
  const memory = createViewMemory();
  // Only what the visitor does to the map carries an original event: drags, wheel, keys and the zoom buttons.
  map.on('moveend', event => {
    if ((event as { originalEvent?: Event }).originalEvent) settleView(map, memory, selected, overlays, true);
  });
  return {
    isVisible: () => map.getContainer().clientWidth > 0,
    frameCountry: () => frameCountry(map, overlays),
    resetCountry: () => {
      memory.forget();
      resetCountry(map, overlays);
    },
    focusMunicipality: (code, options) => {
      selected = code;
      focusMunicipality(map, memory, code, overlays, { ...options, flowExtent: flowExtent(code) });
    },
    showsDestinations: code => !!flowExtent(code),
    highlightMunicipality: code => {
      selected = code;
      highlightMunicipality(map, code);
    },
    clearMunicipality: () => {
      selected = undefined;
      clearMunicipality(map);
    },
  };
}

export function onMunicipalityClick(map: MapLibreMap, select: (code: string) => void): void {
  map.on('click', FILL_LAYER, event => {
    const code = event.features?.[0]?.id;
    if (code !== undefined) {
      selectionPoints.set(map, { code: String(code), point: event.lngLat });
      select(String(code));
    }
  });
}
