# Arquitetura da pipeline

Uma **Fonte** é o provedor oficial citado no site. Uma `source` é a unidade
de processamento registrada no pipeline. A Fonte Painel-Oncologia alimenta
a `source` `painel`.

Na raiz do repositório, execute a pipeline completa com
`uv run python -m pipeline run`. O comando executa todas as etapas de cada
`source` registrada. O [guia de desenvolvimento](development.md#trabalhar-no-pipeline)
mostra os pré-requisitos e como listar ou selecionar `source`s e etapas ou rodar
um Observatório só.

A entrada [`python -m pipeline`](../pipeline/__main__.py)
passa o [registro de `source`s](../pipeline/sources/registry.py) ao
[CLI](../pipeline/cli.py), que só interpreta os argumentos e chama o fluxo do
comando em [`pipeline/commands/`](../pipeline/commands/):

| Comando | Fluxo |
| --- | --- |
| `run` | [`run.py`](../pipeline/commands/run.py) executa as etapas do [protocolo `Source`](../pipeline/sources/base.py). |
| `update` | [`update.py`](../pipeline/commands/update.py), com os grupos definidos em [`update_plan.py`](../pipeline/commands/update_plan.py). |
| `export-release`, `release`, `restore-release` e `restore-state` | [`release.py`](../pipeline/commands/release.py) |
| `compare` | [`compare.py`](../pipeline/commands/compare.py), que [compara os dados antes e depois de uma mudança](development.md#comparar-os-dados-antes-e-depois). |
| `hpv-audit` | [`hpv_audit.py`](../pipeline/commands/hpv_audit.py), que chama a auditoria guardada no pacote `hpv`. |

O apoio que várias `source`s usam fica em [`pipeline/shared/`](../pipeline/shared/):
[`download`](../pipeline/shared/download.py) (transportes FTP e HTTP, cache
incremental e novas tentativas),
[`statistics`](../pipeline/shared/statistics/) (Tendência, Situação, cascata
territorial, intervalo e denominadores de população),
[`contract`](../pipeline/shared/contract.py) (lista de municípios, fichas por UF,
escrita atômica do Contrato de dados, `manifest.json` e versão do pipeline) e
[`territory`](../pipeline/shared/territory.py) (capitais, centros dos
municípios e das Regiões imediatas e distância em linha reta). `shared/`
importa só os caminhos da raiz e os próprios módulos, e nenhuma `source`
importa outra. O teste de arquitetura verifica a [direção de todos os
imports](development.md#organização-do-pacote).

Cada `source` é um pacote em [`pipeline/sources/<grupo>/<nome>/`](../pipeline/sources/):
`mesh` e `popsvs` em `common/`, e as demais em `cancer/`. O nome registrado leva o
grupo, como `common/mesh` e `cancer/sim`, e é o que os comandos recebem. O estado fica
em `data/clean/<grupo>/<nome>/`, e os brutos em `data/raw/<nome>/`. O pacote tem a
classe em `source.py`, reexportada pelo pacote, e os arquivos de dados versionados
que só ela lê. Todas têm o [mesmo formato](development.md#formato-de-uma-source), com
um módulo para cada etapa que faz algo. `siscan` e `siscan_cytopathology` compartilham o pacote `siscan`.
O [README do pacote](../pipeline/README.md) traz o nome por extenso de cada
`source` e o que ela gera.

## Da Fonte ao Contrato de dados

```mermaid
flowchart TD
    fonte["Fonte oficial"] --> download["download · Adquirir"]
    download --> bruto["Insumos brutos · data/raw/"]
    bruto --> clean["clean · Padronizar"]
    clean --> limpo["Dados padronizados · data/clean/"]
    limpo --> compute["compute · Calcular"]
    compute --> calculado["Resultados calculados · data/clean/"]
    calculado --> validate{"validate · Validação passou?"}
    validate -->|Sim| export["export · Gerar arquivos"]
    validate -->|Falhou| bloqueio["Exportação bloqueada"]
    export --> contrato["Contrato de dados · site/public/dados/"]
```

Os formatos intermediários dependem da `source`. Nas etapas de cálculo e
validação, a unidade pode ler também a malha ou outros insumos do mesmo
snapshot. Se uma etapa falha, o CLI pula as etapas restantes daquela
`source`, segue com as demais selecionadas e retorna código de saída 1.
Para preparar uma atualização isolada dos dados vigentes, veja o
[guia do mantenedor](data-update.md).

## `source`s com fluxo parcial

Todas as `source`s implementam as cinco etapas, mas nem todas percorrem o
fluxo do diagrama.

**Dependem de ação fora do pipeline.** `run` e `update` não bastam:

- [`vigitel`](cancer/data-sources.md#vigitel): o `download` não baixa nada. Ele só
  confere o arquivo local, obtido antes com `./download-vigitel.sh` ou
  indicado em `VIGITEL_INPUT_PATH`. Sem o arquivo, a `source` falha.
- [`inca`](cancer/data-sources.md#inca): a entrada é um JSON transcrito à mão e
  versionado. `download`, `clean` e `compute` só validam esse JSON, e
  `export` o publica. Uma nova edição exige nova transcrição e revisão do
  pipeline.

**Têm etapas sem efeito.** Rodam no fluxo normal, mas alguma etapa não
faz nada:

| `source` | Etapa sem efeito | Motivo |
| --- | --- | --- |
| [`hpv`](cancer/data-sources.md#hpv) | `clean` | O `download` já grava as coortes oficiais e o Censo padronizados. |
| [`mesh`](data-sources.md#mesh) | `compute` | A malha não tem estatística. |
| [`popsvs`](data-sources.md#popsvs) | `compute` e `export` | A população é insumo do `compute` de `siscan`, `siscan_cytopathology` e `sim`. Não vira Indicador no site, e o `export` só revalida. |

**Fora de `run` e `update`.** A auditoria do HPV com microdados não é uma
`source` registrada. Ela roda só pelo comando `hpv-audit`, como descrito em
[Fontes de dados do câncer](cancer/data-sources.md#hpv).

O [Contrato de dados](spec.md#15-contrato-de-dados) é a fronteira entre
pipeline e site. O Astro usa os JSON commitados para exibir valores, classes
de Tendência e Situação, origem na cascata e faixas A/B/C já calculados.
A Situação é classificada num só módulo,
[`status.py`](../pipeline/shared/statistics/status.py), usado por todas as
`source`s ([ADR 11](adr/0011-four-fixed-status-classes.md)).
O [guia de desenvolvimento](development.md) mostra como rodar o site com
esses arquivos.

## Indicador de 60 dias no Painel-Oncologia

[`PainelSource`](../pipeline/sources/cancer/painel/source.py) coordena o percurso.
Os caminhos abaixo são relativos à raiz do repositório.

| Etapa | Onde seguir o Indicador |
| --- | --- |
| `download` | O [download](../pipeline/sources/cancer/painel/download.py) baixa `POBR<ano>.dbc` do FTP do DATASUS, de 2014 em diante, e duas tabelas anuais do TabNet em HTML. Os arquivos ficam em `data/raw/painel/`. |
| `clean` | A [contagem](../pipeline/sources/cancer/painel/clean.py) lê e agrega os DBC. O [estado local](../pipeline/sources/cancer/painel/state.py) grava `cases.parquet` por ano, município de residência e tipo, `months.parquet` por mês e modalidade de primeiro tratamento, `treatment_flows.parquet` por ano, residência, município de tratamento e tipo (só quimio e radio) e `extract.json` com a data da extração. Tira da malha publicada, com o mapshaper, os centros dos municípios (`centers.geojson`) e das Regiões imediatas (`region_centers.json`). A etapa também copia as tabelas do TabNet para `data/clean/cancer/painel/tabnet/`. |
| `compute` | A etapa lê os Parquet, os centros e a relação entre municípios e Regiões imediatas de [`municipalities.json`](../site/public/dados/municipalities.json). Passa os dados a [`calculate`](../pipeline/sources/cancer/painel/compute.py) e grava `layers/<tipo>.json`, `layers/<tipo>-profiles.json`, `layers/<tipo>-treatment-flow.json` e `monthly_alerts.json` em `data/clean/cancer/painel/`. |
| `validate` | A [validação](../pipeline/sources/cancer/painel/validate.py) compara agregados do recorte Todos os cânceres por UF e ano com as duas tabelas do TabNet. Também verifica cobertura da malha, percentuais plausíveis e presença de faixa nas UFs. Confere o Fluxo de tratamento com as contagens e com a origem das camadas, a faixa do Deslocamento com a distância e a faixa de volume com as contagens. Quedas mensais por modalidade geram alertas informativos. |
| `export` | A [montagem dos documentos](../pipeline/sources/cancer/painel/export.py) usa os resultados calculados para gerar as camadas do mapa e os documentos do Fluxo de tratamento e incorporar o Indicador aos perfis por UF. `PainelSource.export` repete as verificações que bloqueiam a exportação, inclusive quando acionada isoladamente, e atualiza o manifesto. |

**Valor, Situação e Tendência** usam casos cujo primeiro tratamento foi
quimioterapia, radioterapia ou ambos (`TRATAMENTO` 2, 3 ou 4). O valor é a
proporção desses casos com tratamento em até 60 dias, somando os três
últimos anos consolidados (`value_years` no período). A margem (`ci_low` e
`ci_high`) é o intervalo de 95% de Wilson sobre as somas, calculado em
[`interval.py`](../pipeline/shared/statistics/interval.py). A tabela do TabNet
filtrada por modalidade confere a contagem e essa proporção ano a ano.

**Percentual sem informação e faixa A/B/C** usam todos os casos
diagnosticados. O percentual usa os mesmos três anos do valor. A faixa
resume a qualidade do registro por UF e tipo nos últimos cinco anos
consolidados. A tabela do TabNet de todos os casos confere a contagem, o
percentual em até 60 dias nesse universo e o percentual sem informação.
Veja os filtros, as tolerâncias e a evidência da [comparação com o
TabNet](cancer/data-sources.md#painel), além da [decisão sobre os
recortes](adr/0003-within-60-days-on-chemo-and-radio-cases.md).

**Fluxo de tratamento** usa os casos e a origem do valor. O cálculo fica em
[`treatment_flow.py`](../pipeline/sources/cancer/painel/treatment_flow.py), que lê a
origem já decidida na camada e não tem outra regra de mínimo.

**Deslocamento** usa os mesmos casos e a mesma origem. As faixas, a mediana, o
volume da região e a soma dos casos por distância ficam em
[`displacement.py`](../pipeline/sources/cancer/painel/displacement.py). O centro da
região segue a mesma regra do ponto de onde sai a seta no mapa (`regionPoint`,
em [`territories.ts`](../site/src/cancer/map/territories.ts)); mudar uma exige mudar a
outra. Os centros ficam no estado, e o recálculo dispensa a malha e o mapshaper.

Os quatro destinos em `site/public/dados/` podem ser conferidos no repositório.

- [`map/within_60_days/all.json`](../site/public/dados/map/within_60_days/all.json)
  é a camada do mapa para Todos os cânceres. Em `municipalities`, cada código
  aponta para o valor, a margem e as classes usados no mapa.
- [`treatment_flow/all.json`](../site/public/dados/treatment_flow/all.json)
  traz a distância típica, a faixa e os destinos de cada município e Região
  imediata, e a faixa de volume de cada região.
- [`profiles/PE.json`](../site/public/dados/profiles/PE.json)
  é o perfil de Pernambuco. Em `indicators.within_60_days.all` ficam os
  municípios e as séries usadas nas fichas, com a mesma origem do mapa.
- [`manifest.json`](../site/public/dados/manifest.json)
  registra a extração em `sources.painel`, os períodos em
  `indicators.within_60_days` e a versão do pipeline em `pipeline_version`.

Para seguir Recife nos arquivos, procure o código `261160` em
`municipalities` no mapa e no perfil de Pernambuco. No perfil, o
`series_id` leva ao histórico em `series`. O campo `period` coincide
nos dois arquivos e em `indicators.within_60_days.all` no manifesto.
