/** A municipality as the public reads it. */
export interface MunicipalityName { name: string; uf: string }

/** "Recife (PE)": many municipalities share a name. */
export const placeName = ({ name, uf }: MunicipalityName) => `${name} (${uf})`;

/** A municipality of the published list. */
export interface Municipality extends MunicipalityName { code: string; immediate_region: string }

/** The published list of municipalities. */
export interface MunicipalityListing {
  municipalities: Municipality[];
  immediate_regions: Record<string, string>;
}
