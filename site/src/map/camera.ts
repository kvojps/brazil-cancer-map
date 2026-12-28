/**
 * What the camera asks of the map engine. The MapLibre adapter measures what floats
 * over the map and remembers the clicked point; the camera only decides when to move.
 */
export interface CameraRenderer {
  /** Whether the map takes up space now: the list view hides it, and a hidden map cannot be framed. */
  isVisible(): boolean;
  /** Frame the country clear of the overlays, the first time a layer fills them. */
  frameCountry(): void;
  /** Restart deliberate exploration from the whole country. */
  resetCountry(): void;
  /**
   * Frame a municipality, or with `preserveCamera` only reveal its point when an overlay covers it.
   * `revealOutside` also reveals a point outside the map, for a selection made while it was hidden.
   */
  focusMunicipality(code: string, options: { preserveCamera: boolean; revealOutside: boolean }): void;
  /** Whether a municipality has destinations on the map to frame along with it, in the reading of the Fluxo de tratamento. */
  showsDestinations(code: string): boolean;
  /** Outline a municipality, or none, without moving the camera. */
  highlightMunicipality(code: string | undefined): void;
  /** Remove the outline without moving the camera. */
  clearMunicipality(): void;
}

/** How the map was last left at a canvas size, and whether its selection was under an overlay then. */
export interface SettledView { center: [number, number]; zoom: number; covered: boolean }

/**
 * The settled views of the current selection, by canvas size. Rotating a phone and back returns to the view that was
 * there, instead of adding up the pans each layout needs or revealing a selection the visitor had moved under the controls.
 */
export interface ViewMemory {
  /** Remember a view; `restart` forgets the other sizes, as after a move of the visitor. */
  settle(code: string | undefined, size: string, view: SettledView, options?: { restart?: boolean }): void;
  /** The view this selection was left in at this size, unless another selection came since. */
  at(code: string, size: string): SettledView | undefined;
  forget(): void;
}

export function createViewMemory(): ViewMemory {
  let selection: string | undefined;
  const views = new Map<string, SettledView>();
  return {
    settle(code, size, view, { restart = false } = {}) {
      if (restart || code !== selection) views.clear();
      selection = code;
      views.set(size, view);
    },
    at: (code, size) => code === selection ? views.get(size) : undefined,
    forget: () => views.clear(),
  };
}

/** Where the municipal summary sits: in the page flow, or in a sheet at the bottom that is open or collapsed. */
export type SheetState = 'none' | 'open' | 'collapsed';

/** Whether the map shows the Fluxo de tratamento: another reading or a failure, documents on their way, or drawn. */
export type FlowState = 'none' | 'loading' | 'ready';

/** The arrival policy of the home map camera, fed with intentions and facts. */
export interface MapCamera {
  /**
   * A municipality was selected, or restored again; `preserveCamera` keeps the exploration of a click on the map or on the list.
   * Without it, a restored municipality keeps the intent it was selected with.
   */
  select(code: string, options?: { preserveCamera?: boolean }): void;
  /** The selection was cleared: only the outline goes away. */
  clear(): void;
  /** The logo restarts exploration from the whole country, even with a selection pending. */
  resetCountry(): void;
  /** A layer is shown, or none is. */
  layerShown(shown: boolean): void;
  /** The map changed size, for instance coming back from the list view. */
  mapResized(): void;
  /** The page layout changed: the selected municipality stays in view unless the open sheet covers the map. */
  layoutChanged(): void;
  /** The details sheet changed: an arrival under an open sheet waits for it to collapse. */
  sheetChanged(sheet: SheetState): void;
  /** The summary of the selected municipality rendered: on a sheet, the first one frames against its real height. */
  summaryRendered(): void;
  /** The summary of the selected municipality is loading again, after a failure: it frames once it renders. */
  summaryReloading(): void;
  /**
   * The Fluxo de tratamento shown changed. Its arrivals wait for the documents and frame the municipality with all its
   * destinations, also after a click on the map: the exception to `preserveCamera`.
   */
  flowChanged(flow: FlowState): void;
  /** The user moved the map or the page: a pending arrival must not move the camera afterwards. */
  userTookOver(): void;
  /** The map engine is ready; a retry after a failure attaches a new one. */
  attach(renderer: CameraRenderer): void;
}

export function createMapCamera(): MapCamera {
  let selected: string | undefined;
  let preserveCamera = false;
  let arrivalAllowed = true;
  let hasLayer = false;
  let renderer: CameraRenderer | undefined;
  // Each renderer starts its own framing.
  let frameWhenShown = false;
  let countryFramed = false;
  let countryResetPending = false;
  let sheet: SheetState = 'none';
  let waitingForSheet = false;
  let frameOnSummary = false;
  let flow: FlowState = 'none';
  let waitingForFlow = false;

  const preserves = (target: CameraRenderer, code: string) => preserveCamera && !(flow === 'ready' && target.showsDestinations(code));
  const show = (target: CameraRenderer, code: string | undefined) => {
    if (code) {
      countryFramed = true;
      countryResetPending = false;
    }
    const returning = frameWhenShown;
    frameWhenShown = !!code && !target.isVisible();
    if (code) target.focusMunicipality(code, { preserveCamera: preserves(target, code), revealOutside: returning });
    else target.clearMunicipality();
  };
  // Arrive at the selected municipality, unless an open sheet covers it or its destinations are on their way.
  const arrive = () => {
    if (!selected) return;
    waitingForSheet = sheet === 'open';
    waitingForFlow = !waitingForSheet && flow === 'loading';
    if (waitingForSheet || !renderer) return;
    if (waitingForFlow) renderer.highlightMunicipality(selected);
    else show(renderer, selected);
  };
  // Frame the country once, against a filled legend and a map the list does not hide.
  const frameCountryOnce = (target: CameraRenderer) => {
    if (countryFramed || !hasLayer || selected || !target.isVisible()) return;
    countryFramed = true;
    if (countryResetPending) target.resetCountry();
    else target.frameCountry();
    countryResetPending = false;
  };

  return {
    select(code, { preserveCamera: preserve } = {}) {
      // The same municipality keeps the camera the user took over; a new intent only changes its later framing.
      if (selected === code) {
        if (preserve !== undefined) preserveCamera = preserve;
        return;
      }
      arrivalAllowed = true;
      waitingForSheet = false;
      selected = code;
      preserveCamera = !!preserve;
      frameOnSummary = true;
      arrive();
    },
    clear() {
      selected = undefined;
      waitingForSheet = false;
      waitingForFlow = false;
      frameOnSummary = false;
      preserveCamera = false;
      if (renderer) show(renderer, undefined);
    },
    resetCountry() {
      waitingForSheet = false;
      waitingForFlow = false;
      frameOnSummary = false;
      if (!renderer) { arrivalAllowed = true; return; }
      countryFramed = false;
      countryResetPending = true;
      renderer.resetCountry();
      frameCountryOnce(renderer);
    },
    layerShown(shown) {
      hasLayer = shown;
      if (shown && renderer) frameCountryOnce(renderer);
    },
    mapResized() {
      if (!renderer) return;
      if (frameWhenShown && !waitingForFlow && renderer.isVisible()) show(renderer, selected);
      frameCountryOnce(renderer);
    },
    layoutChanged() {
      if (renderer && selected && sheet !== 'open' && renderer.isVisible()) {
        renderer.focusMunicipality(selected, { preserveCamera: true, revealOutside: false });
      }
    },
    sheetChanged(next) {
      sheet = next;
      if (next !== 'collapsed' || !waitingForSheet) return;
      // Collapsing the sheet takes a gesture of its own, so the arrival survives it.
      arrivalAllowed = true;
      arrive();
    },
    summaryRendered() {
      if (!frameOnSummary) return;
      frameOnSummary = false;
      if (sheet !== 'none') arrive();
    },
    summaryReloading() {
      frameOnSummary = !!selected;
    },
    flowChanged(next) {
      flow = next;
      if (next === 'loading') {
        // Choosing what the map shows is a gesture of its own, with other destinations to show.
        arrivalAllowed = true;
        arrive();
      } else if (waitingForFlow) arrive();
    },
    userTookOver() {
      arrivalAllowed = false;
      waitingForFlow = false;
      frameOnSummary = false;
    },
    attach(next) {
      renderer = next;
      frameWhenShown = false;
      countryFramed = false;
      countryResetPending = false;
      if (waitingForSheet) {
        // The open sheet covers the map: the arrival happens when it collapses.
        countryFramed = true;
        next.highlightMunicipality(selected);
      } else if (waitingForFlow) {
        countryFramed = true;
        next.highlightMunicipality(selected);
      } else if (arrivalAllowed) {
        show(next, selected);
        frameCountryOnce(next);
      } else {
        // A camera the user already took over only receives the outline.
        countryFramed = true;
        preserveCamera = true;
        frameWhenShown = !!selected && !next.isVisible();
        next.highlightMunicipality(selected);
      }
    },
  };
}
