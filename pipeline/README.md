# Pipeline

Baixa os dados das Fontes oficiais, calcula os Indicadores e grava os JSON que
o site lê em `site/public/dados/`. Execute da raiz do repositório:

```sh
uv run python -m pipeline run --list
```

O [guia de desenvolvimento](../docs/development.md#trabalhar-no-pipeline) traz os
pré-requisitos, e a [arquitetura](../docs/architecture.md) descreve o percurso dos dados.

## Mapa das pastas

| Lugar | O que tem |
| --- | --- |
| `__main__.py` e `cli.py` | A entrada e o CLI, que só interpreta argumentos. |
| `paths.py` | Os caminhos que o pipeline lê e grava. |
| `commands/` | O que se executa: um fluxo por comando do terminal (`run`, atualização, Release, comparação de dados e `hpv-audit`). |
| `sources/` | O ETL: uma pasta por `source`, em `common/` (`mesh` e `popsvs`) ou `cancer/` (as demais), a base que todas implementam (`base.py`) e o registro das que existem (`registry.py`). |
| `shared/` | O apoio que várias `source`s usam: `download`, `statistics`, `contract` (leitura e escrita do Contrato de dados) e `territory` (capitais, centros dos municípios e das Regiões imediatas e distância em linha reta). |
| `tests/` | Os testes, no mesmo desenho das pastas acima. |
| `package.json` e `package-lock.json` | O mapshaper, ferramenta Node que simplifica a malha. |

Os imports seguem [uma direção só](../docs/development.md#organização-do-pacote),
verificada por teste.

Dentro de `sources/common/` e `sources/cancer/`, cada pasta tem [o mesmo formato](../docs/development.md#formato-de-uma-source):
a classe em `source.py`, um módulo com o nome de cada etapa que faz algo,
`state.py` para os arquivos em `data/clean/` e `models.py` para os tipos.

## As `source`s

| `source` | Nome por extenso | O que gera |
| --- | --- | --- |
| `mesh` | Malha Municipal Digital do IBGE (Instituto Brasileiro de Geografia e Estatística) | Geometria e lista dos municípios, com a Região imediata de cada um. Não gera Indicador. |
| `popsvs` | Estimativas de população da SVSA (Secretaria de Vigilância em Saúde e Ambiente), do Ministério da Saúde | População por município, usada como denominador de `siscan`, `siscan_cytopathology` e `sim`. Não gera arquivo para o site. |
| `painel` | Painel-Oncologia, do DATASUS | Tratamento em até 60 dias, percentual sem informação, faixa A/B/C, Fluxo de tratamento e Deslocamento. |
| `cnes` | Cadastro Nacional de Estabelecimentos de Saúde | Onde se tratar: os serviços de oncologia habilitados e os mais próximos de cada município, com a distância e se há algum a até 50 km. |
| `siscan` | Sistema de Informação do Câncer | Mamografia. |
| `siscan_cytopathology` | Sistema de Informação do Câncer, no mesmo pacote de `siscan` | Exame citopatológico do colo do útero. |
| `sim` | Sistema de Informações sobre Mortalidade | Mortalidade por câncer e sua Tendência. |
| `hpv` | Vacinação contra o papilomavírus humano (HPV), do painel oficial de coortes do Ministério da Saúde | Cobertura da vacina HPV. O pacote guarda também a auditoria opcional com microdados. |
| `inca` | Estimativa do INCA (Instituto Nacional de Câncer) | Casos novos estimados por UF e capital. |
| `vigitel` | Vigilância de Fatores de Risco e Proteção para Doenças Crônicas por Inquérito Telefônico | Tabagismo nas capitais. |

Períodos, insumos e armadilhas de cada uma estão em
Fontes de dados, [comuns](../docs/data-sources.md) (`mesh` e `popsvs`) e
[do câncer](../docs/cancer/data-sources.md) (as demais).
