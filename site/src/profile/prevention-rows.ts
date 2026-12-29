import { formatPercent, SMOKING_STATUS_LABELS, statusSwatch, TREND_LABELS, trendSwatch, type ClassMode } from '../map/indicator-layer.ts';
import { NO_CLASS_SWATCH, UNAVAILABLE_LABEL, type Reading } from '../map/presentation.ts';
import type { SmokingProfile } from './profile.ts';
import type { RowLine } from './row-line.ts';

/** Both classes of smoking, which has no map layer: its Situação only says whether the capital reached the goal. */
export function smokingReadings({ status, trend }: Pick<SmokingProfile, 'status' | 'trend'>): Record<ClassMode, Reading> {
  const trendState = trend?.trend_class ?? 'insufficient';
  return {
    // Above the goal is none of the percentage classes, so it takes none of their colors.
    status: { mode: 'status', name: 'Situação', label: SMOKING_STATUS_LABELS[status], swatch: status === 'reached' ? statusSwatch('reached') : NO_CLASS_SWATCH },
    trend: { mode: 'trend', name: trend ? `Tendência ${trend.first_year}–${trend.last_year}` : 'Tendência', label: TREND_LABELS[trendState], swatch: trendSwatch(trendState) },
  };
}

/** The closed row of smoking: the number is of the capital, so its name comes before the classes. */
export function smokingLine(data: SmokingProfile): RowLine {
  const { status, trend } = smokingReadings(data);
  return { figure: formatPercent(data.value), notes: [{ text: data.capital_name }, ...[status, trend].map(({ label, swatch }) => ({ text: label, swatch }))] };
}

/** The closed row of a subject whose data the profile does not have yet. */
export const UNAVAILABLE_LINE: RowLine = { figure: UNAVAILABLE_LABEL, notes: [] };
