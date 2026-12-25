// PROTOTYPE, throwaway. Question: which six-step palette reads best on the real map, in both
// themes, with regional data drawn as one territory? Variants via ?variant=, not production code.
// Round 2: A, B and C were rejected (neighbouring colors too close, "% da Referência" hard to read).
// D, E and F use fewer classes, clearly different hues and plain sentences. A-C stay reachable by URL.
import { merge, mesh } from "topojson-client";
import type { ExpressionSpecification, GeoJSONSource } from "maplibre-gl";
import { mountIndicatorPaint, mountMunicipalityMap, SOURCE_ID } from "../map/municipality-map";
import pooled from "./within60-3y.json";

interface Variant { name: string; /** 25% and 50% of the value itself, not of the Referência (HPV: goal 90). */ ownScale?: boolean; cuts: number[]; labels: string[]; light: string[]; dark: string[] }
/** Upper class is always "reached"; its label depends on the indicator. Cuts are shares of the Referência. */
const SIX = { cuts: [.2, .4, .6, .8, 1], labels: ["Menos de 20% da Referência", "20% a 40%", "40% a 60%", "60% a 80%", "80% a 100% (perto)"] };
const FOUR_LIGHT = ["#f7de72", "#e09bb5", "#1f6fb5", "#2a0d4f"], FOUR_DARK = ["#ecd660", "#e09bb5", "#3f86d6", "#e6d6ff"];
const VARIANTS: Record<string, Variant> = {
  D: { name: "25%, 50% e a meta", cuts: [.25, .5, 1], ownScale: true, labels: ["Menos de 25%", "25% a 50%", "50% até a meta"], light: FOUR_LIGHT, dark: FOUR_DARK },
  E: { name: "Passou da metade?", cuts: [.5, 1], labels: ["Menos da metade", "Mais da metade"], light: ["#f7de72", "#3a8cc9", "#3b1466"], dark: ["#e8cf5a", "#3f86d6", "#e0ccff"] },
  F: { name: "Terços", cuts: [1 / 3, 2 / 3, 1], labels: ["Menos de um terço", "De um a dois terços", "Mais de dois terços"], light: FOUR_LIGHT, dark: FOUR_DARK },
  A: { name: "Violeta contínuo", ...SIX, light: ["#d8d2f6", "#b3a5eb", "#907ad9", "#704cc5", "#511fa2", "#2e0066"], dark: ["#3f355e", "#5f4b97", "#7f65ca", "#a28ced", "#c3b5fc", "#e8e4ff"] },
  B: { name: "Do azul ao violeta", ...SIX, light: ["#b5dff1", "#6dbbe8", "#4790d8", "#4260c4", "#492c9b", "#390454"], dark: ["#4a305c", "#61489b", "#626fd2", "#6a9fee", "#83cafb", "#c0f2ff"] },
  C: { name: "Azul, com “alcançou” em outro tom", ...SIX, light: ["#c4daf5", "#8fb4e4", "#578ed4", "#2769b7", "#00468c", "#46003d"], dark: ["#273e5c", "#315c92", "#407bc5", "#69a1e8", "#9ac4fb", "#ffdbf6"] },
  Hoje: { name: "Três classes, como é hoje", ...SIX, light: ["#dadaeb", "#dadaeb", "#dadaeb", "#dadaeb", "#9e9ac8", "#54278f"], dark: ["#3d3760", "#3d3760", "#3d3760", "#3d3760", "#7a68b4", "#b9a3f2"] },
};
const CYCLE = ["D", "E", "F", "Hoje"];
const number = (value: number) => Math.round(value).toLocaleString("pt-BR");
/** The question the map answers, the top class and one municipality's value, in plain words. */
const TEXT: Record<string, { question: string; reached: string; say: (value: number) => string }> = {
  within_60_days: { question: "Dos casos tratados, quantos começaram em até 60 dias?", reached: "100% no prazo",
    say: value => `${number(value)}% dos casos começaram o tratamento em até 60 dias. A lei garante esse prazo a todos.` },
  mammography: { question: "Das mamografias esperadas, quantas foram feitas?", reached: "100% ou mais",
    say: value => `Foram feitas ${number(100 * value)}% das mamografias esperadas.` },
  cytopathology: { question: "Dos exames de colo do útero esperados, quantos foram feitos?", reached: "100% ou mais",
    say: value => `Foram feitos ${number(100 * value)}% dos exames esperados.` },
  hpv: { question: "Quantas crianças e adolescentes tomaram a vacina contra o HPV?", reached: "Atingiu a meta (90%)",
    say: value => value > 100 ? "Cobertura acima de 100%: provável erro no registro ou na estimativa de população."
      : `${number(value)}% das crianças e adolescentes de 9 a 14 anos receberam a vacina. A meta é 90%.` },
};
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const params = new URLSearchParams(location.search);
const keys = Object.keys(VARIANTS);
let variant = keys.includes(params.get("variant") ?? "") ? params.get("variant")! : "D";
const scene = $<HTMLSelectElement>("scene");
if (params.get("scene")) scene.value = params.get("scene")!;
if (!scene.value) scene.selectedIndex = 0;
const united = $<HTMLInputElement>("united");
united.checked = params.get("united") !== "0";

const theme = () => document.documentElement.dataset.theme
  ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const getJson = async (url: string) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(url);
  return response.json();
};

const [map, listing, topology] = await Promise.all([
  mountMunicipalityMap($("map"), "/dados/municipalities.topojson"),
  getJson("/dados/municipalities.json"),
  getJson("/dados/municipalities.topojson"),
]);
const showLayer = mountIndicatorPaint(map, listing);
const places = new Map<string, any>(listing.municipalities.map((m: any) => [m.code, m]));
const shapes = topology.objects.municipalities;
const empty = { type: "FeatureCollection", features: [] } as any;
map.setLayoutProperty("municipality-border", "visibility", "none");
map.setPaintProperty("municipality-fill", "fill-antialias", false);
for (const [id, color, width] of [["borders", "--mesh-border", ["interpolate", ["linear"], ["zoom"], 3, 0.3, 8, 1.2]], ["territory", "--selection", 2.5]] as const) {
  map.addSource(id, { type: "geojson", data: empty });
  map.addLayer({ id, type: "line", source: id, paint: { "line-color": token(color), "line-width": width as any } });
}
let layer: any;
let counts: number[] = [];
let insufficient = 0;

const band = (value: number | null) =>
  value == null ? -1 : VARIANTS[variant]!.cuts.filter(cut => {
    const scale = VARIANTS[variant]!.ownScale && cut < 1 && layer.indicator === "hpv" ? 100 : layer.reference.value;
    return value >= cut * scale - 1e-9;
  }).length;
const regional = (code: string) => layer.municipalities[code]?.origin === "immediate_region";
const sameTerritory = (a: any, b: any) => a.properties.CD_RGI === b.properties.CD_RGI
  && regional(a.properties.CD_MUN) && regional(b.properties.CD_MUN);

function paint() {
  if (!layer) return;
  const text = TEXT[layer.indicator]!;
  const labels = [...VARIANTS[variant]!.labels, text.reached];
  counts = labels.map(() => 0); insufficient = 0;
  for (const [code, entry] of Object.entries<any>(layer.municipalities)) {
    const step = band(entry.value);
    if (step < 0) insufficient++; else counts[step]!++;
    map.setFeatureState({ source: SOURCE_ID, id: code }, { band: step });
  }
  $("question").textContent = text.question;
  const colors = VARIANTS[variant]![theme() as "light" | "dark"];
  map.setPaintProperty("municipality-fill", "fill-color", ["match", ["coalesce", ["feature-state", "band"], -1],
    ...colors.flatMap((color, index) => [index, color]), token("--insufficient")] as unknown as ExpressionSpecification);
  map.setPaintProperty("borders", "line-color", token("--mesh-border"));
  map.setPaintProperty("territory", "line-color", token("--selection"));
  const total = counts.reduce((sum, count) => sum + count, insufficient);
  const share = (count: number) => (100 * count / total).toLocaleString("pt-BR", { maximumFractionDigits: 1 });
  $("legend").innerHTML = labels.map((label, index) =>
    `<li><i style="background:${colors[index]}"></i><span>${label}</span><b>${counts[index]} (${share(counts[index]!)}%)</b></li>`).reverse().join("")
    + `<li><i class="dots"></i><span>Dado insuficiente</span><b>${insufficient} (${share(insufficient)}%)</b></li>`;
  $("variant-name").textContent = `${variant} · ${VARIANTS[variant]!.name}`;
  params.set("variant", variant); params.set("scene", scene.value); params.set("united", united.checked ? "1" : "0");
  history.replaceState(null, "", `?${params}`);
}
function drawBorders() {
  (map.getSource("borders") as GeoJSONSource).setData({ type: "Feature", properties: {},
    geometry: mesh(topology, shapes, (a: any, b: any) => a === b || !united.checked || !sameTerritory(a, b)) });
}
async function load() {
  const [indicator, type] = scene.value.split("/") as [string, string];
  const next = await getJson(`/dados/map/${indicator}/${type}.json`);
  if (scene.value !== `${indicator}/${type}`) return;
  layer = next;
  if (indicator === "within_60_days") {
    layer.period.latest = "2022–2024";
    for (const [code, entry] of Object.entries<any>(layer.municipalities)) entry.value = (pooled as any)[type][code];
  }
  // Only the dots and the hatching come from the real painter; it needs a status to know who has data.
  for (const entry of Object.values<any>(layer.municipalities)) entry.status = entry.value == null ? null : "far";
  showLayer(layer, "status");
  (map.getSource("territory") as GeoJSONSource).setData(empty);
  hovered = "";
  drawBorders(); paint();
}
let hovered = "";
map.on("mousemove", "municipality-fill", event => {
  const code = String(event.features?.[0]?.id ?? "");
  if (!code || code === hovered || !layer) return;
  hovered = code;
  const place = places.get(code), entry = layer.municipalities[code];
  const isRegional = regional(code);
  const members = shapes.geometries.filter((g: any) => isRegional
    ? g.properties.CD_RGI === place.immediate_region && regional(g.properties.CD_MUN) : g.properties.CD_MUN === code);
  (map.getSource("territory") as GeoJSONSource).setData({ type: "Feature", properties: {}, geometry: merge(topology, members) });
  const say = entry.value == null ? "Poucos casos aqui e na região para calcular." : TEXT[layer.indicator]!.say(entry.value);
  const source = isRegional ? `Poucos casos no seu município. Este dado é de toda a região de ${listing.immediate_regions[place.immediate_region]}.` : "";
  $("reading").innerHTML = "<strong></strong><span></span><em></em>";
  [`${place.name} (${place.uf})`, say, source].forEach((line, index) => { $("reading").children[index]!.textContent = line; });
});

const cycle = (step: number) => { variant = CYCLE[(Math.max(0, CYCLE.indexOf(variant)) + step + CYCLE.length) % CYCLE.length]!; paint(); };
$("previous").onclick = () => cycle(-1);
$("next").onclick = () => cycle(1);
addEventListener("keydown", event => {
  if ((event.target as HTMLElement).closest("input, select, textarea, .maplibregl-map")) return;
  if (event.key === "ArrowLeft") cycle(-1);
  if (event.key === "ArrowRight") cycle(1);
});
scene.onchange = () => void load();
united.onchange = () => { drawBorders(); paint(); };
$("theme").onclick = () => {
  const next = theme() === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next; params.set("theme", next);
};
// Registered after the real map's own observers, so this repaint wins.
new MutationObserver(paint).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", paint);
await load();
(window as any).prototypeMap = map;
document.body.dataset.ready = "true";
