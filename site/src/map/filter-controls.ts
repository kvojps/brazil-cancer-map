import { hasFilters, matchText, NO_FILTERS, UFS, type DisplacementFilters } from './displacement-filters';
import type { DistanceBand } from './treatment-flow';

export interface FilterControlsState {
  /** Whether the reading has filters. */
  available: boolean;
  filters: DisplacementFilters;
  /** How many municipalities match, or undefined while that is not known or nothing filters. */
  count: number | undefined;
  /** The document of the services did not load. */
  servicesMissing: boolean;
}

/** The controls of the filters, in the bar or the sheet, with their count and their ways out. Returns how to show a state. */
export function mountFilterControls(choose: (filters: DisplacementFilters) => void): (state: FilterControlsState) => void {
  const form = document.querySelector<HTMLElement>('.map-controls')!;
  const find = <E extends HTMLElement = HTMLElement>(selector: string) => form.querySelector<E>(selector)!;
  const group = find('.displacement-filters');
  const bands = [...group.querySelectorAll<HTMLInputElement>('[data-filter-band]')];
  const uf = find<HTMLSelectElement>('#filter-uf');
  const service = find<HTMLInputElement>('#filter-service');
  const reason = find('#filter-service-reason');
  const counts = [...form.querySelectorAll<HTMLElement>('[data-filter-matches]')];
  const result = find('#filter-result');
  const announcement = find('#filter-status');
  const clearButtons = [...form.querySelectorAll<HTMLButtonElement>('[data-clear-filters]')];
  for (const code of UFS) uf.add(new Option(code, code));

  let shown: DisplacementFilters = NO_FILTERS;
  group.addEventListener('change', () => {
    choose({
      bands: bands.filter(input => input.checked).map(input => input.value as DistanceBand),
      uf: uf.value,
      // Out of reach without the services, it keeps what the address asks for.
      noServiceNearby: service.disabled ? shown.noServiceNearby : service.checked,
    });
  });
  for (const button of clearButtons) button.addEventListener('click', () => {
    choose(NO_FILTERS);
    // The button that was pressed is gone: focus stays with the filters, or with what opens them.
    [bands[0], find('.filters-toggle')].find(element => element?.checkVisibility({ visibilityProperty: true }))?.focus({ preventScroll: true });
  });

  return ({ available, filters, count: matches, servicesMissing }) => {
    const cleared = available && hasFilters(shown) && !hasFilters(filters);
    shown = filters;
    group.hidden = !available;
    for (const input of bands) input.checked = filters.bands.includes(input.value as DistanceBand);
    uf.value = filters.uf;
    // Unchecked while it cannot apply, for the count never to seem to include it.
    service.disabled = servicesMissing;
    service.checked = filters.noServiceNearby && !servicesMissing;
    reason.hidden = !servicesMissing;
    for (const button of clearButtons) button.hidden = !hasFilters(filters);
    const text = matches === undefined ? '' : matchText(matches);
    for (const element of counts) {
      element.textContent = text;
      element.hidden = !text;
    }
    // With the services missing, only the way out is left of their filter.
    result.hidden = !hasFilters(filters);
    result.toggleAttribute('data-empty', matches === 0);
    const spoken = text ? `${text}.` : cleared ? 'Filtros limpos.' : '';
    if (announcement.textContent !== spoken) announcement.textContent = spoken;
  };
}
