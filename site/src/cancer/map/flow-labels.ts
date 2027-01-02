/** Where the labels of the destinations stand around their cities, without the map engine. */
import type { Box } from './framing.ts';

export interface Label { at: { x: number; y: number }; width: number; height: number }

/** From the city to its label, in pixels: a marker or an arrow head fits between them. */
const GAPS = [12, 26, 42];
/** The area a city keeps for itself. */
const CITY = 6;

const overlaps = (a: Box, b: Box) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

/** Beside the city, then above and below it, then in its corners. */
function candidates({ at: { x, y }, width, height }: Label): { x: number; y: number }[] {
  return GAPS.flatMap(gap => {
    const [left, middle, right] = [x - gap - width, x - width / 2, x + gap];
    const [above, level, below] = [y - gap - height, y - height / 2, y + gap];
    const near = gap / 2;
    return [
      { x: right, y: level }, { x: left, y: level }, { x: middle, y: above }, { x: middle, y: below },
      { x: x + near, y: above }, { x: x + near, y: below }, { x: x - near - width, y: above }, { x: x - near - width, y: below },
    ];
  });
}

/**
 * The top left corner of each label, the first ones choosing first. A label with no room of its own is left out,
 * as is that of a city off the map or under what floats over it: two names over each other could not be read.
 */
export function placeLabels(labels: Label[], area: Box, obstacles: Box[] = []): ({ x: number; y: number } | undefined)[] {
  const taken = [...obstacles, ...labels.map(({ at }) => ({ left: at.x - CITY, right: at.x + CITY, top: at.y - CITY, bottom: at.y + CITY }))];
  return labels.map(label => {
    const { at, width, height } = label;
    const city = { left: at.x, right: at.x, top: at.y, bottom: at.y };
    if (at.x < area.left || at.x > area.right || at.y < area.top || at.y > area.bottom || obstacles.some(obstacle => overlaps(city, obstacle))) return undefined;
    const place = candidates(label).find(({ x, y }) => {
      const box = { left: x, top: y, right: x + width, bottom: y + height };
      return x >= area.left && box.right <= area.right && y >= area.top && box.bottom <= area.bottom && !taken.some(other => overlaps(box, other));
    });
    if (place) taken.push({ left: place.x, top: place.y, right: place.x + width, bottom: place.y + height });
    return place;
  });
}
