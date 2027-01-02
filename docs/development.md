# Guia de desenvolvimento

## Caminho curto para rodar o site

Instale Git e **Node.js 24**, a versão usada no deploy. O mínimo declarado
em `site/package.json` é `>=22.23.4`. Os JSON do Contrato de dados já estão
no repositório, então editar páginas, estilos e interações exige apenas o site.

```sh
git clone https://github.com/kvojps/brazil-cancer-map.git
cd brazil-cancer-map
npm ci --prefix site
npm run dev --prefix site
```

Abra a URL informada pelo Astro, normalmente `http://localhost:4321`. Use
`npm run dev --prefix site -- status` para consultar o servidor e
`npm run dev --prefix site -- stop` para encerrá-lo. Se substituir os JSON
de perfis por UF, reinicie o servidor para recarregar os dados municipais.

## Trabalhar no pipeline

Instale também **Python 3.14 ou superior** e **uv**. Execute da raiz:

```sh
uv sync --locked
npm ci --prefix pipeline
```

O Node executa o mapshaper fixado no lockfile de `pipeline/`. A aquisição
dos agregados oficiais do HPV requer Chromium. Instale com
`uv run playwright install chromium` ou configure `CHROMIUM_PATH`.

Para rodar a pipeline completa, prepare os insumos e pré-requisitos por Fonte,
[comuns](data-sources.md) e [do câncer](cancer/data-sources.md), e execute na raiz:

```sh
uv run python -m pipeline run
```

Esse comando executa todas as etapas de cada `source` registrada, da aquisição
à exportação dos JSON em `site/public/dados/`. Há exceções: `vigitel` exige
o arquivo local obtido antes com `./download-vigitel.sh` ou indicado em
`VIGITEL_INPUT_PATH`, e `inca` publica a edição transcrita e versionada, sem
adquirir uma nova. Veja as [`source`s com fluxo parcial](architecture.md#sources-com-fluxo-parcial).
Para preparar uma proposta isolada, use [`update`](data-update.md).

| Comando | Quando usar |
| --- | --- |
| `uv run python -m pipeline run --list` | Consultar as etapas e as `source`s disponíveis sem executá-las. |
| `uv run python -m pipeline run --observatory cancer` | Executar as `source`s comuns e as do Observatório, na ordem do registro. |
| `uv run python -m pipeline run --source cancer/painel` | Executar só uma `source`. Não combina com `--observatory`. |
| `uv run python -m pipeline run --source cancer/painel --step compute` | Executar só o cálculo de `cancer/painel`, com os insumos já preparados. `--step` também combina com `--observatory`. |

O nome da `source` leva o grupo: `common` ou o Observatório. Os nomes sem grupo, como
`painel`, não existem mais: o comando falha e lista os disponíveis. O estado de cada uma
fica em `data/clean/<grupo>/<nome>/`, e os brutos em `data/raw/<nome>/`. Se o seu
`data/clean/` ainda não tem as pastas dos grupos, veja como
[mover o estado local](data-update.md#mover-o-estado-local-para-as-pastas-dos-grupos).

### Organização do pacote

Cada responsabilidade de `pipeline/` tem um lugar:

| Lugar | O que guarda |
| --- | --- |
| Raiz | A entrada (`__main__.py`), o CLI, que só interpreta argumentos, os caminhos e o [README](../pipeline/README.md) com o mapa das pastas e das siglas. |
| `commands/` | O fluxo de cada comando do terminal: `run`, atualização com seu plano, Release com o estado, comparação de dados e `hpv-audit`. |
| `sources/` | O ETL: uma `source` por pacote, do `download` ao `export`, com os arquivos de dados versionados que só ela lê. As comuns (`mesh` e `popsvs`) ficam em `common/` e as de cada Observatório na pasta dele: hoje, `cancer/`. Traz também a base (`base.py`, com o protocolo `Source` e `STEPS`) e o registro único (`registry.py`). |
| `shared/` | O apoio que várias `source`s usam: `download`, `statistics` (toda a estatística compartilhada), `contract` (leitura e escrita do Contrato de dados) e `territory` (capitais, centros dos municípios e das Regiões imediatas e distância em linha reta). |
| `tests/` | Espelho das pastas acima, com as fixtures junto dos testes que as usam. |

As dependências seguem uma direção só:

| Parte | Pode importar do pacote |
| --- | --- |
| `shared/` | Os caminhos e outros módulos de `shared/`. |
| Cada `source` | Os caminhos, `shared/`, a base e o próprio pacote. Nunca outra `source`, seja comum, do mesmo Observatório ou de outro, nem o registro ou `commands/`. |
| Registro | Os caminhos, a base e todas as `source`s, comuns e de cada Observatório. |
| `commands/` | Os caminhos, `shared/`, a base, o registro e outros módulos de `commands/`. Só `hpv_audit.py` importa diretamente o pacote de uma `source`, o `hpv`. |
| CLI | Os caminhos, a base, o registro e `commands/`. |

Os caminhos, a base e o `__init__.py` de `sources/` e de cada pasta de grupo não
importam nada do pacote. O [teste de arquitetura](../pipeline/tests/test_architecture.py) falha
quando um import foge dessa direção ou quando surge um módulo fora dessas partes,
como uma `source` direto em `sources/`. As pastas seguem o
[ADR 16](adr/0016-observatory-folders-and-dependencies.md).

Uma `source` nova entra como pacote em `pipeline/sources/<grupo>/<nome>/` e no
registro. O grupo é `common`, quando ela não tem tema, ou o Observatório, como
`cancer`. O passo a passo está em [Contribuir](#contribuir). Se uma regra servir a mais
de uma `source`, mova-a para o módulo de `shared/` que trata do assunto. Os
testes dela ficam em `pipeline/tests/sources/<grupo>/<nome>/`.

### Formato de uma `source`

Toda `source` tem os mesmos módulos, inclusive as pequenas. O modelo é
[`sim`](../pipeline/sources/cancer/sim/).

| Módulo | Papel |
| --- | --- |
| `source` | A classe: conhece os caminhos, lê, chama a etapa e grava. |
| `download`, `clean`, `compute`, `validate`, `export` | O trabalho da etapa. Etapa sem efeito não tem módulo. |
| `state` | A leitura e a escrita dos arquivos em `data/clean/<grupo>/<nome>/`, quando necessário. |
| `models` | Os tipos e as constantes que mais de um módulo usa, quando necessário. |

- `compute` e `validate` têm só funções puras: recebem dados e devolvem o
  resultado ou levantam erro, sem ler nem gravar arquivos. Um relatório de
  validação é gravado pela classe, também quando a validação falha.
- A estatística fica em `compute`, com duas exceções: a redistribuição do C55, no
  `clean` de `sim` ([ADR 9](adr/0009-c55-redistribution-cervix-only.md)), e as somas
  ponderadas e os desvios quadráticos das entrevistas de `vigitel`, feitos pelo DuckDB
  em `read_sums`, no `state`. Levar essas somas para `compute` mudaria os últimos
  dígitos dos resultados ou carregaria todas as entrevistas na memória. A prevalência,
  o erro padrão e o intervalo continuam em `compute`.
- Uma tabela que não cabe na memória passa entre as funções como iterador.
- Os dados que passam entre etapas são `dataclass`, e as chaves compostas são
  `NamedTuple`. Isso inclui o registro da extração. Em uma `source`, só a edição
  transcrita de `inca`, usada como foi lida, é descrita por um `TypedDict`. Só o
  Contrato de dados é montado como dicionário.
- A leitura da lista de municípios, o mapa de município para Região imediata e
  a atualização das fichas por UF vêm de
  [`contract`](../pipeline/shared/contract.py).
- Um módulo além desses leva o nome de um assunto do domínio, como
  `treatment_flow` e `displacement` em `painel`, e entra em `EXTRA_MODULES` no
  [teste de arquitetura](../pipeline/tests/test_architecture.py), que recusa
  qualquer outro nome.

### Organização dos testes

Em `tests/`, os testes do CLI e da arquitetura ficam na raiz, e os de
`shared`, de `commands`, do registro e de cada `source` ficam na pasta
correspondente. Nenhum teste
importa de outro arquivo de teste: o que vários testes usam fica em um
módulo `helpers.py`, na raiz de `tests/` quando serve a mais de uma parte
ou na pasta da `source` quando serve só a ela.

## Organização do site

Cada responsabilidade de `site/src/` tem um lugar:

| Lugar | O que guarda |
| --- | --- |
| `shared/` | O que não tem tema: o layout base (`Base.astro`), o tema visual, o menu, a busca de município e a interface que cada Observatório preenche (`observatory.ts`). |
| `cancer/` | O que é do Observatório do Câncer: o layout e o que ele entrega ao comum (`observatory.ts`), `components/`, `content/` (Ações e notas dos Indicadores), `map/` e `profile/` (a ficha municipal). |
| `pages/` | As rotas. Cada página só monta o que está nas pastas acima. |

As dependências seguem uma direção só:

| Parte | Pode importar de `src/` |
| --- | --- |
| `shared/` | Outros módulos de `shared/`. |
| Cada Observatório | `shared/` e a própria pasta. Nunca outro Observatório. |
| `pages/` | `shared/` e todos os Observatórios. |

Ninguém importa de `pages/`. De fora de `src/`, o código só importa os dados de
`site/public/`. O [teste de arquitetura do site](../site/tests/node/shared/architecture.test.mjs)
falha quando um import foge dessa direção ou quando surge um arquivo fora dessas pastas
ou de um tipo que ele não lê.

Um componente que parece genérico, mas que só o câncer
usa, fica em `cancer/`: ele passa ao comum quando o segundo Observatório de fato o
usar, como define o [ADR 16](adr/0016-observatory-folders-and-dependencies.md).

Em `site/tests/`, cada tipo (`node`, `integration` e `browser`) tem as pastas
`shared/` e `cancer/`. Um teste do comum não importa de um Observatório, e o
teste de arquitetura também confere isso. Os comandos
encontram os arquivos `*.test.mjs` em qualquer subpasta. Veja o
[guia de testes do site](../site/tests/README.md).

## Testes e verificações

Da raiz do repositório:

| Comando | Cobertura |
| --- | --- |
| `uv run ruff check` | Lint, ordem dos imports e complexidade do pipeline Python. |
| `uv run ruff format --check` | Formatação do pipeline Python. |
| `uv run mypy` | Tipos do pipeline Python. |
| `uv run pytest` | Pipeline com fixtures e serviços simulados. |
| `npm run check --prefix site` | Tipos e diagnósticos de Astro e TypeScript. |
| `npm test --prefix site` | Testes Node, dados publicados, build e servidor de desenvolvimento. |

Para corrigir em vez de só verificar, use `uv run ruff format` e
`uv run ruff check --fix`. As regras ficam em `pyproject.toml`: linha de 100
colunas, aspas duplas, imports ordenados e complexidade máxima de 10 por
função. Uma função acima do limite é dividida: não há exceção de complexidade
no pipeline. O `ruff check` também falha quando um `# noqa` deixa de ser necessário.

Use `uv run pytest pipeline/tests/<caminho>` para testar uma parte do
pipeline, por exemplo `pipeline/tests/sources/cancer/painel/` ou
`pipeline/tests/shared/statistics/test_trend.py`. O
[guia de testes do site](../site/tests/README.md) reúne os
pré-requisitos de Chromium e os comandos para arquivos individuais, prévia
estática, verificações automatizadas de acessibilidade e
[comparação de dois sites gerados](../site/tests/README.md#comparar-dois-sites-gerados).

Execute as verificações pertinentes antes de integrar a mudança. O
repositório depende dessas verificações locais.

### Comparar os dados antes e depois

Use `compare` quando uma mudança no código não deveria alterar nenhum dado
publicado, como mover arquivos, separar módulos ou trocar caminhos. Ele compara
uma referência com um candidato, nessa ordem:

```sh
uv run python -m pipeline compare \
  --contract "$WORK/reference" site/public/dados \
  --tables "$WORK/assets" "$WORK/new-assets"
```

| Opção | O que compara |
| --- | --- |
| `--contract` | Duas pastas com os JSON do Contrato de dados, por conteúdo e tipo: `1`, `1.0` e `true` são diferentes. A formatação e a ordem das chaves não contam. Arquivo faltando ou sobrando é diferença, qualquer que seja a extensão; os que não são JSON são comparados byte a byte. |
| `--tables` | Duas pastas com as tabelas de uma Release, em CSV e Parquet, por linhas e valores. A ordem das linhas não conta; linha repetida conta. Os arquivos de estado são ignorados. |
| `--path-map` | Opcional, vale para as duas comparações: um JSON com o caminho antigo e o novo de cada arquivo movido, como `{"manifest.json": "cancer/dados/manifest.json"}`. |
| `--new-data-version` | Opcional, vale para as duas comparações: o novo nome da Versão de dados, como `data-cancer-2027-03-01`. Use só quando a mudança troca o nome. |

Dê `--contract`, `--tables` ou os dois. O comando termina com erro se houver
qualquer diferença não prevista e diz o arquivo e o trecho, no máximo dez por
arquivo. Chave repetida em um JSON também é erro. Só estas diferenças são
previstas:

- no `manifest.json` e nas linhas dele nas tabelas, `pipeline_version`, que não
  pode ficar vazia. As demais linhas do manifesto precisam ser iguais;
- o nome da Versão de dados (`data_version`), só com `--new-data-version`. O
  candidato precisa ter exatamente o nome declarado: outro nome, ou nenhum, falha;
- a coluna `file`, só como o mapa de caminhos declara. Arquivo movido fora do
  mapa falha, e um mapa que cita arquivo inexistente também.

Uma nova diferença prevista entra em `_Expected`, em
[`compare.py`](../pipeline/commands/compare.py), com teste.

Para preparar os dois lados:

1. Em outro clone ou worktree, para não misturar com o seu `data/clean/`, instale os
   pré-requisitos do [nível 2 do guia do pesquisador](reproducibility.md#nível-2--recalcular-com-o-estado)
   e deixe no commit que vai conferir. Baixe a Release e restaure a referência como no
   [nível 1](reproducibility.md#nível-1--restaurar-os-json).
2. Restaure o estado. Até `data-2026-12-29`, os arquivos de estado não têm grupo e só o
   código gerador da Release os restaura. O exemplo usa o de `data-2026-12-29`:

   ```sh
   CANDIDATE=$(git rev-parse HEAD)
   git switch --detach 884d5cff3994841327288fffca953854081777fa
   uv run --locked python -m pipeline restore-state --assets "$WORK/assets" --output data/clean
   git switch --detach "$CANDIDATE"
   uv sync --locked
   ```

   Depois, mova as pastas com os [comandos do guia de atualização](data-update.md#mover-o-estado-local-para-as-pastas-dos-grupos).
   Em uma versão posterior, basta o `restore-state` com o código atual.
3. Restaure os JSON com o código atual e recalcule as dez `source`s com os comandos de
   [Recálculo com o código atual](reproducibility.md#recálculo-com-o-código-atual).

   Recalcule `cancer/vigitel` com a máquina ociosa. O DuckDB soma números decimais em
   várias threads, e sob carga o último dígito de um erro padrão pode variar entre
   execuções do mesmo código.
4. Gere as tabelas do resultado com
   `uv run python -m pipeline export-release --output "$WORK/new-assets"`.
5. Rode `compare`. Depois, devolva os JSON versionados com
   `git restore site/public/dados`.

### Verificação do site em dois níveis

A suíte de navegador é cara, então a verificação do site se divide em
dois níveis:

- **Sub-issue:** `npm test --prefix site`, `npm run check --prefix site`
  e só os browser-tests
  listados no próprio ticket. Quem implementa pode acrescentar arquivos
  à lista, nunca remover. Uma sub-issue que não toca o site traz a lista
  vazia de forma explícita e não roda browser-tests.
- **Issue pai de especificação:** `npm run test:browser --prefix site`
  completo, verde,
  uma vez, antes do fechamento, além das verificações conjuntas.

O [guia do tracker](agents/issue-tracker.md) descreve onde a lista fica no
ticket e como registrar o resultado.

## Contribuir

Registre problemas e propostas no [tracker](agents/issue-tracker.md).
Antes de alterar uma regra, consulte a [spec comum](spec.md), a [spec do câncer](cancer/spec.md), os [ADRs](adr/)
e o [glossário](../GLOSSARY.md). Use inglês no código e nos commits e
português nos documentos e nos textos públicos.

Para trabalhar em uma `source`, comece pela [arquitetura da pipeline](architecture.md).
Crie a unidade como pacote em `pipeline/sources/<grupo>/<nome>/`, no
[formato comum](#formato-de-uma-source), com a classe reexportada pelo
`__init__.py` e os dados versionados que só ela lê.
Registre-a em [`pipeline/sources/registry.py`](../pipeline/sources/registry.py),
com o nome `<grupo>/<nome>` e caminhos de estado, insumos e saída do mesmo snapshot. Se ela tem entrada no `manifest.json`, a classe traz também `manifest_key`, a chave publicada, sem o grupo. Cubra com fixtures, em `pipeline/tests/sources/<grupo>/<nome>/`, o Contrato de dados e a preservação da
saída vigente em caso de falha. Veja os exemplos de registro, validação e
fixtures na [verificação da reorganização](https://github.com/kvojps/brazil-cancer-map/blob/04c2e4921f8b21f449b9f30601e900b9a12352a2/docs/data/pipeline-reorganization-verification.md).
Os relatos de setup em clone limpo e de execução com fixtures de SISCAN e
HPV estão no [histórico do guia](https://github.com/kvojps/brazil-cancer-map/blob/72e8b7ed10b15a58f65b7f4dd545712ee7f81f83/docs/development.md).

As branches de trabalho partem de `hml` e os PRs têm `hml` como destino.
Vincule o PR à issue com `Closes #<n>`, quando aplicável. A produção é
publicada pelo merge de `hml` para `main`. Depois do merge, sincronize
`hml` com `main`, incluindo correções que entraram diretamente em produção.

O Cloudflare Workers usa `NODE_VERSION=24.20.0` e roda `npm run build` em
`site/`, seguido do comando abaixo. Mantenha `main` como branch de produção
e os builds de preview desativados em **Settings → Build → Branch control**.

```sh
npx wrangler deploy --assets ./dist --name brazil-cancer-map --compatibility-date 2026-11-01
```

As [licenças do projeto](../README.md#licenças) se aplicam às contribuições.
