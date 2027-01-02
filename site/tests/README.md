# Testes do site

Use Git, Node.js 24 (mínimo `22.23.4`) e as dependências de
`npm ci --prefix site`. Os JSON publicados já estão no repositório.
Para instalar e rodar o site, veja o [guia de desenvolvimento](../../docs/development.md).
As decisões de apresentação ficam no contrato de interface,
[comum](../../docs/ui-contract.md) e [do câncer](../../docs/cancer/ui-contract.md).

## Pastas

Cada tipo de teste (`node/`, `integration/` e `browser/`) se divide em `shared/`, o
que não tem tema, e `cancer/`, o que é do Observatório do Câncer. Um teste do comum
não importa de um Observatório. Hoje a integração e os testes de navegador são todos
do câncer, e `browser/shared/` guarda só a extensão de zoom que vários deles usam. A
pasta que ainda não tem arquivo não existe. Os comandos encontram os arquivos
`*.test.mjs` em qualquer subpasta. As pastas do código estão no
[guia de desenvolvimento](../../docs/development.md#organização-do-site).

## Node e integração

Execute na raiz do repositório.

| Comando | Cobertura |
| --- | --- |
| `npm run check --prefix site` | Diagnósticos de Astro e TypeScript. |
| `npm test --prefix site` | Node seguido de integração. |
| `npm run test:unit --prefix site` | Lógica, estado, renderização, tons e direção dos imports. |
| `npm run test:integration --prefix site` | Dados publicados, HTML estático e servidor de desenvolvimento. |

Node e integração dispensam Chromium e insumos do pipeline. A integração
gera o build em `site/dist/` e inicia seu próprio servidor de desenvolvimento.
Reserve cerca de 1 GB para a saída. Antes de executá-la, encerre qualquer
prévia do projeto. Execute o build e a integração em momentos distintos.

Para executar um arquivo na raiz:

```sh
node --test site/tests/node/cancer/map-tones.test.mjs
node --test site/tests/integration/cancer/municipality.test.mjs
```

### Tons do mapa

`npm run check:tones --prefix site` confere separadamente as distâncias da
paleta, os tons de “Não atende aos filtros” contra as classes, as faixas e Dado
insuficiente da Leitura, a hachura da faixa C sobre cada classe e o contraste das setas
e dos pontos de serviço sobre cada faixa do Deslocamento, nos dois temas. Os testes de
tons também fazem parte de `test:unit`.

## Comparar dois sites gerados

Use antes de publicar uma mudança que não deveria alterar as páginas, como mover
código de pasta, ou que só deveria alterar o que foi previsto, como trocar um
endereço. A ferramenta compara todas as páginas de dois builds, inclusive as
5.571 municipais, e falha se houver qualquer diferença fora da lista.

Gere o site de antes em outra pasta e o de depois na sua. Cada build ocupa
cerca de 1,4 GB. Execute da raiz:

```sh
git worktree add --detach ../site-before <commit de antes>
npm ci --prefix ../site-before/site
npm run build --prefix ../site-before/site
npm run build --prefix site
node site/scripts/compare-sites.mjs ../site-before/site/dist site/dist
git worktree remove --force ../site-before
```

A comparação leva cerca de dois minutos. Ela termina com código 0 quando não
há diferença fora da lista e com código 1 quando há, com a página e o trecho.
A mesma diferença em várias páginas aparece uma vez só, com as três primeiras e
o total de páginas.

| Compara | Não compara |
| --- | --- |
| Endereço de cada página e dos demais arquivos publicados: faltar ou sobrar é diferença. | Conteúdo dos arquivos que não são páginas, como os JSON de `/dados/`. |
| Título, descrição e texto, inclusive o que passa a ficar oculto com `hidden`, e os textos de `aria-label`, `alt`, `placeholder` e `title`. O espaço entre links, botões e outros elementos da mesma linha conta. | Aparência: `class`, `style` e, nos SVG, os atributos de desenho, como posição e cor. |
| Destino dos links e dos demais caminhos da página, e as âncoras. | Código dos scripts e os caminhos que eles montam no navegador. |
| Todos os outros atributos, como `value` de `meter` e `option`, `data-*`, `aria-*` e `popovertarget`. | Nome dos elementos: trocar `<h2>` por `<h3>` não é diferença. |
| Todas as `<meta>`, inclusive `robots`, `og:*` e `refresh`. | Espaço entre blocos, espaços repetidos (também em `<pre>`) e a troca de `<br>` por espaço. |

Só os nomes dos arquivos internos de estilo e script do Astro
(`/_astro/<nome>.<hash>.css` e `.js`) e os atributos `data-astro-cid-*`, que
ligam o estilo ao componente e mudam quando o arquivo muda de pasta, são
ignorados. A quantidade e a ordem dos arquivos internos na página contam.

### Diferenças previstas

Escreva a lista **antes** da mudança, em um JSON, e passe o arquivo como terceiro
argumento:

```json
[
  { "item": "page", "before": "/*", "after": "/cancer/*" },
  { "item": "page", "after": "/" },
  { "item": "link", "page": "*", "before": "/metodologia/*", "after": "/cancer/metodologia/*" },
  { "item": "text", "page": "*", "after": "Observatórios do Brasil" },
  { "item": "text", "page": "/metodologia/", "before": "Texto antigo.", "after": "Texto novo." }
]
```

- `item` é `page`, `file`, `title`, `description`, `text`, `hidden-text`, `label`,
  `link`, `anchor`, `attribute` ou `meta`, os mesmos nomes que aparecem no resultado.
- `before` e `after` trazem o valor inteiro, como o resultado o mostra: em
  `attribute`, `meter value=62`; em `meta`, `robots=noindex`. Só
  `after` prevê um acréscimo, e só `before`, uma retirada.
- `page` é o endereço da página **antes** da mudança e é obrigatório, exceto em
  `page` e `file`. Use `"*"` para todas.
- Um `*` por campo vale por qualquer trecho, e em `after` repete o trecho de `before`.
- Com `before`, a entrada vale em todo lugar em que casa, e a primeira que casa é a usada.
  O que deveria mudar e não mudou também é diferença: um link que ficou no
  endereço antigo falha.
- Um acréscimo é aceito, mas não exigido. Confira no resultado em quantas páginas apareceu.

No fim, o resultado mostra quantas vezes e em quantas páginas cada entrada foi
usada, ou `never used`. Uma entrada sem uso não falha, mas pede
conferência: a mudança prevista pode não ter acontecido.

## Navegador

Use Chromium com suporte a extensões locais para os testes de zoom nativo.
Defina `CHROMIUM_PATH` com o caminho absoluto para usar o mesmo executável
em toda a suíte. A maioria dos arquivos usa `/snap/bin/chromium` por padrão.
Para instalar e selecionar o Chromium do Playwright, execute na raiz:

```sh
cd site
npx playwright-core install chromium
export CHROMIUM_PATH="$(node --input-type=module -e 'import { chromium } from "playwright-core"; console.log(chromium.executablePath())')"
cd ..
```

No Linux, se faltarem bibliotecas de sistema, use
`npx playwright-core install --with-deps chromium` em `site/`.

Gere a saída estática ou use a saída deixada pela integração, se estiver
atualizada. Inicie a prévia em outro terminal, a partir da raiz:

```sh
npm run build --prefix site
npm run preview --prefix site -- --host 127.0.0.1 --port 4322
```

Com a prévia disponível, execute no terminal com `CHROMIUM_PATH` definido.
Ajuste `SITE_URL` se o Astro informar outra porta.

```sh
export SITE_URL=http://127.0.0.1:4322
npm run test:browser --prefix site
npm run test:a11y --prefix site
node --test site/tests/browser/cancer/municipality.test.mjs
```

`test:a11y` seleciona `accessibility.test.mjs` e
`map-state-accessibility.test.mjs`, ambos incluídos em `test:browser`, e
roda um arquivo por vez. Use `A11Y_REPORT_DIR` para guardar os relatórios
do axe, incluindo as verificações inconclusivas.

`test:browser` roda dois arquivos ao mesmo tempo. Com essa concorrência, a
suíte completa levou cerca de 11 minutos e ocupou perto de 4 GB de memória
além do que a máquina já usava. Para outra concorrência, chame o Node
direto. Passar a opção pelo npm, depois de `--`, não funciona, porque ela
chega depois dos arquivos e o Node a ignora.

```sh
node --test --test-concurrency=4 "site/tests/browser/**/*.test.mjs"
```

Use `--test-concurrency=1` se a concorrência 2 de `test:browser` atingir
os limites de tempo.

Ao terminar, use `npm run preview --prefix site -- stop`.

Uma sub-issue roda só os browser-tests listados no ticket; a suíte completa
roda uma vez, no fechamento da issue pai. Veja a
[verificação do site em dois níveis](../../docs/development.md#verificação-do-site-em-dois-níveis).

A [spec do câncer](../../docs/cancer/spec.md#17-pendências) registra a sessão pendente com
leitor de tela.
