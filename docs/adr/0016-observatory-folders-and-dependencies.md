# Uma pasta por Observatório dentro de `pipeline/` e de `site/`

**Vale para:** todos

Com um segundo Observatório, é preciso separar o que é de cada tema do que os dois dividem. Decidimos em 01/01/2027 que `pipeline/` e `site/` continuam sendo **um pacote cada**, com uma pasta por Observatório dentro deles, e que as dependências têm uma direção só:

- um Observatório pode importar do comum, e nunca de outro Observatório;
- o comum nunca importa de um Observatório;
- só os pontos de montagem conhecem todos: o registro das `source`s e a página do conjunto.

Um teste falha quando a regra é quebrada, no pipeline e no site. No código, os Observatórios são `cancer` e `heart_stroke` (`heart-stroke` nas pastas do site); o português fica nas URLs do [ADR 15](0015-observatory-url-prefixes.md).

A mudança faz parte da estruturação do monorepo e é feita em partes. O pipeline já segue a estrutura abaixo: as pastas das `source`s e dos testes, os nomes das `source`s, o estado em `data/clean/` e o CLI. O código e os testes do site também. Faltam as páginas e os dados publicados sob o prefixo de cada Observatório.

## Estrutura

```
pipeline/
  cli.py  paths.py  commands/
  shared/                     estatística, contrato, território, download e leitura do SIM
  sources/
    base.py  registry.py      um registro só, com todas as sources
    common/                   mesh, popsvs
    cancer/                   painel, cnes, siscan, sim, hpv, inca, vigitel
    heart_stroke/             sim e as demais da v1
  tests/                      o mesmo desenho
data/raw/<source>/                    brutos, comuns a todos
data/clean/<observatório>/<source>/   estado separado, com common/

site/src/
  shared/                     layout base, tema visual, menu, busca de município
  cancer/                     components, content, map, profile
  heart-stroke/
  pages/                      só montam o que está nas pastas acima
    index.astro  cancer/  coracao-e-avc/
site/public/
  dados/                      municipalities.json e municipalities.topojson
  cancer/dados/               manifesto, mapa, fichas, fluxo e serviço mais próximo
  coracao-e-avc/dados/
site/tests/<tipo>/            shared, cancer e heart-stroke
```

## Regras

- **Quando algo vira comum:** nasce comum o que não tem tema. O resto fica no câncer e só passa ao comum quando o segundo Observatório de fato o usar.
- **Como algo passa ao comum:** no primeiro ticket do segundo Observatório que o usa, em commit próprio e anterior ao código novo. Esse commit só move ou separa código e prova que os dados e as páginas do câncer não mudaram. A lista do que passa na v1 do Coração e AVC está em [#177](https://github.com/kvojps/brazil-cancer-map/issues/177).
- **Mapa e ficha municipal:** na v1 do Coração e AVC viram um mecanismo comum, que recebe de cada Observatório os Indicadores, os Recortes, os textos, as Ações e os Eixos. Ele aceita só o que os dois usam, sem opções para um terceiro.
- **Dados publicados:** só a malha e a lista de municípios são comuns. Cada Observatório tem o próprio `manifest.json`.
- **SIM:** o download, os arquivos brutos e a leitura dos registros são comuns. Cada Observatório tem a própria `source` `sim`, do `clean` em diante, porque as regras de causa são diferentes. O CNES e o Vigitel seguem o mesmo desenho.
- **CLI:** o nome da `source` leva o Observatório (`run --source cancer/sim`, `run --source common/mesh`). `run --observatory cancer` roda as comuns e as do câncer. Os nomes antigos deixam de existir.
- **Cabeçalho do site:** recebe do Observatório o nome, o prefixo, os itens de navegação, como montar o link de um município e o que preservar ao navegar. A interface está em `site/src/shared/observatory.ts`, e o câncer a preenche em `site/src/cancer/observatory.ts`.

## Alternativas consideradas

- **Um pacote por Observatório, mais um comum:** descartado. Há um só site e um só build, com as mesmas dependências. Seria mais configuração sem ganho hoje.
- **Um registro de `source`s por Observatório:** descartado. Uma população nova precisa recalcular os dois.
- **Uma `source` `sim` única:** descartada. Misturaria a redistribuição do C55 ([ADR 9](0009-c55-redistribution-cervix-only.md)) com a regra de causa do coração e AVC.
- **Generalizar desde já o mapa e a ficha municipal:** descartado. Sem o segundo uso, seria adivinhar o que muda entre os temas.
- **Copiar o mapa e a ficha para o Coração e AVC:** descartado. São cerca de 5 mil linhas, e cada correção teria de ser feita duas vezes.
- **Manter os nomes antigos das `source`s como atalho:** descartado. Quem reproduz uma Versão de dados antiga usa o código daquela tag.

## Consequências

- O caminho dos dados no git fica igual ao da URL, mas muda em relação ao atual `site/public/dados/`.
- A v1 do Coração e AVC inclui extrair do câncer as partes do mapa e da ficha que ela usar.
- Os guias e a metodologia pública mudam no mesmo commit que o CLI.
- As opções dos comandos de Release e o nome dos arquivos de estado estão no [ADR 18](0018-data-versions-per-observatory.md).
