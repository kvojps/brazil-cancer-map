# Versão de dados rastreável: data-2026-12-25

Sustenta a Versão de dados `data-2026-12-25`, com as quatro classes da Situação e o até 60 dias somado em três anos ([#91](https://github.com/kvojps/brazil-cancer-map/issues/91)). A prova da versão anterior está em [`data-2026-11-06`](traceable-version.md).

**Data:** preparada e conferida em 25/12/2026. A [Release `data-2026-12-25`](https://github.com/kvojps/brazil-cancer-map/releases/tag/data-2026-12-25) foi publicada com autorização do mantenedor em 26/12/2026, às 02:12:32 UTC. Os 27 assets baixados do endereço público têm os mesmos checksums dos preparados.

## Resultado

**Os assets publicados restauram e recalculam os JSON do site: 48 arquivos, zero diferenças.**

- **Assets:** 27 arquivos, 202.754.277 bytes: 18 tabelas CSV/Parquet e nove `state-*.tar.gz`, todos abaixo de 2 GiB. O manifesto registra `pipeline_version: 0.1.0+e8005ef`.
- **Mesmos insumos da versão anterior:** o estado partiu dos assets públicos de `data-2026-11-06`, com os checksums conferidos, e das 26 páginas TabNet e da lista do IBGE usadas naquela publicação. Dos 106 arquivos, 87 têm o mesmo SHA-256 depois do recálculo, inclusive todos os extratos (casos, mamografias, citopatológicos, óbitos, população, HPV, Vigitel, estabelecimentos e malha). Os outros 19 são resultados de cálculo. Não houve download das Fontes.
- **Recálculo:** as dez `source`s passaram por `compute`, `validate` e `export` no commit `685001a`. Depois, só o HPV foi recalculado, no commit gerador, para corrigir o texto de `denominator_note`. Contra a preparação anterior, só mudaram esse texto e `pipeline_version`, em 4 arquivos.
- **Restauração:** `restore-release` em CSV e em Parquet, em pastas separadas, reproduziu os mesmos JSON, com tipos numéricos e `pipeline_version`.
- **Recálculo só com os assets:** em outro clone do commit gerador, sem `data/raw/`, `restore-state` e as dez `source`s deram zero diferenças. O estado agora inclui as páginas TabNet e a lista do IBGE, então `mesh` e `painel` dispensam os insumos externos que `data-2026-11-06` exigia.
- **Conferência independente:** o [trecho do guia do pesquisador](../../reproducibility.md#campos-da-situação-e-do-até-60-dias) refaz soma, margem e % sem informação a partir das contagens, sem usar o código do pipeline: 33.426 leituras, zero diferenças.

## Diferenças para data-2026-11-06

Mudaram 40 dos 48 arquivos, só nestes campos:

- `status`, em todos os Indicadores com Situação;
- `value`, `without_treatment_info`, `value_years`, `ci_low` e `ci_high`, no até 60 dias;
- `denominator_note`, no HPV do município criado depois do Censo 2022, que agora diz “toda a região”;
- a descrição do período do até 60 dias e `pipeline_version`.

Tendência, origem, faixa A/B/C, séries anuais, mortalidade, casos estimados e onde se tratar são iguais. Nos exames, no HPV e no tabagismo, os valores são iguais e só a classe mudou.

| Municípios por classe | Menos de 25% | 25% a 50% | 50% até a meta | Atingiu a meta | Sem Situação |
|---|---:|---:|---:|---:|---:|
| Até 60 dias × Todos | 444 | 4.110 | 944 | 0 | 73 |
| Mamografia | 3.575 | 1.600 | 362 | 29 | 5 |
| Citopatológico | 1.320 | 2.327 | 1.815 | 109 | 0 |
| HPV | 0 | 49 | 3.114 | 2.408 | 0 |

**Conteúdo sensível:** `state-vigitel.tar.gz` traz `interviews.parquet`, com registros individuais sem identificadores diretos, igual ao já publicado. A autorização é pedida a cada publicação. O estado HPV traz só `official.json` e `census.parquet`. Extratos de pacientes e a auditoria HPV ficam fora.

## Registros preservados

- [`data-2026-12-25-sha256.txt`](data-2026-12-25-sha256.txt): checksums dos bytes baixados da Release.
- [`data-2026-12-25-prepared-sha256.txt`](data-2026-12-25-prepared-sha256.txt): checksums dos 27 assets preparados.
- [`data-2026-12-25-inputs-sha256.txt`](data-2026-12-25-inputs-sha256.txt): checksums dos 87 arquivos de estado iguais aos da versão anterior.
- [`data-2026-12-25-verification.json`](data-2026-12-25-verification.json): membros dos arquivos de estado, arquivos recalculados e resultados.

## Método

Dois clones limpos do commit gerador `e8005ef`, com `uv sync --locked` e `npm ci --prefix pipeline`: o primeiro partiu do estado da preparação anterior, recalculou o HPV e gerou os assets, e o segundo os restaurou e recalculou. A comparação é de conteúdo JSON, com os tipos e sem depender da ordem das chaves. Os comandos estão no [guia de atualização](../../data-update.md) e no [guia do pesquisador](../../reproducibility.md).
