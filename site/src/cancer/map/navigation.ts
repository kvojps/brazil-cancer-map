import { municipalityPath } from '../profile/profile.ts';
import type { MunicipalityListing } from '../../shared/municipalities.ts';

type Municipality = MunicipalityListing['municipalities'][number];

/** Municipal documents take precedence over the legacy query-only selection. */
export function municipalityFromUrl(places: Municipality[], url: URL): Municipality | undefined {
  return places.find(place => municipalityPath(place) === url.pathname)
    ?? places.find(place => place.code === url.searchParams.get('municipio'));
}
