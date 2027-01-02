/** A municipality as the public reads it. */
export interface MunicipalityName { name: string; uf: string }

/** "Recife (PE)": many municipalities share a name. */
export const placeName = ({ name, uf }: MunicipalityName) => `${name} (${uf})`;

/** The published list of municipalities. */
export interface MunicipalityListing {
  municipalities: { code: string; name: string; uf: string; immediate_region: string }[];
  immediate_regions: Record<string, string>;
}
