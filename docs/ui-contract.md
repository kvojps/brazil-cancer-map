# Contrato de interface comum

Decisões de apresentação usadas pelo CSS e pelos testes que valem para todos os
Observatórios: layout base, tema visual, menu, busca de município e sumário das
páginas de leitura. As de cada Observatório ficam no contrato dele, que só
acrescenta a este ou registra uma exceção a ele: hoje, o
[contrato de interface do câncer](cancer/ui-contract.md). Os dois usam os mesmos
títulos de seção.

## Páginas e navegação

- A busca fica no cabeçalho de todas as páginas. A navegação principal reúne
  Mapa, Municípios por UF e Como calculamos. O índice fica em `/municipios/`.
- A logo reinicia a exploração e conserva o tema explícito válido.
- O tema tem um único controle com nome acessível, lua no claro e sol no
  escuro. Sem tema explícito válido, vale a preferência do sistema. Sem
  JavaScript, o controle fica oculto.
- O aviso de construção permanece no topo. A faixa integral e a leitura
  compacta do dashboard móvel seguem a [spec comum](spec.md#2-identidade-licenças-e-requisitos-de-lançamento).

## Fundamentos visuais

- Inter variável em subconjunto próprio, com `≥` e [licença](../site/public/fonts/OFL.txt).
  Algarismos tabulares apenas nos números. Pesos 600 para títulos e números
  e 500 para rótulos e controles. Escala de 12, 14, 16, 20, 24 e 32 px.
  Espaçamentos em múltiplos de 4 px.
- Marca monocromática na cor do texto, com a silhueta da malha do Brasil.
  Controles sem borda com superfície suave e raio de 8 px, de 40 px no desktop e
  44 px no celular. A seleção inverte texto e superfície. Cartões flutuantes
  têm raio de 12 px e sombra suave. Links têm sublinhado de 1 px.

| Token | Claro | Escuro |
|---|---|---|
| `--page` | `#f5f5f5` | `#0a0a0a` |
| `--surface` | `#fff` | `#1a1a1a` |
| `--soft` | `#efefef` | `#2a2a2a` |
| `--border` | `#d4d4d4` | `#333` |
| `--text` | `#171717` | `#f5f5f5` |
| `--muted` | `#525252` | `#a3a3a3` |
| `--link`, `--focus` | `#1a56b0` | `#8ab4f8` |
| `--notice-bg` / `--notice-text` | `#171717` / `#fafafa` | `#f5f5f5` / `#171717` |
| `--selection` | `#000` | `#fff` |

## Primeira tela no celular

- Abaixo de 768 px com JavaScript, o cabeçalho flutuante reúne menu, marca e
  busca expansível. Menu dá acesso às páginas, Fontes, código-fonte e tema.
- A busca informa quantos municípios encontrou e fecha ao selecionar.

## Desktop em tela cheia

- A partir de 768 px, aviso com pelo menos 43 px e cabeçalho de 48 px. De 768 a
  1023 px, o cabeçalho usa menu.

## Painel Meu município

Nada comum aqui: veja o [contrato de interface do câncer, Painel Meu município](cancer/ui-contract.md#painel-meu-município).

## Lista

Nada comum aqui: veja o [contrato de interface do câncer, Lista](cancer/ui-contract.md#lista).

## Municípios por UF

- Cabeçalho em faixa no fluxo, com menu abaixo de 1024 px. A busca só
  carrega a lista ao receber foco. Cada resultado é um link municipal,
  com alvo de 44 px no celular.
  Falha oferece “Tentar novamente” e acesso ao índice. Sem JavaScript,
  o ícone de busca leva ao índice.

## Como calculamos

- A partir de 881 px, sumário lateral fixo com seção atual
  marcada e leitura de 44 rem. Filetes separam as seções. Abaixo de 881 px,
  “Nesta página” abre o sumário sobre o texto e mostra a seção atual.
  A linha fica fixa a partir de 300 px de largura e altura. Sem JavaScript,
  o índice fica no fluxo.
- Tab leva do botão à lista. Escape fecha e devolve o foco ao botão.
  Escolher uma seção fecha o sumário e foca o destino, abaixo do aviso
  e do sumário.

## Sem mapa ou sem JavaScript

Sem JavaScript, o ícone de busca leva a Municípios por UF e o Menu continua
abrindo.

## Séries históricas em telas estreitas

Nada comum aqui: veja o [contrato de interface do câncer, Séries históricas em telas estreitas](cancer/ui-contract.md#séries-históricas-em-telas-estreitas).
