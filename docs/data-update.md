# Atualizar e publicar os dados

Execute os comandos na raiz do repositório. A atualização é manual. Consulte o calendário, os insumos e os limiares de cada `source` em [Fontes de dados comuns](data-sources.md) e [do câncer](cancer/data-sources.md). Uma nova extração segue os períodos configurados no código. Revise o pipeline antes de acrescentar um ano de mamografia, POPSVS ou uma edição INCA e preserve o encerramento da série de citopatológico em 2025.

```mermaid
flowchart TD
    base["Contrato de dados e estado locais"] --> update["update cria uma proposta isolada"]
    update --> group["Executar o grupo em uma cópia da proposta"]
    group --> success{"O grupo passou?"}
    success -->|Sim| accept["Incorporar o grupo à proposta"]
    success -->|Não| discard["Descartar o grupo e registrar a falha"]
    accept --> next{"Restam grupos independentes?"}
    discard --> next
    next -->|Sim| group
    next -->|Não| review["Revisar dados, estado e update.json"]
    review -->|Corrigir falhas| update
    review -->|Aprovar| export["Exportar e conferir os assets"]
    export --> release["Publicar a Versão de dados como Release"]
    release --> site["Restaurar os JSON, verificar e commitar"]
    site --> deploy["Integrar e publicar o site"]
```

## Preparar uma atualização

Instale Python 3.14+, `uv` e rode `uv sync --locked`. Use a árvore limpa (`git status --porcelain`), o Contrato de dados em `site/public/dados/` e o estado correspondente em `data/clean/<grupo>/<source>/`. Se as pastas das `source`s ainda estão direto em `data/clean/`, [mova-as antes](#mover-o-estado-local-para-as-pastas-dos-grupos): `update` e `export-release` param se encontrarem uma `source` no lugar antigo. Reserve disco para os insumos e as cópias por grupo. Para retomar em outra máquina, use `restore-release` e `restore-state` do [nível 2 do guia do pesquisador](reproducibility.md#nível-2--recalcular-com-o-estado) e, se a versão for `data-2026-12-29` ou anterior, mova as pastas do estado. Restaure em destinos novos fora da árvore e ajuste `DATA_DIR` e `CLEAN_DIR` no exemplo.

- **HPV** exige Chromium para a coleta oficial (`uv run playwright install chromium` ou `CHROMIUM_PATH`). A consulta cobre de 2020 até o ano corrente.
- **Vigitel** exige obter o arquivo com `./download-vigitel.sh` ou indicá-lo com `VIGITEL_INPUT_PATH`.
- **Painel** exige um estado com `data/clean/cancer/painel/treatment_flows.parquet`. O de `data-2026-12-25` ou anterior não tem esse arquivo: inclua `cancer/painel` na atualização. Sem isso, o empacotador mantém o estado antigo, e a Release não permite recalcular o Fluxo de tratamento. O estado também precisa dos centros do Deslocamento, `centers.geojson` e `region_centers.json`, que o de `data-2026-12-28` ou anterior não tem. O `clean` os tira da malha publicada: sem eles, o cálculo para com `this state predates the displacement`.
- **INCA** usa a edição transcrita e versionada. Revise a referência e o pipeline para trocar de edição.
- **`cancer/cnes`** recalcula o serviço mais próximo a partir de `facilities.parquet`. Se o estado for anterior ao `nearest_services.json`, o `export` para e pede o `compute`: rode `uv run python -m pipeline run --source cancer/cnes --step compute`.
- **`common/mesh`, `cancer/cnes` e `cancer/painel`** usam mapshaper. Instale Node e rode `npm ci --prefix pipeline`.

```bash
WORK=$(mktemp -d)
DATA_DIR=site/public/dados
CLEAN_DIR=data/clean
uv run python -m pipeline update --source cancer/painel --source cancer/cnes --source cancer/hpv \
  --data-dir "$DATA_DIR" --clean-dir "$CLEAN_DIR" --output "$WORK/proposal"
```

`update` passa por `download`, `clean`, `compute`, `validate` e `export`. A proposta contém `dados/`, `clean/` e `update.json`. O contrato e o estado de entrada permanecem intactos.

Repita `--source` para selecionar mais de uma. O nome leva o grupo, e um nome sem ele, como `painel`, falha com a lista dos disponíveis. `common/popsvs` agrupa `cancer/siscan`, `cancer/siscan_cytopathology` e `cancer/sim` por dependerem da mesma população. Escolher só `cancer/sim` usa a população do snapshot. O `POPSBR25.zip` traz a versão revista e a anterior, e o `clean` usa a revista ([detalhes](data-sources.md#popsvs)). `common/mesh` inclui todas as `source`s no mesmo grupo. Uma falha descarta toda a cópia do grupo, mantém seus dados e estado anteriores e deixa os grupos independentes seguirem. O comando retorna código 1 se algum grupo falhar. Veja a [verificação de isolamento e continuidade](https://github.com/kvojps/brazil-cancer-map/blob/04c2e4921f8b21f449b9f30601e900b9a12352a2/docs/data/pipeline-reorganization-verification.md).

## Mover o estado local para as pastas dos grupos

O estado fica em `data/clean/<grupo>/<source>/`, com o grupo `common` ou `cancer`. Antes, ficava em `data/clean/<source>/`. Os arquivos são os mesmos: basta mover as pastas, sem baixar nem recalcular nada. Na raiz do repositório:

```bash
STATE=data/clean
mkdir -p "$STATE/common" "$STATE/cancer"
for source in mesh popsvs; do
  if [ -d "$STATE/$source" ]; then mv -n "$STATE/$source" "$STATE/common/"; fi
done
for source in painel cnes siscan siscan_cytopathology sim hpv vigitel; do
  if [ -d "$STATE/$source" ]; then mv -n "$STATE/$source" "$STATE/cancer/"; fi
done
ls "$STATE" "$STATE/common" "$STATE/cancer"
```

- `mv -n` nunca substitui o que já existe. Se uma `source` continuar direto em `data/clean/`, a pasta nova dela já existia: compare as duas antes de decidir qual fica.
- A pasta `hpv` vai inteira, com `months/` e `audit.json` da auditoria.
- `data/raw/` não muda. `cancer/inca` não tem estado, e as pastas que não são de `source` ficam onde estão.

Os mesmos comandos servem para um estado de `data-2026-12-29` ou anterior, depois de restaurado com o [código gerador da versão](reproducibility.md#nível-2--recalcular-com-o-estado). Se ele estiver em outro lugar, troque o valor de `STATE`.

## Revisar a proposta

1. Confira `attempted_at`, `selected`, `successful` e `failures` em `"$WORK/proposal/update.json"`. Se houver falha, preserve o log, corrija a causa e prepare outra proposta em um destino novo. O cache de download pode ser reaproveitado.
2. Rode `git diff --no-index "$DATA_DIR" "$WORK/proposal/dados"`. Código 1 nesse comando indica diferenças. No `manifest.json`, confira o commit em `pipeline_version` sem `-dirty`, a proveniência e os períodos por Indicador e Tipo de câncer.
3. Confira mapas e perfis, com atenção a períodos provisórios, valores ausentes, alertas e mudanças em séries, Tendência, Situação, cascata e faixa A/B/C. Investigue divergências com as referências e os limiares por Fonte, nas [Fontes de dados comuns](data-sources.md) e [do câncer](cancer/data-sources.md).

## Publicar a Release e incorporar os JSON

Use `dados/` e `clean/` da mesma proposta. Gere os assets em um destino novo e confira o conteúdo. Cada asset deve ter menos de 2 GiB. Mantenha `data/raw/`, extratos de pacientes e a auditoria HPV fora da Release. O empacotador limita o estado HPV a `official.json` e `census.parquet` e copia os diretórios das demais `source`s. Cada uma sai em um `state-<grupo>-<source>.tar.gz`, como `state-common-popsvs.tar.gz` e `state-cancer-sim.tar.gz`. Uma `source` sem pasta em `--state-dir` fica de fora sem erro: confira se há nove arquivos de estado, todos menos o de `cancer/inca`, que não tem estado. Confira e autorize o estado Vigitel a cada publicação, pois contém entrevistas sem identificadores diretos. As limitações do estado por Versão de dados estão no [guia do pesquisador](reproducibility.md#nível-2--recalcular-com-o-estado).

```bash
uv run python -m pipeline export-release --data-dir "$WORK/proposal/dados" \
  --state-dir "$WORK/proposal/clean" --output "$WORK/assets"
```

Confira, antes de publicar:

- **Deslocamento:** há `treatment_flow` e `nearest_services` em CSV e Parquet, com a coluna `uf`, que vem do `municipalities.json` da mesma proposta. O trecho [Repetir os filtros](reproducibility.md#repetir-os-filtros-do-deslocamento) precisa listar os municípios esperados.
- **Contagens:** as tabelas do Deslocamento trazem só porcentagens, distâncias e faixas. As contagens ficam no estado de `cancer/painel`.
- **Restauração e recálculo:** em um clone separado, siga os níveis 1 e 2 do [guia do pesquisador](reproducibility.md) com os assets gerados, sem rede e sem `data/raw/`. As duas comparações precisam dar zero diferenças.

Para publicar, use o GitHub CLI autenticado (`gh auth login`), com permissão no repositório, e substitua `data-AAAA-MM-DD` por uma versão inédita. `release` reexporta os assets e chama `gh release create`. Para outro repositório, use `--repository owner/repo`.

```bash
uv run python -m pipeline release data-AAAA-MM-DD --data-dir "$WORK/proposal/dados" \
  --state-dir "$WORK/proposal/clean" --output "$WORK/assets"
```

`release` usa uma nota padrão e reempacota o estado, o que muda os bytes dos `state-*.tar.gz`. Quando a versão muda o método ou os checksums já foram registrados, publique os próprios assets conferidos, com notas que expliquem a mudança:

```bash
gh release create data-AAAA-MM-DD "$WORK"/assets/* --repo kvojps/brazil-cancer-map \
  --title "Dados — data-AAAA-MM-DD" --notes-file "$WORK/notes.md" --latest
```

Se a publicação falhar, confira `gh release view data-AAAA-MM-DD` e os assets antes de tentar de novo. A tag publicada é imutável e a CLI não faz rollback.

A Release disponibiliza os dados abertos. O site passa a usar a nova versão após incorporar os JSON e fazer o deploy. Para a incorporação, abra uma branch de trabalho a partir de `hml`, use Node 24 (mínimo do site: 22.23.4) e `npm ci --prefix site`:

```bash
uv run python -m pipeline restore-release --assets "$WORK/assets" --output site/public/dados
npm run check --prefix site
npm run build --prefix site
git diff -- site/public/dados
```

Se as verificações passarem e o diff corresponder à proposta, faça o commit na branch de trabalho:

```bash
git add site/public/dados
git commit -m "data: publish data-AAAA-MM-DD"
```

Envie a branch e abra o PR para `hml`. A publicação do site segue a promoção de `hml` para `main`, descrita no [guia de contribuição](development.md#contribuir). Registre o commit gerador do manifesto e o commit de incorporação. A [prova da Versão de dados](cancer/data/traceable-version-2026-12-29.md) registra os checksums, a restauração e o recálculo da Release `data-2026-12-29`.

## Auditoria HPV opcional

A auditoria com microdados é local e separada da atualização oficial. Use `hpv-audit --step download` e `hpv-audit --step clean` com `--year` para preparar cada ano. `hpv-audit --step compute` exige o histórico completo e é executado sem `--year`. Veja os [comandos e insumos da auditoria](cancer/data/hpv-official-inputs.md).
