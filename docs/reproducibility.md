# Guia do pesquisador

Para analisar os dados, baixe os CSV ou Parquet da [Versão de dados](https://github.com/kvojps/brazil-cancer-map/releases) que pretende citar. Cada tabela preserva uma parte do Contrato de dados. A coluna `file` identifica o JSON, `path` indica onde inserir o registro e `value` guarda o valor codificado em JSON. Os metadados de Fonte e período aparecem na primeira linha de cada combinação. A partir de `data-2026-12-29`, a coluna `uf` traz a UF em toda linha de um município ou de uma Região imediata, e fica vazia nas demais. Consulte as [fórmulas, ressalvas e orientações de citação](https://brazil-cancer-map.kvojps.workers.dev/metodologia/).

```mermaid
flowchart TD
    goal{"O que você quer verificar?"}
    goal -->|Os dados publicados| restore["1. Restaurar o Contrato de dados"]
    goal -->|O cálculo da publicação| recalculate["2. Recalcular com o estado"]
    goal -->|O fluxo desde a origem| rebuild["3. Refazer a partir das Fontes"]
    restore --> tables["CSV ou Parquet da mesma Release"]
    tables --> original["JSON publicados"]
    recalculate --> state["Contrato restaurado, estado, código gerador e insumos externos quando exigidos"]
    state --> computed["JSON recalculados para comparar com a Release"]
    rebuild --> sources["Insumos disponíveis nas Fontes e código escolhido"]
    sources --> new["Novo Contrato de dados validado"]
```

## Nível 1 — Restaurar os JSON

Use um clone do repositório, GitHub CLI (`gh`), Python 3.14+ e `uv`. Na raiz, baixando a Release `data-2026-12-29` como exemplo:

```bash
uv sync --locked
WORK=$(mktemp -d)
gh release download data-2026-12-29 --repo kvojps/brazil-cancer-map --dir "$WORK/assets"
uv run --locked python -m pipeline restore-release --assets "$WORK/assets" --output "$WORK/reference"
```

Parquet é o padrão. Para restaurar a partir dos CSV, acrescente `--format csv` e escolha outro destino. Compare com os JSON de um checkout que já incorpore a **mesma** Versão de dados. O commit gerador antecede o commit de incorporação. A igualdade esperada é de conteúdo JSON, incluindo os tipos, independentemente da formatação e da ordem das chaves.

Para comparar, rode o trecho abaixo. No nível 2, use o mesmo trecho após o recálculo.

```bash
uv run --locked python - site/public/dados "$WORK/reference" <<'COMPARE'
import json
import sys
from pathlib import Path

def read_contract(directory):
    root = Path(directory)
    return {
        path.relative_to(root): json.dumps(json.loads(path.read_text(encoding="utf-8")), sort_keys=True)
        for path in root.rglob("*")
        if path.suffix in {".json", ".topojson"}
    }

actual, expected = map(read_contract, sys.argv[1:])
differences = sorted(path for path in actual.keys() | expected.keys()
                     if actual.get(path) != expected.get(path))
print(f"{len(expected)} arquivos de referência, {len(differences)} diferenças")
for path in differences:
    print(path)
sys.exit(bool(differences))
COMPARE
```

A [prova da Versão de dados](cancer/data/traceable-version-2026-12-29.md) conferiu os 55 arquivos de `data-2026-12-29` nos dois formatos e registra os checksums. Para as versões anteriores, veja as provas de [`data-2026-12-28`](cancer/data/traceable-version-2026-12-28.md), de [`data-2026-12-25`](cancer/data/traceable-version-2026-12-25.md) e de [`data-2026-11-06`](cancer/data/traceable-version.md).

## Nível 2 — Recalcular com o estado

Consulte `pipeline_version` no `manifest.json` restaurado para localizar o commit gerador. O manifesto também identifica a proveniência em `sources` e os períodos por Indicador e Tipo de câncer em `indicators`. `mesh` e `popsvs` são auxiliares e não têm entrada própria em `sources`.

| Versão de dados | Limites no commit gerador |
|---|---|
| `data-2026-11-05` | Permite restaurar os JSON. Foi gerada com `0.1.0+df740cd-dirty` e veio sem assets de estado. |
| `data-2026-11-06` | Traz nove assets de estado e identifica `0.1.0+a98b5fd`. Para recalcular `mesh`, forneça a lista IBGE da época em `data/raw/mesh/ibge_municipalities.json`. Para `painel`, forneça as 26 páginas TabNet usadas na publicação em `data/raw/painel/tabnet/` (todos os casos e quimio e radio para cada um dos 13 anos). Os assets públicos não incluem esses insumos. O HPV exige todos os anos até o ano corrente nesse commit. O estado vai até 2026, portanto é insuficiente para esse cálculo a partir de 2027. |
| `data-2026-12-25` | Traz nove assets de estado e identifica `0.1.0+e8005ef`. O estado inclui a lista do IBGE e as páginas TabNet, então as dez `source`s são recalculadas só com os assets. |
| `data-2026-12-28` | Traz nove assets de estado e identifica `0.1.0+140d07d`. O estado inclui também as contagens do Fluxo de tratamento, e as dez `source`s são recalculadas só com os assets. |
| `data-2026-12-29` | Traz nove assets de estado e identifica `0.1.0+884d5cf`. O estado inclui também os centros do Deslocamento e o serviço habilitado mais próximo, e as dez `source`s são recalculadas só com os assets. |

**Nomes até `data-2026-12-29`:** os comandos abaixo usam os nomes dessas versões, sem o grupo: `state-sim.tar.gz`, `data/clean/sim/` e `--source sim`. Eles rodam depois do `git switch` para o commit gerador, que só conhece esses nomes. O `restore-release` funciona com qualquer código, mas o `restore-state` precisa vir depois do `git switch`: o código atual recusa esses arquivos de estado e não grava nada.

**Versões publicadas depois:** os nomes levam o grupo, `common` ou `cancer`: `state-cancer-sim.tar.gz`, `data/clean/cancer/sim/` e `--source cancer/sim`. Troque o commit pelo gerador da versão e use o laço de [Recálculo com o código atual](#recálculo-com-o-código-atual).

Para uma Release com estado, use os pré-requisitos do nível 1, um clone separado e o commit gerador. O destino `data/clean` precisa estar ausente. O exemplo usa o commit gerador de `data-2026-12-29`. Para incluir `cnes`, use Node 24 e instale o mapshaper com `npm ci --prefix pipeline`. O recálculo de `painel` dispensa os dois, porque os centros do Deslocamento já vêm no estado; só o `clean` dele usa o mapshaper. Reutilize `$WORK/assets` e `$WORK/reference` do nível 1 ou baixe os assets e restaure novamente a referência antes de prosseguir.

```bash
git switch --detach 884d5cff3994841327288fffca953854081777fa
uv sync --locked
npm ci --prefix pipeline
uv run --locked python -m pipeline restore-release --assets "$WORK/assets" --output site/public/dados
uv run --locked python -m pipeline restore-state --assets "$WORK/assets" --output data/clean
```

O laço recalcula todas as `source`s. Para verificar um subconjunto, inclua somente as que você quer conferir. Em `data-2026-11-06`, use o commit gerador dela e forneça os insumos da tabela. O INCA usa a referência versionada no código.

```bash
for source in mesh popsvs painel cnes siscan siscan_cytopathology sim hpv inca vigitel; do
  for step in compute validate export; do
    uv run --locked python -m pipeline run --source "$source" --step "$step" || exit 1
  done
done
```

Compare `site/public/dados/` com `"$WORK/reference"` por conteúdo JSON. A [prova da Versão de dados](cancer/data/traceable-version-2026-12-29.md) registra a igualdade dos 55 arquivos após o recálculo de `data-2026-12-29` só com os assets. Em `data-2026-11-06`, a [igualdade](cancer/data/traceable-version.md) exigiu os insumos externos, e a falha temporal do HPV foi observada com [relógio simulado](https://github.com/kvojps/brazil-cancer-map/blob/04c2e4921f8b21f449b9f30601e900b9a12352a2/docs/data/hpv-temporal-recalculation.md).

### Recálculo com o código atual

As correções abaixo valem para o código e os insumos indicados. Para uma reprodução fiel de uma Release, siga os limites de seu commit gerador.

O código atual lê o estado em `data/clean/<grupo>/<source>/`, e os nomes das `source`s levam o grupo. Para usar o estado de `data-2026-12-29` ou anterior, restaure-o com o código gerador, como acima, devolva os JSON versionados com `git restore site/public/dados`, volte ao código atual com `git switch -`, rode `uv sync --locked` e [mova as pastas](data-update.md#mover-o-estado-local-para-as-pastas-dos-grupos). Depois, restaure de novo os JSON com `restore-release` e recalcule:

```bash
for source in common/mesh common/popsvs cancer/painel cancer/cnes cancer/siscan \
  cancer/siscan_cytopathology cancer/sim cancer/hpv cancer/inca cancer/vigitel; do
  for step in compute validate export; do
    uv run --locked python -m pipeline run --source "$source" --step "$step" || exit 1
  done
done
```

| `source` | Pré-requisitos para recalcular com o código atual |
|---|---|
| `common/mesh` | Estado preparado pelo `clean` corrigido, com `data/clean/common/mesh/ibge_municipalities.json`, atributos e TopoJSON. O recálculo dispensa rede e mapshaper. Para usar estado antigo com código atual, forneça a lista oficial daquela publicação no caminho limpo. [Prova com fixture](https://github.com/kvojps/brazil-cancer-map/blob/04c2e4921f8b21f449b9f30601e900b9a12352a2/docs/data/mesh-state-recalculation.md). |
| `cancer/painel` | Estado preparado pelo `clean` corrigido, com `data/clean/cancer/painel/tabnet/ANO.html` e `chemo_radio/ANO.html` por ano observado, `data/clean/cancer/painel/treatment_flows.parquet` e índice municipal correspondente. Um estado sem esse Parquet, de `data-2026-12-25` ou anterior, falha com `this state predates the treatment flow` e exige refazer o `clean` a partir dos DBC. O código atual exige também `centers.geojson` e `region_centers.json`, que os estados de `data-2026-12-28` ou anterior não têm: a falha é `this state predates the displacement`, e o `clean` os cria com a malha publicada e o mapshaper. O recálculo dispensa rede e DBC. Para usar estado antigo com código atual, forneça as páginas daquela publicação no caminho limpo. [Prova com fixture](https://github.com/kvojps/brazil-cancer-map/blob/04c2e4921f8b21f449b9f30601e900b9a12352a2/docs/data/painel-state-recalculation.md). |
| `cancer/hpv` | Estado com `official.json` (série contínua em `years` e data `extracted_at` válida) e `census.parquet`, índice municipal e referências oficiais. O recálculo usa o período registrado na extração e dispensa rede e Chromium. [Prova com relógios simulados](https://github.com/kvojps/brazil-cancer-map/blob/04c2e4921f8b21f449b9f30601e900b9a12352a2/docs/data/hpv-temporal-recalculation.md). |

Reempacotar um estado antigo mantém os arquivos que ele já tem. Para malha e Painel, use as referências da extração original, pois as Fontes podem mudar. Para comparar mudanças no código com insumos congelados, consulte a [caracterização da pipeline](https://github.com/kvojps/brazil-cancer-map/blob/04c2e4921f8b21f449b9f30601e900b9a12352a2/docs/data/pipeline-characterization.md) e a [verificação conjunta da reorganização](https://github.com/kvojps/brazil-cancer-map/blob/04c2e4921f8b21f449b9f30601e900b9a12352a2/docs/data/pipeline-reorganization-verification.md).

## Campos da Situação e do até 60 dias

As Versões de dados posteriores a `data-2026-11-06` seguem o método de dezembro de 2026. Os campos ficam em `map/<indicador>/<tipo>.json`, em `municipalities.<código IBGE>`, e no bloco do município em `profiles/<UF>.json`. Nas tabelas CSV e Parquet, o registro do município inteiro está em `value`, com `path` igual a `["municipalities", "<código>"]` nas linhas do mapa.

| Campo | Leitura |
|---|---|
| `status` | Classe da Situação: `below_25` (menos de 25%), `from_25_to_50` (25% a 50%), `from_50_to_reference` (50% até a meta) ou `reached` (atingiu a meta). O limite inferior pertence à classe, e o corte usa o valor antes do arredondamento. No tabagismo, só `reached` ou `above_reference`. Nulo sem Situação ou com Dado insuficiente. |
| `period.value_years` | Primeiro e último ano somados em `value` e `without_treatment_info` no até 60 dias, hoje `[2022, 2024]`. Sem esse campo, o valor é de `period.latest`. |
| `ci_low`, `ci_high` | Limites da margem do até 60 dias, em %: intervalo de 95% de Wilson sobre as somas. Considera só a variação do acaso, não os problemas de registro. Nulos com Dado insuficiente. No tabagismo, os mesmos nomes aparecem em cada ano da série, com o intervalo da pesquisa. |

**Não compare diretamente com `data-2026-11-06` ou anterior.** Lá, o valor do até 60 dias é de um ano só (2024) e sem margem, e `status` usa `far`, `near` e `reached`. Uma diferença entre as versões nesses campos vem do método, não de mudança no cuidado. Para comparar anos, use a série anual do perfil, que não mudou de método.

A série anual publica porcentagens, não contagens, e a média delas não reproduz o valor. Para refazer a soma e a margem, use `painel/cases.parquet`, do asset `state-painel.tar.gz` (`state-cancer-painel.tar.gz` nas versões posteriores a `data-2026-12-29`). O trecho abaixo confere todos os municípios e Tipos de câncer sem usar o código do pipeline. Os argumentos são a pasta com os JSON restaurados e a que contém `painel/` no estado restaurado: `data/clean` até `data-2026-12-29` e `data/clean/cancer` nas versões posteriores ou em um estado já movido para as pastas dos grupos:

```bash
uv run --locked python - "$WORK/reference" data/clean <<'VALUE'
import json
import math
import sys
from pathlib import Path

import duckdb

contract, state = map(Path, sys.argv[1:])
listing = json.loads((contract / "municipalities.json").read_text())["municipalities"]
region = {m["code"]: m["immediate_region"] for m in listing}
Z = 1.959963984540054
checked = differences = 0
for path in sorted((contract / "map/within_60_days").glob("*.json")):
    layer = json.loads(path.read_text())
    first, last = layer["period"]["value_years"]
    own = {code: counts for code, *counts in duckdb.execute(
        """SELECT municipality, sum(chemo_radio_within_60_days), sum(chemo_radio),
                  sum(without_treatment_info), sum(cases)
           FROM read_parquet(?) WHERE cancer_type = ? AND year BETWEEN ? AND ?
           GROUP BY municipality""",
        [str(state / "painel/cases.parquet"), path.stem, first, last]).fetchall()}
    regional = {}
    for code, counts in own.items():
        if code in region:
            total = regional.setdefault(region[code], [0, 0, 0, 0])
            regional[region[code]] = [a + b for a, b in zip(total, counts)]
    for code, m in layer["municipalities"].items():
        if m["origin"] == "insufficient":
            expected = [None] * 4
        else:
            within, treated, unknown, cases = (
                own[code] if m["origin"] == "municipality" else regional[region[code]])
            p, s = within / treated, Z * Z / treated
            half = math.sqrt(s * (p * (1 - p) + s / 4))
            expected = [100 * p, 100 * (p + s / 2 - half) / (1 + s),
                        100 * (p + s / 2 + half) / (1 + s), 100 * unknown / cases]
        published = [m[k] for k in ("value", "ci_low", "ci_high", "without_treatment_info")]
        checked += 1
        differences += any((a is None) != (b is None) or (a is not None and abs(a - b) > 0.0501)
                           for a, b in zip(published, expected))
print(f"{checked} leituras, {differences} diferenças")
sys.exit(bool(differences))
VALUE
```

## Fluxo de tratamento

As Versões de dados posteriores a `data-2026-12-25` trazem os municípios onde os moradores começam o tratamento, em `treatment_flow.csv` e `treatment_flow.parquet`. São os mesmos casos do valor do até 60 dias. A coluna `file` separa os Tipos de câncer (`treatment_flow/<tipo>.json`), e a primeira linha traz Fonte, período e condições de reutilização.

| `path` | `value` |
|---|---|
| `["municipalities", "<código>", "destinations"]` | Destinos do município com dado próprio, do maior para o menor: código em `municipality`, porcentagem inteira em `percent` e quilômetros em linha reta em `distance_km`. A linha com final `"origin"` traz `"municipality"`, e a com final `"others"`, os demais municípios. |
| `["municipalities", "<código>"]` | Município sem dado próprio: `origin` é `"immediate_region"`, com o código da região em `immediate_region`, ou `"insufficient"`. |
| `["immediate_regions", "<código>", "destinations"]` | Destinos da Região imediata, com `distance_km` a partir do centro da região. `on_national_map` indica os que têm 10% ou mais dos casos da região. A linha com final `"others"` traz os demais. |

As versões a partir de `data-2026-12-29` trazem o Deslocamento de cada município com dado próprio e de cada região, em linhas com final `"typical_distance_km"` (distância típica, a mediana dos casos em linha reta) e `"distance_band"`:

| `distance_band` | Distância típica |
|---|---|
| `up_to_50` | Até 50 km |
| `from_50_to_100` | Mais de 50 a 100 km |
| `from_100_to_200` | Mais de 100 a 200 km |
| `over_200` | Mais de 200 km |

A faixa vem da distância sem arredondar, e a distância é publicada com três casas. Zero quer dizer que pelo menos metade dos casos começou o tratamento no próprio município de residência.

Cada região, e só ela, traz também uma linha com final `"volume_band"`: a média anual, nos anos somados, dos casos que começaram o tratamento a mais de 50 km.

| `volume_band` | Casos por ano |
|---|---|
| `under_50` | Menos de 50 |
| `from_50_to_100` | 50 a menos de 100 |
| `from_100_to_300` | 100 a menos de 300 |
| `from_300` | 300 ou mais |

O volume é da região inteira e conta só os casos registrados com quimioterapia ou radioterapia como primeiro tratamento. Não é a demanda por um serviço.

`others` é `{"percent": n}`, `{"less_than": n}` quando somam menos de 10 casos, ou nulo quando não há outros. Têm nome só os destinos com 10 casos ou mais.

**O Contrato de dados e as tabelas trazem só porcentagens, distâncias e, por região, a faixa de volume. O estado traz as contagens.** Em `state-painel.tar.gz` (`state-cancer-painel.tar.gz` nas versões posteriores a `data-2026-12-29`), `painel/treatment_flows.parquet` tem os casos por ano (`year`), residência (`residence`), município de tratamento (`destination`) e tipo (`cancer_type`), inclusive as contagens pequenas, que o site e as tabelas não mostram. Elas permitem o recálculo e são agregados de microdados que o DATASUS já publica. Ao divulgar análises feitas com o estado, cuide para não expor grupos pequenos.

**Mesmo sem o estado, contagens pequenas podem ser deduzidas.** O intervalo do valor do até 60 dias (`ci_low` e `ci_high`) costuma revelar o total de casos do município. Com o total e as porcentagens do Fluxo, muitas vezes se chega ao número de casos em `others`. Supondo o total conhecido, há um só número possível em 931 das 1.265 combinações de município e tipo com `less_than`; as Regiões imediatas não foram medidas. São as mesmas contagens que já estão nos microdados abertos do DATASUS e no estado da Release.

O trecho abaixo refaz as porcentagens e, nas versões que as trazem, as distâncias típicas e as faixas de volume a partir das contagens, sem usar o código do pipeline. Os argumentos são a pasta com os JSON restaurados e a que contém `painel/` no estado restaurado: `data/clean` até `data-2026-12-29` e `data/clean/cancer` nas versões posteriores ou em um estado já movido:

```bash
uv run --locked python - "$WORK/reference" data/clean <<'FLOW'
import json
import math
import sys
from pathlib import Path

import duckdb

contract, state = map(Path, sys.argv[1:])
listing = json.loads((contract / "municipalities.json").read_text())["municipalities"]
region = {m["code"]: m["immediate_region"] for m in listing}
centers = {}
if (state / "painel/centers.geojson").exists():
    for f in json.loads((state / "painel/centers.geojson").read_text())["features"]:
        centers[f["properties"]["CD_MUN"]] = [math.radians(x) for x in f["geometry"]["coordinates"]]

def kilometres(a, b):
    (x1, y1), (x2, y2) = centers[a], centers[b]
    h = math.sin((y2 - y1) / 2) ** 2 + math.cos(y1) * math.cos(y2) * math.sin((x2 - x1) / 2) ** 2
    return 2 * 6371.0088 * math.asin(math.sqrt(h))

def median(pairs):
    total, reached = sum(cases for _, cases in pairs), 0
    for distance, cases in sorted(pairs):
        reached += cases
        if 2 * reached >= total:
            return distance

checked = differences = 0
for path in sorted((contract / "treatment_flow").glob("*.json")):
    flow = json.loads(path.read_text())
    first, last = flow["period"]["value_years"]
    own, regional = {}, {}
    own_travels, regional_travels = {}, {}
    for residence, destination, cases in duckdb.execute(
            """SELECT residence, destination, sum(cases) FROM read_parquet(?)
               WHERE cancer_type = ? AND year BETWEEN ? AND ? GROUP BY ALL""",
            [str(state / "painel/treatment_flows.parquet"), path.stem, first, last]).fetchall():
        if residence in region:
            for group, travels, origin in ((own, own_travels, residence),
                                           (regional, regional_travels, region[residence])):
                counts = group.setdefault(origin, {})
                counts[destination] = counts.get(destination, 0) + cases
                if centers:
                    travels.setdefault(origin, []).append((kilometres(residence, destination), cases))
    published = [(own[code], own_travels.get(code), m) for code, m in flow["municipalities"].items() if "destinations" in m]
    published += [(regional[code], regional_travels.get(code), r) for code, r in flow["immediate_regions"].items()]
    for counts, travels, entry in published:
        total = sum(counts.values())
        named = {d["municipality"]: d["percent"] for d in entry["destinations"]}
        rest = sum(cases for code, cases in counts.items() if code not in named)
        others = entry["others"] or {}
        ok = named.keys() == {code for code, cases in counts.items() if cases >= 10}
        ok = ok and all(abs(percent - 100 * counts[code] / total) <= 0.5 for code, percent in named.items())
        if rest >= 10:
            ok = ok and "percent" in others and abs(others["percent"] - 100 * rest / total) <= 0.5
        else:
            ok = ok and others == ({"less_than": 100 * rest // total + 1} if rest else {})
        if "typical_distance_km" in entry:
            typical = median(travels)
            band = ("up_to_50" if typical <= 50 else "from_50_to_100" if typical <= 100
                    else "from_100_to_200" if typical <= 200 else "over_200")
            ok = ok and abs(entry["typical_distance_km"] - typical) <= 0.001 and entry["distance_band"] == band
        if "volume_band" in entry:
            yearly = sum(cases for distance, cases in travels if distance > 50) / (last - first + 1)
            volume = ("under_50" if yearly < 50 else "from_50_to_100" if yearly < 100
                      else "from_100_to_300" if yearly < 300 else "from_300")
            ok = ok and entry["volume_band"] == volume
        checked += 1
        differences += not ok
print(f"{checked} origens, {differences} diferenças")
sys.exit(bool(differences))
FLOW
```

## Serviço mais próximo

As versões a partir de `data-2026-12-29` trazem `nearest_services.csv` e `nearest_services.parquet`, do CNES. Não dependem do Tipo de câncer.

| `path` | `value` |
|---|---|
| `["municipalities", "<código>"]` | `distance_km`: quilômetros em linha reta até o serviço habilitado mais próximo, inclusive os só de radioterapia, com três casas. `up_to_50_km`: se ele fica a até 50 km, conforme a distância sem arredondar. `radiotherapy_distance_km`: distância da radioterapia mais próxima. |
| `["municipalities_with_service"]` | Códigos dos municípios com serviço habilitado. |

O valor é sempre do próprio município, mesmo quando a distância típica é da região. Para refazer, use o estado de `cnes` (`state-cnes.tar.gz`, ou `state-cancer-cnes.tar.gz` nas versões posteriores a `data-2026-12-29`): `facilities.parquet` traz os serviços e `centers.geojson`, os centros dos municípios.

## Repetir os filtros do Deslocamento

Com as tabelas de `data-2026-12-29` ou de uma versão mais nova, dá para filtrar por faixa de distância, UF e falta de serviço a até 50 km sem restaurar os JSON nem rodar o pipeline. Como no mapa do site, o município sem dado próprio usa a distância típica da sua Região imediata, e o serviço mais próximo é sempre o do próprio município. O exemplo lista os municípios de Pernambuco com distância típica acima de 100 km e sem serviço habilitado a até 50 km:

```bash
uv run --locked python - "$WORK/assets" all PE from_100_to_200,over_200 <<'FILTER'
import sys

import duckdb

assets, cancer_type, uf, bands = sys.argv[1:]
rows = duckdb.sql(
    f"""
    WITH flow AS (
        SELECT uf, path->>0 AS level, path->>1 AS code, path->>2 AS field, value
        FROM '{assets}/treatment_flow.parquet' WHERE file = 'treatment_flow/{cancer_type}.json'
    ), typical AS (
        SELECT level, code,
               max(value->>'$') FILTER (field = 'distance_band') AS band,
               max(TRY_CAST(value AS DOUBLE)) FILTER (field = 'typical_distance_km') AS km
        FROM flow WHERE field IN ('distance_band', 'typical_distance_km') GROUP BY ALL
    ), shown AS (
        SELECT code, band, km, 'município' AS origin FROM typical WHERE level = 'municipalities'
        UNION ALL
        SELECT flow.code, band, km, 'região' FROM flow JOIN typical
        ON typical.level = 'immediate_regions' AND typical.code = value->>'immediate_region'
        WHERE flow.level = 'municipalities' AND field IS NULL
    ), names AS (
        SELECT place->>'code' AS code, place->>'name' AS name
        FROM (SELECT unnest(value::JSON[]) AS place FROM '{assets}/contract.parquet'
              WHERE file = 'municipalities.json' AND path = '["municipalities"]')
    )
    SELECT nearest.uf, name, origin, km, band, (value->>'distance_km')::DOUBLE AS nearest_km
    FROM shown JOIN names USING (code) JOIN '{assets}/nearest_services.parquet' AS nearest
    ON nearest.path->>0 = 'municipalities' AND nearest.path->>1 = code
    WHERE nearest.uf = $uf AND list_contains(string_split($bands, ','), band)
          AND value->>'up_to_50_km' = 'false'
    ORDER BY name
    """,
    params={"uf": uf, "bands": bands},
).fetchall()
for row in rows:
    print(*row, sep="; ")
print(f"{len(rows)} municípios")
FILTER
```

Os códigos de algumas Regiões imediatas são iguais aos de municípios: separe sempre as linhas `municipalities` das `immediate_regions`. Os CSV têm as mesmas linhas. No DuckDB, leia-os com `read_csv(arquivo, all_varchar = true, max_line_size = 67108864)`, porque a linha da malha em `contract.csv` passa do limite padrão.

## Nível 3 — Refazer a partir das Fontes

Em um clone separado, prepare Python 3.14+, `uv`, Node 24, espaço para os insumos e os pré-requisitos de cada Fonte, [comum](data-sources.md) ou [do câncer](cancer/data-sources.md). Instale Chromium (`uv run playwright install chromium` ou `CHROMIUM_PATH`) para baixar os agregados oficiais do HPV, obtenha o arquivo local do Vigitel com `./download-vigitel.sh` ou `VIGITEL_INPUT_PATH` e confira a edição transcrita do INCA.

```bash
uv sync --locked
npm ci --prefix pipeline
uv run python -m pipeline run
```

O comando baixa, limpa, calcula, valida e exporta nos caminhos locais padrão. Confira o código de saída e as validações das Fontes. As séries podem ser regravadas pelos provedores, portanto o resultado pode divergir de uma Release anterior. Para preparar uma publicação em snapshot isolado, siga o [guia do mantenedor](data-update.md).

## Citar e reportar erros

Cite o Observatório do Câncer no Brasil, a Versão de dados, a URL da Release e a data de acesso. Cite também as Fontes originais conforme os [modelos e condições de reutilização](https://brazil-cancer-map.kvojps.workers.dev/metodologia/#reutilizacao-e-citacao). Ao [reportar um erro](https://github.com/kvojps/brazil-cancer-map/issues), inclua versão, arquivo, recorte, período, valor observado e referência esperada. Se houve reprodução, inclua o comando e a mensagem de erro.
