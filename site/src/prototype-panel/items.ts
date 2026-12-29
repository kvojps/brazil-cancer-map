// PROTOTYPE: throwaway.
import { cervicalScreeningAction, mammographyAction, treatmentAction } from '../content/actions';
import { CYTOPATHOLOGY_TRANSITION, MAMMOGRAPHY_AGES, SCREENING_SCOPE, TREATMENT_SCOPE } from '../content/indicator-notes';
import { formatIndicatorValue, formatPercent, marginText, NO_STATUS_NOTE, QUALITY_WARNING, qualityText, TREND_LABELS } from '../map/indicator-layer';
import { figureText, present, referenceText } from '../map/presentation';

export function buildItem(indicator: string, data: any, code: string, region: string, cancerType: string, updatedAt: string): any {
  const entry = data?.municipalities[code];
  if (!entry) return null;
  const treatment = indicator === 'within_60_days';
  const shown = present(indicator, data, entry, region, 'status');
  const insufficient = entry.origin === 'insufficient';
  const text = ({
    within_60_days: { title: 'Tratamento em até 60 dias', action: treatmentAction, method: '60-dias', caveat: null, referenceName: 'o que a lei garante',
      explain: ['Entre os casos cujo primeiro tratamento foi quimioterapia, radioterapia ou ambos, é a porcentagem que começou em até 60 dias após o diagnóstico. Os registros são do SUS, pelo município de residência. Não estima seu risco individual.', TREATMENT_SCOPE] },
    mammography: { title: 'Mamografia, 50 a 69 anos', action: mammographyAction, method: 'mamografia', caveat: null, referenceName: 'todos os exames esperados',
      explain: ['Comparamos o número anual de exames com a metade das mulheres de 50–69 anos. Razão 1 equivale a 100% das mamografias esperadas.', MAMMOGRAPHY_AGES, SCREENING_SCOPE] },
    cytopathology: { title: 'Papanicolau, 25 a 64 anos', action: cervicalScreeningAction, method: 'citopatologico', caveat: `${CYTOPATHOLOGY_TRANSITION}.`, referenceName: 'todos os exames esperados',
      explain: ['Comparamos o número anual de exames com um terço das mulheres de 25–64 anos. Razão 1 equivale a 100% dos exames esperados.', cervicalScreeningAction.transition, SCREENING_SCOPE] },
  } as any)[indicator];
  return {
    ...text, indicator, cancerType, entry, data, shown, insufficient, updatedAt,
    figure: insufficient ? null : figureText(indicator, entry, data.reference),
    max: data.reference?.value ?? null,
    reference: data.reference ? `Referência: ${referenceText(indicator, data.reference)}, ${text.referenceName}.` : null,
    warning: treatment && entry.quality_band === 'C' ? QUALITY_WARNING : null,
    noStatus: treatment && cancerType === 'prostate' ? NO_STATUS_NOTE : null,
    ufTrend: insufficient ? `Tendência no seu estado: ${TREND_LABELS[(data.uf_trend ?? 'insufficient') as keyof typeof TREND_LABELS]} (${data.period.trend.join('–')}).` : null,
    margin: marginText(entry),
    details: [
      ...text.explain,
      ...(treatment && !insufficient ? [`Sem informação de tratamento: ${formatPercent(entry.without_treatment_info)} de todos os casos diagnosticados. Falta de registro não significa falta de tratamento.`] : []),
      ...(treatment ? [`Qualidade do registro no estado: ${qualityText(data.quality)}, período ${data.period.quality_years?.join('–')}.`] : []),
    ],
    series: entry.series_id ? data.series[entry.series_id] : [],
    format: (value: number | null) => treatment ? formatPercent(value) : formatIndicatorValue(indicator, value),
    floorMax: treatment ? 100 : 1,
  };
}
