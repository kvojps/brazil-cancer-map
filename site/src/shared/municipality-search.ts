import { placeName, type MunicipalityListing } from './municipalities.ts';
import type { Observatory } from './observatory.ts';

type Municipality = MunicipalityListing['municipalities'][number];

const normalized = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export function searchMunicipalities(places: Municipality[], query: string): Municipality[] {
  const words = normalized(query).split(' ').filter(Boolean);
  if (!words.length) return [];
  return places.filter(place => words.every(word => normalized(`${place.name} ${place.uf}`).split(' ').some(part => part.startsWith(word)))).slice(0, 20);
}

export function searchStatusText(found: number): string {
  if (!found) return 'Nenhum município encontrado.';
  return found === 1 ? '1 município encontrado.' : `${found} municípios encontrados.`;
}

/** The results as links to the Observatory's page of each municipality. */
export function municipalityLinks(places: Municipality[], query: string, municipalityPath: Observatory['municipalityPath']): { text: string; href: string }[] {
  return searchMunicipalities(places, query).map(place => ({ text: placeName(place), href: municipalityPath(place) }));
}
