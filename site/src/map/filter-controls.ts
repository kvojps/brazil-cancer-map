import { hasFilters, matchText, NO_FILTERS, writeFilters, type FilterClass, type MapFilters } from './filters';
import { statusLabels, type MapMode, type StatusClass } from './indicator-layer';
import type { DistanceBand } from './treatment-flow';

export interface FilterControlsState {
  /** The reading on the screen, which decides the filters there are besides the UF. */
  mode: MapMode;
  /** The indicator on the screen, which names the classes of the Situação. */
  indicator: string;
  filters: MapFilters;
  /** How many municipalities match, or undefined while that is not known or nothing filters. */
  count: number | undefined;
  /** How many of them show the data of the region. */
  regional: number;
  /** The data of the reading is on its way, and with it the count. */
  loading: boolean;
  /** The document of the services did not load. */
  servicesMissing: boolean;
}

/** The controls of the filters, in the bar or the sheet, with their count and their ways out. Returns how to show a state. */
export function mountFilterControls(choose: (filters: MapFilters) => void): (state: FilterControlsState) => void {
  const form = document.querySelector<HTMLElement>('.map-controls')!;
  const find = <E extends HTMLElement = HTMLElement>(selector: string) => form.querySelector<E>(selector)!;
  const group = find('.municipality-filters');
  const ofReading = [...group.querySelectorAll<HTMLElement>('[data-filter-reading]')];
  const classes = [...group.querySelectorAll<HTMLInputElement>('[data-filter-class]')];
  const statusNames = [...group.querySelectorAll<HTMLElement>('[data-filter-status-label]')];
  const bands = [...group.querySelectorAll<HTMLInputElement>('[data-filter-band]')];
  const uf = find<HTMLSelectElement>('#filter-uf');
  const service = find<HTMLInputElement>('#filter-service');
  const ownData = find<HTMLInputElement>('#filter-own-data');
  const reason = find('#filter-service-reason');
  const counts = [...form.querySelectorAll<HTMLElement>('[data-filter-matches]')];
  const result = find('#filter-result');
  const announcement = find('#filter-status');
  const clearButtons = [...form.querySelectorAll<HTMLButtonElement>('[data-clear-filters]')];
  for (const control of [uf, ownData, ...classes]) control.disabled = false;

  let shown: MapFilters = NO_FILTERS;
  let shownMode: MapMode | undefined;
  /** The filters and the text of the last announcement. */
  let said = { filters: '', text: '' };
  /** Says a text once for each change of the filters, and again without one only if the text is another. */
  const announce = (filters: string, text: string) => {
    if (said.filters === filters && said.text === text) return;
    said = { filters, text };
    // The same text put again is not read aloud by every screen reader: a space at the end makes it another one.
    announcement.textContent = text && announcement.textContent === text ? `${text}\u00a0` : text;
  };
  group.addEventListener('change', () => {
    choose({
      // The ones of the reading out of sight are never checked.
      classes: classes.filter(input => input.checked).map(input => input.value as FilterClass),
      bands: bands.filter(input => input.checked).map(input => input.value as DistanceBand),
      uf: uf.value,
      // Out of reach without the services, it keeps what the address asks for.
      noServiceNearby: service.disabled ? shown.noServiceNearby : service.checked,
      ownDataOnly: ownData.checked,
    });
  });
  for (const button of clearButtons) button.addEventListener('click', () => {
    choose(NO_FILTERS);
    // The button that was pressed is gone: focus stays with the filters, or with what opens them.
    [...classes, bands[0], uf, find('.filters-toggle')].find(element => element?.checkVisibility({ visibilityProperty: true }))?.focus({ preventScroll: true });
  });

  return ({ mode, indicator, filters, count: matches, regional, loading, servicesMissing }) => {
    // The ones that leave with their reading were not cleared by the visitor.
    const cleared = mode === shownMode && hasFilters(shown) && !hasFilters(filters);
    shown = filters;
    shownMode = mode;
    for (const element of ofReading) element.hidden = !element.dataset.filterReading!.split(' ').includes(mode);
    const labels = statusLabels(indicator);
    for (const name of statusNames) name.textContent = labels[name.dataset.filterStatusLabel as StatusClass];
    for (const input of classes) input.checked = filters.classes.includes(input.value as FilterClass);
    for (const input of bands) input.checked = filters.bands.includes(input.value as DistanceBand);
    uf.value = filters.uf;
    // Unchecked while it cannot apply, for the count never to seem to include it.
    service.disabled = servicesMissing;
    service.checked = filters.noServiceNearby && !servicesMissing;
    ownData.checked = filters.ownDataOnly;
    reason.hidden = !servicesMissing;
    for (const button of clearButtons) button.hidden = !hasFilters(filters);
    const text = matches === undefined ? '' : matchText(matches, regional);
    for (const element of counts) {
      element.textContent = text;
      element.hidden = !text;
    }
    // With the services missing, only the way out is left of their filter.
    result.hidden = !hasFilters(filters);
    result.toggleAttribute('data-empty', matches === 0);
    // While the data loads the last count stays, for the same one not to be said again when it arrives.
    if (text || !loading || !hasFilters(filters)) announce(writeFilters(filters, mode).toString(), text ? `${text}.` : cleared ? 'Filtros limpos.' : '');
  };
}
