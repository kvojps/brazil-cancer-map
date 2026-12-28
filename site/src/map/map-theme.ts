import type { MapLibreMap } from 'maplibre-gl';

/** The value of a `var(--token)` of the theme now in force; WebGL and canvas cannot read tokens. */
export function themeColor(value: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(value.slice(4, -1)).trim();
}

/** Run `handler` whenever the theme in force changes: by the URL or by the system preference. */
export function onThemeChange(map: MapLibreMap, handler: () => void): void {
  const observer = new MutationObserver(handler);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  const preference = matchMedia('(prefers-color-scheme: dark)');
  preference.addEventListener('change', handler);
  map.on('remove', () => { observer.disconnect(); preference.removeEventListener('change', handler); });
}
