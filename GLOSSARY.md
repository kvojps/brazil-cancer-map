# Glossário — Observatório do Câncer no Brasil

**Observatório**: Um tema de dados abertos acompanhado município a município, com Indicadores, Fontes e Ações próprios. O Observatório do Câncer no Brasil é o primeiro; o segundo será o Observatório do Coração e AVC no Brasil. _Evitar_: "vertente"; "Observatório Cardiovascular" para o segundo; e "Observatório" sozinho para o conjunto deles, que são os Observatórios do Brasil.

**Observatórios do Brasil**: O conjunto dos Observatórios, reunidos num só site. Cada Observatório mantém o próprio nome e é citado por ele; o do conjunto entra só como assinatura. _Evitar_: "Observatório dos Dados Abertos no Brasil", o nome provisório, que parece avaliar os próprios dados abertos.

**Eixo**: Um dos quatro agrupamentos temáticos do mapa: Prevenção, Detecção precoce, Acesso ao tratamento e Panorama. Cada indicador pertence a exatamente um eixo.

**Indicador**: Uma medida publicada no mapa (por exemplo, cobertura de mamografia), definida por fonte, recorte geográfico e período.

**Panorama**: O eixo que descreve o tamanho do problema: casos novos esperados (incidência estimada) e a tendência de mortalidade.

**Tendência de mortalidade**: A variação da taxa de mortalidade ao longo do tempo. Só ela pinta o mapa; o painel do Meu município também mostra a taxa de mortalidade, sem contagem de óbitos e sem Situação.

**Mapa inicial**: O panorama do Brasil por município, com a Situação como leitura padrão, a Tendência como leitura alternativa, o Deslocamento para tratamento como terceira leitura no até 60 dias e acesso à consulta municipal completa no próprio dashboard. A cor nunca expressa posição entre municípios.

**Meu município**: A consulta de um município no próprio Mapa inicial, reunindo os quatro Eixos e os indicadores disponíveis para o município ou, quando pertinente, para sua região, UF ou capital. É a visão local completa do cuidado com o câncer, para entender e agir.

**Endereço**: O que a URL e a entrada de histórico guardam do Mapa inicial: o estado do mapa (indicador, Tipo de câncer e modo), os filtros (a UF, em todas as Leituras, a classe da Situação ou da Tendência e só dado do próprio município, nessas duas Leituras, e a faixa e o serviço do Deslocamento), o município do Meu município, a visualização (Mapa ou Lista), os detalhes abertos, a âncora do Eixo e o contexto de leitura, que inclui a linha aberta em cada Eixo. É o que faz o Voltar e um link compartilhado reabrirem a mesma leitura. _Evitar_: "rota" ou "estado da URL".

**Tendência**: A direção recente de um indicador, em uma de quatro classes: melhorando, piorando, estável (sabemos que quase não mudou) ou sem direção clara (a mudança é incerta demais para dizer). Quando nem há casos suficientes para calcular, o indicador fica como dado insuficiente, que não é uma Tendência. Aparece na linha de todo indicador que a tenha e é uma das leituras do Mapa inicial, a padrão quando não há Situação. "Melhorando" depende do indicador: para a mortalidade, é cair; para a cobertura, é subir. É sempre medida como variação percentual anual, em relação ao próprio valor do indicador. _Evitar_: pontos percentuais para expressar a Tendência. _Evitar_: "estável" para uma série que só não mostrou mudança significativa.

**Ação**: Um próximo passo concreto de prevenção, cuidado ou acesso a direitos, associado a um indicador ou oferecido num eixo sem indicador pertinente ao tipo de câncer. É orientação geral, disponível mesmo quando o dado é insuficiente, e não uma conduta individual determinada pela situação do município.

**Tipo de câncer**: O recorte por localização do câncer (por exemplo mama ou próstata) que filtra os indicadores do mapa. A visão padrão é "Todos os cânceres", e o seletor oferece mama, colo do útero, próstata, colorretal e pulmão. Quando um eixo não tem indicador para um tipo, ele mostra por que não tem.

**Referência**: O valor com que a situação de um indicador é comparada. É a meta oficial (por exemplo, 100% dos casos tratados em até 60 dias); indicador sem meta compatível não tem Referência. Nunca é um ranking entre municípios.

**Situação**: O valor do indicador no período consolidado mais recente, em quatro classes fixas: menos de 25%, de 25% a 50%, de 50% até a Referência e atingiu a Referência. No tabagismo, em que menos é melhor, são só duas: atingiu a meta ou acima da meta. O período é o último ano, exceto no até 60 dias, que soma os três últimos. É a cor do modo "como está hoje" do Mapa inicial e aparece na linha do indicador. A mortalidade não tem Situação, só Tendência. Nunca depende do valor de outros municípios. _Evitar_: "perto" e "longe".

**Região imediata**: O grupo de municípios vizinhos definido pelo IBGE cujo dado substitui o de um município com poucos casos, tanto no Mapa inicial quanto no Meu município. Para o cidadão, aparece como "toda a região de X". _Evitar_: "agregado" em texto para o público.

**Território**: No Mapa inicial, os municípios que mostram o dado da mesma Região imediata, desenhados como uma só área, sem divisa entre eles. Muda conforme o indicador e o Tipo de câncer, e vale na Situação e na Tendência. O município com dado próprio ou Dado insuficiente não entra no Território, mesmo dentro da região, e a seleção continua sendo de um só município. _Evitar_: como sinônimo de Região imediata, que é o grupo inteiro definido pelo IBGE.

**Dado insuficiente**: O estado de um indicador quando nem o município nem a sua Região imediata têm casos suficientes para calcular a Situação e a Tendência. Não é uma classe de Tendência, e a Ação continua aparecendo.

**Fluxo de tratamento**: Os municípios onde os moradores de um lugar começam o tratamento do câncer. É contexto do Acesso ao tratamento e aparece no Mapa inicial em setas, só com um município selecionado, sem Situação nem Tendência: tratar-se fora do próprio município não é, por si, bom nem ruim. O peso está na distância, que é o Deslocamento. Descreve onde o tratamento começou, não o percurso inteiro nem o abandono. _Evitar_: "navegação do paciente", que é o acompanhamento individual previsto em lei.

**Deslocamento**: A distância em linha reta entre o município onde os moradores de um lugar vivem e aquele onde começam o tratamento do câncer, resumida pela distância típica (a mediana dos casos). Quanto maior, maior o peso para quem se trata. Não tem Referência nem Situação, porque não há meta oficial de distância, e não conta quantas viagens foram feitas. _Evitar_: "trajeto" ou "distância percorrida", que supõem a estrada.

**Fonte**: O provedor oficial de onde vem um dado (por exemplo SISCAN ou IBGE), aquele que o site identifica e que deve ser citado junto com o Observatório. Uma Fonte pode alimentar mais de um Indicador. _Evitar_: "fonte" para a unidade de processamento do pipeline, que é a `source`, sempre escrita como código.

**Contrato de dados**: O conjunto de arquivos publicados com que o site é construído, com os valores prontos para exibir. É a única ligação entre o processamento dos dados e o site.

**Versão de dados**: Uma publicação datada e imutável do Contrato de dados e dos seus dados abertos, identificada por um nome como `data-2026-11-05`. É o que se cita e se verifica.
