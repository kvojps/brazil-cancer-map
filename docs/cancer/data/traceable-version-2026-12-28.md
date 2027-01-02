# Versão de dados rastreável: data-2026-12-28

Sustenta a Versão de dados `data-2026-12-28`, com o Fluxo de tratamento, a mortalidade até 2025 e a população de 2025 revista ([#100](https://github.com/kvojps/brazil-cancer-map/issues/100)). A prova da versão anterior está em [`data-2026-12-25`](traceable-version-2026-12-25.md).

**Data:** preparada e conferida em 28/12/2026. A [Release `data-2026-12-28`](https://github.com/kvojps/brazil-cancer-map/releases/tag/data-2026-12-28) foi publicada com autorização do mantenedor em 28/12/2026, às 14:20:55 UTC. Os 29 assets baixados do endereço público têm os mesmos checksums dos preparados.

## Resultado

**Os assets publicados restauram e recalculam os JSON do site: 54 arquivos, zero diferenças.**

- **Assets:** 29 arquivos, 225.877.141 bytes: 20 tabelas CSV/Parquet e nove `state-*.tar.gz`, todos abaixo de 2 GiB. O manifesto registra `pipeline_version: 0.1.0+140d07d`.
- **Recálculo:** em um clone limpo do commit gerador, as dez `source`s passaram por `compute`, `validate` e `export` a partir de uma pasta de JSON vazia e chegaram aos JSON commitados. Nenhum arquivo do site ficou sem ser refeito.
- **Restauração:** `restore-release` em CSV e em Parquet, em pastas separadas, reproduziu os mesmos JSON, com tipos numéricos e `pipeline_version`.
- **Recálculo só com os assets:** em outro clone, sem `data/raw/`, `restore-state` e as dez `source`s deram zero diferenças.
- **Conferência independente:** os trechos do guia do pesquisador, sem o código do pipeline, refazem o [até 60 dias](../../reproducibility.md#campos-da-situação-e-do-até-60-dias) (33.426 leituras) e o [Fluxo de tratamento](../../reproducibility.md#fluxo-de-tratamento) (3.417 origens), com zero diferenças.

## Insumos

Dos 113 arquivos de estado, 95 têm o mesmo SHA-256 da Release `data-2026-12-25`, conferida pelos checksums dos bytes públicos. Os outros 18 são:

| Arquivos | Origem | Conferência |
|---|---|---|
| `popsvs/population.parquet` | POPSVS com o `POP25.dbf` revisto | De 2014 a 2024, igual à versão anterior. Em 2025, mudam 648 células de quatro municípios, sem mudar a soma. Traz também 2000–2013, que nenhum cálculo usa. |
| `sim/deaths.parquet`, `sim/extract.json` | SIM 2014–2025, extração de 28/12/2026 | As linhas de 2014 a 2024 são iguais às da versão anterior. |
| `painel/treatment_flows.parquet` | Novo `clean` dos mesmos DBC, extração de 17/10/2026 | `cases.parquet`, `months.parquet` e as páginas TabNet são iguais, byte a byte, aos da versão anterior. |
| Os outros 14 | Resultados de cálculo de SIM, SISCAN e Fluxo de tratamento | Refeitos no recálculo. |

## Diferenças para data-2026-12-25

Entraram seis arquivos, `treatment_flow/<tipo>.json`. Mudaram 38 dos 48 anteriores, só nestes pontos:

- **Mortalidade:** `value`, `trend`, `origin`, `series_id`, o ponto de 2025, os períodos e a Tendência do Brasil na mama (de estável para sem direção clara). O `adjustment_note` saiu de um município. Nenhum ponto anual de 2014 a 2024 mudou.
- **Mamografia e citopatológico:** o valor de 2025 em Aracaju, São Cristóvão, Goioerê e Moreira Sales. No citopatológico, a Situação de Aracaju subiu para `from_25_to_50`, e a de São Cristóvão desceu para `below_25`.
- **Manifesto:** períodos e extração do SIM, períodos do Fluxo e `pipeline_version`.

Até 60 dias, HPV, tabagismo, casos estimados, onde se tratar e malha são iguais.

| Municípios por origem do Fluxo | Próprio | Região imediata | Dado insuficiente | Regiões com dado |
|---|---:|---:|---:|---:|
| Todos | 1.225 | 4.273 | 73 | 494 |
| Mama | 275 | 3.860 | 1.436 | 317 |
| Colo do útero | 64 | 1.501 | 4.006 | 91 |
| Próstata | 197 | 3.498 | 1.876 | 273 |
| Colorretal | 144 | 2.646 | 2.781 | 185 |
| Pulmão | 63 | 1.518 | 3.990 | 89 |

| Mortalidade: municípios com outra Tendência | Todos | Mama | Colo do útero | Próstata | Colorretal | Pulmão |
|---|---:|---:|---:|---:|---:|---:|
| De 5.571 | 644 | 219 | 267 | 453 | 606 | 537 |

A contagem inclui os municípios que passaram a ter classe ou deixaram de ter.

**Conteúdo sensível:**

- `state-vigitel.tar.gz` traz `interviews.parquet`, com registros individuais sem identificadores diretos, igual ao já publicado. A autorização é pedida a cada publicação.
- `state-painel.tar.gz` traz, pela primeira vez, `treatment_flows.parquet`, com contagens menores que 10.
- O Contrato de dados não traz contagens do Fluxo, mas muitas podem ser deduzidas das porcentagens com o intervalo do até 60 dias: supondo conhecido o total, o número exato sai em 931 das 1.265 combinações de município e Tipo de câncer com "menos de X%". Elas já estão nos microdados abertos do DATASUS.
- O estado HPV traz só `official.json` e `census.parquet`. Extratos de pacientes e a auditoria HPV ficam fora.

## Registros preservados

- [`data-2026-12-28-prepared-sha256.txt`](data-2026-12-28-prepared-sha256.txt): checksums dos 29 assets preparados.
- [`data-2026-12-28-sha256.txt`](data-2026-12-28-sha256.txt): checksums dos bytes baixados do endereço público.
- [`data-2026-12-28-inputs-sha256.txt`](data-2026-12-28-inputs-sha256.txt): checksums dos 95 arquivos de estado iguais aos da versão anterior.
- [`data-2026-12-28-verification.json`](data-2026-12-28-verification.json): membros dos arquivos de estado, arquivos que mudaram e resultados.

## Método

Dois clones limpos do commit gerador `140d07d`, com `uv sync --locked` e `npm ci --prefix pipeline`: o primeiro recalculou o estado, e o segundo restaurou e recalculou só com os assets. O empacotador é o do commit em que os assets foram gerados, `573c27d`. A comparação é de conteúdo JSON, com os tipos e sem depender da ordem das chaves. Os comandos estão no [guia de atualização](../../data-update.md) e no [guia do pesquisador](../../reproducibility.md).
