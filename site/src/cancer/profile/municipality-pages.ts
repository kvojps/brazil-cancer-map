import { readFileSync } from 'node:fs';
import { publicDir } from 'astro:config/server';
import listing from '../../../public/dados/municipalities.json';
import { CANCER_TYPES } from '../map/indicator-layer.ts';
import type { NearestServices } from '../map/nearest-service.ts';
import type { TreatmentFlow } from '../map/treatment-flow.ts';
import { municipalityPath, type UfProfile } from './profile.ts';

/** The path and the published data of each municipality's page. */
export function municipalityPages() {
  // Read data directly: Vite's dev JSON transformation exceeds the Node heap.
  // Share each parsed UF across its municipalities instead of parsing per page.
  const published = <T>(name: string) => JSON.parse(readFileSync(new URL(`dados/${name}.json`, publicDir), 'utf8')) as T;
  const profiles = new Map<string, UfProfile>();
  const flows: Record<string, TreatmentFlow> = Object.fromEntries(Object.keys(CANCER_TYPES).map(type => [type, published<TreatmentFlow>(`treatment_flow/${type}`)]));
  const nearestServices = published<NearestServices>('nearest_services');
  const municipalities = Object.fromEntries(listing.municipalities.map(({ code, name, uf, immediate_region }) => [code, { name, uf, immediate_region }]));
  return listing.municipalities.map(municipality => {
    let profile = profiles.get(municipality.uf);
    if (!profile) {
      profile = published<UfProfile>(`profiles/${municipality.uf}`);
      profiles.set(municipality.uf, profile);
    }
    return { params: { slug: municipalityPath(municipality).split('/')[2] }, props: { municipality, profile, flows, nearestServices, municipalities } };
  });
}
