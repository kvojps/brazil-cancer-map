/** Where the years and the values of a series are drawn, before `series-chart.ts` fits the years to the width. */
export interface SeriesScale { first: number; last: number; x: (year: number) => number; y: (value: number) => number }

/** The scale of a series from zero to `maximum`. `digits` rounds the coordinates; left out, they are exact. */
export function seriesScale({ first_year: first, last_year: last }: { first_year: number; last_year: number }, maximum: number, digits?: number): SeriesScale {
  const coordinate = (value: number) => digits === undefined ? value : Math.round(value * 10 ** digits) / 10 ** digits;
  return {
    first, last,
    x: year => coordinate(42 + 500 * (year - first) / Math.max(1, last - first)),
    y: value => coordinate(160 - value * (130 / maximum)),
  };
}
