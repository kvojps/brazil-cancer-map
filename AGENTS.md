## Idioma

Código e commits em inglês: identificadores, módulos, nomes de arquivo, flags do
CLI, testes, comentários, docstrings e mensagens de commit. Em português ficam os
textos que o público lê no site e os documentos (spec, tickets, glossário, README).

Ao traduzir um termo do `GLOSSARY.md` para o código, use sempre a mesma palavra em
inglês (por exemplo Tendência → `trend`, Situação → `status`, Região imediata →
`immediate_region`).

## Commits

Mensagens de commit seguem o padrão Conventional Commits
(`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:` etc.).

## Fluxo de features

- Features pequenas: `grill-with-docs` → `to-spec` → `to-tickets` →
  `implement` ou `implement-spec`.
- Features maiores: o mesmo fluxo, com `wayfinder` no lugar de
  `grill-with-docs`.

Cada etapa só roda quando o usuário a pede explicitamente. Ao concluir
uma etapa, não inicie a seguinte por conta própria. Concordar com o diagnóstico,
o escopo ou as recomendações não autoriza a implementação.

## Estrutura e guias

O projeto é o Observatório do Câncer no Brasil, um monorepo com duas partes,
ligadas só pelo contrato de dados (spec comum, seção 15): os JSON em `site/public/dados/`.

- **`pipeline/`**: Python, rodado com `uv`. Calcula toda a estatística. Antes de
  criar, mover ou alterar código ou testes do pipeline, leia
  [Organização do pacote](docs/development.md#organização-do-pacote) e as duas
  seções seguintes, sobre o formato das `source`s e os testes. O mapa das pastas e
  das siglas está em [`pipeline/README.md`](pipeline/README.md).
- **`site/`**: Astro com saída estática. Recebe taxa, razão, classe da Tendência,
  Situação, cascata e faixa A/B/C prontas do pipeline e só as exibe. Antes de criar,
  mover ou alterar código ou testes do site, leia
  [Organização do site](docs/development.md#organização-do-site).

`data/raw/` e `data/clean/` são locais e ficam fora do git.

Leia conforme a tarefa:

- Antes de mudar código, a seção que toca o ticket, com o mesmo número nas duas specs:
  a comum, [`docs/spec.md`](docs/spec.md), e a do câncer, [`docs/cancer/spec.md`](docs/cancer/spec.md).
- Telas e Fontes, também em um documento comum e um do câncer:
  contrato de interface ([`docs/ui-contract.md`](docs/ui-contract.md) e
  [`docs/cancer/ui-contract.md`](docs/cancer/ui-contract.md)) e Fontes de dados
  ([`docs/data-sources.md`](docs/data-sources.md) e
  [`docs/cancer/data-sources.md`](docs/cancer/data-sources.md)).
- Setup, comandos, verificações, branches e PRs: [`docs/development.md`](docs/development.md).
- Atualizar e publicar dados: [`docs/data-update.md`](docs/data-update.md).
- Verificar ou reproduzir dados: [`docs/reproducibility.md`](docs/reproducibility.md).

Mudança em comando do CLI, fluxo de atualização ou pré-requisito atualiza o guia
correspondente no mesmo commit.

## Agent skills

### Issue tracker

Issues e specs de trabalho vivem no GitHub Issues de `kvojps/brazil-cancer-map`.
Antes de criar, consultar, atualizar ou fechar tickets, leia
`docs/agents/issue-tracker.md`.

Ao concluir todos os critérios de aceite de um ticket, marque-os, registre a
solução com links para os commits ou PR e feche a issue antes de encerrar a
tarefa. Issue pai de especificação tem conferência própria, descrita no mesmo
documento.

### Triage labels

Usamos os cinco rótulos padrão.
Antes de realizar triagem, leia `docs/agents/triage-labels.md`.

### Domain docs

O projeto tem contexto único: `GLOSSARY.md` e `docs/adr/` na raiz. Em divergência
com uma spec, vale o ADR mais recente.
Antes de explorar o domínio, leia `docs/agents/domain.md`.
