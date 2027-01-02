# Glossário — Observatórios do Brasil

Cada palavra tem um só significado em todos os Observatórios. Os termos comuns não dependem do tema, que aparece neles só como exemplo; o que é próprio de um Observatório fica no grupo dele.

## Comuns

**Observatório**: Um tema de dados abertos acompanhado município a município, com Indicadores, Fontes e Ações próprios. O Observatório do Câncer no Brasil é o primeiro; o segundo será o Observatório do Coração e AVC no Brasil. _Evitar_: "vertente"; "Observatório Cardiovascular" para o segundo; e "Observatório" sozinho para o conjunto deles, que são os Observatórios do Brasil.

**Observatórios do Brasil**: O conjunto dos Observatórios, reunidos num só site. Cada Observatório mantém o próprio nome e é citado por ele; o do conjunto entra só como assinatura. _Evitar_: "Observatório dos Dados Abertos no Brasil", o nome provisório, que parece avaliar os próprios dados abertos.

**Página do conjunto**: A página na raiz do site, que apresenta os Observatórios do Brasil e leva a cada um deles. _Evitar_: "página inicial", que se confunde com o Mapa inicial.

**Eixo**: Um agrupamento temático dos Indicadores de um Observatório. Cada Observatório tem os seus, e cada Indicador pertence a exatamente um.

**Panorama**: O Eixo que descreve o tamanho do problema. Reúne a Tendência de mortalidade e, no câncer, também os casos novos esperados (incidência estimada).

**Indicador**: Uma medida publicada no mapa (por exemplo, cobertura de mamografia), definida por fonte, abrangência geográfica e período.

**Recorte**: A parte do tema que filtra os Indicadores de um Observatório, escolhida num seletor. No câncer é o Tipo de câncer; no Coração e AVC, a Doença. É o nome do conceito, e na tela aparece sempre o nome próprio de cada um. _Evitar_: para lugar ou período.

**Mapa inicial**: O mapa do Brasil por município que abre cada Observatório, com suas Leituras e acesso à consulta municipal completa no próprio dashboard. A cor nunca expressa posição entre municípios. _Evitar_: para a raiz do site, que é a Página do conjunto.

**Leitura**: O que a cor do Mapa inicial mostra. A Situação e a Tendência são Leituras, e um Observatório pode ter outras.

**Meu município**: A consulta de um município no próprio Mapa inicial, reunindo os Eixos do Observatório e os indicadores disponíveis para o município ou, quando pertinente, para sua região, UF ou capital. É a visão local completa do tema, para entender e agir.

**Endereço**: O que a URL e a entrada de histórico guardam do Mapa inicial: o estado do mapa (o indicador, seu recorte e a Leitura), os filtros, o município do Meu município, a visualização (Mapa ou Lista), os detalhes abertos, a âncora do Eixo e o contexto de leitura, que inclui a linha aberta em cada Eixo. É o que faz o Voltar e um link compartilhado reabrirem a mesma leitura. _Evitar_: "rota" ou "estado da URL".

**Tendência**: A direção recente de um indicador, em uma de quatro classes: melhorando, piorando, estável (sabemos que quase não mudou) ou sem direção clara (a mudança é incerta demais para dizer). Quando nem há casos suficientes para calcular, o indicador fica como dado insuficiente, que não é uma Tendência. Aparece na linha de todo indicador que a tenha e é uma das leituras do Mapa inicial, a padrão quando não há Situação. "Melhorando" depende do indicador: para a mortalidade, é cair; para a cobertura, é subir. É sempre medida como variação percentual anual, em relação ao próprio valor do indicador. _Evitar_: pontos percentuais para expressar a Tendência. _Evitar_: "estável" para uma série que só não mostrou mudança significativa.

**Tendência de mortalidade**: A variação da taxa de mortalidade ao longo do tempo. Só ela pinta o mapa; o painel do Meu município também mostra a taxa de mortalidade, sem contagem de óbitos e sem Situação, porque a mortalidade não tem Referência.

**Ação**: Um próximo passo concreto de prevenção, cuidado ou acesso a direitos, associado a um indicador ou oferecido num eixo sem indicador pertinente. É orientação geral, disponível mesmo quando o dado é insuficiente, e não uma conduta individual determinada pela situação do município. A única exceção é o socorro: onde não há SAMU, a Ação não manda ligar 192 e orienta a procurar o serviço de emergência da cidade.

**Referência**: O valor com que a situação de um indicador é comparada. É a meta oficial (por exemplo, 100% dos casos tratados em até 60 dias); indicador sem meta compatível não tem Referência. Nunca é um ranking entre municípios.

**Situação**: O valor do indicador no período consolidado mais recente, em classes fixas. São quatro: menos de 25%, de 25% a 50%, de 50% até a Referência e atingiu a Referência. Quando menos é melhor, como no tabagismo, são só duas: atingiu a meta ou acima da meta. Quando o valor é sim ou não, como na Cobertura do SAMU, também são duas: tem ou não tem. O período é o último ano, salvo no indicador que declara somar mais de um. É a cor do modo "como está hoje" do Mapa inicial e aparece na linha do indicador. Indicador sem Referência não tem Situação. Nunca depende do valor de outros municípios. _Evitar_: "perto" e "longe".

**Região imediata**: O grupo de municípios vizinhos definido pelo IBGE cujo dado substitui o de um município com poucos casos, tanto no Mapa inicial quanto no Meu município. Para o cidadão, aparece como "toda a região de X". _Evitar_: "agregado" em texto para o público.

**Território**: No Mapa inicial, os municípios que mostram o dado da mesma Região imediata, desenhados como uma só área, sem divisa entre eles. Muda conforme o indicador e seu recorte, e vale na Situação e na Tendência. O município com dado próprio ou Dado insuficiente não entra no Território, mesmo dentro da região, e a seleção continua sendo de um só município. _Evitar_: como sinônimo de Região imediata, que é o grupo inteiro definido pelo IBGE.

**Dado insuficiente**: O estado de um indicador quando nem o município nem a sua Região imediata têm casos suficientes para calcular a Situação e a Tendência. Não é uma classe de Tendência, e a Ação continua aparecendo.

**Fonte**: O provedor oficial de onde vem um dado (por exemplo SISCAN ou IBGE), aquele que o site identifica e que deve ser citado junto com o Observatório. Uma Fonte pode alimentar mais de um Indicador. _Evitar_: "fonte" para a unidade de processamento do pipeline, que é a `source`, sempre escrita como código.

**Contrato de dados**: O conjunto de arquivos publicados com que o site é construído, com os valores prontos para exibir. É a única ligação entre o processamento dos dados e o site.

**Versão de dados**: Uma publicação datada e imutável do Contrato de dados de um Observatório e dos seus dados abertos, identificada por um nome como `data-cancer-2027-03-01`. Cada Observatório tem as suas; as de nome sem tema, como `data-2026-11-05`, são do câncer. É o que se cita e se verifica.

## Câncer

**Eixos do câncer**: Prevenção, Detecção precoce, Acesso ao tratamento e Panorama.

**Tipo de câncer**: O Recorte por localização do câncer (por exemplo mama ou próstata) que filtra os indicadores do mapa. A visão padrão é "Todos os cânceres", e o seletor oferece mama, colo do útero, próstata, colorretal e pulmão. Quando um eixo não tem indicador para um tipo, ele mostra por que não tem.

**Até 60 dias**: O Indicador da parte dos casos que começam o tratamento em até 60 dias do diagnóstico, o prazo garantido por lei, contada entre os que começaram por quimioterapia ou radioterapia. Sua Situação soma os três últimos anos consolidados.

**Fluxo de tratamento**: Os municípios onde os moradores de um lugar começam o tratamento do câncer. É contexto do Acesso ao tratamento e aparece no Mapa inicial em setas, só com um município selecionado, sem Situação nem Tendência: tratar-se fora do próprio município não é, por si, bom nem ruim. O peso está na distância, que é o Deslocamento. Descreve onde o tratamento começou, não o percurso inteiro nem o abandono. _Evitar_: "navegação do paciente", que é o acompanhamento individual previsto em lei.

**Deslocamento**: A distância em linha reta entre o município onde os moradores de um lugar vivem e aquele onde começam o tratamento do câncer, resumida pela distância típica (a mediana dos casos). Quanto maior, maior o peso para quem se trata. É a terceira Leitura do Mapa inicial do câncer, só no até 60 dias. Não tem Referência nem Situação, porque não há meta oficial de distância, e não conta quantas viagens foram feitas. _Evitar_: "trajeto" ou "distância percorrida", que supõem a estrada.

## Coração e AVC

**Eixos do Coração e AVC**: Prevenção, Socorro e hospital e Panorama.

**Doença**: O Recorte que filtra os indicadores do Coração e AVC: o conjunto das doenças do coração e da circulação, que é a visão padrão, o infarto ou o AVC. Equivale ao Tipo de câncer. _Evitar_: "tipo", que é do câncer.

**Cobertura do SAMU**: Se o município é atendido pelo SAMU 192, segundo o Ministério da Saúde. Não mede o tempo de chegada nem o número de ambulâncias, e onde não há SAMU pode existir outro serviço de socorro. _Evitar_: "sem socorro" para o município sem SAMU.

**Distância até o hospital**: A distância em linha reta entre o município e o mais próximo que tem hospital habilitado para a Doença escolhida: em cardiologia, no infarto; como centro de AVC, no AVC; em qualquer um dos dois, no conjunto. É uma Leitura do Mapa inicial do Coração e AVC, em faixas. Não tem Referência nem Situação, e hospital sem habilitação também pode atender. _Evitar_: "Deslocamento", que é do câncer e mede até onde os moradores de fato se tratam.

**Causa mal registrada**: A causa de uma morte que o atestado não define ou descreve de forma vaga, como parada cardíaca. Quando o registro muda, a Tendência pode mudar sem que a saúde tenha mudado; por isso, a direção das mortes só aparece quando se mantém ao estimar o destino dessas mortes. _Evitar_: "código garbage"; e "Dado insuficiente" para esses casos, que é ter poucos casos.
