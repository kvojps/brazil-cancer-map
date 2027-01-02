import { TREND_LABELS, valuePeriodText, type MunicipalityIndicator } from '../map/indicator-layer.ts';
import { ADJUSTMENT_LABEL, figureText, present, REGIONAL_MARK, UNAVAILABLE_LABEL, type IndicatorData } from '../map/presentation.ts';

/** What a closed row of an Eixo says beside its name. */
export interface RowLine {
  /** The number, or what takes its place. */
  figure: string;
  /** What qualifies the number, in order: whose data it is, its years and its classes, each with its color. */
  notes: { text: string; swatch?: string | null }[];
}

export const INSUFFICIENT_LINE: RowLine = { figure: TREND_LABELS.insufficient, notes: [] };

/** The closed row of an Indicador whose data the profile does not have. */
export const UNAVAILABLE_LINE: RowLine = { figure: UNAVAILABLE_LABEL, notes: [] };

/** The closed row of an Indicador, with the texts and the colors of the map. */
export function indicatorLine(indicator: string, data: IndicatorData, entry: MunicipalityIndicator): RowLine {
  if (entry.value === null) return entry.adjustment_note ? { figure: ADJUSTMENT_LABEL, notes: [] } : INSUFFICIENT_LINE;
  const { regional, readings } = present(indicator, data, entry, undefined, 'status');
  return {
    figure: figureText(indicator, entry, data.reference),
    notes: [
      ...(regional ? [{ text: REGIONAL_MARK }] : []),
      // One year is the rule; a value that pools several says so wherever it appears.
      ...(data.period.value_years ? [{ text: `em ${valuePeriodText(data.period)}` }] : []),
      ...readings.map(({ label, swatch }) => ({ text: label, swatch })),
    ],
  };
}
