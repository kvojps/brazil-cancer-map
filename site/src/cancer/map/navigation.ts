import { municipalityPath } from '../profile/profile.ts';
import type { Municipality } from '../../shared/municipalities.ts';

/** Municipal documents take precedence over the legacy query-only selection. */
export function municipalityFromUrl(places: Municipality[], url: URL): Municipality | undefined {
  return places.find(place => municipalityPath(place) === url.pathname)
    ?? places.find(place => place.code === url.searchParams.get('municipio'));
}
