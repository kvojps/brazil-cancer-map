import type { MapState } from '../map/map-state';

/** The open row of each Eixo, by the id of the Eixo: the subject, or `''` where the visitor closed them all. */
export type OpenRows = Record<string, string>;

const ROW = '[data-profile-row]';

/** The row that says what the map shows. */
export const mapSubject = ({ indicator, mode }: Pick<MapState, 'indicator' | 'mode'>) => mode === 'treatment_flow' ? 'treatment_flow' : indicator;

/** The rows an Eixo shows for the current cancer type. */
const rowsOf = (axis: HTMLElement) => [...axis.querySelectorAll<HTMLDetailsElement>(ROW)].filter(row => !row.closest('[data-cancer-type][hidden]'));

/** The open rows, to be read before the cancer type changes. An Eixo without rows has no entry. */
export function readOpenRows(axes: HTMLElement[]): OpenRows {
  return Object.fromEntries(axes.map(axis => [axis.id, rowsOf(axis)] as const).filter(([, rows]) => rows.length)
    .map(([id, rows]) => [id, rows.find(row => row.open)?.dataset.profileRow ?? '']));
}

/**
 * Leave one row open in an Eixo: the asked subject, when the cancer type has it, or none when `''` is asked;
 * otherwise the row of the map or the first one. Rows of the other cancer types close too, as all share the exclusive group.
 */
export function openRow(axis: HTMLElement, onMap: string, asked?: string): void {
  const rows = rowsOf(axis);
  const named = (subject: string | undefined) => rows.find(row => row.dataset.profileRow === subject);
  const chosen = asked === '' ? undefined : named(asked) ?? named(onMap) ?? rows[0];
  for (const row of axis.querySelectorAll<HTMLDetailsElement>(ROW)) row.open = row === chosen;
}
