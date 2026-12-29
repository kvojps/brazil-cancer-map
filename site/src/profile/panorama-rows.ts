import type { EstimatedCasesProfile } from './profile.ts';
import type { RowLine } from './row-line.ts';

/** The closed row of the estimated cases, whose number is of the UF and never of the municipality. */
export function estimatedCasesLine(data: Pick<EstimatedCasesProfile, 'state_cases'> | undefined, uf: string): RowLine {
  if (!data) return { figure: 'Estimativa indisponível', notes: [] };
  return { figure: `${data.state_cases.toLocaleString('pt-BR')} por ano`, notes: [{ text: `Na sua UF (${uf})` }] };
}
