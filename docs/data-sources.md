# Fontes de dados comuns

Referência por `source` e por Fonte: insumos, pré-requisitos, calendário, endereços, volumes, validações e limiares operacionais. **Fonte** é o provedor oficial, e `source` é a unidade do pipeline (`GLOSSARY.md`). Fórmulas, classes, Referências e ressalvas ficam em [Como calculamos](https://brazil-cancer-map.kvojps.workers.dev/metodologia/). Os comandos de atualização ficam em `docs/data-update.md`.

Este documento traz as `source`s comuns e o que vale para todas. As de cada Observatório ficam no documento dele, que só acrescenta a este ou registra uma exceção a ele: hoje, as [Fontes de dados do câncer](cancer/data-sources.md). Uma seção sem conteúdo comum aponta para lá, e a procedência abaixo vale para os dois.

**De onde vem cada informação:**

- **Validações e limiares:** lidos no código em 06/11/2026, em `pipeline/sources/` e `pipeline/shared/download.py`. A lista de `source` foi conferida com `run --list`.
- **Calendário e volumes:** listagens feitas em 02/11/2026, salvo outra data indicada. São uma foto: só uma listagem não mostra se uma regravação é rotina.
- **Resultados:** da carga real indicada em cada seção. A carga completa não foi repetida para escrever este documento.
- **Endereços:** como usados no código ou anotados na data da listagem.

## Fonte e `source`

Uma Fonte pode alimentar mais de uma `source`, e nem toda `source` gera Indicador. A ordem é a do registro em `pipeline/sources/registry.py`.

Nos comandos e nas pastas de estado, o nome leva o grupo: `common/mesh` e `common/popsvs`. Neste documento e no de cada Observatório, o nome curto, como `mesh`, indica o pacote.

| `source` | Fonte | O que gera | Indicador ou uso |
|---|---|---|---|
| `mesh` | IBGE, Malha Municipal Digital 2025 | `municipalities.topojson`, `municipalities.json` | **Nenhum Indicador.** Geometria e Região imediata. Fora do `manifest.json` |
| `popsvs` | MS/SVSA/CGIAE, estimativas POPSVS | `data/clean/common/popsvs/population.parquet`, sem arquivo para o site | **Nenhum Indicador.** Denominador de `siscan`, `siscan_cytopathology` e `sim`. Fora do `manifest.json` |

**Dependências:** as `source` de Indicador leem a malha publicada. Em `update`, escolher `common/mesh` recalcula todas as `source` juntas, e escolher `common/popsvs` inclui `cancer/siscan`, `cancer/siscan_cytopathology` e `cancer/sim` no mesmo grupo. Uma falha descarta o grupo todo.

## Calendário

| Fonte | Conferir | Publicação | Ano X fecha | Carga do que o projeto usa | Atualização típica |
|---|---|---|---|---|---|
| POPSVS | Anual | Out/nov de X, depois do DOU de agosto | Revisões ocasionais | 0,09 GB | ~5 MB |
| Malha IBGE | Só com município novo | Fev–abr de X+1 | Não se aplica | 237 MB | Manual |

Conferir uma Fonte não significa publicar um período novo. As séries anuais têm períodos explícitos no código, e uma edição nova exige revisar esses períodos, as referências oficiais e as validações.

**Datas próximas:** O POPSVS de 2026 saiu no FTP em 16/12/2026 e ainda não é usado ([`popsvs`](#popsvs)).

## Regras comuns

- **Download em `update` (lido no código):** `mesh` e `popsvs` baixam os insumos automaticamente, nos períodos configurados e respeitando o cache. Veja o [guia de atualização](data-update.md#preparar-uma-atualização).
- **Falha de validação:** nada daquela `source` é publicado, e a última versão válida fica como está (spec comum, seção 16).
- **Cache:** o baixador compara tamanho e data remotos antes de baixar de novo, com novas tentativas contra falhas.
- **FTP do DATASUS:** é lento e instável, e a carga exigiu novas tentativas. Arquivos a partir de 64 MiB descem em trechos paralelos, retomados por trecho (padrão de 4). O cliente prefere EPSV e não envia REST no primeiro trecho, porque sessões PASV do DATASUS podem travar ao negociar REST.
- **Licença:** o Decreto 8.777/2016 prevê reuso livre de bases em formato aberto, mas os datasets têm `license_id` vazio e o FTP não traz licença explícita. Conteúdo de páginas gov.br sai sob CC BY-ND 3.0. Os modelos de citação estão em [`/metodologia/#reutilizacao-e-citacao`](https://brazil-cancer-map.kvojps.workers.dev/metodologia/#reutilizacao-e-citacao).
- **Pré-requisitos gerais:** Python 3.14+, `uv` e `uv sync`. Os pré-requisitos abaixo são os próprios de cada `source`.

## `mesh`

- **Insumos:** `BR_Municipios_2025.zip` (shapefile) e a lista oficial de municípios da API de localidades do IBGE.
- **Pré-requisitos:** Node.js e `npm ci --prefix pipeline`, para o mapshaper.
- **Calendário:** a malha é fixada em 2025 e atualizada à mão só quando surgir município novo. Datas das pastas: 2022 em 28/03/2023, 2024 em 29/04/2025, 2025 em 26/03/2026.
- **Endereços:** <https://geoftp.ibge.gov.br/organizacao_do_territorio/malhas_territoriais/malhas_municipais/municipio_2025/Brasil/BR_Municipios_2025.zip> e <https://servicodados.ibge.gov.br/api/v1/localidades/municipios>.
- **Volumes:** 237 MB de ZIP. Saída de 2.403.064 bytes de TopoJSON, ~0,71 MB gzip.
- **Validações, que bloqueiam:** mesmos municípios e mesmas Regiões imediatas da lista do IBGE, e não uma contagem fixa; sem geometria vazia nem código repetido; lista e geometria iguais; TopoJSON até 1.000.000 bytes gzip.
- **Limiares operacionais:** simplificação de 1,5% dos vértices, `weighted keep-shapes`, quantização 1e5. Saem as 2 "Áreas Operacionais" (Lagoa Mirim e Lagoa dos Patos), que não têm dado de saúde.
- **Resultado:** 5.571 municípios, com Boa Esperança do Norte (MT, 510183), instalado em 2025.
- **Referências:** [IBGE, malhas territoriais](https://www.ibge.gov.br/geociencias/organizacao-do-territorio/malhas-territoriais.html).

## `popsvs`

- **Insumos:** `POPSBR00.zip` a `POPSBR25.zip`, em formato longo. Cada ZIP traz um DBF, exceto o de 2025. Quando há mais de um, o `clean` usa `POP<aa>.dbf` e aceita ao lado dele só versões anteriores datadas, `POP<aa>_<aamm>.dbf`. Qualquer outra combinação bloqueia.
- **Colunas:** `COD_MUN` (7 dígitos, o pipeline corta para 6), `ANO`, `SEXO` (1 masculino, 2 feminino), `IDADE` (0–79 e 80 para 80+), `POP`. População em 1º de julho.
- **Pré-requisitos:** nenhum além dos gerais. A leitura usa `dbfread`, sem DBC.
- **Calendário:** anual. Os arquivos de 2000–2024 foram regravados juntos em 07/01/2025, na revisão pós-Censo, e o de 2025 saiu em 29/10/2025. Em 16/12/2026 saíram a revisão do de 2025, já usada, e o de 2026, que o projeto ainda não usa.
- **Endereços:** `ftp://ftp.datasus.gov.br/dissemin/publicos/IBGE/POPSVS/` e [TabNet](http://tabnet.datasus.gov.br/cgi/deftohtm.exe?ibge/cnv/popsvs2024br.def), que recusou HTTPS e respondeu por HTTP.
- **Volumes:** ~3,4 MB por ano, 8,33 MB em 2025 (duas versões), 0,09 GB na série. Cerca de 25–27 MB por DBF descompactado.
- **Revisão de 2025:** os dados publicados usam o `POP25.dbf` de 09/11/2026, do `POPSBR25.zip` publicado em 16/12/2026. O mesmo ZIP guarda a versão anterior, `POP25_2510.dbf`, idêntica ao arquivo de 29/10/2025 usado até a Versão de dados `data-2026-12-25`. A revisão muda 648 das 902.502 células, em quatro municípios: Goioerê e Moreira Sales (PR), Aracaju e São Cristóvão (SE). Ela só redistribui a população dentro de cada par, da mesma Região imediata, então os totais das regiões, das UFs e do Brasil não mudam.
- **Armadilhas:** no arquivo de 2025 os nomes de coluna estão em minúsculas, e `idade` tem largura 5. O código só aceita arquivos até `POPSBR25` e anos até 2025, então o arquivo de 2026 exige mudar o código (`download.py` e `validate.py` em `pipeline/sources/common/popsvs/`). Ao sair uma atualização, conferir se os anos anteriores foram regravados.
- **Validações, que bloqueiam:**
  - 162 células distintas por município × ano;
  - domínios válidos de código, ano, sexo, idade e população;
  - as 27 UFs em cada ano;
  - total nacional entre 160 e 230 milhões em cada ano;
  - cada UF entre 45% e 155% do total aproximado de 2022 (`STATE_BASELINES`).
- **Consulta no código:** `pipeline.shared.statistics.population.Population.get` e `get_many` consultam município de seis dígitos, ano, sexo (1 masculino, 2 feminino) e idade, com limites inclusivos. Retornam o ano usado e a indicação de provisório. Só arquivo anual ausente permite usar o ano imediatamente anterior; município ausente gera erro, sem reconstruir sua história nem alterar o de origem. Em lote, anos anteriores ao primeiro registro municipal são omitidos; ausências posteriores e recortes incompletos geram erro.
- **Limiares operacionais:** as faixas acima são amplas para 2000–2025. Detectam cargas incompletas e duplicações, sem pretender reproduzir taxas oficiais.
- **Conferência manual** (arquivos lidos em 02/11/2026). Totais do Brasil: 2014 = 200.811.131; 2022 = 210.862.983; 2023 = 211.695.158; 2024 = 212.583.750; 2025 = 213.421.037. O de 2025 é igual à estimativa do IBGE no DOU. Recife (2611606):

  | Ano | Total | Mulheres 25–64 | Mulheres 50–69 | 9–14 anos |
  |---|---:|---:|---:|---:|
  | 2014 | 1.588.393 | 477.972 | 170.874 | 135.572 |
  | 2022 | 1.594.897 | 483.470 | 200.476 | 119.647 |
  | 2025 | 1.588.376 | 480.781 | 208.549 | 120.307 |

- **Por que não é o Censo:** a estimativa de 2022 (210,86 milhões) fica acima da contagem do Censo (203,08 milhões), porque se ajusta às projeções que corrigem a sub-enumeração. Os dois não são intercambiáveis ([ADR 5](adr/0005-population-denominators.md)).
- **Método:** [`/metodologia/#dados-e-fontes`](https://brazil-cancer-map.kvojps.workers.dev/metodologia/#dados-e-fontes).
- **Referências:** [Nota Técnica Ripsa 01/2025](http://tabnet.datasus.gov.br/cgi/IBGE/NT-Ripsa_01_2025_Estimativas_Populacionais.PDF) (DOI 10.5281/zenodo.17990183); Nota Técnica 41/2023-CGIAE/DAENT/SVSA/MS, sobre a superestimativa da série antiga; `IBGE/doc/NT-POPULACAO-RESIDENTE-2000-2024.pdf` no FTP.

## `painel`

Nada comum aqui: veja as [Fontes de dados do câncer, painel](cancer/data-sources.md#painel).

## `cnes`

Nada comum aqui: veja as [Fontes de dados do câncer, cnes](cancer/data-sources.md#cnes).

## `siscan` e `siscan_cytopathology`

Nada comum aqui: veja as [Fontes de dados do câncer, siscan e siscan_cytopathology](cancer/data-sources.md#siscan-e-siscan_cytopathology).

## `sim`

Nada comum aqui: veja as [Fontes de dados do câncer, sim](cancer/data-sources.md#sim).

## `hpv`

Nada comum aqui: veja as [Fontes de dados do câncer, hpv](cancer/data-sources.md#hpv).

## `inca`

Nada comum aqui: veja as [Fontes de dados do câncer, inca](cancer/data-sources.md#inca).

## `vigitel`

Nada comum aqui: veja as [Fontes de dados do câncer, vigitel](cancer/data-sources.md#vigitel).

## Referências oficiais, por Indicador

Nada comum aqui: veja as [Fontes de dados do câncer, Referências oficiais, por Indicador](cancer/data-sources.md#referências-oficiais-por-indicador).

## Evidências

Nada comum aqui: veja as [Fontes de dados do câncer, Evidências](cancer/data-sources.md#evidências).
