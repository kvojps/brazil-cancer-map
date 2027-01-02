# Contrato de interface

Decisões de apresentação usadas pelo CSS e pelos testes. As regras de navegação,
estado e consulta estão na [spec do câncer](cancer/spec.md#11-experiência) e os endereços municipais,
no [ADR 10](adr/0010-static-municipal-links.md). Os itens a confirmar continuam
em vigor até decisão do responsável. [Pendências da spec do câncer](cancer/spec.md#17-pendências).

## Páginas e navegação

- O Mapa inicial abre com o Brasil inteiro, até 60 dias × Todos os cânceres ×
  “Como está hoje”, sem seleção ou painel vazio. No seletor Leitura e na
  legenda sem JavaScript, “Como está hoje” também vem primeiro. “Deslocamento
  para tratamento” vem por último e, fora do até 60 dias, fica desabilitada com o
  motivo na própria opção. A busca fica no cabeçalho de todas
  as páginas. A navegação principal reúne Mapa, Municípios por UF e Como
  calculamos. O índice fica em `/municipios/`.
- A logo reinicia a exploração e conserva o tema explícito válido. O item
  Mapa conserva seleção, recorte, visualização e tema. A seleção usa o
  documento estático `/municipio/<código>-<nome>/`. A normalização da URL,
  os links antigos, as âncoras e Voltar/Avançar seguem a [spec do câncer](cancer/spec.md#111-mapa-inicial).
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

**Tons do mapa:**

| Classe | Claro | Escuro |
|---|---|---|
| Melhorando | `#0f6e6b` | `#35bdb6` |
| Piorando | `#d68f10` | `#e3a42c` |
| Estável | `#9aa0a9` | `#79818c` |
| Sem direção clara | `#d9dde2` | `#38414b` |
| Dado insuficiente, com pontos `#8a9099` | `#f3f2ec` | `#1e242b` |
| Hachura da faixa C: linha escura e linha clara | `rgba(0,0,0,.6)` e `rgba(255,255,255,.4)` | iguais |
| Fundo do mapa | `#f6f7f9` | `#12171d` |
| Divisas dos municípios e territórios | `#fff` | `#12171d` |
| Deslocamento: Até 50 km | `#f9cdb4` | `#4d2a14` |
| Deslocamento: 50 a 100 km | `#f79f6c` | `#8b4b24` |
| Deslocamento: 100 a 200 km | `#bd5700` | `#db804a` |
| Deslocamento: Mais de 200 km | `#5f2901` | `#ffd8c3` |
| Situação e Deslocamento: Não atende aos filtros | `#d7dff4` | `#35414d` |
| Tendência: Não atende aos filtros | `#b2c0d2` | `#4c5a6b` |
| Setas e anéis do Fluxo de tratamento | `#374151` | `#dfe3e8` |
| Contorno das setas e dos anéis | `#fff` | `#12171d` |
| Ponto de serviço habilitado | `#0b4f8a` | `#7cc0ff` |
| Contorno do ponto de serviço | `#fff` | `#12171d` |
| Situação: Menos de 25% | `#f7de72` | `#ecd660` |
| Situação: 25% a 50% | `#e09bb5` | `#e09bb5` |
| Situação: 50% até a meta | `#1f6fb5` | `#3f86d6` |
| Situação: Atingiu a meta | `#2a0d4f` | `#e6d6ff` |

A meta de distância entre tons é 8, com piso de 6 para pares que também se
distinguem por textura. Ela vale dentro de cada leitura e também entre o
amarelo de “menos de 25%” e o âmbar de “piorando”, com simulação de
daltonismo. O contraste reduzido de algumas classes no tema claro
depende de legenda, texto, Lista e pontos para manter a distinção.

A hachura da faixa C junta uma linha escura e uma clara, lado a lado, porque
uma cor só não se destaca bem ao mesmo tempo do roxo escuro e dos tons
claros. O desenho é o mesmo no mapa, na legenda, na Lista e no painel. A
linha escura fica a pelo menos 8 de todas as classes da Situação e da
Tendência, nos dois temas e com simulação de daltonismo. Como essa distância
exagera a diferença entre tons muito escuros, a linha que mais se destaca
também precisa de contraste de 2:1 com a classe. Dado insuficiente fica
fora da regra: só tem pontos.

As faixas do Deslocamento são quatro tons de um só matiz, perto de 50° em
OKLCH. Ficam a pelo menos 8 entre si, do âmbar de “piorando” e do amarelo de
“menos de 25%”, e a pelo menos 6 de Dado insuficiente, que tem pontos. Esta leitura não tem hachura: a
ressalva da Faixa C vem em texto.

O município que não atende aos filtros troca a cor da classe ou da faixa por um
só tom neutro e azulado, sem os pontos de Dado insuficiente nem a hachura da
Faixa C, e mantém as divisas. O tom fica a pelo menos 8 de todas as classes ou
faixas da Leitura e a pelo menos 6 de Dado insuficiente, que tem pontos, nos dois
temas e com simulação de daltonismo. A Tendência tem um tom próprio, entre
“estável” e “sem direção clara”, porque o das outras Leituras quase coincide com
“sem direção clara”. Ele também fica a pelo menos 8
do fundo do mapa, para a forma do país continuar reconhecível. Um véu transparente não serve: sob
ele, uma faixa escura passa por outra mais clara (de “100 a 200 km” para “Até
50 km”, distância de 1 a 3). O ponto de serviço desse município fica com 35%
de opacidade. O tom vale por município, mesmo dentro de um território unido, e
a legenda ganha “Não atende aos filtros” enquanto houver filtro aplicado.

Cada município com serviço habilitado tem um ponto azul com contorno de 1 px,
de 2,4 px de raio no Brasil inteiro a 7 px de perto. Em cada faixa, o ponto ou
o seu contorno, o que mais se destaca, tem contraste de pelo menos 3:1, e o
azul fica a pelo menos 8 da cor das setas. O ponto fica dentro da maior área
de terra do município, sob os contornos do mouse e da seleção e sob as setas,
e não recebe clique: quem responde é o município. O destino no próprio
município ou região é um anel cinza em volta do ponto, para os dois não se
confundirem.

As setas do Fluxo de tratamento só aparecem com um município selecionado, e
só as dele. Têm cor neutra, que não lembra classe nem faixa, e contorno de
1,5 px. A cor tem contraste de pelo menos 4,5:1 com a terra sem dado
(`--soft`), com o fundo do mapa e com o contorno. Nenhuma cor sozinha se
destaca das quatro faixas: em cada uma, a seta ou o seu contorno, o que mais
se destaca, tem pelo menos 4,5:1. A espessura cresce
com a porcentagem e com a aproximação do mapa. As setas mais grossas ficam
por cima. O contorno do mouse e o da seleção têm borda na cor da superfície.
Cada destino tem uma etiqueta de 12 px na cor da superfície, com nome e
porcentagem, fora da legenda, do painel e dos controles. As etiquetas não se
sobrepõem: sem espaço, saem as de menor porcentagem, que continuam no painel
e voltam ao aproximar o mapa. A região do dado regional tem contorno mais
fino que o do município.

As classes da Situação têm o mesmo nome no mapa, na Lista, na legenda e no
painel. A última segue o Indicador: “100% no prazo” (até 60 dias), “100% ou
mais” (mamografia e Papanicolau) e “Atingiu a meta (90%)” (HPV). O tabagismo,
fora do mapa, mostra “Atingiu a meta” ou “Acima da meta”; acima da meta não
usa cor de classe. A barra da linha usa a cor dos gráficos, não a de uma classe.
[Verificação de tons](../site/tests/README.md#tons-do-mapa).

O exame do colo do útero se chama “Papanicolau” no seletor, na legenda, no
tooltip, na Lista, no painel e nos títulos dos Eixos. O nome inteiro no mapa e
na Lista é “Papanicolau (25–64 anos; série até 2025)”; na linha do Eixo,
“Papanicolau, 25 a 64 anos”; na pergunta da legenda, da Lista e do painel,
“Dos Papanicolaus esperados, quantos foram feitos?”. Só a metodologia cita o nome citopatológico, para
explicar a equivalência, e a âncora `#citopatologico` continua valendo.

## Primeira tela no celular

- Abaixo de 768 px com JavaScript, o mapa ocupa a área abaixo do aviso, de
  ponta a ponta. O dashboard usa a viewport visual e mantém a rolagem
  interna, inclusive em paisagem, altura reduzida e ampliação. Um dedo move
  o mapa. O cabeçalho flutuante reúne menu, marca e busca expansível. Menu
  dá acesso às páginas, Fontes, código-fonte e tema.
- Filtros mostra o recorte vigente e abre uma folha não modal de até 50% da
  altura, com `popover="manual"`, seletores nativos de 44 px e atualização
  ao vivo. “Ver mapa” ou Escape fecha a folha. A legenda no canto inferior esquerdo mostra
  a pergunta, período, classes e Faixa C, e o ⓘ abre a explicação completa. Em “Deslocamento para tratamento”, mostra a pergunta, o período, as quatro faixas, Dado insuficiente e o ponto “Serviço habilitado”, sem Faixa C, e a frase da linha reta fica no ⓘ, que com seleção explica também as setas. Mapa/Lista
  fica à direita, acima do resumo quando houver, ou ao lado de Filtros na Lista.
- Depois dos três seletores, a mesma folha traz caixas de seleção com a cor do
  mapa, a UF e mais uma caixa. Em “Como está hoje” e “Tendência”, são as quatro
  classes da Leitura e “Só dado do próprio município”. Em “Deslocamento para
  tratamento”, as quatro faixas e “Sem serviço habilitado a até 50 km”. Todas têm alvos de 44 px. A folha continua com
  até 50% da altura e rola por dentro. “Limpar filtros” aparece ao lado de “Ver
  mapa”, sempre à vista, quando há filtro. O botão Filtros, que fica acima da
  folha, mostra quantos municípios atendem e quantos mostram o dado da região; na
  Lista, quem mostra é a barra dela, com a mesma frase: “N municípios atendem aos filtros”
  em 14 px, em duas linhas quando a barra tem menos de 460 px, e o dado da região em uma linha própria de 12 px.
  Com zero, a mensagem e “Limpar filtros” aparecem também sobre o mapa, no lugar da legenda, e acima da Lista.
  Em tela de menos de 640 px de altura com município selecionado, sobre o mapa fica só “Limpar filtros”: o botão Filtros, logo acima, já traz a mensagem.
  Ali o botão Filtros mostra só a contagem, no lugar da seleção, que o resumo já nomeia, e não encosta em Mapa/Lista.
- Menu, Busca, Filtros, Legenda e leitura do aviso abrem um por vez. O foco
  segue para o primeiro controle da superfície aberta e volta ao invocador
  visível ao fechar. Estado da consulta e histórico seguem a
  [spec do câncer](cancer/spec.md#112-meu-município-consulta-integrada).
- O enquadramento inicial inclui Fernando de Noronha e reserva espaço para
  filtros e legenda. A busca informa quantos municípios encontrou e fecha
  ao selecionar. Com pouco espaço, cabeçalho, exploração, resumo e
  detalhes admitem rolagem interna, com fontes preservadas. A reserva para
  o mapa pode chegar a zero. Sem JavaScript, leitura e rolagem ficam no fluxo.

## Desktop em tela cheia

- A partir de 768 px, aviso, cabeçalho, filtros e mapa preenchem
  `max(100dvh, 520px)`, com piso de 192 px para o mapa. A composição é por
  CSS, sem margens, cartões ou sombras. Aviso com pelo menos 43 px,
  cabeçalho de 48 px e barra de 97 px a partir de 1280 px: uma linha com os
  seletores de 40 px e Mapa/Lista à direita, e outra com os filtros. De 768 a
  1023 px, o cabeçalho usa menu e os seletores têm duas linhas.
  “Panorama territorial” e o nome do Indicador ficam disponíveis a leitores de tela.
- A linha dos filtros fica sempre à vista, em todas as Leituras: as classes, a UF
  e “Só dado do próprio município” ou, em “Deslocamento para tratamento”, as
  faixas, a UF e o serviço, em uma só linha a 1280 px. O país é enquadrado na
  área que sobra. Em janelas estreitas os filtros
  ocupam mais uma linha, conforme a Leitura; o país inteiro, se ninguém moveu o mapa,
  é enquadrado de novo. A quantidade de municípios que atendem e “Limpar
  filtros” ficam sob a barra, no lugar das ressalvas, e não mudam o tamanho do
  mapa; na Lista, entram no fluxo.
- O mapa tem 612 px de altura a 1280 × 800 e 712 px a 1440 × 900, com ou
  sem JavaScript. Selecionar um município reduz apenas a largura do mapa.
- Legenda no canto inferior esquerdo, com período, classes, acesso à
  explicação completa e, sem seleção, a pergunta do Indicador em “Como está
  hoje” e em “Deslocamento para tratamento”, e a frase correspondente à Leitura.
  Nessa última, a frase da linha reta continua com seleção, e a legenda ganha a seta e o anel. O ponto “Serviço habilitado” está na legenda enquanto o mapa mostra os pontos. O aviso de tipo com dado em poucas regiões tem texto na cor principal, peso 500 e barra lateral.
  O seletor Leitura tem 272 px, para caber “Deslocamento para tratamento”. A ressalva de 18 rem fica sob os filtros sem redimensionar
  o mapa e entra no fluxo da Lista. O enquadramento reserva legenda e
  ressalva com a menor perda de zoom. A legenda usa ajuda de 24 px no
  desktop e 44 px no celular.
- Meu município tem a altura do mapa e 400 px de largura, ou 480 px acima de
  1920 px. A Lista ocupa a área do mapa. Ambos admitem rolagem interna por
  teclado. O rodapé vem depois da primeira tela e é alcançável por End, Tab
  ou rolagem sobre as barras.

## Painel Meu município

- No celular, o resumo sobreposto mostra nome/UF, resultado e período.
  “Ver detalhes” é o único botão preenchido. O × “Limpar seleção” fica junto
  ao nome. Nos detalhes, o × “Fechar detalhes” fica no alto à direita, e a
  barra e a leitura rolam separadamente quando necessário. Alvos de
  “Ver detalhes”, “Compartilhar”, dos dois ×, de Legenda e Tipo de câncer
  têm pelo menos 44 × 44 px e 8 px de separação. Nomes longos e o valor
  selecionado do controle nativo quebram linha. No desktop, o nome fica
  fixo no topo da coluna.
- Legenda acompanha o resultado. O bloco segue esta ordem: aviso regional,
  quando houver, pergunta, frase com o número em 32 px, Situação e Tendência com cor
  e textura (a leitura do mapa primeiro), origem e período do valor, % sem
  informação em uma frase curta e aviso da Faixa C. A origem própria acompanha o período.
  A regional só aparece no aviso. Os [textos e o arredondamento](cancer/spec.md#9-referência-e-situação)
  são os mesmos no tooltip, na Lista, no resumo, no painel e na página sem JavaScript.
  No celular, a pergunta tem 12 px e a frase, 14 px. As três ações do resumo
  cabem em uma linha a 390 px, e o que não couber na altura rola dentro dele. Dado insuficiente
  substitui o valor por texto e pontos. Nesse caso, a Faixa C passa para o
  Eixo aberto, junto da Tendência da UF e da Ação. Em “Deslocamento para
  tratamento”, a frase é a da distância típica, seguida da faixa com a sua cor e da frase do serviço habilitado mais próximo, e a
  lista de destinos ocupa o lugar da Situação e da Tendência. No resumo recolhido,
  a faixa fica na linha da distância, o número tem 24 px, a frase do serviço e a ressalva da Faixa C,
  12 px, e os blocos ficam a 4 px, para sobrar mapa. O aviso da Faixa C não tem amostra de hachura. Mortalidade traz taxa e
  Tendência. C55 não calculável tem apresentação própria, sem pontos. HPV
  tem Situação e explica a série curta. A ressalva integral da próstata
  aparece no resumo e nos detalhes. O bloco é igual com os detalhes abertos,
  salvo a lista de destinos, que ali vem inteira.
  A margem, a explicação da falta de registro e a nota de “Todos os cânceres”
  ficam em “Entenda este número”.
- Um Eixo aberto por vez, com Acesso ao tratamento primeiro e resultados
  nos títulos fechados. A hachura da Faixa C no título vale para o 60 dias,
  que traz ali também o período somado do valor. Um valor regional começa
  por “Dado da região:”.
  O seletor de Tipo fica junto do rótulo e acompanha Mapa/Lista.
  Os valores vêm prontos do [Contrato de dados](cancer/spec.md#15-contrato-de-dados).
- **Linhas do Eixo** (nos quatro Eixos): `details` nativo por assunto,
  com título de 16 px, alvo de pelo menos 44 px, filete entre linhas e seta
  à direita. Fechada, a segunda linha traz o número em 16 px e, em 14 px,
  “Dado da região”, período somado e classes com cor e textura. Aberta, esse
  resumo sai, e o conteúdo segue a ordem da
  [spec do câncer](cancer/spec.md#112-meu-município-consulta-integrada), com a Ação à vista e
  os controles “Ver a evolução” e “Entenda este número”. No Indicador do
  mapa, ficam só a barra, a Referência e o que o bloco do topo não diz. Uma
  linha aberta por vez em cada Eixo. Abrir uma fecha a anterior e mantém o
  título acionado à vista. Voltar e Avançar restauram linha e posição. O aviso
  “Informação geral…” fecha o Eixo, uma vez. Sem JavaScript, as linhas abrem
  de forma independente.
- **Onde os moradores começam o tratamento:** a frase da distância típica abre
  a linha, com o número em destaque como nas outras frases. O volume da
  região vem logo depois, em texto comum, e fica fora do resumo recolhido do
  celular. Cada destino traz a
  distância depois do nome (“Recife (PE), a 325 km”) e a porcentagem à direita.
  Entre a frase e os destinos fica o serviço habilitado mais próximo e, depois
  deles, a radioterapia mais próxima, em texto comum. Quando o bloco do topo já
  traz a frase do serviço, a linha não a repete.
  Fechada: distância típica em 16 px e, em 14 px, o que ela é e o principal
  destino com a porcentagem.
- **Onde se tratar:** cada serviço ocupa duas linhas, nome e depois
  município, distância e “Com radioterapia”. Os demais ficam recolhidos.
- **Tipo sem Indicador:** a linha traz o nome do tipo e “Sem indicador”, com
  “Veja a orientação” ao lado. Em “Todos os cânceres”, a justificativa vem em
  texto secundário, uma vez, antes dessas linhas. Com o tipo escolhido, vem na
  linha aberta.
- Em Garanhuns, “Todos os cânceres”, a 390 px, o Acesso aberto tem no máximo
  1575 px; a Detecção precoce, 1990 px; e a Prevenção, 1766 px. A 390 × 844,
  “Ver detalhes” mostra a Situação, o título e o texto da primeira Ação sem
  rolar.
- **Panorama:** Mortalidade e Casos novos estimados, nessa ordem. A linha
  fechada dos casos diz “Na sua UF (PE)”, sem cor de classe. Os links da Ação
  da mortalidade para os outros Eixos ficam à vista. Em Garanhuns, “Todos os
  cânceres”, a 390 px, o Eixo aberto tem no máximo 747 px.
- **Anúncio da seleção:** só para leitores de tela. Selecionar um município não muda a altura do cabeçalho nem dos controles.
- Busca foca o nome sem rolar o documento. Abrir detalhes foca o nome nos
  detalhes e recolher devolve o foco a “Ver detalhes”. Conteúdo recolhido
  sai da ordem de foco. Limpar devolve o foco à busca ou ao seu botão.
  Toque no mapa conserva o foco da exploração e retira o tooltip. Mouse
  restaura o hover, inclusive em dispositivos híbridos. A seleção ganha
  contorno externo na cor da superfície.
- **Territórios:** municípios com o dado da mesma Região imediata aparecem
  sem divisa entre si, sem falhas no preenchimento nem na hachura. As
  demais divisas permanecem, conforme a [spec do câncer](cancer/spec.md#111-mapa-inicial).
  O mouse contorna o território inteiro, ou só o município com dado
  próprio ou Dado insuficiente. A seleção contorna só o município e, em
  “Deslocamento para tratamento”, também a região do dado regional.
- **Enquadramento:** escolher um município no mapa conserva o zoom. Só em
  “Deslocamento para tratamento” a escolha ajusta o mapa à origem e a todos os
  destinos publicados, com 44 px de margem para as etiquetas, descontando
  painel e controles. Se sobrar menos de 48 px de mapa, a margem cai para 8 px. As condições estão na [spec do câncer](cancer/spec.md#111-mapa-inicial).
- “Compartilhar” é secundário e fica junto de “Ver detalhes” no resumo,
  abaixo do nome nos detalhes móveis e junto ao nome no desktop.
  Compartilhamento e cópia seguem a [spec do câncer](cancer/spec.md#112-meu-município-consulta-integrada).
  “Link copiado” aparece em uma região de status por três segundos, com
  prazo renovado a cada cópia e alinhamento ao botão quando couber.
  Em caso de falha, o campo “Link da consulta municipal” recebe foco com
  o endereço selecionado.
- Falha do perfil tem mensagem e “Tentar novamente” no resumo e difere
  de Dado insuficiente ou “Sem dado neste recorte”. O foco, a câmera e o
  contexto de cada visualização seguem as regras da
  [spec do câncer](cancer/spec.md#111-mapa-inicial), inclusive em rotação, recarga e nova tentativa.
  Girar o celular e voltar retoma o enquadramento anterior, mesmo que a pessoa
  tenha deixado a seleção sob os controles.

## Lista

- Substitui o mapa na mesma área, com ordem por UF e nome. A própria
  largura da Lista define a apresentação. Abaixo de 640 px, cada linha
  exibe nome, classe com cor e textura, Faixa C quando aplicável e o número
  da frase em 20 px. Se o dado é regional, “Dado da região” vem entre o nome e
  a classe. O nome seleciona o município. O ⌄ expande a origem por extenso, no
  mesmo lugar, e UF, outra leitura, nota do valor, frase, % sem informação e
  qualidade do registro. Nas duas formas, a origem vem antes do valor.
- Na forma larga, a tabela tem filetes, cabeçalho e coluna do município
  fixos, e valores tabulares alinhados à direita. As duas formas mantêm
  semântica de tabela, rótulos em texto, `aria-colindex` e
  `aria-expanded` no controle da linha. “Dados em lista” e a legenda da
  tabela ficam disponíveis a leitores de tela.
- Em “Como está hoje”, a pergunta do Indicador fica visível acima do período.
- Em “Deslocamento para tratamento”, as colunas são origem do dado, faixa de
  distância, distância típica, serviço habilitado mais próximo, casos por ano na
  região, destinos com distância e porcentagem e período, com a pergunta “Quanto
  os moradores se deslocam para começar o tratamento?”. A linha estreita fechada exibe nome,
  faixa em texto com a cor do mapa e distância típica em 20 px, ou “No próprio
  município” em 14 px; “Todos os cânceres” e “Dado da região” vêm antes da faixa
  quando se aplicam. O ⌄ expande os demais campos. Sem dado, exibe “Dado
  insuficiente” e “—”, e mantém o serviço mais próximo. A ordem continua por UF e
  nome, nunca por distância. Sem o documento de serviços, a coluna dele não aparece.
  O aviso de poucas regiões com dado aparece só no Mapa.
- **Filtros:** o Mapa e a Lista mostram sempre os mesmos municípios. A Lista tira
  as linhas que não atendem. A UF dela é a mesma dos filtros, em todas as
  Leituras: no celular os dois seletores andam juntos e, a partir de 768 px, fica
  só o da barra. A frase “N municípios atendem aos filtros”, seguida de “; M mostram
  o dado da região” quando houver algum, os mesmos que a Lista marca, é anunciada uma vez
  por mudança de filtro, mesmo que o texto se repita, por uma única região de status, com
  a folha aberta ou fechada. Trocar de Indicador ou Tipo só a repete se ela mudar. A
  contagem da Lista não é anunciada. Depois de limpar, o foco vai para o primeiro
  filtro ou, com a folha fechada, para Filtros.
- **Filtro de classe:** as quatro classes da Leitura aparecem sempre, com os nomes
  da legenda, inclusive o de “atingiu a meta” próprio de cada Indicador. Dado
  insuficiente não é opção e não atende a nenhuma. Mais de uma classe soma os
  municípios, e a classe combina com a UF. Ao mudar de Leitura, a classe sai.
- **Filtros do Deslocamento:** a faixa filtrada é a do Tipo de câncer escolhido,
  a que pinta o mapa. Um município com Dado insuficiente nesse tipo não atende a
  nenhuma faixa, mesmo que a linha dele mostre “Todos os cânceres”, mas pode
  atender à UF e ao serviço. Sem o documento de
  serviços, a caixa do serviço fica desabilitada e desmarcada, com
  “Indisponível: os serviços habilitados não foram carregados.”
- A barra mantém UF e contagem, com período da Tendência ou Referência e
  ano do valor à vista. “Como ler esta lista” reúne as notas e a Faixa C.
  No celular, a rolagem é interna e permite alcançar a última linha e
  manter o foco acima do resumo. Notas abertas têm rolagem própria.
  Alternar visualizações preserva a exploração durante a visita.

## Municípios por UF

- Linhas com filete, sigla, nome e contagem. A expansão nativa usa
  `details` e exibe em colunas links municipais com alvos de 44 px.
- Cabeçalho em faixa no fluxo, com menu abaixo de 1024 px. A busca só
  carrega a lista ao receber foco. Cada resultado é um link municipal,
  com alvo de 44 px no celular.
  Falha oferece “Tentar novamente” e acesso ao índice. Sem JavaScript,
  o ícone de busca leva ao índice.

## Como calculamos

- `/metodologia/` preserva as 12 âncoras e usa o cabeçalho das páginas de
  leitura. A partir de 881 px, sumário lateral fixo com seção atual
  marcada e leitura de 44 rem. Filetes separam as seções. Abaixo de 881 px,
  “Nesta página” abre o sumário sobre o texto e mostra a seção atual.
  A linha fica fixa a partir de 300 px de largura e altura. Sem JavaScript,
  o índice fica no fluxo.
- Tab leva do botão à lista. Escape fecha e devolve o foco ao botão.
  Escolher uma seção fecha o sumário e foca o destino, abaixo do aviso
  e do sumário.

## Sem mapa ou sem JavaScript

Busca, Lista e consulta funcionam sem WebGL ou malha carregada. Lista
municipal, camada, Fluxo de tratamento, serviços habilitados, mapa/malha e perfil têm recuperação independente. Sem
JavaScript, Mapa/Lista fica oculto e a área do mapa e o ícone de busca
levam a Municípios por UF. O Menu e a folha móvel de Filtros continuam
abrindo. A folha contém os seletores desativados, o aviso e o link para
o índice. Cada documento municipal mantém os quatro Eixos, Ações,
ressalvas, fontes e links nativos dos seis Tipos de câncer, inclusive
pelas âncoras antigas.

## Séries históricas em telas estreitas

Os cinco gráficos ajustam apenas as coordenadas horizontais, com 200 px
de altura, rótulos de 16 px, margens de 64 px à esquerda e 32 px à direita,
anos finais alinhados à direita e nota de dose única dentro do gráfico.
Abaixo de 240 px, a rolagem fica restrita ao gráfico e aceita foco por
teclado, com texto de pelo menos 12 px. Sem JavaScript, o SVG de 570 px
rola localmente. A tabela permanece disponível.
