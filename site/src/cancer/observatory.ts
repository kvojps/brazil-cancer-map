import { homeMapContainer, onHomeAddressChange } from '../map/address.ts';
import { readFilters, writeFilters } from '../map/filters.ts';
import { readMapState, writeMapState } from '../map/map-state.ts';
import { municipalityPath } from '../profile/profile.ts';
import { pagesUnder, type Observatory } from '../shared/observatory.ts';

const PREFIX = '/';
const pages = pagesUnder(PREFIX);

/** The map selection, its filters and the List go along; a cancer type the destination names wins over the current one. */
function carryState(destination: URLSearchParams, current: URLSearchParams): URLSearchParams {
  const result = new URLSearchParams(destination);
  const state = readMapState(current);
  const ownType = destination.get('tipo');
  const cancerType = ownType ? readMapState(new URLSearchParams({ tipo: ownType })).cancerType : state.cancerType;
  result.delete('visualizacao');
  if (current.get('visualizacao') === 'lista') result.set('visualizacao', 'lista');
  return writeFilters(readFilters(current, state.mode), state.mode, writeMapState({ ...state, cancerType }, result));
}

/** What the Observatório do Câncer no Brasil gives the common layout, header and municipality search. */
export const cancer: Observatory = {
  name: 'Observatório do Câncer no Brasil',
  prefix: PREFIX,
  navigation: [
    { label: 'Mapa', href: pages.map },
    { label: 'Municípios por UF', href: pages.municipalities },
    { label: 'Como calculamos', href: pages.methodology },
  ],
  municipalityPath,
  carryState,
  map: { isPresent: () => homeMapContainer() !== null, onAddressChange: onHomeAddressChange },
};
