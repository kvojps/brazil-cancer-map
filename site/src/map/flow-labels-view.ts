import type { MapLibreMap } from 'maplibre-gl';
import { placeLabels } from './flow-labels';
import type { Point } from './territories';

export interface DestinationLabel { at: Point; name: string; percent: string }

/** Mount the names of the highlighted destinations over the map, clear of `obstacles`, and return how to show them, the main ones first. */
export function mountFlowLabels(map: MapLibreMap, obstacles: () => DOMRect[]): (labels: DestinationLabel[]) => void {
  const layer = document.createElement('div');
  layer.className = 'flow-labels';
  // The panel says the same destinations in text.
  layer.setAttribute('aria-hidden', 'true');
  map.getCanvasContainer().append(layer);
  let shown: { at: Point; element: HTMLElement; offset?: { x: number; y: number } }[] = [];

  const follow = () => {
    for (const { at, element, offset } of shown) {
      element.style.visibility = offset ? 'visible' : 'hidden';
      if (!offset) continue;
      const { x, y } = map.project(at);
      element.style.transform = `translate(${Math.round(x + offset.x)}px, ${Math.round(y + offset.y)}px)`;
    }
  };
  // Choosing sides only when the map stops keeps the names still under the finger.
  const place = () => {
    if (!shown.length) return;
    const box = map.getContainer().getBoundingClientRect();
    const labels = shown.map(({ at, element }) => ({ at: map.project(at), width: element.offsetWidth, height: element.offsetHeight }));
    const covered = obstacles().map(({ left, top, right, bottom }) => ({ left: left - box.left, top: top - box.top, right: right - box.left, bottom: bottom - box.top }));
    const places = placeLabels(labels, { left: 0, top: 0, right: box.width, bottom: box.height }, covered);
    for (const [i, item] of shown.entries()) {
      const { at } = labels[i]!;
      item.offset = places[i] && { x: places[i].x - at.x, y: places[i].y - at.y };
    }
    follow();
  };
  map.on('move', follow);
  map.on('moveend', place);
  map.on('resize', place);

  return labels => {
    shown = labels.map(({ at, name, percent }) => {
      const element = document.createElement('div');
      element.className = 'flow-label';
      const value = document.createElement('strong');
      value.textContent = percent;
      element.append(name, ' ', value);
      return { at, element };
    });
    layer.replaceChildren(...shown.map(({ element }) => element));
    place();
  };
}
