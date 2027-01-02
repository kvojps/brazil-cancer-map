/**
 * The map layer exported by the pipeline (cancer spec, section 15) and how the site
 * names and colors what it says. Every number arrives ready: the site only
 * looks values up and formats them, it never computes a statistic.
 */

import { SHORT_SERIES } from '../content/indicator-notes.ts';

export type TrendClass = "improving" | "worsening" | "stable" | "no_clear_direction";

/** What the map shows for a municipality: a Tendência class, or not enough data. */
export type TrendState = TrendClass | "insufficient";

/**
 * Whose data a municipality shows (common spec, section 8): its own, its immediate
 * region's when it has too few cases, or none when the region has too few too.
 */
export type Origin = "municipality" | "immediate_region" | "insufficient";

/**
 * Quality of the treatment records in the municipality's UF (cancer spec, section 6.3),
 * from the % of all the cases without treatment information: A up to 15%, B
 * above 15% and below 35%, C from 35%.
 */
export type QualityBand = "A" | "B" | "C";

export interface MunicipalityIndicator {
  origin: Origin;
  /** Present for cervical mortality when C55 cannot be allocated. */
  adjustment_note?: string | null;
  trend: TrendClass | null;
  status: StatusClass | null;
  status_note: string | null;
  /** The indicator over the period of `valuePeriodText`; the region's when `origin` is "immediate_region". */
  value: number | null;
  /** Limits of the 95% interval of `value`; only the 60 dias has them. */
  ci_low?: number | null;
  ci_high?: number | null;
  /** % without treatment information in the same period. */
  without_treatment_info: number | null;
  /** The band of the municipality's UF; null only for a UF without cases. */
  quality_band: QualityBand | null;
}

/** A UF's band and its % without treatment information over the band's years. */
export interface UfQuality {
  band: QualityBand | null;
  without_treatment_info: number | null;
}

export interface Period {
  first_year: number;
  last_year: number;
  provisional: number[];
  /** Latest consolidated year: the year of `value`, unless `value_years` says it pools several. */
  latest: number;
  /** First and last year pooled in `value`: `[first, last]`; absent when it is of `latest` alone. */
  value_years?: number[];
  /** First and last year of the Tendência: `[first, last]`. */
  trend: number[];
  /** Which cases the Tendência is measured on, e.g. "chemo_radio"; absent means all of them. */
  trend_cases?: string;
  /** Which cases `value` is measured on, e.g. "chemo_radio"; absent means all of them. */
  value_cases?: string;
  /** First and last year of the quality band: `[first, last]`; absent for indicators without one. */
  quality_years?: number[];
}

/** The 60 dias Tendência and value use only the cases first treated with chemo or radio (cancer spec, sections 7 and 9). */
const MEASURED_CASES_TEXT: Record<string, string> = {
  chemo_radio: "casos tratados com quimioterapia ou radioterapia",
};

function casesText(cases: string): string {
  return MEASURED_CASES_TEXT[cases] ?? cases;
}

/** The period of the value and, where it is not over all of them, its cases. */
export function valueBasisText(period: Pick<Period, "latest" | "value_years" | "value_cases">): string {
  if (!period.value_cases) return `Período: ${valuePeriodText(period)}.`;
  const cases = casesText(period.value_cases);
  return `${cases[0]!.toUpperCase()}${cases.slice(1)} em ${valuePeriodText(period)}.`;
}

/** The year of the value, or the first and last of the years it pools. */
export function valuePeriodText(period: Pick<Period, "latest" | "value_years">): string {
  return period.value_years ? period.value_years.join("–") : String(period.latest);
}

/** The margin of a value that has one, with what it leaves out. */
export function marginText(entry: Pick<MunicipalityIndicator, "ci_low" | "ci_high">): string | null {
  if (entry.ci_low == null || entry.ci_high == null) return null;
  return `O valor provável está entre ${formatPercent(entry.ci_low)} e ${formatPercent(entry.ci_high)}. ` +
    "A margem considera só a variação do acaso, não os problemas de registro.";
}

/**
 * Which cases the Tendência and the value speak about, for the
 * legend, the tooltip and the table; null when both are over all the cases.
 */
export function measuredCasesText(period: Period): string | null {
  const { trend_cases: trend, value_cases: value } = period;
  const valueText = period.value_years ? `valor (soma de ${valuePeriodText(period)})` : "valor do último ano";
  if (trend && trend === value) return `Tendência e ${valueText} medidos nos ${casesText(trend)}`;
  const parts = [
    trend && `Tendência medida nos ${casesText(trend)}`,
    value && `${valueText} medido nos ${casesText(value)}`,
  ].filter(Boolean);
  if (!parts.length) return null;
  const text = parts.join("; ");
  return text[0]!.toUpperCase() + text.slice(1);
}

export interface IndicatorLayer {
  indicator: string;
  cancer_type: string;
  /** Whether the indicator has a Situação for this cancer type; the 60 dias in prostate has none. */
  has_status: boolean;
  reference: { value: number; label: string } | null;
  source: { name: string; url: string; conditions: string; period: string };
  period: Period;
  /** By 2-digit UF code. */
  quality?: Record<string, UfQuality>;
  municipalities: Record<string, MunicipalityIndicator>;
}

/** A municipality as the public reads it. */
export interface MunicipalityName { name: string; uf: string }

/** The same with the code of its immediate region, whose volume of Deslocamento it shows. */
export interface MunicipalityPlace extends MunicipalityName { immediate_region: string }

/** Municipalities by code, to name the destinations of the Fluxo de tratamento. */
export type MunicipalityNames = Record<string, MunicipalityPlace>;

/** "Recife (PE)": many municipalities share a name. */
export const placeName = ({ name, uf }: MunicipalityName) => `${name} (${uf})`;

export interface MunicipalityListing {
  municipalities: { code: string; name: string; uf: string; immediate_region: string }[];
  immediate_regions: Record<string, string>;
}

export function trendState(entry: MunicipalityIndicator | undefined): TrendState {
  return entry?.trend ?? "insufficient";
}

export function statusState(entry: MunicipalityIndicator | undefined): StatusState {
  return entry?.status ?? "insufficient";
}

/** What the map shows for a municipality in the selected mode. */
export function stateIn(entry: MunicipalityIndicator | undefined, mode: ClassMode): TrendState | StatusState {
  switch (mode) {
    case "status": return statusState(entry);
    case "trend": return trendState(entry);
  }
}

/** Legend order. */
export const TREND_STATES: TrendState[] = [
  "improving",
  "worsening",
  "stable",
  "no_clear_direction",
  "insufficient",
];

/**
 * Trend colors, without red (cancer spec, section 11.1): blue-green and amber stay
 * apart for the common color-vision deficiencies; the grays differ in lightness.
 * Each is a theme token of shared/theme.css, so static documents follow the theme
 * without JavaScript; the map resolves them when it paints.
 */
export const TREND_COLORS: Record<TrendState, string> = {
  improving: "var(--trend-improving)",
  worsening: "var(--trend-worsening)",
  stable: "var(--trend-stable)",
  no_clear_direction: "var(--trend-no-clear-direction)",
  insufficient: "var(--insufficient)",
};

/** "Dado insuficiente" keeps its gray dots in both themes, so it never reads as a plain fill. */
export const INSUFFICIENT_DOTS = { color: "var(--insufficient-dots)", spacing: 6, radius: 1 };

/** The dotted fill as CSS, for the legend swatch. */
export const INSUFFICIENT_CSS =
  `radial-gradient(circle, ${INSUFFICIENT_DOTS.color} ${INSUFFICIENT_DOTS.radius}px, ` +
  `transparent ${INSUFFICIENT_DOTS.radius + 0.5}px) ` +
  `0 0 / ${INSUFFICIENT_DOTS.spacing}px ${INSUFFICIENT_DOTS.spacing}px, ${TREND_COLORS.insufficient}`;

/**
 * Band C gets diagonal hatching on the treatment indicator only (cancer
 * spec, section 11.1), drawn over the class color so the class still shows. Each stripe is a dark
 * line beside a light one, the same in both themes: whatever the class, one of the
 * two stands out. `tile` is the side of the square the map repeats, in px; the
 * widths are measured across the lines.
 */
export const HATCH = {
  tile: 8,
  lines: [
    { color: "var(--quality-hatch)", width: 1.25 },
    { color: "var(--quality-hatch-edge)", width: 1 },
  ],
};

/** The hatching as CSS, over a class color, with the lines as far apart as on the map. */
export function hatchCss(color: string): string {
  const [dark, light] = HATCH.lines;
  const end = dark!.width + light!.width;
  const period = (HATCH.tile / Math.SQRT2).toFixed(3);
  return `repeating-linear-gradient(135deg, ${dark!.color} 0 ${dark!.width}px, ` +
    `${light!.color} ${dark!.width}px ${end}px, transparent ${end}px ${period}px), ${color}`;
}

/** The hatched fill as CSS, for the legend swatch, over the most common class. */
export const HATCH_CSS = hatchCss(TREND_COLORS.no_clear_direction);

/** The approved warning of band C (cancer spec, section 6.3). */
export const QUALITY_WARNING =
  "Muitos casos estão sem informação de tratamento; o resultado pode não representar toda a situação.";

/**
 * Whether a municipality is hatched: band C, with a class in the selected mode. A
 * municipality with "dado insuficiente" keeps only its dots, so the two
 * textures never overlap.
 */
export function isHatched(entry: MunicipalityIndicator | undefined, mode: ClassMode): boolean {
  return entry?.quality_band === "C" && stateIn(entry, mode) !== "insufficient";
}

export function qualityPeriodText(period: Period): string | null {
  return period.quality_years ? `${period.quality_years[0]}–${period.quality_years[1]}` : null;
}

/** "Faixa C (37,2% sem informação de tratamento)", for the tooltip and the table. */
export function qualityText(quality: UfQuality | undefined): string {
  if (!quality?.band) return "—";
  return `Faixa ${quality.band} (${formatPercent(quality.without_treatment_info)} sem informação de tratamento)`;
}

/** The quality of a municipality's UF, looked up by the UF part of its code. */
export function ufQuality(layer: Pick<IndicatorLayer, "quality">, code: string): UfQuality | undefined {
  return layer.quality?.[code.slice(0, 2)];
}

/** The swatch of a legend entry: a plain color, or the dots of "dado insuficiente". */
export function trendSwatch(state: TrendState): string {
  return state === "insufficient" ? INSUFFICIENT_CSS : TREND_COLORS[state];
}

export const TREND_LABELS: Record<TrendState, string> = {
  improving: "Melhorando",
  worsening: "Piorando",
  stable: "Estável",
  no_clear_direction: "Sem direção clara",
  insufficient: "Dado insuficiente",
};

export interface IndicatorText {
  /** Available modes by cancer type; the first is the default: the Situação wherever there is one (ADR 11). */
  modes: Record<string, readonly MapMode[]>;
  name: string;
  /** The name where space is short, as in the filter summary on a phone. */
  shortName: string;
  unit: 'percent' | 'ratio' | 'rate';
  valueLabel: string;
  hasTreatmentQuality: boolean;
  /** What the map answers in "Como está hoje", as its title; mortality has no Situação to ask about. */
  question?: string;
  /** The phrase of a municipality around its figure; `goal` closes it where the Situação applies. */
  phrase: { before: string; after: string; goal?: string };
  /** Why a municipality shows the data of its region. */
  regionReason: string;
  /** The Situação: its goal, the name and the range of the class that reaches it, and what the percentages count. */
  status?: { goal: string; reached: string; reachedRange: string; measure: string };
  /** What takes the place of the Tendência in an indicator that never has one. */
  withoutTrend?: string;
  /** What "melhorando" and "piorando" mean for this indicator. */
  improving: string;
  worsening: string;
}

export const INDICATORS: Record<string, IndicatorText> = {
  within_60_days: {
    modes: {
      all: ["status", "trend", "treatment_flow"], breast: ["status", "trend", "treatment_flow"],
      cervix: ["status", "trend", "treatment_flow"], prostate: ["trend", "treatment_flow"],
      colorectal: ["status", "trend", "treatment_flow"], lung: ["status", "trend", "treatment_flow"],
    },
    name: "Até 60 dias para começar o tratamento",
    shortName: 'Até 60 dias',
    unit: 'percent', valueLabel: 'Em até 60 dias', hasTreatmentQuality: true,
    question: "Dos casos tratados, quantos começaram em até 60 dias?",
    phrase: { before: "", after: " dos casos começaram o tratamento em até 60 dias.", goal: " A lei garante esse prazo a todos." },
    regionReason: "Poucos casos no seu município.",
    status: { goal: '100%', reached: '100% no prazo', reachedRange: '100%', measure: 'dos casos tratados com quimioterapia ou radioterapia começaram em até 60 dias' },
    improving: "mais casos passaram a começar o tratamento em até 60 dias.",
    worsening: "menos casos passaram a começar o tratamento em até 60 dias.",
  },
  hpv: {
    modes: { all: ['status'], cervix: ['status'] },
    name: 'Cobertura da vacina HPV (9–14 anos)',
    shortName: 'Vacina HPV',
    unit: 'percent', valueLabel: 'Cobertura HPV (9–14 anos)', hasTreatmentQuality: false,
    question: "Quantas crianças e adolescentes tomaram a vacina contra o HPV?",
    phrase: { before: "", after: " das crianças e adolescentes de 9 a 14 anos receberam a vacina.", goal: " A meta é 90%." },
    // Also true of a municipality created after the Censo, which has no population of its own in it.
    regionReason: "O Censo 2022 não tem população suficiente de 9 a 14 anos no seu município.",
    status: { goal: '90%', reached: 'Atingiu a meta (90%)', reachedRange: '90% ou mais', measure: 'de cobertura da vacina' },
    withoutTrend: SHORT_SERIES,
    improving: '', worsening: '',
  },
  cytopathology: {
    modes: { all: ['status', 'trend'], cervix: ['status', 'trend'] },
    name: 'Papanicolau (25–64 anos; série até 2025)',
    shortName: 'Papanicolau',
    unit: 'ratio', valueLabel: 'Exames feitos, dos esperados (25–64 anos)', hasTreatmentQuality: false,
    question: "Dos Papanicolaus esperados, quantos foram feitos?",
    phrase: { before: "Foram feitos ", after: " dos exames esperados." },
    regionReason: "Poucos exames no seu município.",
    status: { goal: '100%', reached: '100% ou mais', reachedRange: '100% ou mais', measure: 'dos exames esperados' },
    improving: 'a razão de Papanicolaus aumentou; a transição para DNA-HPV exige cautela na leitura.',
    worsening: 'a razão de exames diminuiu; menos Papanicolaus não quer dizer menos cuidado com a transição para DNA-HPV.',
  },

  mammography: {
    modes: { all: ['status', 'trend'], breast: ['status', 'trend'] },
    name: 'Mamografias de rastreamento (50–69 anos)',
    shortName: 'Mamografias',
    unit: 'ratio', valueLabel: 'Mamografias feitas, das esperadas (50–69 anos)', hasTreatmentQuality: false,
    question: "Das mamografias esperadas, quantas foram feitas?",
    phrase: { before: "Foram feitas ", after: " das mamografias esperadas." },
    regionReason: "Poucos exames no seu município.",
    status: { goal: '100%', reached: '100% ou mais', reachedRange: '100% ou mais', measure: 'das mamografias esperadas' },
    improving: 'a razão de mamografias de rastreamento aumentou.',
    worsening: 'a razão de mamografias de rastreamento diminuiu.',
  },
  mortality: {
    modes: { all: ['trend'], breast: ['trend'], cervix: ['trend'], prostate: ['trend'], colorectal: ['trend'], lung: ['trend'] },
    name: 'Tendência da mortalidade padronizada por idade',
    shortName: 'Mortalidade',
    unit: 'rate', valueLabel: 'Taxa por 100 mil', hasTreatmentQuality: false,
    phrase: { before: "Taxa de mortalidade padronizada por idade: ", after: "." },
    regionReason: "Poucos óbitos no seu município.",
    improving: 'a taxa de mortalidade padronizada por idade diminuiu.',
    worsening: 'a taxa de mortalidade padronizada por idade aumentou.',
  },
};

/** The same option label and availability for static rendering and selection changes. */
export function mapOption(indicator: string, cancerType: string, mode: MapMode, pending = false): { label: string; disabled: boolean } {
  const text = INDICATORS[indicator]!;
  const modes = text.modes[cancerType];
  const disabled = !modes?.includes(mode);
  const reason = !modes ? "não se aplica a este tipo de câncer" : "modo indisponível para este indicador e tipo";
  const label = `${text.name} · ${MODE_LABELS[mode]}${disabled ? ` — ${reason}` : ""}`;
  return { label: label + (pending ? ' — dados ainda não disponíveis' : ''), disabled: disabled || pending };
}

/** A Leitura in its selector. The Fluxo de tratamento names the only indicator that has it, wherever it is disabled. */
export function readingOptionLabel(indicator: string, mode: MapMode): string {
  const has = ({ modes }: IndicatorText) => Object.values(modes).flat().includes(mode);
  if (mode !== "treatment_flow" || has(INDICATORS[indicator]!)) return MODE_LABELS[mode];
  return `${MODE_LABELS[mode]} — Disponível no indicador ${Object.values(INDICATORS).find(has)!.shortName}.`;
}

/** The cancer types of the selector, in its order; "all" is the default view (cancer spec, section 3). */
export const CANCER_TYPES: Record<string, string> = {
  all: "Todos os cânceres",
  breast: "Mama",
  cervix: "Colo do útero",
  prostate: "Próstata",
  colorectal: "Colorretal",
  lung: "Pulmão",
};

/** "Todos os cânceres": its definition changes between axes (cancer spec, section 5). */
export const ALL_CANCERS = "all";

export const DEFAULT_CANCER_TYPE = ALL_CANCERS;

/** The approved note of "Todos os cânceres", beside the selector of the map and in "Entenda este número" (cancer spec, section 11.2). */
export const ALL_CANCERS_NOTE =
  "Cada eixo usa os registros adequados ao seu indicador. No tratamento, excluímos alguns tipos " +
  "com informação incompleta. Por isso, 'Todos os cânceres' não reúne exatamente os mesmos tipos em todos os eixos.";

/**
 * The fixed caveat of a cancer type without Situação (cancer spec, sections 5 and 6.3):
 * in prostate cancer, active surveillance is correct care.
 */
export const NO_STATUS_NOTE =
  "Na próstata, acompanhar o câncer antes de tratar (vigilância ativa) pode ser a conduta correta. " +
  "Por isso, começar o tratamento depois de 60 dias não indica, sozinho, falta de acesso, e este " +
  "indicador não é comparado ao prazo da lei: o mapa mostra só a Tendência.";

export function noStatusNote(layer: Pick<IndicatorLayer, 'has_status'> & { indicator?: string }): string {
  if (layer.has_status) return '';
  return layer.indicator === 'mortality' ? 'A mortalidade tem só Tendência, sem Situação: “Como está hoje” não está disponível, para não comparar taxas entre municípios. A Tendência do Brasil aparece como contexto na ficha.' : NO_STATUS_NOTE;
}

/** The notes shown beside the cancer type selector for a layer. The Deslocamento has no classes to explain. */
export function cancerTypeNotes(layer: Pick<IndicatorLayer, "cancer_type" | "has_status"> & { indicator?: string }, mode?: MapMode): string[] {
  const notes: string[] = [];
  if (layer.cancer_type === ALL_CANCERS) notes.push(ALL_CANCERS_NOTE);
  if (!layer.has_status && mode !== "treatment_flow") notes.push(noStatusNote(layer));
  if (layer.indicator === 'hpv') notes.push('No HPV, a série curta e a mudança para dose única em 2024 ainda não permitem calcular a Tendência.');
  return notes;
}

/** One line per legend entry; "estável" and "sem direção clara" are the approved texts. */
export function trendDescriptions(indicator: IndicatorText): Record<TrendState, string> {
  return {
    improving: indicator.improving,
    worsening: indicator.worsening,
    stable: "quase não mudou, menos de 1% por ano em relação ao próprio valor.",
    no_clear_direction: "pode ter subido ou caído; os dados não bastam para dizer.",
    insufficient: "poucos casos no município e na sua região para dizer a direção.",
  };
}

/**
 * A municipality below the minimum shows its immediate region, with the region's
 * color. The public reads the region as "toda a região de X" (GLOSSARY.md).
 */
export const REGION_NOTE =
  "Municípios com poucos casos mostram o dado do município somado ao dos vizinhos, com a mesma cor.";

/** The name of a municipality's immediate region, as IBGE names it. */
export function immediateRegionName(
  place: MunicipalityListing["municipalities"][number] | undefined,
  listing: MunicipalityListing,
): string | undefined {
  return place && listing.immediate_regions[place.immediate_region];
}

const percent = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

export function formatPercent(value: number | null): string {
  return value === null ? "—" : `${percent.format(value)}%`;
}

const ratio = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatIndicatorValue(indicator: string, value: number | null): string {
  if (INDICATORS[indicator]?.unit === 'rate') return value === null ? '—' : `${ratio.format(value)} por 100 mil`;
  return INDICATORS[indicator]?.unit === 'ratio' ? value === null ? '—' : ratio.format(value) : formatPercent(value);
}

export function trendPeriodText(period: Period): string {
  if (!period.trend.length) return '';
  return `${period.trend[0]}–${period.trend[1]}`;
}


/** The Leituras of the map. Code that depends on one covers them all, so the type check reports a new one it does not treat. */
export type MapMode = ClassMode | "treatment_flow";
/** The Leituras that give each municipality a class; the Deslocamento gives it a band of distance, from its own documents. */
export type ClassMode = "trend" | "status";
/** The name of each Leitura, in the order of its selector. */
export const MODE_LABELS: Record<MapMode, string> = { status: "Como está hoje", trend: "Tendência", treatment_flow: "Deslocamento para tratamento" };
/** The fixed classes of the Situação: cuts at 25%, 50% and the Referência (common spec, section 9). */
export type StatusClass = "below_25" | "from_25_to_50" | "from_50_to_reference" | "reached";
export type StatusState = StatusClass | "insufficient";
/** Legend order. */
export const STATUS_STATES: StatusState[] = ["below_25", "from_25_to_50", "from_50_to_reference", "reached", "insufficient"];
export const STATUS_COLORS: Record<StatusState, string> = {
  below_25: "var(--status-below-25)",
  from_25_to_50: "var(--status-from-25-to-50)",
  from_50_to_reference: "var(--status-from-50-to-reference)",
  reached: "var(--status-reached)",
  insufficient: TREND_COLORS.insufficient,
};
/** The swatch of a Situação legend entry, as `trendSwatch` does for the Tendência. */
export function statusSwatch(state: StatusState): string {
  return state === "insufficient" ? INSUFFICIENT_CSS : STATUS_COLORS[state];
}

/** The same class names in the map, the List, the legend and the panel. */
export function statusLabels(indicator: string): Record<StatusState, string> {
  return {
    below_25: "Menos de 25%",
    from_25_to_50: "25% a 50%",
    from_50_to_reference: "50% até a meta",
    reached: INDICATORS[indicator]?.status?.reached ?? "Atingiu a meta",
    insufficient: "Dado insuficiente",
  };
}

/** One line per legend entry of the Situação, on the scale of the indicator. */
export function statusDescriptions(indicator: string): Record<StatusState, string> {
  const { goal, reachedRange, measure } = INDICATORS[indicator]?.status ?? { goal: "100%", reachedRange: "100% ou mais", measure: "da Referência" };
  return {
    below_25: `menos de 25% ${measure}.`,
    from_25_to_50: `de 25% a menos de 50% ${measure}.`,
    from_50_to_reference: `de 50% a menos de ${goal} ${measure}.`,
    reached: `${reachedRange} ${measure}.`,
    insufficient: "poucos casos no município e na sua região para calcular a Situação.",
  };
}

/**
 * What the filters leave out in each Leitura: a neutral of its own, because a class under a veil reads as another one.
 * The Tendência has two grays among its classes, and its neutral stands between them.
 */
export const DIMMED_COLORS: Record<MapMode, string> = {
  status: "var(--dimmed)", trend: "var(--trend-dimmed)", treatment_flow: "var(--dimmed)",
};

/** The arrows of the Fluxo de tratamento: a neutral color and its outline, which stand for no class. */
export const FLOW_COLORS = { arrow: "var(--flow-arrow)", edge: "var(--flow-arrow-edge)" };

/** The points of the municipalities with a qualified service: a blue that no band has, and its outline. */
export const SERVICE_COLORS = { point: "var(--service)", edge: "var(--service-edge)" };

export const STATUS_LEGEND = "A cor mostra a porcentagem alcançada. Não é um ranking entre municípios.";

/** Smoking has no percentage to complete: its Situação has only these two classes (common spec, section 9; cancer spec, section 9). */
export type SmokingStatus = "reached" | "above_reference";
export const SMOKING_STATUS_LABELS: Record<SmokingStatus, string> = { reached: "Atingiu a meta", above_reference: "Acima da meta" };
