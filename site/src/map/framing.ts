export interface Box { left: number; top: number; right: number; bottom: number }
export interface Padding { top: number; right: number; bottom: number; left: number }

function covers(map: Box, box: Box | undefined): box is Box {
  return !!box && box.right > box.left && box.bottom > box.top
    && box.left < map.right && box.right > map.left && box.top < map.bottom && box.bottom > map.top;
}

/**
 * The paddings that keep a fit clear of the legend in the map's lower left corner and of what floats
 * over its top, a caveat and the phone's controls: beside them or between them, for the caller to keep
 * whichever leaves the larger zoom. The floor is what rests on the bottom of a phone map, the panel and the
 * buttons above it: every option stays above its topmost edge. What is off the map, or hidden, reserves nothing.
 */
export function framingPaddings(map: Box, { legend, note, controls, floor = [] }: { legend?: Box; note?: Box; controls?: Box; floor?: (Box | undefined)[] }, margin: number): Padding[] {
  const resting = floor.filter((box): box is Box => covers(map, box));
  const floorHeight = resting.length ? map.bottom - Math.min(...resting.map(box => box.top)) + margin : margin;
  const base = { top: margin, right: margin, bottom: floorHeight, left: margin };
  const low = covers(map, legend) ? legend : undefined;
  const high = [note, controls].filter((box): box is Box => covers(map, box));
  if (!low && !high.length) return [base];
  const highRight = Math.max(0, ...high.map(box => box.right));
  const highBottom = Math.max(map.top, ...high.map(box => box.bottom));
  return [
    { ...base, left: Math.max(low?.right ?? 0, highRight) - map.left + margin },
    { ...base, top: highBottom - map.top + margin, bottom: low ? Math.max(map.bottom - low.top + margin, floorHeight) : floorHeight },
  ];
}

/** The least a fit needs to show, each way, for the territory in it to be seen at all. */
const LEAST_ROOM = 48;
/** What the margin comes down to where the overlays leave little of the map. */
const TIGHT_MARGIN = 8;

/**
 * The `framingPaddings` that leave room for the territory: with `margin` or, where only a strip of the map is free, as
 * between a caveat and a long summary on a phone, with a tight one. Empty when nothing of use is free.
 */
export function roomyPaddings(map: Box, overlays: Parameters<typeof framingPaddings>[1], margin: number): Padding[] {
  for (const each of [margin, TIGHT_MARGIN]) {
    const roomy = framingPaddings(map, overlays, each).filter(({ top, right, bottom, left }) =>
      map.right - map.left - left - right >= LEAST_ROOM && map.bottom - map.top - top - bottom >= LEAST_ROOM);
    if (roomy.length) return roomy;
  }
  return [];
}
