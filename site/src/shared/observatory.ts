import type { MunicipalityListing } from './municipalities.ts';

/** What the common header needs to know about the Observatory's map. */
export interface ObservatoryMap {
  /** Whether the current page shows the map, which then owns the address and its history. */
  isPresent(): boolean;
  /** Hear every change of the map's address; the cause `reset` is the return to its default reading. */
  onAddressChange(listener: (change: { readonly cause: string }) => void): void;
}

/** What an Observatory gives the common layout, header and municipality search. */
export interface Observatory {
  readonly name: string;
  /** The path its pages start with, with a slash at both ends. */
  readonly prefix: string;
  /** The items of the main navigation, also in the menu. */
  readonly navigation: readonly { readonly label: string; readonly href: string }[];
  /** Where a result of the municipality search leads. */
  municipalityPath(municipality: MunicipalityListing['municipalities'][number]): string;
  /** The query of `destination` with what the Observatory keeps of the `current` one; the theme and the municipality are common. */
  carryState(destination: URLSearchParams, current: URLSearchParams): URLSearchParams;
  readonly map: ObservatoryMap;
}

/** The pages every Observatory has under its prefix (ADR 15). */
export function pagesUnder(prefix: string) {
  return {
    map: prefix,
    /** Followed by `<code>-<name>/`. */
    municipality: `${prefix}municipio/`,
    municipalities: `${prefix}municipios/`,
    methodology: `${prefix}metodologia/`,
  };
}
