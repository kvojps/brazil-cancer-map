import { navigationUrl } from "../shared/navigation.ts";
import type { Address } from './address.ts';
import { municipalityPath } from "../profile/profile.ts";
import { DISPLACEMENT_QUESTION, figureText, mapQuestion, phraseText, present, readingIn, readingMode, referenceText, REGIONAL_MARK, showsBandC } from "./presentation.ts";
import { UFS } from "./displacement-filters.ts";
import { cnesPeriodText, presentDisplacement, type DisplacementDocuments, type NearestServicePresentation } from "./nearest-service.ts";
import { awayText, DISTANCE_LABELS, distanceSwatch, flowYears, type TreatmentFlow, type TreatmentFlowPresentation } from "./treatment-flow.ts";
import {
  CANCER_TYPES,
  INDICATORS,
  INSUFFICIENT_CSS,
  MODE_LABELS,
  noStatusNote,
  QUALITY_WARNING,
  immediateRegionName,
  qualityPeriodText,
  qualityText,
  ufQuality,
  formatPercent,
  measuredCasesText,
  trendPeriodText,
  valuePeriodText,
  type ClassMode,
  type IndicatorLayer,
  type MunicipalityIndicator,
  type MunicipalityListing,
} from "./indicator-layer.ts";

/** The class a row shows closed: which column holds the map's reading, its swatch and its band C mark. */
export function listReading(
  layer: Pick<IndicatorLayer, "indicator" | "has_status" | "period" | "reference">,
  entry: MunicipalityIndicator | undefined,
  mode: ClassMode,
): { column: ClassMode; swatch: string; bandC: boolean } {
  const reading = readingMode(layer.indicator, mode, layer);
  return {
    column: reading,
    swatch: present(layer.indicator, layer, entry, undefined, mode).readings[0]!.swatch ?? INSUFFICIENT_CSS,
    bandC: showsBandC(layer.indicator, entry, reading),
  };
}

/** The line kept in view above the rows: the period of the Tendência, or the Referência, and the period of the value. */
export function listLede(
  layer: Pick<IndicatorLayer, "indicator" | "has_status" | "period" | "reference">,
  mode: ClassMode,
): string {
  const valuePeriod = valuePeriodText(layer.period);
  const leads: Record<ClassMode, string | null> = {
    trend: layer.period.trend.length ? `Tendência de ${trendPeriodText(layer.period)}` : null,
    status: layer.reference && `Referência: ${referenceText(layer.indicator, layer.reference)}`,
  };
  const lead = leads[readingMode(layer.indicator, mode, layer)];
  return lead ? `${lead} · valor de ${valuePeriod}` : `Valor de ${valuePeriod}`;
}

/** What a closed row says of the Deslocamento: the typical distance, its band as the map paints it and whose data it is, in short. */
export function listDistance(shown: TreatmentFlowPresentation): { figure: string; band: string; swatch: string; mark: string | null } {
  const state = shown.band ?? "insufficient";
  const marks = [shown.substitution && CANCER_TYPES[shown.cancerType], shown.regional && REGIONAL_MARK].filter(Boolean);
  return { figure: shown.distanceLine?.figure ?? "—", band: DISTANCE_LABELS[state], swatch: distanceSwatch(state), mark: marks.join(" · ") || null };
}

/**
 * The quality of the records behind a typical distance, with the caveat of the band C, which the map does not hatch here.
 * The layer is of the chosen type: it says nothing of the records of "Todos os cânceres".
 */
export function recordQuality(shown: Pick<TreatmentFlowPresentation, "band" | "substitution">, layer: Pick<IndicatorLayer, "quality"> | undefined, code: string): string | null {
  const quality = shown.band && !shown.substitution && layer ? ufQuality(layer, code) : undefined;
  if (!quality?.band) return null;
  return `${qualityText(quality)}.${quality.band === "C" ? ` ${QUALITY_WARNING}` : ""}`;
}

/** What the quality of the records is and what the band C warns of; empty for the indicators without it. */
function qualityNote({ period }: IndicatorLayer): string {
  const years = qualityPeriodText(period);
  return years
    ? `A qualidade do registro é a faixa da UF, pela % de casos de ${years} sem informação de tratamento. Na faixa C: ${QUALITY_WARNING} `
    : "";
}

/** Where the rows that show "Todos os cânceres" for the chosen type have the caveat, which the layer does not bring. */
const SUBSTITUTED_QUALITY = "Onde “Todos os cânceres” aparece no lugar do tipo escolhido, esse aviso está na consulta do município.";

/** The line kept in view above the rows of the Deslocamento. */
export function displacementLede(flow: Pick<TreatmentFlow, "period">): string {
  return `Distância típica · casos de ${flowYears(flow)}`;
}

/** The columns in the order of the header; each kind of content shows its own. */
const CLASS_COLUMNS = ["name", "uf", "trend", "status", "origin", "value", "note", "phrase", "missing", "quality", "more"];
const TREATMENT_COLUMNS = new Set(["missing", "quality"]);
const DISPLACEMENT_COLUMNS = ["name", "uf", "origin", "distance-band", "value", "quality", "service", "volume", "destinations", "basis", "more"];

/** What the rows show: the classes of a layer, or the Deslocamento, whose nearest services may be missing,
 * with the UF of its filters and the municipalities that match them, all of them when undefined. There `layer` has only the
 * quality of the records, the ones of the 60 dias, and the rows do not wait for it. */
export type ListContent = { layer: IndicatorLayer; mode: ClassMode } | { displacement: DisplacementDocuments; layer: IndicatorLayer | undefined; uf: string; matches: Set<string> | undefined };

/** Where the visitor was reading in the List. The UF is the one of the readings with classes: the Deslocamento keeps its own in the address. */
export interface ListContext { uf: string; open: string[]; top: number }

export interface IndicatorTable {
  /** The UF chosen in the readings with classes. */
  readonly uf: string;
  /** Shows a content, or no results while it loads. */
  show(content: ListContent | undefined): void;
  restoreReading(context: ListContext | undefined): void;
}

/**
 * Set up the table that mirrors the map: one row per municipality, ordered by UF
 * and name (never by value: the map is not a ranking). A UF filter keeps the
 * 5,570 rows navigable by keyboard. Returns how to fill it with a layer, called
 * again whenever the map switches layers or readings, and how to restore a reading context.
 * In the Deslocamento the UF is one of the filters of the map: `chooseUf` is told of it.
 *
 * Below 640 px of its own width the table is laid out as rows that open. CSS then
 * drops the table semantics, so roles and column indexes are explicit: a closed
 * row exposes only some of its cells, and each still answers to its column.
 */
export function mountIndicatorTable(
  root: HTMLElement,
  listing: MunicipalityListing,
  address: Address<{ list: ListContext }>,
  chooseUf: (uf: string) => void,
): IndicatorTable {
  const body = root.querySelector("tbody")!;
  const filter = root.querySelector<HTMLSelectElement>("select")!;
  const count = root.querySelector<HTMLElement>(".table-count")!;
  const headers = [...root.querySelectorAll<HTMLElement>("thead th")];

  const collator = new Intl.Collator("pt-BR");
  const rows = [...listing.municipalities].sort(
    (a, b) => collator.compare(a.uf, b.uf) || collator.compare(a.name, b.name),
  );
  for (const uf of UFS) filter.add(new Option(uf, uf));

  // By code, so a row stays open when the filters rebuild the rows.
  const open = new Set<string>();
  let ownUf = '';
  const scroll = root.querySelector<HTMLElement>('.scroll')!;
  let lastTop = scroll.scrollTop;
  scroll.addEventListener('scroll', () => { if (!root.hidden) lastTop = scroll.scrollTop; }, { passive: true });
  let restoredTop: number | undefined;
  address.registerContext('list', () => ({ uf: ownUf, open: [...open], top: root.hidden ? lastTop : scroll.scrollTop }));
  body.addEventListener("click", (event) => {
    const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>("[data-row-toggle]") : null;
    if (!button) return;
    const row = button.closest("tr")!;
    const code = row.dataset.code!;
    const opening = !open.has(code);
    if (opening) open.add(code);
    else open.delete(code);
    row.toggleAttribute("data-open", opening);
    button.setAttribute("aria-expanded", String(opening));
  });

  const places = Object.fromEntries(listing.municipalities.map((m) => [m.code, m]));
  let current: ListContent | undefined;
  const render = () => {
    const content = current;
    // Hidden rows still make document-wide style and history updates expensive on phones.
    // Keep the filters and expanded-row state here, and rebuild the rows when the list is shown.
    if (root.hidden || !content) {
      if (body.firstChild) body.replaceChildren();
      return;
    }
    const labels = Object.fromEntries(headers.map((th) => [th.dataset.column!, th.textContent ?? ""]));
    const columnIndex = Object.fromEntries(headers.filter((th) => !th.hidden).map((th) => [th.dataset.column!, th.getAttribute("aria-colindex")!]));
    const listed = rows.filter('displacement' in content
      ? ({ code }) => !content.matches || content.matches.has(code)
      : ({ uf }) => !ownUf || uf === ownUf);
    body.replaceChildren(
      ...listed.map((m) => {
        const row = document.createElement("tr");
        row.setAttribute("role", "row");
        row.dataset.code = m.code;
        row.toggleAttribute("data-open", open.has(m.code));
        const addCell: AddCell = (column, ...content) => {
          const isName = column === "name";
          const cell = document.createElement(isName ? "th" : "td");
          cell.setAttribute("role", isName ? "rowheader" : "cell");
          cell.dataset.column = column;
          if (isName) cell.scope = "row";
          cell.append(...content);
          if (columnIndex[column]) {
            cell.setAttribute("aria-colindex", columnIndex[column]);
            row.append(cell);
          }
          return cell;
        };
        // Written out, not generated by CSS: the header row is out of sight in the narrow form.
        const labelled: Labelled = (column, ...content) => {
          const label = document.createElement("span");
          label.className = "cell-label";
          label.textContent = `${labels[column]}: `;
          return [label, ...content];
        };
        const link = document.createElement("a");
        link.href = navigationUrl(new URL(municipalityPath(m), location.href), new URL(location.href)).href;
        link.textContent = m.name;
        addCell("name", link);
        addCell("uf", ...labelled("uf", m.uf));
        const region = immediateRegionName(m, listing);
        if ("displacement" in content) {
          const { shown, nearest } = presentDisplacement(m.code, content.displacement, places, region);
          addDisplacementCells(shown, nearest, recordQuality(shown, content.layer, m.code), addCell, labelled);
        } else addClassCells(content.layer, content.mode, m.code, region, addCell, labelled);
        addCell("more", rowToggle(m.name, open.has(m.code)));
        return row;
      }),
    );
    count.textContent = `${listed.length.toLocaleString("pt-BR")} ${listed.length === 1 && 'displacement' in content ? 'município' : 'municípios'}`;
    if (restoredTop !== undefined) {
      scroll.scrollTop = restoredTop;
      restoredTop = undefined;
    }
  };
  // Back can change the filters, the open rows and the visualization at once: the rows are built a single time.
  let scheduled = false;
  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => { scheduled = false; render(); });
  };
  const ofDisplacement = () => !!current && 'displacement' in current;
  filter.addEventListener("change", () => {
    if (ofDisplacement()) return chooseUf(filter.value);
    ownUf = filter.value;
    render();
  });
  new MutationObserver(schedule).observe(root, { attributes: true, attributeFilter: ['hidden'] });

  const restoreReading = (context: ListContext | undefined) => {
    if (!context) return;
    ownUf = context.uf;
    if (!ofDisplacement()) filter.value = ownUf;
    open.clear();
    for (const code of context.open) open.add(code);
    lastTop = restoredTop = context.top;
    // The home map applied the map state and the visualization first.
    schedule();
  };
  const text = (selector: string, value: string) => { root.querySelector(selector)!.textContent = value; };
  const showColumns = (columns: readonly string[]) => {
    for (const header of headers) header.hidden = !columns.includes(header.dataset.column!);
    for (const [i, header] of headers.filter((th) => !th.hidden).entries()) header.setAttribute('aria-colindex', String(i + 1));
  };
  const show = (content: ListContent | undefined) => {
    current = content;
    root.querySelector<HTMLElement>('.scroll')!.hidden = !content;
    root.querySelector<HTMLElement>('.list-notes')!.hidden = !content;
    filter.disabled = !content;
    if (!content) {
      body.replaceChildren();
      count.textContent = 'Sem resultados carregados para a seleção atual.';
      return;
    }
    const ofDisplacement = 'displacement' in content;
    filter.value = 'displacement' in content ? content.uf : ownUf;
    root.toggleAttribute('data-shared-uf', ofDisplacement);
    // There the filters of the map announce the count.
    count.setAttribute('aria-live', ofDisplacement ? 'off' : 'polite');
    const question = root.querySelector<HTMLElement>('.list-question')!;
    question.textContent = 'displacement' in content ? DISPLACEMENT_QUESTION : mapQuestion(content.layer.indicator, content.mode);
    question.hidden = !question.textContent;
    const description = root.querySelector<HTMLElement>('.table-description')!;
    const flowDescription = root.querySelector<HTMLElement>('.flow-description')!;
    description.hidden = ofDisplacement;
    flowDescription.hidden = !ofDisplacement;
    root.querySelector('table')!.setAttribute('aria-describedby', (ofDisplacement ? flowDescription : description).id);
    text('caption', ofDisplacement ? 'Distância típica, faixa, serviço mais próximo e destinos por município' : 'Valores, classes e origem por município');
    if (ofDisplacement) showDisplacementTexts(content.displacement, content.layer);
    else showClassTexts(content.layer, content.mode);
    schedule();
  };
  const showDisplacementTexts = ({ chosen: flow, services }: DisplacementDocuments, layer: IndicatorLayer | undefined) => {
    // Without its document the services have no column: an empty one would read as no service.
    showColumns(DISPLACEMENT_COLUMNS.filter(column => column !== 'service' || services));
    text('.table-lede', displacementLede(flow));
    text('.value-heading', 'Distância típica');
    text('.flow-cancer-type', CANCER_TYPES[flow.cancer_type] ?? flow.cancer_type);
    text('.flow-years', flowYears(flow));
    text('.flow-quality-note', layer ? `${qualityNote(layer)}${flow.cancer_type === 'all' ? '' : SUBSTITUTED_QUALITY}` : '');
    root.querySelector<HTMLElement>('.flow-services')!.hidden = !services;
    if (services) text('.flow-services-period', cnesPeriodText(services.period));
  };
  const showClassTexts = (layer: IndicatorLayer, mode: ClassMode) => {
    root.querySelector('.table-lede')!.textContent = listLede(layer, mode);
    const trendPeriod = trendPeriodText(layer.period);
    root.querySelector('.trend-period')!.textContent = trendPeriod ? `Período da Tendência: ${trendPeriod}.` : '';
    root.querySelector('.reference-note')!.textContent = layer.has_status && layer.reference
      ? `Referência: ${referenceText(layer.indicator, layer.reference)} — ${layer.reference.label}. ` : '';
    root.querySelector('.table-mode')!.textContent = MODE_LABELS[mode];
    const indicatorTexts = INDICATORS[layer.indicator]!;
    root.querySelector('.indicator-name')!.textContent = indicatorTexts.name;
    showColumns(CLASS_COLUMNS.filter(column => indicatorTexts.hasTreatmentQuality || !TREATMENT_COLUMNS.has(column)));
    root.querySelector('.value-heading')!.textContent = indicatorTexts.valueLabel;
    root.querySelector('.treatment-note')!.textContent = indicatorTexts.hasTreatmentQuality ? 'A % sem informação de tratamento é sobre todos os casos diagnosticados no mesmo período.' : '';
    root.querySelector(".cancer-type")!.textContent = CANCER_TYPES[layer.cancer_type] ?? layer.cancer_type;
    root.querySelector(".value-period")!.textContent = valuePeriodText(layer.period);
    const measuredCases = measuredCasesText(layer.period);
    root.querySelector(".measured-cases")!.textContent = measuredCases ? ` (${measuredCases})` : "";
    root.querySelector(".quality-note")!.textContent = qualityNote(layer);
    root.querySelector(".status-note")!.textContent = `${noStatusNote(layer)} `;
  };
  return { get uf() { return ownUf; }, show, restoreReading };
}

/** Builds a cell with the index of its column; a column the content does not have gets none in the row. */
type AddCell = (column: string, ...content: (Node | string)[]) => HTMLElement;
/** The content after the name of its column, for the narrow form. */
type Labelled = (column: string, ...content: (Node | string)[]) => (Node | string)[];

function addClassCells(layer: IndicatorLayer, mode: ClassMode, code: string, region: string | undefined, addCell: AddCell, labelled: Labelled): void {
  const entry = layer.municipalities[code];
  const rowClass = listReading(layer, entry, mode);
  const shown = present(layer.indicator, layer, entry, region, mode);
  const classCell = (column: ClassMode) => {
    const label = readingIn(shown, column)?.label ?? "Não se aplica";
    const isReading = column === rowClass.column;
    addCell(column, ...(isReading ? classContent(rowClass, label) : labelled(column, label))).toggleAttribute("data-reading", isReading);
  };
  classCell("trend");
  classCell("status");
  const note = [entry?.status_note, entry?.adjustment_note].filter(Boolean).join(" ");
  addCell("origin", ...originContent(labelled("origin", [shown.adjustment, shown.origin].filter(Boolean).join(" ")), shown.regional ? REGIONAL_MARK : null));
  addCell("value", ...valueContent(entry ? figureText(layer.indicator, entry, layer.reference) : "—"));
  addCell("note", ...labelled("note", note || "—")).toggleAttribute("data-empty", !note);
  addCell("phrase", ...labelled("phrase", shown.phrase ? phraseText(shown.phrase) : "—")).toggleAttribute("data-empty", !shown.phrase);
  addCell("missing", ...labelled("missing", formatPercent(entry?.without_treatment_info ?? null)));
  addCell("quality", ...labelled("quality", qualityText(ufQuality(layer, code))));
}

function addDisplacementCells(shown: TreatmentFlowPresentation, nearest: NearestServicePresentation | null, quality: string | null, addCell: AddCell, labelled: Labelled): void {
  const closed = listDistance(shown);
  const empty = !shown.destinations.length;
  addCell("origin", ...originContent(labelled("origin", [shown.substitution, shown.origin, shown.distanceNote].filter(Boolean).join(" ")), closed.mark));
  addCell("distance-band", ...classContent({ swatch: closed.swatch, bandC: false }, closed.band)).toggleAttribute("data-reading", true);
  addCell("value", closed.figure).toggleAttribute("data-words", !/\d|—/.test(closed.figure));
  addCell("quality", ...labelled("quality", quality ?? "—")).toggleAttribute("data-empty", !quality);
  if (nearest) addCell("service", ...labelled("service", [nearest.sentence, nearest.radiotherapy, nearest.note].filter(Boolean).join(" ")));
  addCell("volume", ...labelled("volume", shown.volume ?? "—")).toggleAttribute("data-empty", !shown.volume);
  addCell("destinations", ...labelled("destinations", empty ? "—" : destinationList(shown.destinations))).toggleAttribute("data-empty", empty);
  addCell("basis", ...labelled("basis", empty ? "—" : shown.basis)).toggleAttribute("data-empty", empty);
}

function destinationList(destinations: TreatmentFlowPresentation["destinations"]): HTMLUListElement {
  const list = document.createElement("ul");
  list.append(...destinations.map(({ name, distance, percent }) => {
    const item = document.createElement("li");
    const share = document.createElement("strong");
    share.textContent = percent;
    item.append(`${name}${awayText({ distance })}: `, share);
    return item;
  }));
  return list;
}

/** The class of the map's reading: the swatch of the map, the text and the band C mark. */
function classContent(reading: Pick<ReturnType<typeof listReading>, "swatch" | "bandC">, text: string): (Node | string)[] {
  const swatch = document.createElement("span");
  swatch.className = "row-swatch";
  swatch.setAttribute("aria-hidden", "true");
  swatch.style.background = reading.swatch;
  if (!reading.bandC) return [swatch, text];
  const mark = document.createElement("span");
  mark.className = "row-mark";
  mark.textContent = "Faixa C";
  return [swatch, text, " ", mark];
}

/** The origin of the data. A closed narrow row has room only for a mark, and only when the data is not simply its own. */
function originContent(full: (Node | string)[], short: string | null): (Node | string)[] {
  const text = document.createElement("span");
  text.className = "origin-full";
  text.append(...full);
  if (!short) return [text];
  const mark = document.createElement("span");
  mark.className = "origin-mark";
  mark.textContent = short;
  return [mark, text];
}

/** The number apart from its unit, as in "78,32 por 100 mil": on a narrow row the unit goes under it, leaving room for the name. */
function valueContent(value: string): (Node | string)[] {
  const space = value.indexOf(" por ");
  if (space < 0) return [value];
  const unit = document.createElement("span");
  unit.className = "value-unit";
  unit.textContent = value.slice(space);
  return [value.slice(0, space), unit];
}

function rowToggle(name: string, expanded: boolean): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.rowToggle = "";
  button.setAttribute("aria-expanded", String(expanded));
  button.setAttribute("aria-label", `Mais dados de ${name}`);
  const chevron = document.createElement("span");
  chevron.setAttribute("aria-hidden", "true");
  chevron.textContent = "⌄";
  button.append(chevron);
  return button;
}
