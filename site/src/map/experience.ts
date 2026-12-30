import { createHomeAddress, homeMapContainer, type Navigation } from './address';
import { mountSeriesCharts } from '../profile/series-chart';
import { mountMobileLayout } from '../shared/mobile-layout';
import { mountVisualization, type ViewContext } from './view';
import { mountMunicipalityNavigation } from './navigation-view';
import type { MunicipalityReading } from '../profile/panel-reading';
import { mountIndicatorTable, type ListContext } from "../map/indicator-table";
import { showDisplacementLegend, updateFilterLegend, updateFlowLegend, updateLegend, updateServiceLegend, type LegendParts } from '../map/legend';
import { createMapCamera } from './camera';
import { mapQuestion } from './presentation';
import { coverageNotice, publishedFlow, type FlowDocuments, type TreatmentFlow } from './treatment-flow';
import type { DisplacementDocuments, NearestServices } from './nearest-service';
import { createFlowDocuments, rememberDocument } from './treatment-flow-documents';
import { municipalityFromUrl } from './navigation';
import { SHORT_SERIES } from '../content/indicator-notes';
import {
  CANCER_TYPES,
  INDICATORS,
  mapOption,
  readingOptionLabel,
  cancerTypeNotes,
  noStatusNote,
  type IndicatorLayer,
  type MunicipalityListing,
} from "../map/indicator-layer";

import { matchingMunicipalities, regionalMatches, type MapFilters, type ReadingContent } from './filters';
import { mountFilterControls } from './filter-controls';
import { filterSummary, normalizeMapState, sameMapState, type MapState } from "../map/map-state";
import type { IndicatorPaint } from './municipality-map';

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} request failed (${response.status})`);
  return response.json() as Promise<T>;
}

const container = homeMapContainer();
const status = document.querySelector<HTMLElement>(".map-status");
const table = document.querySelector<HTMLElement>(".indicator-table");
const selector = document.querySelector<HTMLSelectElement>("#cancer-type");
const indicatorSelector = document.querySelector<HTMLSelectElement>('#map-indicator');
const readingSelector = document.querySelector<HTMLSelectElement>('#map-reading');
const notes = document.querySelector<HTMLElement>("#cancer-type-note");
const legendCorner = document.querySelector<HTMLElement>('.legend-corner');
const mapNotes = document.querySelector<HTMLElement>('.map-notes');
const filtersToggle = document.querySelector<HTMLElement>('.filters-toggle');
const filterSummaryText = document.querySelector<HTMLElement>('[data-filter-summary]');

/** One request per cancer type: switching back reuses the layer already loaded. */
const layers = new Map<string, Promise<IndicatorLayer | undefined>>();
function layerOf(state: MapState): Promise<IndicatorLayer | undefined> {
  const key = `${state.indicator}/${state.cancerType}`;
  let layer = layers.get(key);
  if (!layer) {
    layer = fetch(`${container!.dataset.layersUrl}${key}.json`).then(response => {
      if (response.status === 404) { layers.delete(key); return undefined; }
      if (!response.ok) throw new Error(`Layer request failed (${response.status})`);
      return response.json() as Promise<IndicatorLayer>;
    });
    layer.catch(() => layers.delete(key));
    layers.set(key, layer);
  }
  return layer;
}

/** `flowNotice` is what the Fluxo de tratamento has to say of its cancer type, in place of the notes on the classes; it needs no layer. */
function showNotes(layer: IndicatorLayer | undefined, mode: MapState['mode'], flowNotice: string | null): void {
  const caveat = document.querySelector<HTMLElement>('#indicator-caveat');
  if (caveat) {
    caveat.textContent = mode === 'treatment_flow' ? flowNotice : !layer ? '' : !layer.has_status ? noStatusNote(layer) : layer.indicator === 'hpv' ? `${SHORT_SERIES}: o HPV tem apenas Situação.` : '';
    caveat.hidden = !caveat.textContent;
    // The notice of the flow is about the colors: in the List, each row says whose data it shows.
    caveat.toggleAttribute('data-map-only', mode === 'treatment_flow');
    // With a municipality selected, the panel carries this caveat in full.
    caveat.toggleAttribute('data-in-panel', mode !== 'treatment_flow' && layer?.indicator === 'within_60_days' && !layer.has_status);
  }
  if (!notes) return;
  notes.replaceChildren(
    ...(layer ? cancerTypeNotes(layer, mode) : []).map((text) => {
      const note = document.createElement("p");
      note.textContent = text;
      return note;
    }),
  );
}

/** The reading context each part of the home map leaves on a history entry. */
interface ReadingContexts extends MunicipalityReading { view: ViewContext; list: ListContext }

if (container && status) {
  const address = createHomeAddress<ReadingContexts>();
  mountSeriesCharts();
  mountMobileLayout();
  const visualization = mountVisualization(address);
  // The address to apply once the listing has loaded.
  let requested: Navigation<ReadingContexts>;
  let applyMapState = (_navigation: Navigation<ReadingContexts>) => {};
  let restoreList = (_context: ListContext | undefined) => {};
  let restoreMunicipality = (_navigation: Navigation<ReadingContexts>) => {};
  address.listen(navigation => {
    const { cause, view, context } = navigation;
    requested = navigation;
    applyMapState(navigation);
    if (cause === 'back') visualization.restore(context.view);
    visualization.show(view);
    if (cause === 'initial') return;
    restoreList(context.list);
    restoreMunicipality(navigation);
  });
  const { meshUrl, listingUrl } = container.dataset;
  const dataStatus = document.querySelector<HTMLElement>('#data-status')!;
  const retry = document.querySelector<HTMLButtonElement>('#retry-data')!;
  let started = false;
  const start = async () => {
    retry.hidden = true;
    dataStatus.textContent = 'Carregando a lista de municípios…';
    await getJson<MunicipalityListing>(listingUrl!)
    .then((listing) => {
      started = true;
      let paint: IndicatorPaint | undefined;
      const initial = requested.mapState;
      let mapLayer: IndicatorLayer | undefined;
      let mapState = initial;
      // The camera keeps the intentions until a map is attached to it.
      const camera = createMapCamera();
      const indicatorTable = table ? mountIndicatorTable(table, listing, address, uf => chooseFilters({ ...address.filters, uf })) : undefined;
      if (indicatorTable) restoreList = indicatorTable.restoreReading;
      const notice = document.querySelector<HTMLElement>("#map-selection-notice");
      let current = initial;
      let request = 0;
      const syncControls = (state: MapState) => {
        if (selector) selector.value = state.cancerType;
        if (filterSummaryText) filterSummaryText.textContent = filterSummary(state);
        if (indicatorSelector && readingSelector) {
          indicatorSelector.value = state.indicator;
          readingSelector.value = state.mode;
          for (const option of indicatorSelector.options) {
            const modes = [...new Set(Object.values(INDICATORS[option.value]!.modes).flat())];
            const choices = modes.map(mode => mapOption(option.value, state.cancerType, mode, option.dataset.pending === 'true'));
            option.disabled = choices.every(choice => choice.disabled);
            option.textContent = INDICATORS[option.value]!.name + (option.disabled ? ' — indisponível para esta seleção' : '');
          }
          for (const option of readingSelector.options) {
            const presentation = mapOption(state.indicator, state.cancerType, option.value as MapState['mode']);
            option.disabled = presentation.disabled;
            option.textContent = readingOptionLabel(state.indicator, option.value as MapState['mode']);
          }
        }
      };
      // The Fluxo de tratamento has its own documents, message and retry: without them the rest of the page goes on.
      const flowDocuments = createFlowDocuments(type => getJson<TreatmentFlow>(`${container.dataset.flowUrl}${type}.json`));
      const flowStatus = document.querySelector<HTMLElement>('#flow-status')!;
      const retryFlow = document.querySelector<HTMLButtonElement>('#retry-flow')!;
      let flow: FlowDocuments | undefined;
      let flowPending = false;
      let layerPending = false;
      // So have the services, the same for every cancer type: without them the bands go on, with no points.
      const servicesDocument = rememberDocument(() => getJson<NearestServices>(container.dataset.servicesUrl!));
      const servicesStatus = document.querySelector<HTMLElement>('#services-status')!;
      const retryServices = document.querySelector<HTMLButtonElement>('#retry-services')!;
      let services: NearestServices | undefined;
      const loadServices = async () => {
        try {
          services = await servicesDocument();
        } catch (error) {
          console.error(error);
          services = undefined;
        }
      };
      const displacement = (): DisplacementDocuments | undefined => flow && { ...flow, services };
      const flowNotice = () => flow ? coverageNotice(flow.chosen, Object.keys(listing.immediate_regions).length) : null;
      const selection = () => municipalityFromUrl(listing.municipalities, new URL(location.href))?.code;
      const legend: LegendParts = { corner: legendCorner!, full: document.querySelector<HTMLElement>('.legend')! };
      let drawnSelection: string | undefined;
      // The filters live in the address alone: changing them paints and lists again what is already loaded.
      let matches: Set<string> | undefined;
      let regional = 0;
      const showFilterControls = mountFilterControls(filters => chooseFilters(filters));
      /** What the reading has to filter, once it is there. */
      const readingContent = (): ReadingContent | undefined => {
        if (current.mode === 'treatment_flow') return flow && { displacement: displacement()! };
        return mapLayer && { layer: mapLayer, mode: current.mode };
      };
      const applyFilters = () => {
        const { filters } = address;
        const { mode } = current;
        const content = readingContent();
        // Until the services come or fail, their filter would show a map that is not the asked one.
        const waiting = filters.noServiceNearby && flowPending && !services;
        matches = content && !waiting ? matchingMunicipalities(filters, content, listing.municipalities) : undefined;
        regional = matches && content ? regionalMatches(matches, content) : 0;
        showFilterControls({ mode, indicator: current.indicator, filters, count: matches?.size, regional, loading: mode === 'treatment_flow' ? flowPending : layerPending, servicesMissing: mode === 'treatment_flow' && !!flow && !flowPending && !services });
        paint?.showMatches(matches);
        updateFilterLegend(legend, !!matches);
      };
      /** The filters now in the address, without loading anything again. */
      const filtersChanged = () => {
        applyFilters();
        // The rows of the Deslocamento wait for the services, and their arrival lists them.
        if (!flowPending) showList();
      };
      const chooseFilters = (filters: MapFilters) => {
        address.setFilters(filters);
        filtersChanged();
      };
      const drawFlow = () => {
        drawnSelection = selection();
        paint?.showFlow(flow, drawnSelection);
        const drawn = flow && drawnSelection ? publishedFlow(drawnSelection, flow) : undefined;
        updateFlowLegend(legend, drawn?.shares && drawn.entry.origin);
      };
      const drawServices = () => {
        // A neutral map has no points either.
        paint?.showServices(flow && services);
        updateServiceLegend(legend, !!(flow && services));
      };
      const showList = () => {
        const content = readingContent();
        indicatorTable?.show(content && 'displacement' in content ? { ...content, layer: mapLayer } : content, { uf: address.filters.uf, matches, regional });
      };
      // The legend and the notice of the flow reserve their area only once they are filled.
      const layerSettled = () => camera.layerShown(!flowPending && (!!mapLayer || !!flow && !layerPending));
      const showLegend = () => {
        legend.full.hidden = !mapLayer && !flow;
        // A neutral map has no colors to explain.
        legend.corner.hidden = current.mode === 'treatment_flow' ? !flow : !mapLayer;
        if (mapLayer) updateLegend(legend, mapLayer, current.mode);
        else if (flow) showDisplacementLegend(legend, current.indicator, flow.chosen);
      };
      // The selection is framed with its destinations once everything over the map has its size.
      const flowSettled = () => { if (flow && !flowPending && !layerPending) camera.flowChanged('ready'); };
      const showServices = () => {
        drawServices();
        // Without the flow there is nothing to add the services to: its message and its retry answer for both.
        const failed = !!flow && !services;
        servicesStatus.textContent = failed ? 'Não foi possível carregar os serviços habilitados. As distâncias e os destinos continuam disponíveis.' : '';
        retryServices.hidden = !failed;
      };
      const loadFlow = async () => {
        const pending = request;
        const { mode, cancerType } = current;
        retryFlow.hidden = true;
        flowStatus.textContent = '';
        retryServices.hidden = true;
        servicesStatus.textContent = '';
        drawFlow();
        drawServices();
        municipality.showFlow('loading');
        camera.flowChanged(mode === 'treatment_flow' ? 'loading' : 'none');
        if (mode !== 'treatment_flow') return;
        flowStatus.textContent = 'Carregando as distâncias e os destinos do tratamento…';
        flowPending = true;
        const servicesSettled = loadServices();
        let message = '';
        try {
          const loaded = await flowDocuments.load(cancerType);
          if (pending !== request) return;
          flow = loaded;
          drawFlow();
          applyFilters();
          showLegend();
          // The bands are up. The texts name the service too, and are written once, when it has loaded or failed.
          await servicesSettled;
          if (pending !== request) return;
        } catch (error) {
          if (pending !== request) return;
          console.error(error);
          message = 'Não foi possível carregar as distâncias e os destinos do tratamento. O mapa, a busca e a consulta continuam funcionando.';
        }
        flowPending = false;
        flowStatus.textContent = message;
        retryFlow.hidden = !message;
        showServices();
        applyFilters();
        municipality.showFlow(displacement() ?? 'failed');
        showList();
        showLegend();
        showNotes(mapLayer, mode, flowNotice());
        layerSettled();
        if (flow) flowSettled();
        else camera.flowChanged('none');
      };
      retryFlow.onclick = () => { void loadFlow(); };
      retryServices.onclick = async () => {
        const pending = request;
        retryServices.hidden = true;
        servicesStatus.textContent = 'Carregando os serviços habilitados…';
        await loadServices();
        if (pending !== request) return;
        showServices();
        applyFilters();
        if (!services) return;
        municipality.showFlow(displacement()!);
        showList();
      };
      address.onChange(() => { if (flow && selection() !== drawnSelection) drawFlow(); });
      const show = (shown: IndicatorLayer | undefined, state: MapState) => {
        current = state;
        mapLayer = shown;
        mapState = state;
        syncControls(state);
        applyFilters();
        document.querySelector('#map-indicator-heading')!.textContent = mapQuestion(state.indicator, state.mode) ?? INDICATORS[state.indicator]!.name;
        paint?.show(shown, state.mode);
        showLegend();
        showNotes(shown, state.mode, flowNotice());
        layerSettled();
        // A loaded flow is already in the List, which only takes the quality of the records from the layer.
        if (!flow || shown) showList();
      };
      const showAvailability = (available: boolean) => {
        dataStatus.textContent = available ? '' : 'Os dados desta seleção não estão disponíveis. Busque um município ou use o índice por UF para acessar sua ficha.';
        retry.hidden = available;
      };
      const selectState = async (next: MapState, message = "") => {
        const pending = ++request;
        flow = undefined;
        flowPending = next.mode === 'treatment_flow';
        layerPending = true;
        show(undefined, next);
        void loadFlow();
        dataStatus.textContent = 'Carregando os dados desta seleção…';
        retry.hidden = true;
        if (notice) notice.hidden = true;
        try {
          const nextLayer = await layerOf(next);
          if (pending !== request) return;
          layerPending = false;
          show(nextLayer, next);
          showAvailability(!!nextLayer);
          if (notice) {
            notice.textContent = message;
            notice.hidden = !message;
          }
          flowSettled();
        } catch (error) {
          if (pending !== request) return;
          console.error(error);
          layerPending = false;
          show(undefined, next);
          dataStatus.textContent = 'Não foi possível carregar os dados desta seleção. Tente novamente ou acesse uma ficha pela busca ou pelo índice por UF.';
          retry.hidden = false;
          flowSettled();
        }
      };
      const municipality = mountMunicipalityNavigation(camera, listing, listingUrl!.replace(/\/municipalities.json$/, ""), address, initial);
      restoreMunicipality = navigation => {
        municipality.restore(navigation);
        if (navigation.cause === 'reset') camera.resetCountry();
      };
      /** The notice when the cancer type chosen leaves the indicator shown without data. */
      const incompatibility = (previous: MapState, next: MapState) => next.indicator !== previous.indicator
        ? `${INDICATORS[previous.indicator]?.name} não se aplica a ${CANCER_TYPES[next.cancerType]}; mostrando até 60 dias.` : '';
      applyMapState = ({ cause, mapState: next }) => {
        if (cause === 'reset' || !sameMapState(next, current)) {
          void selectState(next, cause === 'hash' ? incompatibility(current, next) : '');
        } else filtersChanged();
      };
      const choose = (next: MapState, message = '') => {
        address.setMapState(next);
        municipality.update(next);
        void selectState(next, message);
      };
      restoreMunicipality(requested);
      void selectState(initial);
      retry.onclick = () => { void selectState(current); };
      document.querySelector<HTMLAnchorElement>('.identity')!.addEventListener('click', event => {
        if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        const link = event.currentTarget as HTMLAnchorElement;
        // The brand has a native destination too; only a ready dashboard handles it in place.
        address.reset(link.href);
        link.focus({ preventScroll: true });
      });
      let resizing = false;
      window.addEventListener('resize', () => {
        if (resizing) return;
        resizing = true;
        requestAnimationFrame(() => {
          resizing = false;
          camera.layoutChanged();
        });
      });
      // Loading the optional renderer never gates the text alternatives.
      const loadMap = () => {
        status.hidden = false;
        status.textContent = 'Carregando o mapa…';
        void import('../map/municipality-map').then(async renderer => {
          const map = await renderer.mountMunicipalityMap(container, meshUrl!);
          const overlays = { legend: legendCorner, note: mapNotes, controls: filtersToggle, floor: [document.querySelector<HTMLElement>('#municipality-preview'), document.querySelector<HTMLElement>('.view-controls')] };
          paint = renderer.mountIndicatorPaint(map, listing, overlays);
          paint.show(mapLayer, mapState.mode);
          drawFlow();
          drawServices();
          paint.showMatches(matches);
          map.on('resize', () => camera.mapResized());
          camera.attach(renderer.createCameraRenderer(map, overlays, paint.flowExtent));
          renderer.onMunicipalityClick(map, code => {
            window.dispatchEvent(new CustomEvent('municipality-map-select', { detail: code }));
          });
          status.hidden = true;
        }).catch(error => {
          console.error(error);
          status.hidden = false;
          status.textContent = 'Não foi possível carregar o mapa. A busca, a lista e o índice por UF continuam disponíveis.';
          const retryMap = document.createElement('button');
          retryMap.type = 'button';
          retryMap.textContent = 'Tentar mapa novamente';
          retryMap.onclick = loadMap;
          status.append(' ', retryMap);
        });
      };
      loadMap();
      for (const control of [indicatorSelector, readingSelector]) {
        if (!control) continue;
        control.disabled = false;
        control.addEventListener('change', () => {
          choose(normalizeMapState({ indicator: indicatorSelector!.value, mode: readingSelector!.value, cancerType: current.cancerType }));
        });
      }
      if (selector) {
        selector.disabled = false;
        selector.addEventListener("change", () => {
          const next = normalizeMapState({ indicator: current.indicator, mode: current.mode, cancerType: selector.value });
          choose(next, incompatibility(current, next));
        });
      }
    })
    .catch((error: unknown) => {
      console.error(error);
      dataStatus.textContent = 'Não foi possível carregar a lista de municípios. Tente novamente ou use o índice por UF abaixo.';
      retry.hidden = false;
    });
  };
  retry.onclick = () => { if (!started) void start(); };
  void start();
}
