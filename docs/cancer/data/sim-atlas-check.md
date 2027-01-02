# Conferência do SIM com o Atlas do INCA

> Leitura curta. A [versão completa](https://github.com/kvojps/brazil-cancer-map/blob/11fd03c47e1ce09b9a2ccb873ccc75da1ccb304f/docs/data/sim-atlas-check.md), com a leitura do Atlas, as faixas de idade e a comparação das populações padrão e das fontes que redistribuem causas, está no commit `11fd03c`.

Sustenta a padronização por Segi/Doll com 80+ e a tolerância de ±3% da validação do SIM. `pipeline/sources/cancer/sim/official-figures.json` guarda a amostra que o pipeline compara a cada execução. O método está em [`/metodologia/#mortalidade`](https://brazil-cancer-map.kvojps.workers.dev/metodologia/#mortalidade).

**Data:** pesquisa de 02/11/2026, com o SIM de 2022 a 2024, a população `POPSBR22–24` e o TabNet de 2014–2024. Resultado com o código do pipeline em 03/11/2026, mantido na carga completa de 04/11/2026 e na de 27/12/2026, com o SIM de 2014 a 2025. Conferência de 2025 em 28/12/2026.

## Resultado

Alvo: tabela 2 de *Controle do câncer do colo do útero no Brasil: dados e números 2025* (INCA; [cópia do PDF](https://colposcopia.org.br/wp-content/uploads/2025/05/Controle-do-cancer-do-colo-do-utero_completo.pdf), [arquivada](https://web.archive.org/web/2025/https://colposcopia.org.br/wp-content/uploads/2025/05/Controle-do-cancer-do-colo-do-utero_completo.pdf)), com taxas do Atlas "ajustadas pela população mundial padrão". Recorte: C53, mulheres, por residência, 2022.

| Área | Óbitos Atlas | Óbitos SIM | Taxa Atlas | Taxa do pipeline | Diferença |
|---|---:|---:|---:|---:|---:|
| Brasil | 6.983 | 6.983 | 4,79 | 4,748142 | −0,9% |
| Minas Gerais | 466 | 466 | 2,97 | 2,938138 | −1,1% |
| Rio de Janeiro | 543 | 543 | 4,22 | 4,211732 | −0,2% |
| Pará | 417 | 417 | 9,11 | 8,919279 | −2,1% |
| São Paulo | 1.107 | 1.107 | 3,25 | 3,272509 | +0,7% |

- **As contagens batem exatamente.** O INCA usa só C53, sem C55, por residência. O TabNet confirma: 6.983 óbitos por C53 em 2022, mais 1.927 por C55 (extração de 02/12/2025).
- **As taxas ficam a cerca de 1%, e a diferença vem do denominador.** A taxa bruta do INCA implica ~109,1 milhões de mulheres em 2022, contra 107,9 milhões na `POPSVS` revista. Esse denominador, da taxa publicada em 2025, foi inferido, sem leitura da fonte. O Atlas atual já usa a mesma população do pipeline (abaixo).
- **Por isso a tolerância é de ±3%**, relativa à taxa oficial, e contagem diferente bloqueia a publicação. Esta amostra é só do C53 em 2022; a de 2025 está abaixo.
- **Só Segi/Doll reproduz o nível do INCA:** 4,75 por 100 mil no Brasil, contra 5,27 com a população padrão da OMS 2000–2025. Agrupar a idade em faixas quinquenais ou nas do Atlas de 2002 muda a taxa do Brasil de 2022 em no máximo 0,02 por 100 mil. Nas UFs, em 2025, o efeito passa um pouco disso (abaixo).
- **O Atlas On-line usa Segi/Doll com 80+:** a tabela "População Mundial" dos dados abertos, consultada em 28/12/2026, tem os mesmos pesos, somados em faixas de dez anos a partir dos 20, com 1.000 em 80+.

## SIM 2025: confere com os dados abertos do Atlas

O Atlas já publica 2025. Em 27/12/2026 o endereço antigo (`mortalidade.inca.gov.br`) respondia HTTP 503. Em 28/12/2026 esse endereço continuava fora, mas o Atlas estava no ar em [outro](https://www.inca.gov.br/dados/atlas.html). O painel exige CAPTCHA e não foi lido. A conferência usa os [dados abertos do Atlas](https://www.inca.gov.br/dados/portal/dataset/atlas-mortalidade), consultados pela API pública do portal: óbitos, população e população padrão.

Recorte: C53, mulheres, por residência, 2025.

| Área | Óbitos Atlas | Óbitos SIM | Taxa com os dados do Atlas | Taxa do pipeline | Diferença |
|---|---:|---:|---:|---:|---:|
| Brasil | 7.500 | 7.500 | 4,82 | 4,805661 | −0,3% |
| Minas Gerais | 538 | 538 | 3,27 | 3,247233 | −0,7% |
| Rio de Janeiro | 657 | 657 | 4,92 | 4,884769 | −0,7% |
| Pará | 438 | 438 | 8,74 | 8,770520 | +0,3% |
| São Paulo | 1.159 | 1.159 | 3,29 | 3,258516 | −1,0% |

- **A taxa do Atlas foi calculada aqui**, com os óbitos, a população e os pesos dos dados abertos. Não é uma taxa lida no painel. A diferença, relativa à taxa do Atlas com duas casas, vem só do agrupamento das idades: a população padrão do Atlas agrupa em faixas de dez anos a partir dos 20, e o pipeline usa faixas de cinco. Com faixas de cinco anos, as taxas são iguais.
- **O denominador é o mesmo.** Com a população atual do Atlas, a taxa de 2022 do Brasil, em faixas de cinco anos, também dá 4,748142, igual à do pipeline. Por isso a comparação de taxas de 2025 testa a leitura e o cálculo, e não o denominador. A tabela de 2022 acima usa a taxa publicada antes, com outra população.
- **Colo, mama e próstata:** óbitos iguais no Brasil e nas 27 UFs.
- **Pulmão e colorretal:** o SIM tem 1 e 2 óbitos a mais no Brasil, com sexo ignorado, que o Atlas não conta na tabela por sexo.
- **Todos**, sem o C44: 260.840 óbitos no SIM contra 259.537 no Atlas. Os 1.303 a mais no SIM vêm de:
  - 1.109 em C77–C80: o Atlas não lista C77–C79 e só parte desses óbitos aparece a mais em C80;
  - 181 em códigos hematológicos (C82–C96);
  - 13 com sexo ignorado.

  Em Roraima, a taxa de "Todos" difere 3,6% da do Atlas, acima da tolerância. Por isso esse tipo não entra na amostra que bloqueia.
- **C54 e C55** no Brasil também são iguais: 3.102 e 1.774. As contagens de C53, C54 e C55 já batiam com o TabNet em 27/12/2026.

As cinco linhas da tabela entraram em `official-figures.json` e bloqueiam a publicação, como as de 2022.

## C26: digestivo mal definido

Nenhuma fonte oficial redistribui o C26, e o projeto também não ([ADR 9](../../adr/0009-c55-redistribution-cervix-only.md)). Medido no TabNet, 2014–2024:

- o C26 representa **5,0–5,9% dos óbitos digestivos** (C15–C26) em todos os anos;
- redistribuí-lo aumentaria o colorretal em cerca de 5% no Brasil, de 0,4% no ES a 7,6% no PI em 2024;
- a tendência quase não muda: +4,56% contra +4,51% ao ano nas contagens.

O número de 10,1% em [`quality-by-state.md`](quality-by-state.md) usa outro denominador, só colorretal, estômago e o próprio C26. Vale o de 5,0–5,9%.

**R00–R99 e C76–C80** também não são redistribuídos pelo INCA, pelo SIM/TabNet nem pelo Plano de Dant. Parte da literatura redistribui ([`c55-validation.md`](c55-validation.md#literatura)). As R00–R99 são 4,5–5,3% de todos os óbitos e caem devagar, então o viés na tendência é pequeno e uniforme.

## Método

Taxa padronizada pela população mundial de Segi (1960), modificada por Doll et al. (1966), com as duas últimas faixas somadas em 80+ = 1.000, porque a população do MS/SVS termina em 80+. Os pesos foram conferidos na tabela 1 da [OMS (Ahmad et al., 2001)](https://cdn.who.int/media/docs/default-source/gho-documents/global-health-estimates/gpe_discussion_paper_series_paper31_2001_age_standardization_rates.pdf). Fontes do método do INCA: [Atlas On-line](https://www.inca.gov.br/dados/atlas.html) (até 2026 em `mortalidade.inca.gov.br`) e [*Atlas de mortalidade por câncer no Brasil 1979–1999*](https://ninho.inca.gov.br/jspui/bitstream/123456789/8977/1/Atlas%20de%20mortalidade%20por%20c%c3%a2ncer%20no%20Brasil%201979-1999%20-%202002.pdf). Contagens do [TabNet SIM CID-10](http://tabnet.datasus.gov.br/cgi/deftohtm.exe?sim/cnv/obt10uf.def). Os scripts exploratórios não fazem parte do repositório.
