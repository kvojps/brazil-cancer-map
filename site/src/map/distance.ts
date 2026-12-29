import type { DistanceBand } from './treatment-flow.ts';

/** Where each band starts, in km: the cuts of the site. A distance on the cut itself belongs to the band before. */
export const BAND_STARTS: Record<DistanceBand, number> = { up_to_50: 0, from_50_to_100: 50, from_100_to_200: 100, over_200: 200 };

/** The last cut that a distance passed, 0 for none. */
export const cutBefore = (km: number) => Math.max(0, ...Object.values(BAND_STARTS).filter(start => start < km));

/**
 * The cut that a distance published with one decimal passed, by the `figures` of the same origin, published to the metre:
 * one that rounds to it is of the same place.
 */
export const cutPassed = (km: number, figures: number[]) => Math.max(0, ...figures.filter(figure => Math.abs(figure - km) < .051).map(cutBefore));

const kilometres = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

/**
 * A distance as the public reads it, wherever it appears: with `decimals`, one more only when the text would read as
 * not being beyond the cut it passed, and in words when even that would. A distance published on a cut may have passed
 * it before the rounding: `beyond` is the cut that another figure of the pipeline says it passed.
 */
export function distanceText(km: number, { beyond = 0, decimals = 0 }: { beyond?: number; decimals?: 0 | 1 } = {}): string {
  const cut = km >= beyond ? Math.max(beyond, cutBefore(km)) : cutBefore(km);
  for (const digits of cut ? [decimals, 1] : [decimals]) {
    const shown = Math.round(km * 10 ** digits) / 10 ** digits;
    if (shown > cut) return `${kilometres.format(shown)} km`;
  }
  if (cut) return `pouco mais de ${cut} km`;
  return km > 0 ? 'menos de 1 km' : '0 km';
}
