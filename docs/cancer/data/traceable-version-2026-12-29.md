# Versão de dados rastreável: data-2026-12-29

Sustenta a Versão de dados com o Deslocamento e o serviço habilitado mais próximo ([#136](https://github.com/kvojps/brazil-cancer-map/issues/136)). A prova da versão anterior está em [`data-2026-12-28`](traceable-version-2026-12-28.md).

**Data:** preparada e conferida em 29/12/2026. A [Release `data-2026-12-29`](https://github.com/kvojps/brazil-cancer-map/releases/tag/data-2026-12-29) foi publicada com autorização do mantenedor em 30/12/2026, às 01:33:41 UTC. Os 31 assets baixados do endereço público têm os mesmos checksums dos preparados.

## Resultado

**Os assets publicados restauram e recalculam os JSON do site: 55 arquivos, zero diferenças.**

- **Assets:** 31 arquivos, 229.601.215 bytes: 22 tabelas CSV/Parquet e nove `state-*.tar.gz`, todos abaixo de 2 GiB. O manifesto registra `pipeline_version: 0.1.0+884d5cf`.
- **Recálculo:** em um clone limpo do commit gerador, as dez `source`s passaram por `compute`, `validate` e `export` a partir de uma pasta de JSON vazia e chegaram aos JSON commitados.
- **Restauração:** `restore-release` em CSV e em Parquet reproduziu os mesmos JSON.
- **Recálculo só com os assets, sem rede:** em outro clone, sem `data/raw/`, sem os JSON do Deslocamento e do serviço mais próximo e sem os resultados calculados do estado, as dez `source`s refizeram tudo com zero diferenças.
- **Conferência independente:** os trechos do guia do pesquisador, sem o código do pipeline, refazem o [até 60 dias](../../reproducibility.md#campos-da-situação-e-do-até-60-dias) (33.426 leituras) e o [Fluxo com o Deslocamento](../../reproducibility.md#fluxo-de-tratamento) (3.417 origens), com zero diferenças.
- **Filtros:** o trecho [Repetir os filtros](../../reproducibility.md#repetir-os-filtros-do-deslocamento) deu, só com as tabelas, os mesmos municípios que os JSON em 162 combinações: 27 UFs, três Tipos de câncer e dois grupos de faixas, sempre sem serviço a até 50 km.

## Diferenças para data-2026-12-28

- **Novo:** `nearest_services.json`, com as tabelas `nearest_services.csv` e `.parquet`.
- **Mudaram:** os seis `treatment_flow/<tipo>.json`, só com campos novos (`typical_distance_km`, `distance_band`, `distance_km` e `volume_band`), e o `pipeline_version` do manifesto. Sem esses campos, os seis são iguais aos anteriores.
- **Iguais:** os outros 47 JSON.
- **Tabelas:** todas ganharam a coluna `uf`, no fim, preenchida nas linhas de município ou de Região imediata.

**Insumos:** nenhuma extração nova. O estado de oito `source`s vem dos assets de `data-2026-12-28`, conferidos por SHA-256. O de `painel` acrescenta `centers.geojson` e `region_centers.json`, e o de `cnes`, `nearest_services.json`. As contagens e os estabelecimentos são os mesmos, byte a byte.

## Conteúdo sensível

- `state-vigitel.tar.gz` traz registros individuais sem identificadores diretos, iguais aos já publicados. A autorização é pedida a cada publicação.
- `state-painel.tar.gz` traz `treatment_flows.parquet`, com contagens menores que 10, igual ao já publicado.
- As tabelas do Deslocamento trazem só porcentagens, distâncias e faixas, sem nenhuma contagem. A limitação sobre contagens dedutíveis continua a da [versão anterior](traceable-version-2026-12-28.md).
- O estado HPV traz só `official.json` e `census.parquet`.

## Registros e método

Os checksums dos 31 assets, conferidos nos bytes baixados do endereço público, estão em [`data-2026-12-29-sha256.txt`](data-2026-12-29-sha256.txt). Reempacotar o estado muda os bytes dos `state-*.tar.gz`, mas não o conteúdo.

Foram usados dois clones do commit gerador `884d5cf`, com `uv sync --locked` e `npm ci --prefix pipeline`, e os cálculos rodaram sem acesso à rede. A comparação é de conteúdo JSON, com os tipos e sem depender da ordem das chaves. Os comandos estão no [guia de atualização](../../data-update.md) e no [guia do pesquisador](../../reproducibility.md).
