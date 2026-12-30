# Spec — Observatório do Câncer no Brasil

Esta é a spec viva do projeto: as regras que valem hoje, com a numeração de seções que o código cita como "spec, section N". As decisões difíceis de reverter têm contexto e alternativas em [`adr/`](adr/); em divergência, vale o ADR mais recente. Os termos em maiúscula (Eixo, Indicador, Tendência, Situação, Referência, Ação, Região imediata, Dado insuficiente, Mapa inicial, Meu município, Tipo de câncer, Fonte, Contrato de dados, Versão de dados) seguem o [`GLOSSARY.md`](../GLOSSARY.md). **Fonte** é o provedor oficial; `source`, em código, é a unidade do pipeline.

Os detalhes operacionais, as evidências e as decisões de apresentação ficam na documentação de [Fontes](data-sources.md), nas [evidências de dados](data/) e no [contrato de interface](ui-contract.md).

---

## 1. Decisão e posicionamento

- **Go.** A lacuna está aberta: não existe mapa municipal, voltado ao cidadão, que junte os quatro Eixos e ligue o dado a uma Ação. Os quatro Eixos têm dado aberto. O que mais se aproxima é o Radar do Câncer (Oncoguia), mas ele só vai até a UF.
- **Condição do go:** a única coisa que reabriria a decisão é a qualidade do dado, se o dado municipal não se sustentasse em nenhuma UF. A medição confirmou o go: o dado se sustenta em parte das UFs, e o gargalo está no Painel-Oncologia, não no SIM (seção 6.3).
- **Posicionamento:** "Veja como está o cuidado com o câncer em cada município do Brasil, e o que pode melhorar."
- **Diferenciais obrigatórios:** (1) granularidade municipal; (2) todo dado ligado a uma Ação; (3) Tendência no lugar de contagem de óbitos; (4) dados abertos para download e código aberto; (5) os quatro Eixos num lugar só. Sem os dois primeiros, o projeto seria só mais um Radar do Câncer.
- **Critério para um indicador entrar:** ter uma Ação associada ou justificar por que não tem. Indicadores sem Ação perdem prioridade.
- **Público:** o site serve ao cidadão, que consulta o próprio município, e também a quem decide, divulga ou pesquisa: gestores, jornalistas e pesquisadores. Todos usam o mesmo mapa e as mesmas consultas, sem entradas separadas por perfil. Os textos municipais continuam falando com o morador.
- **Tom:** esperança com honestidade. Não se promete melhora onde o dado mostra piora, e não há ranking entre municípios, porque ele é punitivo e instável em municípios pequenos.
- **Oncoguia:** o site cita e linka o Radar do Câncer como fonte complementar. Uma parceria ativa fica para depois.

## 2. Identidade, licenças e requisitos de lançamento

- **Nome:** Observatório do Câncer no Brasil. **Subtítulo:** a frase do posicionamento (seção 1), usada no README e na descrição da página inicial para buscadores e links compartilhados. Ela não aparece na tela. O nome abrange os quatro Eixos, sem restringir o projeto ao acesso ao tratamento.
- **Endereço:** o subdomínio gratuito da hospedagem, hoje <https://brazil-cancer-map.kvojps.workers.dev>. Domínio próprio pago não entra no MVP.
- **Custo zero:** hospedagem, endereço e execução do pipeline não podem gerar custo, e o acesso é gratuito.
- **Código:** `AGPL-3.0-or-later`. O repositório tem um arquivo `LICENSE` com o texto da AGPL-3.0, a declaração da licença no README e um link para o código-fonte no rodapé do site. Motivo e custo: [ADR 7](adr/0007-licenses.md).
- **Textos do projeto** (Ações, metodologia, notas, ressalvas e glossário): CC BY-SA 4.0, com atribuição ao Observatório do Câncer no Brasil.
- **Dados:** os dados de terceiros seguem as condições de cada Fonte, e os arquivos que o pipeline gera não são cobertos pela licença do código. A metodologia e cada arquivo exportado identificam a Fonte, o período e as condições de reutilização. Quem citar o Observatório deve citar também as Fontes originais.
- **Contribuições:** entram sob a licença da parte alterada, sem CLA.
- **Tipografia:** Inter em subconjunto próprio, hospedada no site, com a licença publicada em `site/public/fonts/OFL.txt`.
- **Crédito do mantenedor:** o rodapé identifica quem mantém o site, com links para o GitHub e o LinkedIn. É um crédito, não um canal de atendimento: relatos de erro continuam nas GitHub Issues.
- **Aviso de site em construção:** uma faixa fixa no topo de todas as páginas, sem botão de fechar, com o texto: **"Em construção. Dados ainda não validados; podem conter erros e mudar."**
  - **Forma:** como o site não lembra nada entre visitas (seção 11.1), um botão de fechar faria a faixa voltar a cada visita. A redação curta permanece integral e pode ganhar destaque. No dashboard mobile com JavaScript, a abertura normal em retrato mostra a mensagem integral, sem corte nem rolagem interna. Quando faltar altura para o texto e a interface nas dimensões e ampliação atuais, a faixa apresenta **“Em construção · Ler aviso”**, sem reduzir fontes. “Ler aviso” abre a mensagem completa sobre o dashboard, com rolagem interna quando necessária, Fechar alcançável, Esc, foco visível e retorno ao acionador. Fechar a leitura mantém a faixa compacta. Recuperar espaço restaura automaticamente a faixa integral; uma leitura já aberta permanece disponível e seu foco é preservado. Se o acionador desaparecer com foco, o destino é Fechar na leitura aberta ou a mensagem integral. Desktop, documentos de leitura e acesso sem JavaScript conservam a apresentação integral. Ela é texto, não só cor, e não usa as cores da Tendência nem vermelho, para não ser lida como uma classe do mapa.
  - **Texto:** é genérico para não mudar a cada item resolvido. Evita "provisório" e "preliminar", que aqui querem dizer os anos recentes do dado (seção 6.4), e não diz "não use estes dados", para não afastar o público.
  - **Saída:** por decisão do responsável pelo projeto, e não por um critério fixo. Os arquivos de dados abertos não levam o aviso.
- **Acessibilidade** (requisito de lançamento, sem certificação formal de WCAG ou eMAG): todas as interações funcionam pelo teclado, toda informação do mapa tem alternativa em texto ou tabela e nenhuma informação depende só de cor. A [verificação com leitor de tela](#17-pendências) está pendente.

## 3. Escopo

- **Geografia:** o Brasil inteiro, com os 5.571 municípios da malha IBGE 2025, inclusive Boa Esperança do Norte (MT, 510183), instalado em 2025. Nenhuma UF fica de fora: o microdado do Painel-Oncologia já vem nacional, cobrir o país custa quase o mesmo que cobrir uma UF, e um piloto estadual deixaria a maioria das pessoas sem o próprio município. A ressalva de qualidade é por UF × tipo (seção 6.3).
- **Tipos de câncer:** a visão padrão é "Todos os cânceres", e o seletor tem **mama, colo do útero, próstata, colorretal e pulmão**. Um mapa só de mama e colo do útero deixaria de fora metade da população no Eixo carro-chefe, o Acesso ao tratamento.
- **Sem números nacionais somados:** o front não traz cartões numéricos nacionais nem médias de municípios. Somar a cascata repetiria os dados regionais.
- **Fora do MVP (v2):**
  - estômago: não se sustenta no Acesso ao tratamento (56% dos casos do país sem informação de tratamento e 10 UFs na faixa C), e um tipo com só um Eixo preenchido pareceria quebrado;
  - % tratada fora do município: ambígua, porque em município pequeno tratar fora é o esperado. O Fluxo de tratamento entra só como contexto: mostra para onde os moradores vão e quanto se deslocam, sem Situação, Tendência nem julgamento sobre tratar-se fora;
  - série antiga do HPV (2014–2019): tem quebra de método;
  - estadiamento do Painel: o estádio só é registrado para quem fez quimioterapia ou radioterapia, então o indicador fica enviesado e não mede detecção precoce;
  - abandono do tratamento: os dados abertos não permitem medi-lo com confiança. "Sem informação de tratamento" pode ser falta de registro, rede privada ou óbito, e quem some dos registros pode ter terminado, morrido ou mudado de serviço;
  - tempo mediano até o tratamento; PNS; excesso de peso, álcool e hepatite B; produção SIA-SUS/APAC; RHC; o indicador que substituirá a razão de Papanicolaus; abertura do site por perfil de quem visita.
- **Fora deste projeto:** dados individuais (só agregados públicos), orientação médica personalizada, infraestrutura paga, backend ou banco de dados.

## 4. Fontes de dados

Endereços, tamanhos, armadilhas e calendário de cada Fonte estão em `docs/data-sources.md`.

| Fonte | Uso no MVP | Granularidade | Acesso | Ritmo de publicação | Volume |
|---|---|---|---|---|---|
| Painel-Oncologia | % em até 60 dias; % sem informação de tratamento; faixa A/B/C | Município de residência | DBC no FTP DATASUS | Mensal, regrava todos os anos | ~0,2 GB |
| CNES (habilitações) | Onde se tratar (CACON, UNACON, radioterapia) | Estabelecimento | DBC no FTP DATASUS | Mensal (competência M por volta do dia 15 de M+1) | ~24 MB |
| SISCAN | Razão de mamografias e de Papanicolaus | Município de residência | CSV no FTP | Anual, regrava tudo em janeiro de X+1 | 24,4 GB descompactado |
| Painel oficial de coortes HPV (SI-PNI/RNDS e TabNet) | Cobertura HPV | Município × sexo × ano | Tabela agregada pública do InfoMS/Qlik; CSV mensal S3 para auditoria | Checagem mensal | Agregado pequeno; auditoria mensal em fluxo |
| Vigitel | % de fumantes | Capital da UF | Microdado anual | ~20 meses após a coleta; nome do arquivo muda | pequeno |
| SIM | Tendência da mortalidade | Município de residência | `DOBR<ano>.dbc` no FTP | Ano X final em dezembro de X+1 | ~130 MB/ano |
| Estimativa INCA 2026–2028 | Casos novos estimados | UF e capital | Extração manual a cada edição | Trienal (próxima ~2029) | pequeno |
| POPSVS (MS/SVS) | Denominador de taxas e razões | Município × sexo × idade simples (0–79, 80+), 2000–2025 | `POPSBR<aa>.zip` no FTP | Anual (out/nov) | ~3,4 MB/ano |
| Censo 2022 (SIDRA 9514) | Denominador fixo do HPV | Município × sexo × idade | SIDRA | Fixo | pequeno |
| Malha municipal IBGE 2025 | Geometria e Região imediata | Município | Shapefile | Anual (fev–abr de X+1) | — |

Para o HPV, o numerador publicado é o agregado qualificado pelo próprio Ministério ([ADR 4](adr/0004-hpv-from-official-aggregates.md)). Os microdados mensais permanecem como auditoria local e não substituem o agregado oficial. O Observatório confere o Censo e calcula cobertura total, cascata e Situação a partir dos numeradores e denominadores oficiais.

Os endereços do FTP do DATASUS e do S3 do SI-PNI são estáveis. O portal do SI-PNI, o nome do arquivo do Vigitel e a página da Estimativa INCA mudam com frequência.

## 5. Indicadores

| Eixo | Indicador | Fonte | Granularidade | Período | Tipos | Referência | Tendência | No mapa? |
|---|---|---|---|---|---|---|---|---|
| Acesso ao tratamento | % de casos com 1º tratamento em até 60 dias, **medida nos casos tratados com quimio ou radio** ([ADR 3](adr/0003-within-60-days-on-chemo-and-radio-cases.md)), sempre com a % sem informação de tratamento de todos os casos ao lado | Painel-Oncologia | Município de residência | 2014 até o último ano consolidado; os 2 últimos anos ficam provisórios. O valor soma os 3 últimos consolidados | Todos + 5 | 100% (Lei 12.732/2012); **próstata sem Situação** | Sim, **só sobre os casos tratados com quimio ou radio** (quasi-Poisson com offset `log(casos)`) | Sim |
| Acesso ao tratamento | Fluxo de tratamento: municípios onde os moradores começam o tratamento, em %, e Deslocamento (distância típica, faixa e volume da região em faixa), **nos mesmos casos do valor do até 60 dias** | Painel-Oncologia | Município de residência × município de tratamento, com a origem (município ou Região imediata) já decidida no até 60 dias | Soma dos 3 últimos anos consolidados | Todos + 5, inclusive próstata | Nenhuma (contexto) | Não | Sim, na Leitura "Deslocamento para tratamento": a faixa da distância típica pinta o mapa (seção 11.1, [ADR 12](adr/0012-treatment-displacement-in-distance-bands.md)) |
| Acesso ao tratamento | Onde se tratar: CACON/UNACON e radioterapia habilitados mais próximos, e se há serviço a até 50 km | CNES | Estabelecimento | Situação atual | Todos | Nenhuma (contexto) | Não | Só como pontos dos serviços habilitados e filtro "sem serviço habilitado a até 50 km", na Leitura "Deslocamento para tratamento" (seção 11.1); a lista fica no Meu município |
| Detecção precoce | Razão de mamografias de rastreamento, mulheres de 50–69 | SISCAN | Município | 2016–2025 | Mama, Todos | 1 (ficha do INCA) | Sim (quasi-Poisson + offset) | Sim |
| Detecção precoce | Razão de Papanicolaus, mulheres de 25–64. **Série encerrada em 2025** | SISCAN | Município | 2016–2025 | Colo, Todos | 1 (ficha do INCA) | Sim, sobre 2016–2025 (quasi-Poisson + offset) | Sim |
| Prevenção | Cobertura da vacina HPV, 9–14 anos, meninas e meninos juntos (detalhe por sexo em "Ver a evolução") | Painel oficial de coortes HPV | Município | 2020 até o último ano, com marca na dose única (2024) | Colo, Todos | 90% até 2030 (Plano de Dant), para o total e para cada sexo | **Não** ("série curta, ainda sem direção") | Sim, em "como está hoje" por padrão |
| Prevenção | % de fumantes adultos, "na capital do seu estado" | Vigitel | Capital da UF | Série do Vigitel | Pulmão, Todos | 5,9% (meta do Brasil para 2030), com a regra invertida | Sim (regressão ponderada pelos erros-padrão) | Não (só no Meu município) |
| Panorama | Tendência da mortalidade padronizada por idade | SIM | Município, com a cascata da seção 8 | 2014–2025, sem os anos preliminares | Todos + 5 | **Nenhuma: sem Situação, só Tendência.** A Tendência do Brasil aparece como contexto, e as metas de mama (−10%) e colo (−20%, 30–69 anos) entram só como texto | Sim (quasi-Poisson + offset) | Sim, só em modo Tendência |
| Panorama | Casos novos estimados (contexto, sem série). "Todos" exclui pele não melanoma, e Brasília usa os números do DF | Estimativa INCA 2026–2028 | UF e capital | Edição atual | Todos + 5 | Nenhuma (contexto) | Não | Não (só no Meu município) |

**"Todos os cânceres" muda de definição por Eixo:**
- tratamento: C00–C97 sem C44, C73 e C76–C80. Quase 90% dos casos de C76–C80 vêm sem informação de tratamento: excluídos, o Ceará cai de 41% para 20%;
- mortalidade: C00–C97 sem C44.

**Fluxo de tratamento.** A região soma todos os seus municípios, inclusive os que têm dado próprio. Têm nome os destinos com 10 casos ou mais, inclusive o próprio município; os demais viram "outros municípios". Quando estes somam menos de 10 casos, publica-se só o primeiro inteiro acima da porcentagem deles, exibido como "menos de X%". O Contrato de dados marca em `on_national_map` os destinos regionais com 10% ou mais dos casos, comparados sem arredondamento; o site não usa mais essa marca, porque o mapa do Brasil deixou de ter setas.

**Deslocamento.** A distância típica é a mediana dos casos do Fluxo: a menor distância que alcança pelo menos metade deles, em linha reta entre os centros municipais usados em Onde se tratar. Quem começa no próprio município conta como 0 km. A origem é a mesma do Fluxo, sem outro mínimo, e a região soma todos os seus casos, cada um a partir do seu município de residência. As faixas são até 50 km, mais de 50 a 100, mais de 100 a 200 e mais de 200, comparadas sem arredondar, com o limite superior dentro da faixa. O corte de 50 km vem da regra de benefício do TFD ([Portaria de Consolidação SAES/MS 1/2022, art. 135, § 5º](https://bvsms.saude.gov.br/bvs/saudelegis/saes/2022/prc0001_31_03_2022.html)), que não é meta de acesso; os de 100 e 200 km são escolha do projeto. A faixa não indica quem tem direito ao TFD. A distância de cada destino sai do centro do município ou, no dado regional, do centro da região, o mesmo ponto de onde sai a seta. Veja o [ADR 12](adr/0012-treatment-displacement-in-distance-bands.md).

**Volume do Deslocamento.** É a média anual, nos três anos somados, dos casos da Região imediata que começaram o tratamento a mais de 50 km, por Tipo de câncer. Conta todos os casos da região, cada um a partir do seu município de residência, com a distância sem arredondar. Só a faixa é publicada, e só por região: menos de 50; 50 a menos de 100; 100 a menos de 300; 300 ou mais. É a única exceção à regra de não publicar contagens. Conta só os casos registrados com quimioterapia ou radioterapia como primeiro tratamento e não é a demanda por um serviço. Veja o [ADR 13](adr/0013-displacement-volume-in-bands.md).

**Limitação aceita: contagens pequenas do Fluxo podem ser deduzidas.** Nenhuma contagem é publicada, além da faixa de volume da região, mas o intervalo do valor do até 60 dias costuma revelar o total de casos do município. Com o total e as porcentagens do Fluxo, muitas vezes se chega ao número de casos em "outros municípios". Supondo o total conhecido, há um só número possível em 931 das 1.265 combinações de município e Tipo de câncer que mostram "menos de X%" (medição de dezembro de 2026; as Regiões imediatas não foram medidas). Nem os 10 casos nem o "menos de X%" são, portanto, uma proteção de sigilo. As mesmas contagens pequenas já estão nos microdados abertos do DATASUS e no estado da Release. Por isso, as porcentagens e o limite ficam como estão, e a metodologia informa a limitação.

Códigos por tipo na mortalidade: mama C50 (mulheres); colo C53, com a redistribuição do C55 da seção 6.2; próstata C61; pulmão C33–C34; colorretal C18–C21.

**Eixo sem indicador para o tipo:** a falta de indicador vira conteúdo: o Eixo mostra a justificativa e a Ação alternativa (seção 10.3). Ficam vazios a Detecção precoce de próstata, colorretal e pulmão (sem rastreamento organizado com indicador aberto; o INCA desaconselha o PSA para quem não tem sintomas) e a Prevenção de mama, próstata e colorretal (sem indicador com dado aberto). Na Prevenção, cada um desses tipos é uma linha, com a justificativa dita uma vez (seção 11.2).

## 6. Regras de método

### 6.1 Denominadores

Decisão e alternativas: [ADR 5](adr/0005-population-denominators.md).

- O POPSVS é o denominador padrão. A série 2000–2025 foi refeita pós-Censo 2022, sem quebra. Números oficiais publicados antes de 2025 **não batem** com ele (a estimativa antiga superestimava ~5,8%), e a validação precisa levar isso em conta.
- Mamografia: mulheres de 50–69 ÷ 2. Papanicolau: mulheres de 25–64 ÷ 3.
- HPV: **Censo 2022 fixo**, 9–14 anos por sexo, como o painel do PNI. A nota de método explica a diferença em relação ao POPSVS. Sem referências oficiais de cobertura, ou com divergência acima de `tolerance_pp` (hoje 0,01 p.p.), não há exportação.
- % em até 60 dias: não usa população como denominador.
- Ano sem arquivo de população: usa o do ano imediatamente anterior, só se faltar o arquivo inteiro, e marca o resultado como provisório. Município ausente é erro, e cada município × ano tem 162 células.
- O código do município tem 6 dígitos. A malha 2025 é a referência territorial, e o município novo tem série a partir de quando passou a existir, sem recalcular o município de origem. No HPV, Boa Esperança do Norte usa a região, sem população inventada.

### 6.2 Mortalidade

- SIM por residência, causa básica.
- Padronização direta pela população mundial de Segi/Doll, faixas quinquenais de 0–4 a 75–79 e última faixa 80+. Os pesos e a fórmula são publicados na metodologia.
- **Redistribuição do C55 (só no colo do útero, [ADR 9](adr/0009-c55-redistribution-cervix-only.md)):** a proporção C53/(C53+C54) da UF de residência × ano × faixa etária, só com registros femininos, é aplicada aos C55 do município, preservando valores fracionários, e o C54 recebe o restante. A idade ignorada fica em célula separada, sem entrar na padronização. O total de "Todos" não muda. Se C53+C54 = 0 na UF, usa-se a proporção nacional do mesmo ano e idade. Se nem ela puder ser calculada, o resultado fica sinalizado como "ajuste não calculável": o ano afetado fica sem taxa, a Tendência só é bloqueada se a falha cair na sua janela, e o contexto nacional fica sem classe.
- Nota visível na linha da mortalidade do colo: **"Estimativa ajustada para registros sem localização definida; pode diferir do INCA."**
- C26, R00–R99 e C76–C80 ficam sem redistribuição e entram como limitações declaradas.
- A série ajustada completa é validada no pipeline. A pesquisa só mediu o efeito sobre as contagens, então a metodologia não pode apresentá-lo como efeito comprovado na classe da Tendência.

### 6.3 Qualidade do Acesso ao tratamento (faixas A/B/C)

- A faixa é calculada por **UF × tipo selecionado** (inclusive "Todos"), sobre os últimos cinco anos consolidados, e o período aparece na tela. Não se usa uma lista fixa de UFs, porque a faixa muda com o tipo.
- A soma inclui os casos com município de residência ignorado, como o TabNet.
- A: até 15% sem informação de tratamento; B: acima de 15% e abaixo de 35%; C: 35% ou mais. Os cortes valem sem arredondar: 15% exato é A, e 35% exato é C.
- Na faixa C, o indicador de tratamento correspondente ganha hachura e o aviso: **"Muitos casos estão sem informação de tratamento; o resultado pode não representar toda a situação."** A hachura não se aplica aos outros Eixos.
- A % sem informação de tratamento aparece sempre ao lado da % em até 60 dias, no mesmo período do valor (seção 9). No Meu município, é uma frase curta, e "Entenda este número" explica que falta de registro não significa falta de tratamento.
- A faixa e a % sem informação usam **todos os casos diagnosticados**, como o TabNet: medem a qualidade do registro. O valor, a Situação e a Tendência do 60 dias usam o recorte de quimio e radio (seções 7 e 9, [ADR 3](adr/0003-within-60-days-on-chemo-and-radio-cases.md)). Os 5 anos da faixa (hoje 2020–2024) ficam todos depois da quebra de 2018 (seção 6.4). A queda das cirurgias de 2024 sobe a % sem informação em média 0,4 p.p. e muda a faixa de só 4 das 162 células UF × tipo, todas na fronteira; a metodologia registra isso.
- Próstata leva uma ressalva fixa (a vigilância ativa pode ser a conduta correta; o texto está na seção 17) e não tem Situação.

### 6.4 Anos provisórios e séries especiais

- Painel: os 2 anos de diagnóstico mais recentes presentes nos dados são provisórios (hoje 2025 e 2026, com 2026 ainda parcial). SIM: os anos preliminares ficam fora. Os anos provisórios aparecem tracejados no gráfico e não entram na Tendência nem no valor.
- HPV: a mudança para dose única em 2024 fica marcada na série. A contagem oficial é "ao menos uma dose" em todos os anos, e a Situação usa o último ano completo. No recálculo, `years` de `official.json` determina a história contínua desde 2020; o ano de `extracted_at` determina o ano provisório e o último consolidado, sem consultar o relógio. Uma nova coleta continua consultando os anos até o ano corrente.
- Painel: **quebra de série em maio de 2018**. Com a Portaria SAS nº 643/2018, o exame anatomopatológico (BPA-I) passou a criar casos, os sem tratamento registrado e os operados. A % sem informação vai de ~4% para ~30% (com um segundo degrau em maio de 2019), e a série de todos os casos não é comparável antes e depois. Os casos tratados com quimio ou radio (APAC) não têm degrau, por isso a Tendência usa só eles (seção 7).
- Painel: **queda das cirurgias a partir de abril de 2024**, de ~6 mil para ~2 mil casos por mês, e assim em 2025. As cirurgias não caíram no SIH: o que se perdeu foi o vínculo da AIH ao caso, em 581 hospitais, coincidindo com a entrada do CPF do paciente na AIH (competência 04/2024). A causa não tem confirmação oficial. Os casos operados somem do Painel em vez de virar "sem informação", e a % em até 60 dias de todos os casos cai de 37,1% (2023) para 33,5% (2024). Por isso o valor e a Situação também usam só quimio e radio (seção 9), série que não é afetada. O pipeline confere a contagem mensal por modalidade para pegar quebras parecidas (seção 14).
- Papanicolau: a série fica congelada em 2025 e não recebe anos novos. A troca do Papanicolau pelo teste de DNA-HPV, feito a cada 5 anos, reduz a contagem sem representar menos cuidado.

## 7. Tendência

Escala, faixa e métodos descartados: [ADR 2](adr/0002-trend-as-relative-annual-change.md).

- **Cálculo:** uma única variação anual sobre os últimos até 10 anos consolidados (hoje SIM 2016–2025, Painel 2015–2024 e SISCAN 2016–2025), com IC 95%. Não há Joinpoint nem Prais-Winsten no MVP. Uma virada recente aparece no gráfico, não na classe.
- **Escala única:** toda Tendência é uma **variação percentual anual**, relativa ao próprio valor do indicador. Nunca se usam pontos percentuais nem razão de chances.
- **Modelos:**
  - quasi-Poisson com offset de população (mortalidade padronizada e razões do SISCAN);
  - quasi-Poisson com ligação log e offset `log(casos)` ("Poisson modificado") para o 60 dias, **só sobre os casos cujo primeiro tratamento foi quimioterapia, radioterapia ou ambos** (`TRATAMENTO` 2, 3 ou 4): numerador = esses casos em até 60 dias; denominador = esses casos. Esse recorte atravessa sem degrau as quebras do Painel de 2018, 2019 e 2024 (seção 6.4). Vale para todos os tipos;
  - regressão ponderada de `log(prevalência)` contra o ano, com peso 1/EP² e EP do log = EP/prevalência, para o tabagismo na capital. A prevalência e o IC vêm dos microdados do Vigitel, com `pesorake2025` e linearização de Taylor, nos últimos 10 anos de calendário, sem preencher 2022.
- **Classes:**
  - **estável** quando o IC inteiro cabe em **±1% ao ano (relativo)**, com o mesmo corte para todos os indicadores. É uma convenção do projeto, mais tolerante que a do NCI (±0,5%). Estável tem precedência: um IC dentro de ±1% é estável mesmo excluindo zero;
  - **melhorando** ou **piorando** quando o IC exclui zero (o sentido de "melhorando" depende do indicador);
  - **sem direção clara** quando o IC é largo e inclui zero.
- **Dado insuficiente** não é uma classe (seção 8).
- **Esperado:** com amostras pequenas, "estável" quase nunca aparece. O tabagismo na capital fica em melhorando/piorando ou sem direção clara, e o 60 dias só chega a "estável" com cerca de 400 casos por ano (capitais e regiões grandes).
- **HPV:** sem Tendência estatística, pela série curta e pela mudança de esquema em 2024.

## 8. Municípios pequenos

Decisão e alternativas: [ADR 8](adr/0008-territorial-cascade.md).

- **Mínimo:** média de pelo menos 20 por ano na janela, contando os anos sem caso. Nas taxas, conta o numerador (óbitos, exames). Nas proporções e coberturas, conta o denominador da Tendência (no 60 dias, os casos tratados com quimio ou radio; no HPV, a população de 9–14 anos).
- **Cascata por indicador × tipo**, igual para a Tendência e para a Situação: o município usa o próprio dado se passar do mínimo; se não passar, usa o da **Região imediata** (IBGE, 510 regiões, código já na malha) se ela passar; senão fica como **Dado insuficiente**. Nunca se sobe para a UF. A região soma todos os seus municípios, inclusive os que têm dado próprio.
- **A origem vale para a camada inteira:** o município com dado da região recebe a classe, o valor com a margem, a Situação e a % sem informação da região.
- **Dado insuficiente:** a camada exporta `value`, a margem e `without_treatment_info` nulos, porque uma porcentagem de poucos casos revelaria a contagem bruta. A contagem bruta do município com Dado insuficiente não é exibida.
- **Classe não calculável:** aparece como Dado insuficiente. O C55 não calculável é outro caso (seção 6.2) e não vira Dado insuficiente.
- A suavização bayesiana foi descartada.
- A mesma regra vale no mapa e no Meu município. Todo o cálculo fica no pipeline.

## 9. Referência e Situação

- Referências e textos para o público: 60 dias = 100% ("o que a lei garante"); mamografia e Papanicolau = razão 1 ("meta"); HPV = 90% ("meta para 2030"; "Entenda este número" diz que a meta da OMS é para meninas); tabagismo = 5,9% ("meta do Brasil para 2030"). Mortalidade, casos estimados e onde se tratar não têm Referência.
- **Por que cada Referência:**
  - **60 dias:** é um direito de todo paciente (Lei 12.732/2012, art. 2º). A Lei 13.896/2019 (exames em até 30 dias) não gera outro parâmetro, porque o Painel conta o tempo a partir do diagnóstico. Ela entra como direito na Ação.
  - **Mamografia e Papanicolau:** fichas técnicas do INCA de 2014, com 1 exame a cada 2 anos e a cada 3 anos. O SISPACTO não tem valor nacional, e Previne Brasil e C7 da APS medem outros indicadores.
  - **HPV:** Plano de Dant 2021–2030. O Ministério aplica a meta a meninas e meninos. A meta de 80% era do esquema de 2 doses.
  - **Tabagismo:** o Plano de Dant quer reduzir 40% até 2030, de 9,8% (Vigitel 2019) para 5,9% no conjunto das capitais. O percentual está no texto do plano, e os valores 9,8% e 5,9% foram lidos nos rótulos de um gráfico. A meta é nacional e foi aplicada a todas as capitais.
  - **Mortalidade:** não há meta compatível. As metas do Plano de Dant e do ODS 3.4 são para 30–69 anos, padronizadas pela população do Brasil de 2010.
- **Situação** é o valor do último ano consolidado comparado à Referência. No 60 dias, o valor soma os **três últimos anos consolidados** (hoje 2022–2024).
- No 60 dias, o valor é a % em até 60 dias **dos casos tratados com quimioterapia, radioterapia ou ambos** (`TRATAMENTO` 2, 3 ou 4), o mesmo recorte da Tendência ([ADR 3](adr/0003-within-60-days-on-chemo-and-radio-cases.md)). Ele não bate com o "todos os casos" do TabNet e é validado contra a tabela do TabNet filtrada por modalidade. "Até 60 dias" inclui o tratamento de 1 a 90 dias antes do diagnóstico, como no TabNet.
- **Soma e margem do 60 dias:** o valor é a soma dos casos em até 60 dias ÷ a soma dos casos do recorte nos três anos, não a média das porcentagens anuais. A % sem informação ao lado usa os mesmos anos, sobre todos os casos. A margem é o intervalo de 95% de Wilson sobre as somas. Ela considera só a variação do acaso, não os problemas de registro, e a classe segue o valor central. No Meu município, a margem aparece só em "Entenda este número". Os demais indicadores têm valor de um ano e não têm margem. A próstata tem valor, período e margem, sem Situação.
- **"Como está hoje": 4 classes fixas** ([ADR 11](adr/0011-four-fixed-status-classes.md)), nunca quantis, porque quantil é ranking disfarçado. O valor é comparado sem arredondar, e o limite inferior pertence à classe:
  - **menos de 25%:** valor < 25%;
  - **25% a 50%:** 25% ≤ valor < 50%;
  - **50% até a meta:** 50% ≤ valor < Ref;
  - **atingiu a meta:** valor ≥ Ref. O nome segue o indicador: "100% no prazo" (60 dias), "100% ou mais" (mamografia e Papanicolau) e "Atingiu a meta (90%)" (HPV).
- Os cortes ficam na escala do próprio indicador. No HPV, são cobertura, no total e em cada sexo. Na mamografia e no Papanicolau, são a porcentagem dos exames esperados, isto é, a razão × 100.
- No tabagismo, em que menos é melhor, há só 2 classes: **atingiu a meta** (≤ 5,9%) ou **acima da meta**.
- **Pergunta e frase:** cada Indicador com Situação tem uma pergunta e responde ao município com uma frase. Na próstata, a frase do até 60 dias não cita a lei. A mortalidade não tem pergunta e mostra a taxa.

  | Indicador | Pergunta | Frase |
  |---|---|---|
  | Até 60 dias | Dos casos tratados, quantos começaram em até 60 dias? | 37% dos casos começaram o tratamento em até 60 dias. A lei garante esse prazo a todos. |
  | Mamografia | Das mamografias esperadas, quantas foram feitas? | Foram feitas 42% das mamografias esperadas. |
  | Papanicolau | Dos Papanicolaus esperados, quantos foram feitos? | Foram feitos 39% dos exames esperados. |
  | HPV | Quantas crianças e adolescentes tomaram a vacina contra o HPV? | 89% das crianças e adolescentes de 9 a 14 anos receberam a vacina. A meta é 90%. |

- **Nome do exame:** os textos para o público dizem "Papanicolau", com o plural "Papanicolaus" para a contagem de exames. Só a metodologia explica, uma vez, que é o exame citopatológico do colo do útero. Endereços (`#citopatologico`), identificadores (`cytopathology`), Contrato de dados e nomes oficiais das Fontes não mudam.
- **Arredondamento da frase:** número inteiro, com uma casa decimal só quando o inteiro levaria a outra classe (24,7%). Se nem a casa decimal basta, a frase diz “quase 25%”, “quase 50%” ou “quase” a meta. Um valor maior que zero que arredondaria para 0 aparece como “menos de 1%”. A classe publicada decide, e o site não reclassifica o valor.
- Valores acima do possível (HPV acima de 100%, razão muito acima de 1) entram na última classe, sem cortar o número, com a nota "valor acima do esperado, provavelmente erro no registro ou na estimativa de população".
- Mamografia fica em 50–69, embora a orientação vigente seja 50–74 (NT 626/2025), porque é o que a ficha do INCA e a série histórica sustentam. O tema é revisto quando o INCA publicar uma ficha para 50–74.
- 60 dias na próstata: sem Situação e sem faixa, só a Tendência com a ressalva fixa.

## 10. Ações

### 10.1 Comportamento

- A Ação aparece **sempre**, inclusive com Situação boa, Tendência melhorando ou Dado insuficiente. A cor do mapa não determina conduta.
- Cada linha traz um próximo passo em 1–2 frases e um "Saiba mais" com público, critérios, exceções, fontes e canais. Nas linhas (seção 11.2), a Ação fica visível sempre que a linha está aberta, em qualquer Situação.
- O conteúdo parte da orientação nacional. Oferta local só aparece com fonte verificável: anúncio de oferta não basta.
- Aviso junto às Ações: **"Informação geral. A equipe de saúde orienta o cuidado indicado para você."** Em um Eixo em linhas, o aviso aparece uma vez, no fim do Eixo. A metodologia explica que o dado do município não estima o risco individual.

### 10.2 Textos curtos aprovados

| Indicador | Ação |
|---|---|
| Tratamento em até 60 dias | **Conheça seus direitos e acompanhe seu encaminhamento.** Se estiver esperando para começar o tratamento, veja os prazos e os canais de ajuda. |
| Onde se tratar | **Saiba como chegar ao atendimento especializado.** Pergunte à equipe que acompanha você sobre o encaminhamento e o serviço de referência. |
| Fluxo de tratamento | **Vai se tratar em outra cidade?** Pergunte sobre o Tratamento Fora de Domicílio (TFD). |
| Mamografia | **Converse na UBS sobre quando fazer a mamografia.** Informe sua idade, seu histórico e qualquer alteração nas mamas. |
| Exame do colo do útero | **Confira na UBS se seu exame está em dia.** Pergunte sobre o exame indicado e a disponibilidade do teste de HPV ou do Papanicolau. |
| Vacinação HPV | **Confira sua vacinação contra o HPV.** Leve sua caderneta à UBS para verificar se há dose indicada para você. |
| Tabagismo | **Quer parar de fumar? Procure apoio.** Pergunte na UBS onde encontrar atendimento para parar de fumar. |
| Tendência de mortalidade | **Veja os caminhos de prevenção e cuidado.** Este dado descreve o território e não determina seu risco individual. |
| Casos estimados | **Explore as orientações de prevenção e detecção precoce.** A estimativa do estado não prevê quem terá câncer. |

O "Saiba mais" do 60 dias traz os direitos e canais: Lei 12.732/2012 (60 dias), Lei 13.896/2019 (30 dias para os exames de diagnóstico), secretaria de saúde, Ouvidoria do SUS 136, Defensoria Pública e Ministério Público. O de Onde se tratar explica que a regulação define o hospital e que o paciente não escolhe. A do Fluxo de tratamento é direito e acesso, não conduta clínica, e não espera o revisor. Ela não tem "Saiba mais": critérios e detalhes do TFD ficam ocultos até a conferência das fontes oficiais.

### 10.3 Eixos sem indicador e diferenças por tipo

- **Próstata e pulmão:** "Conheça os sinais e saiba quando procurar avaliação", com link oficial do tipo.
- **Colorretal:** "Conheça os sinais e pergunte na UBS sobre a indicação e a disponibilidade de exames de rastreamento". O FIT só é explicado nos detalhes, depois de conferidas as fontes, sem prometer oferta local e sem indicador de cobertura de FIT.
- **Mama e colo:** reaproveitam as Ações de exame. A mamografia distingue a faixa do indicador (50–69) da orientação vigente, em "Entenda este número". O colo explica, junto da Ação, a transição entre DNA-HPV e Papanicolau.
- **Prevenção sem indicador:** fatores de risco, explicando que reduzir riscos não garante evitar o câncer.
- **Todos:** as orientações ficam organizadas por tipo, sem uma recomendação única de exame. Na Detecção precoce e na Prevenção, cada tipo sem Indicador tem uma linha fechada, "Sem indicador", e a justificativa aparece uma vez, antes delas.
- **Um tipo sem Indicador no Eixo:** nesses dois Eixos, a linha dele vem aberta, com a justificativa e a Ação.
- **Panorama:** remete às Ações de prevenção e cuidado do tipo, sem sugerir conduta a partir da mortalidade local.

### 10.4 Validação editorial (requisito de publicação)

- O responsável pelo projeto convida um **profissional de saúde revisor** para os textos sobre exames, sintomas e vacinação. **O nome ainda não foi definido**, e a revisão está pendente (seção 17).
- Cada Ação registra fonte oficial, data de conferência, público, critérios, exceções, versão revisada, data e responsável pela revisão.
- Os detalhes clínicos ficam ocultos até haver `reviewer` e versão revisada iguais à versão atual. Enquanto isso, só o texto curto aprovado aparece.
- Faixas etárias, intervalos, exceções e disponibilidade (inclusive 50–74 na mamografia, o FIT e o resgate do HPV para 15–19 anos até 31/12/2026) são reconferidos nas fontes oficiais antes de publicar.
- Toda alteração clínica posterior exige nova revisão, e orientações temporárias têm data de revisão.

## 11. Experiência

A apresentação é a do **Console horizontal**, aprovado pelo responsável em 04/11/2026: a consulta municipal acontece no próprio dashboard e substitui a separação entre prévia e ficha. A aparência segue "sóbrio e preciso": menos bordas e caixas, tipografia e números fortes, cor reservada aos dados. No celular, "compatibilidade" significa layout e toque. O CSS e os testes seguem o [contrato de interface](ui-contract.md).

No celular com JavaScript, Mapa, Lista e resumo recolhido permanecem no dashboard sem
rolagem externa abaixo de 768 px, usando a altura da viewport visual, inclusive em
paisagem, altura reduzida e ampliação. Resumos longos rolam internamente, com
fontes preservadas e acesso integral a períodos, origem, ressalvas, Ver detalhes
e saída. Em altura extrema, o resumo pode ocupar toda a área abaixo do aviso;
não se exige mapa simultaneamente visível. Detalhes mantêm barra e leitura
internas; a barra também rola quando necessário. Busca, filtros, Menu e legenda
continuam alcançáveis sem rolagem externa. O aviso integral não rola: quando falta espaço, oferece a apresentação compacta
e a leitura completa descritas na seção 2. Essa leitura participa da coordenação
de uma superfície por vez com busca, Menu, filtros e legenda, inclusive sobre
detalhes, sem alterar URL ou histórico nem dispensar permanentemente a faixa. Recuperar
altura restaura a apresentação normal e conserva consulta, filtros, visualização,
Eixo, histórico e posições internas, limitadas somente ao novo máximo rolável.
Os documentos de leitura e a consulta sem JavaScript continuam com rolagem normal.
Rotação preserva seleção, filtros, Eixo, zoom e histórico, com correção mínima de
posição apenas para revelar seleção encoberta. As séries adaptam os eixos à
largura da linha e mantêm texto de 16 px; abaixo de 240 px de largura útil,
rolam localmente. Sem JavaScript, conservam a série original com rolagem local.
A tabela permanece disponível.


### 11.1 Mapa inicial

- A página inicial é o mapa do Brasil por município, com a busca de município, o seletor de Tipo de câncer e o seletor do que o mapa mostra (indicador e modo).
- **Estado inicial:** até 60 dias × Todos os cânceres × “Como está hoje”, sem município selecionado, com a hachura da faixa C já na primeira impressão, aceita como a ressalva honesta. O indicador é o carro-chefe e o que corresponde ao posicionamento.
- **Logo e item Mapa:** a logo reinicia a exploração em Mapa, Brasil inteiro, até 60 dias × Todos os cânceres × “Como está hoje”, sem seleção, painel, detalhes, âncora ou superfície temporária; preserva somente tema válido explícito, ou o acompanhamento do sistema. Com JavaScript no dashboard, mantém o foco na marca quando acionada por teclado e invalida respostas e chegadas municipais pendentes. Cria uma entrada quando muda o estado; repetir no estado inicial não duplica entradas. Voltar recupera a consulta anterior e Avançar retorna ao reset. O item Mapa conserva município, recorte, visualização e tema, inclusive desde páginas de leitura. Limpar seleção conserva filtros, visualização e câmera; recolher detalhes conserva a consulta. Links modificados e navegação sem JavaScript mantêm o comportamento nativo.
- **Estado na URL:** a seleção municipal fica no caminho `/municipio/<código>-<nome>/` ([ADR 10](adr/0010-static-municipal-links.md)), e os demais parâmetros usam os identificadores do contrato: `indicador`, `tipo` (por exemplo `tipo=breast`), `modo=tendencia` ou `modo=fluxo`, `visualizacao=lista` e `theme`. Os filtros usam `uf` (a sigla), em todas as Leituras, e, só em `modo=fluxo`, `faixa` (`ate-50`, `50-100`, `100-200` ou `mais-200`, repetido para mais de uma) e `servico=sem-ate-50`. Valores iguais ao padrão são omitidos, e o modo é omitido quando é o padrão do recorte. `modo=hoje` continua aceito. Um link sem modo abre no padrão do recorte, inclusive os antigos, que abriam em Tendência. `?municipio=` é só compatibilidade com links antigos, e `/municipios/?municipio=<código>` carrega a seleção para o retorno. Nada é lembrado entre visitas: sem seleção ou parâmetros, o site abre no estado inicial.
- **Histórico durante a visita:** Voltar/Avançar recuperam, por entrada, a seleção, os filtros, Mapa/Lista, o estado dos detalhes, o Eixo em leitura e as posições internas dos detalhes e da Lista, incluindo as linhas abertas. Restaurar não acrescenta entradas. O contexto é guardado antes de substituir a consulta; uma resposta antiga não altera conteúdo, foco ou chegada após seleção, limpeza, logo ou restauração. Interação deliberada durante a carga cancela o direcionamento pendente, mantendo a conclusão do conteúdo atual. Câmera e posições internas não viram parâmetros públicos; recarga preserva o estado da URL e revela âncora explícita, sem promessa de persistir posições ou câmera.
- **Combinações que não existem:** ao trocar para um tipo sem aquele indicador, o mapa volta para o até 60 dias com um aviso de uma linha, e o seletor mostra os indicadores que não se aplicam desabilitados, com o motivo. Um link inválido é corrigido em silêncio, campo a campo (valor desconhecido → padrão; modo desconhecido ou indisponível → o padrão do recorte), e a URL é reescrita para o estado mostrado.
- Indicadores que pintam o mapa: até 60 dias, mamografia, Papanicolau, HPV e tendência da mortalidade, filtrados pelo tipo. Tabagismo, Onde se tratar e Casos estimados ficam só no Meu município: o tabagismo é dado da capital e não pinta municípios.
- **Modo padrão: “Como está hoje”**, em todo recorte com Situação ([ADR 11](adr/0011-four-fixed-status-classes.md)). A Tendência fica a um clique. Mortalidade e próstata no até 60 dias não têm Situação e abrem em Tendência, com o motivo de “Como está hoje” não estar disponível. No HPV, que só tem Situação, uma nota no seletor explica que a série curta e a mudança para dose única em 2024 ainda não permitem calcular a Tendência. Ao trocar de indicador ou de tipo, o modo em leitura continua se existir no novo recorte.
- **Leitura “Deslocamento para tratamento”** ([ADR 12](adr/0012-treatment-displacement-in-distance-bands.md)): responde “Quanto os moradores se deslocam para começar o tratamento?”. Existe só no até 60 dias e em todos os Tipos de câncer, inclusive próstata. Nos outros Indicadores aparece desabilitada, com o motivo “Disponível no indicador Até 60 dias.”, e trocar de Indicador volta à Leitura padrão dele. Não é padrão de nenhum recorte. O endereço continua `modo=fluxo`.
  - **Sem seleção,** cada município tem a cor da faixa da sua distância típica (até 50 km, 50 a 100, 100 a 200 e mais de 200), com a mesma união de territórios dos outros mapas, e um ponto marca cada município com serviço habilitado. Não há setas. Dado insuficiente mantém os pontos. A hachura da Faixa C não aparece: a ressalva vem em texto no tooltip, na Lista, no resumo, no painel e na legenda completa.
  - **Serviços habilitados:** os pontos são os municípios com serviço do CNES, os mesmos de Onde se tratar, iguais em todos os Tipos de câncer. Não recebem clique nem mouse. O documento `nearest_services.json` só é carregado ao ativar a Leitura, uma vez para todos os tipos. Se falhar, as faixas, as setas, a Lista e o painel continuam, sem os pontos e sem a frase do serviço no tooltip, na Lista e no bloco do topo, com aviso e “Carregar os serviços novamente”; a linha do Meu município mantém a frase.
  - O ponto de um município, e o centro de uma região, ficam dentro da maior área de terra dele, para ilhas não os levarem ao oceano, como aconteceria em Vitória.
  - Um tipo com dado em poucas regiões mostra Dado insuficiente nas outras e, no Mapa, um aviso em destaque diz quantas têm dado e que a falta dele não é distância curta. Não é completado com “Todos os cânceres”.
  - Os documentos do Fluxo só são carregados ao ativar a Leitura, o do tipo escolhido junto do de “Todos os cânceres”. O tooltip traz a distância típica, a faixa em texto, a frase do serviço habilitado mais próximo e os principais destinos, com os textos da ficha.
  - As faixas, os territórios, a legenda e o aviso de poucas regiões dependem só dos documentos do Fluxo: continuam na tela se a camada do 60 dias falhar.
  - **Com um município selecionado,** aparecem só as setas dele, sobre as faixas, com nome e porcentagem de cada destino publicado. A seta é mais grossa quanto maior a porcentagem. As de outros lugares não aparecem, nem esmaecidas, e limpar a seleção volta às faixas sem setas. O destino no próprio município ou, no dado regional, na própria região é um anel, maior quanto maior a porcentagem, em volta do ponto de serviço. "Outros municípios" aparece só em texto. Com dado regional, as setas saem do centro da região, que é contornada inteira. Quando o tipo escolhido dá Dado insuficiente no município, as setas são as de “Todos os cânceres”, e o texto diz isso; se também não houver, não há setas, e o texto explica.
  - **Resumo e painel:** o bloco do resultado mostra a pergunta da ficha, a distância típica, a faixa em texto, a frase do serviço habilitado mais próximo, os destinos, a origem e o período, no lugar da frase do 60 dias. O aviso regional e o de “Todos os cânceres” vêm antes. No resumo do celular ficam os três principais quando há mais de quatro linhas, e “Ver detalhes” traz todos. Se o Fluxo falhar, o bloco volta ao resultado do 60 dias.
  - **Filtros próprios,** só nesta Leitura, no Mapa e na Lista: uma ou mais faixas de distância e “sem serviço habilitado a até 50 km”. Eles combinam entre si e com a UF, pelas regras dos filtros abaixo. **A faixa é a do Tipo de câncer escolhido, a mesma que pinta o mapa:** um município com Dado insuficiente nesse tipo não atende a nenhuma faixa, mesmo que a linha dele na Lista mostre “Todos os cânceres”, mas pode atender à UF e ao serviço. Sair da Leitura retira os dois filtros.
    - Sem o documento de serviços, só o filtro de serviço fica indisponível, com o motivo, e não entra na conta. O endereço o conserva, e ele volta quando os serviços carregam.
  - Na Lista, cada município traz a distância típica e a faixa em texto e, na linha aberta, a qualidade do registro na UF, com o aviso da Faixa C, o serviço habilitado e a radioterapia mais próximos, o volume da região, todos os destinos publicados com distância e porcentagem, “Outros municípios”, o período e a origem do dado, com os textos da ficha (seção 11.2). A ordem é por UF e nome, sem ordenação por distância. O dado da região e a troca para “Todos os cânceres” aparecem já na linha fechada. A Lista depende só dos documentos do Fluxo e do de serviços, não do mapa. A qualidade do registro vem da camada do até 60 dias, e as linhas não esperam por ela; na linha que mostra “Todos os cânceres” no lugar do tipo escolhido, o aviso está na consulta do município.
- **Filtros:** a UF filtra o Mapa e a Lista em todas as Leituras. O Deslocamento tem também os seus, descritos acima. O município precisa atender a todos os filtros aplicados.
  - A UF é uma só: escolher na Lista muda o Mapa, e o contrário. Ela continua ao trocar de Indicador, Tipo de câncer, Leitura, município ou Mapa/Lista, inclusive ao entrar no Deslocamento e sair dele. Um município com Dado insuficiente atende à UF.
  - No Mapa, quem não atende fica em um tom neutro, sem sumir, município a município, mesmo dentro de um território unido, sem os pontos de Dado insuficiente nem a hachura da Faixa C. Na Lista, sai das linhas, e a ordem não muda. O Mapa e a Lista mostram sempre os mesmos municípios.
  - O número de municípios que atendem fica à vista e é anunciado a leitores de tela uma só vez por mudança. É contagem de municípios, não soma nem média do Indicador. Com zero, há mensagem. “Limpar filtros” retira todos de uma vez, e a logo volta ao estado inicial.
  - Cada mudança cria uma entrada no histórico e entra no link compartilhado, sem carregar dados de novo. Padrões são omitidos, e cada valor inválido, ou de outra Leitura, é ignorado sozinho. Um município selecionado que não atende continua selecionado, com o painel completo. Sem os dados da Leitura não há contagem, e o filtro volta a valer quando eles carregam.
- **Cores da Tendência** (sem vermelho): melhorando em verde-azulado; piorando em âmbar; estável em cinza médio; sem direção clara em cinza claro; Dado insuficiente em quase branco com **textura de pontos**, nunca branco puro. No tema escuro, sem direção clara fica em cinza escuro e Dado insuficiente em quase preto, mantendo os pontos, para a classe menos informativa não dominar o mapa.
- **Cores do Deslocamento:** escala de um só matiz, em laranja, da mais clara à mais escura no tema claro e o contrário no escuro. Fica distante de Dado insuficiente, do âmbar de "piorando" e do amarelo de "menos de 25%", e não expressa Situação.
- **Cores da Situação:** amarelo em menos de 25%, rosa em 25% a 50%, azul em 50% até a meta e roxo muito escuro em atingiu a meta, que no tema escuro vira lilás muito claro. Classes vizinhas têm matizes diferentes, e o amarelo se distingue do âmbar de "piorando". Os tons estão no [contrato de interface](ui-contract.md#fundamentos-visuais).
- **Texturas:** pontos só para Dado insuficiente; hachura diagonal só para a faixa C, e só no indicador de tratamento correspondente. O município que usa o dado da Região imediata recebe a cor da região, sem pontos, e recebe a hachura se a sua UF estiver na faixa C. O município com Dado insuficiente fica só com os pontos, sem hachura: ele não mostra resultado a ressalvar, e assim as duas texturas nunca se sobrepõem.
- **Territórios:** municípios que usam o dado da mesma Região imediata aparecem como um só território. A divisa entre dois municípios some apenas quando os dois usam o dado regional e pertencem à mesma Região imediata. Todas as outras permanecem: entre regiões diferentes, mesmo com a mesma cor, e em volta de quem tem dado próprio ou Dado insuficiente, mesmo dentro da região. Uma região sem resultado a mostrar, como na mortalidade com ajuste não calculável, conta como Dado insuficiente. A regra vale nos dois modos e se refaz ao trocar indicador ou tipo. As divisas são derivadas no navegador da malha e da origem já publicadas, sem arquivo geográfico próprio. A origem continua em texto no tooltip, na Lista e no painel.
- **Legendas:**
  - Tendência: "A cor mostra como o indicador mudou ao longo dos anos. Não é um ranking entre municípios." (5 entradas). Entre elas: "**Estável**: quase não mudou, menos de 1% por ano em relação ao próprio valor." e "**Sem direção clara**: pode ter subido ou caído; os dados não bastam para dizer." Os mesmos textos valem na linha do Indicador, que mostra a classe e a série, sem o número da variação.
  - Situação: "A cor mostra a porcentagem alcançada. Não é um ranking entre municípios." (4 classes, da menor para a maior, e Dado insuficiente).
  - Deslocamento para tratamento: as quatro faixas, Dado insuficiente, o ponto de serviço habilitado, o período e "Distância em linha reta; não mostra o trajeto." Com seleção, também o significado da seta e do anel.
  - Em todas as Leituras, com filtro aplicado, também "Não atende aos filtros".
- **Título:** em “Como está hoje”, é a pergunta do Indicador (seção 9), visível no alto da legenda do mapa, no alto da Lista e no painel. Em Tendência, é o nome do Indicador. Em “Deslocamento para tratamento”, é “Quanto os moradores se deslocam para começar o tratamento?” no mapa e na Lista, e a pergunta da ficha, “Onde os moradores daqui começam o tratamento?”, no painel.
- **Tooltip:** nome do lugar, Indicador, frase, Situação e Tendência, período e origem do dado. Quando usa a região, o aviso regional da seção 11.2 vem antes da frase.
- **Mesma leitura em todo lugar:** frase, classes e origem vêm de uma única função de apresentação, usada pelo tooltip, pela Lista, pelo resumo, pelo painel e pela página sem JavaScript.
- **Interação:** clicar num município, buscá-lo, escolhê-lo na Lista ou abrir seu link seleciona e destaca o município no dashboard, sem tela municipal separada. Painel lateral completo no desktop; no celular, resumo inferior recolhido com nome/UF, pergunta, frase, Situação e Tendência, período, origem e ressalvas aplicáveis, e a ação explícita “Ver detalhes”. Tocar no texto do resumo não o expande. As ressalvas ficam integrais também no resumo. Âncoras continuam dando acesso aos Eixos, e a leitura sem JavaScript mantém a consulta completa. Sem seleção, Brasil inteiro e nenhum painel vazio. Lista substitui o mapa na mesma área e preserva filtros e seleção; busca e lista independem do mapa. O índice por UF fica em `/municipios/`, com item na navegação principal.
- **Exploração da Lista no celular:** na composição flutuante, a Lista ocupa o espaço restante do dashboard e suas linhas rolam internamente, sem rolagem externa, inclusive com resumo sobreposto. UF, período, Filtros e Mapa/Lista permanecem acessíveis; as notas longas têm área rolável própria. A última linha expandida e o foco do teclado podem subir acima do resumo. Alternar visualizações recupera posição, UF e expansões da Lista durante a visita. A câmera do Mapa conserva o zoom deliberado, com deslocamento mínimo para revelar a seleção ao retornar. A forma estreita/larga continua determinada pela largura da Lista. Busca e Lista independem de WebGL e da malha, com carregamento e nova tentativa dos dados próprios. Em altura extrema, a exploração e seus comandos também admitem rolagem interna.
- **Toque e hover:** o toque no mapa apresenta somente o painel inferior recolhido no celular e remove qualquer tooltip anterior. O mouse contorna o território que compartilha o dado, ou só o município, se o dado for próprio ou insuficiente; clique e toque selecionam e contornam só o município. Em “Deslocamento para tratamento”, a seleção com dado regional contorna também a região inteira. Tooltip e contorno de hover respondem ao mouse, inclusive depois de alternar entre mouse e toque em dispositivo híbrido; a modalidade não é inferida pela largura da tela. O toque conserva o foco da exploração; não agenda foco no nome após a carga.
- **Chegada ao resultado no celular:** canvas, busca e link municipal sem âncora apresentam o resumo recolhido sobreposto, sem rolar o documento. A busca fecha, dispensa o foco do campo e foca o nome com rolagem impedida; o canvas preserva o foco da exploração. Nova seleção ou limpeza invalida o resultado pendente. Interação deliberada durante a carga cancela o enquadramento tardio. Cache e nova tentativa seguem as mesmas regras. A seleção pela Lista mantém visualização, UF, linhas abertas, filtros e posição interna; o nome seleciona e o controle de expansão abre os campos da linha. A composição também permanece interna em altura extrema.
- **Recuperação independente:** falhas de lista municipal, camada, Fluxo de tratamento, serviços habilitados, mapa/malha e perfil mantêm mensagens e saídas próprias. A nova tentativa não cria histórico nem abre detalhes. O mapa oferece “Tentar mapa novamente”, liberando a instância incompleta após falha de malha; busca, Lista e consulta continuam utilizáveis. Uma falha do Fluxo de tratamento deixa o mapa neutro, sem faixas, pontos, setas nem legenda no canto, com “Carregar os destinos novamente”. Promessas rejeitadas de dados não são reutilizadas como resultado de nova tentativa.
- **Enquadramento da seleção:** selecionar pelo mapa conserva posição e zoom; só admite deslocamento mínimo para deixar o ponto selecionado fora das sobreposições. Busca e link municipal direto enquadram o município consultado na área útil, descontando painel e controles, sem usar a UF inteira como alvo. O carregamento do resultado mantém a mesma regra de enquadramento da seleção. **Exceção, só em “Deslocamento para tratamento”:** toda seleção, inclusive pelo mapa, enquadra a origem (município ou região) e todos os destinos publicados na mesma área útil, porque eles podem estar fora da tela. Vale também ao ativar essa Leitura ou trocar o tipo nela com um município selecionado. O enquadramento espera os destinos carregarem, e interação deliberada nesse intervalo o cancela. Sem destinos a mostrar, por Dado insuficiente ou falha de carga, vale a regra das outras Leituras.

### 11.2 Meu município (consulta integrada)

- **Navegação no celular:** “Ver detalhes” abre a consulta completa, foca o nome e abre o Eixo do Indicador (salvo destino explícito por âncora). Na composição flutuante, ocupa toda a área abaixo do aviso, com o nome no topo e um único ×, “Fechar detalhes”, no canto superior direito da barra. O × recolhe a consulta, devolve o foco a “Ver detalhes” e preserva município, filtros e contexto do Mapa ou da Lista, incluindo posição, UF e linhas abertas quando aplicável. A seleção guarda a posição anterior da exploração para o retorno, sem chegada automática por rolagem externa. Abrir detalhes cria uma entrada no histórico: o primeiro Voltar recolhe o painel; os seguintes percorrem municípios e filtros anteriores. Avançar restaura esses estados, inclusive detalhes, sem criar entradas adicionais. Alternar Mapa/Lista mantém seleção, filtros e a posição de cada visualização durante a visita. Links municipais com JavaScript começam no resumo; uma âncora explícita abre diretamente os detalhes e o Eixo solicitado na própria entrada de chegada, sem inserir uma etapa artificial. “Fechar detalhes” nesse link recolhe a consulta e retira a âncora na mesma entrada. Mudanças de altura ou composição preservam o estado deliberado dos detalhes, o Eixo e o histórico. Nada é persistido entre visitas.
- **Controles no celular:** no resumo, “Ver detalhes” é o único botão preenchido, e o × junto ao nome tem o nome acessível “Limpar seleção”. A Legenda aparece como ajuda discreta junto ao resultado no resumo e nos detalhes. Busca e Filtros ficam na exploração. O seletor nativo fica junto ao rótulo “Tipo de câncer”, com o valor inteiro legível em caso de quebra de linha. Os alvos têm pelo menos 44 × 44 px e 8 px de separação. Nomes longos quebram linha ao lado do ×. Em altura reduzida, barra e leitura dos detalhes rolam internamente.
- **Superfícies temporárias no celular:** o menu do cabeçalho, Busca, Filtros e Legenda abrem um por vez. Abrir uma superfície fecha a anterior. Fechar por controle ou Escape devolve o foco ao controle de abertura e retoma leitura ou exploração com seleção, filtros, posição, zoom e estado pertinente do painel preservados. Ajustes nos filtros continuam aplicados; fechar a busca sem selecionar mantém a consulta anterior. Selecionar outro município fecha a busca, leva o foco ao nome e mostra o novo resumo recolhido, com carregamento próprio, sem apresentar dados anteriores como atuais. A coordenação não cria entradas no histórico nem depende do mapa; em desktop, busca e filtros continuam disponíveis na composição existente.
- **Mudança de recorte nos detalhes:** trocar o Tipo de câncer ou o modo conserva o Eixo em leitura e o assunto aberto em cada Eixo, se ele existir no novo recorte. Se a normalização mudar o Indicador, abre o Eixo correspondente, na linha do Indicador. Eixos sem Indicador pertinente mantêm explicação e Ações. Recolher após mudar filtros mantém o recorte aplicado.
- **Compartilhar consulta:** no resumo móvel, “Compartilhar” é secundário e fica ao lado de “Ver detalhes” quando couber. Nos detalhes móveis, fica abaixo do nome e antes do resultado. No desktop, fica junto ao nome. A ação gera um endereço absoluto na rota municipal estática do [ADR 10](adr/0010-static-municipal-links.md), com o Tipo de câncer, o Indicador e o modo normalizados no momento do acionamento e os padrões omitidos conforme a serialização da navegação. O destinatário abre o Mapa no tema do aparelho e, no celular, chega ao resumo. Visualização, tema, âncora, câmera e posição de leitura ficam fora do endereço. O compartilhamento nativo tem prioridade. Cancelá-lo retoma a consulta. Se estiver indisponível ou falhar, a ação tenta copiar, exibe temporariamente e anuncia “Link copiado” em caso de sucesso ou dá foco a um campo somente leitura com o endereço selecionável. O fluxo conserva a URL e o histórico de quem envia. O endereço mantém a leitura básica municipal sem JavaScript.
- **Falha de carregamento:** aparece no próprio resumo com “Tentar novamente”, sem expansão automática e sem retirar o mapa. É distinta de Dado insuficiente e de indisponibilidade no recorte; respostas atrasadas não substituem a seleção atual. O resumo mantém as informações essenciais, inclusive limitações do tratamento; textos mantêm os tamanhos de leitura, com rolagem interna no resumo longo.
- Os quatro Eixos ficam em seções expansíveis no painel do dashboard, com **Acesso ao tratamento primeiro** e abertura inicial do Eixo do indicador selecionado no mapa. Recolher o painel mantém a seleção; limpar a seleção é uma ação distinta.
- **Eixo em linhas:** o Acesso ao tratamento mostra uma linha por assunto, nesta ordem: Tratamento em até 60 dias, Onde os moradores daqui começam o tratamento? e Onde se tratar. A Detecção precoce mostra Mamografia, 50 a 69 anos, Papanicolau, 25 a 64 anos e uma linha por tipo sem Indicador (próstata, pulmão e colorretal). A Prevenção mostra Vacina HPV, 9 a 14 anos, Fumantes na capital do estado e uma linha por tipo sem Indicador (mama, próstata e colorretal). O Panorama mostra Mortalidade e Casos novos estimados.
  - **Fechada**, a linha traz nome curto, número e classes, com "Dado da região" antes das classes e o período quando o valor soma anos. Com Dado insuficiente, o texto ocupa o lugar do número.
  - **Aberta**, segue esta ordem: frase com o número, período e origem; Situação com barra e Referência; Tendência; ressalvas; Ação; "Ver a evolução"; "Entenda este número". Dado da região, Dado insuficiente, aviso da Faixa C, % sem informação de tratamento e ressalva da próstata ficam visíveis na linha aberta ou no bloco do topo. No Indicador que está no mapa, a linha não repete a frase, a Situação e a Tendência do bloco.
  - **Bloco do topo:** traz o resultado do Indicador do mapa, igual no resumo e nos detalhes (no Fluxo de tratamento, os detalhes completam a lista de destinos): dado da região ou origem, período, % sem informação de tratamento, aviso da Faixa C e ressalva da próstata. A margem e a definição de "Todos os cânceres" ficam em "Entenda este número". Em Garanhuns (PE), "Todos os cânceres", a 390 × 844, "Ver detalhes" mostra a Situação, o título e o texto da primeira Ação sem rolar.
  - **"Ver a evolução"** reúne gráfico, anos provisórios e tabela, e só aparece quando há série. **"Entenda este número"** traz título completo, explicação, margem, qualidade do registro no estado, período dos dados, Fonte, condições, extração e "Como calculamos".
  - **Abertura:** uma linha por vez em cada Eixo. No Eixo do Indicador do mapa, abre a linha dele, e na leitura "Deslocamento para tratamento", a do Fluxo de tratamento. Nos outros, abre a primeira. Abrir uma linha não cria entrada no histórico. Voltar e Avançar restauram a linha aberta e a posição, e essa leitura prevalece sobre a abertura padrão. Sem JavaScript, as linhas e os detalhes abrem de forma independente.
- **Vacina HPV:** a linha fala do total de meninas e meninos. "Ver a evolução" traz a Situação e a série de cada sexo e a marca da dose única. A explicação da população do Censo 2022 fica em "Entenda este número". O aviso do município criado depois do Censo fica visível.
- **Fumantes na capital do estado:** fechada, a linha já diz pelo título que o dado é da capital e traz o nome dela, a % e as classes. Aberta, avisa: "Este dado da capital não estima o percentual de fumantes do seu município." A Situação é "Atingiu a meta" ou "Acima da meta". O IC 95% fica em "Entenda este número".
- **Tipo sem Indicador na Detecção precoce e na Prevenção:** a linha fechada diz "Sem indicador" e abre a orientação do tipo. Em "Todos os cânceres", as três vêm fechadas, depois da justificativa, dita uma vez. Com um desses tipos escolhido, a orientação vem aberta.
- **Mortalidade:** com o indicador de mortalidade, o painel mostra a taxa de mortalidade em destaque, ao lado da classe da Tendência, sem contagem de óbitos e sem Situação.
- **Linhas do Panorama:**
  - **Mortalidade:** fechada, mostra a taxa e a classe da Tendência. Aberta, mostra também a Tendência do Brasil, apenas como contexto. As metas nacionais de mama e colo do útero ficam em "Entenda este número", porque valem para 30–69 anos. O mesmo lugar explica o que é a taxa. No colo do útero, a nota do ajuste do C55 e o caso "Ajuste não calculável", que ocupa o lugar do número ou da classe na linha fechada, ficam visíveis na linha aberta ou no bloco do topo.
  - **Casos novos estimados:** mesmo fechada, diz que o número é da UF ("Na sua UF (PE)"). Aberta, acrescenta a edição, a capital do estado, o que a estimativa abrange e, no DF, a nota de que os números de Brasília são os do Distrito Federal.
  - As Ações levam aos Eixos de prevenção e cuidado: na mortalidade, com os links à vista; nos casos estimados, em "Saiba mais".
- **Situação e Tendência juntas:** a consulta mostra as duas quando existem, com a leitura do mapa primeiro. O HPV mostra a Situação e, na Tendência, "Série curta, ainda sem direção".
- **Dado da região:** o painel começa com "Poucos casos no seu município. Este dado é de toda a região de X." Nos exames, "Poucos exames"; na mortalidade, "Poucos óbitos". No HPV, "O Censo 2022 não tem população suficiente de 9 a 14 anos no seu município.", que também vale para o município criado depois do Censo. A série e as classes são as da região. Onde o aviso inteiro não cabe, na linha fechada da Lista em telas estreitas e no título fechado do Eixo, aparece "Dado da região", também antes do valor.
- **Dado insuficiente:** "Poucos casos aqui para mostrar um resultado confiável. Isso é comum em municípios pequenos e não é um problema do seu município." A linha mostra a Tendência da UF como contexto ("no seu estado") e mantém a Ação.
- **Linha do 60 dias** ([ADR 3](adr/0003-within-60-days-on-chemo-and-radio-cases.md)): a barra da Situação e o gráfico mostram a mesma série, a dos casos tratados com quimio ou radio, com o título completo "Casos tratados com quimioterapia ou radioterapia: % que começou em até 60 dias" em "Entenda este número", para que o número, a linha e a cor nunca se contradigam. A % sem informação de todos os casos fica junto do resultado, em uma frase curta: "28,6% dos casos estão sem informação de tratamento." A explicação de que falta de registro não significa falta de tratamento fica em "Entenda este número". O número traz o período somado ("em 2022–2024"), e a margem fica em "Entenda este número": "O valor provável está entre X% e Y%. A margem considera só a variação do acaso, não os problemas de registro." O gráfico continua anual. Nota, em "Entenda este número": "Estes números vêm dos casos tratados com quimioterapia ou radioterapia, cujo registro não mudou desde 2014. Os demais casos tiveram mudanças de registro em 2018 e em 2024, quando muitas cirurgias deixaram de aparecer no painel do Ministério da Saúde." Esse texto ainda precisa de aprovação (seção 17).
- **Onde os moradores daqui começam o tratamento?** Linha do Fluxo de tratamento, em qualquer Leitura, em todos os Tipos de câncer e sem JavaScript. Lista os destinos publicados, do maior para o menor, com "Outros municípios" no fim e o próprio município identificado como "seu município". O dado regional traz o aviso "toda a região de X". Quando o tipo escolhido dá Dado insuficiente, mostra a distância e os destinos de "Todos os cânceres" e diz isso antes deles; se também não houver, vale o texto de Dado insuficiente. Antes dos destinos vem a distância típica: "Distância típica: X km. Metade dos casos começou o tratamento a essa distância ou mais, em linha reta." Se for zero, o texto é "Pelo menos metade dos casos começou o tratamento no próprio município." Os quilômetros são inteiros, com uma casa decimal só quando o inteiro esconderia que a distância passou de um dos cortes (50, 100 ou 200 km) e, se nem ela bastar, "pouco mais de 50 km". A regra é uma só para a distância típica, os destinos, os serviços e a radioterapia. Em seguida vem o serviço habilitado mais próximo, sempre do próprio município e em todos os tipos, também com Dado insuficiente: "Não há serviço habilitado a até 50 km. O mais próximo fica a X km."; ou "Há serviço habilitado a X km", seguido de "mas pelo menos metade dos casos começou o tratamento a mais de 50 km" só quando a distância típica passa de 50 km. No próprio município, "Há serviço habilitado no seu município". Com distância típica regional, a frase diz de onde se mede ("a até 50 km do município", "a 48 km do município"), porque aparece sozinha no tooltip e no resumo recolhido, e uma nota diz que a distância do serviço é a do seu município e que os casos são de toda a região. Depois do serviço vem o volume, sempre "na região", mesmo quando a distância é do próprio município: "Na região, de 100 a 300 casos por ano começaram o tratamento a mais de 50 km." As outras faixas dizem "menos de 50", "de 50 a 100" e "300 ou mais". O volume é do mesmo Tipo de câncer da distância mostrada e nenhum texto o apresenta como demanda por serviço. Depois dos destinos vem a distância da radioterapia mais próxima. São fatos separados: o texto não explica por que se viaja nem recomenda construir serviço ou trocar de hospital. Cada destino traz a sua distância, menos o próprio município no dado municipal, já dito como "seu município"; um destino publicado em cima de um corte segue a escrita da distância típica e do serviço mais próximo ("pouco mais de 50 km"); no dado regional, uma nota diz que as distâncias dos destinos são medidas do centro da região. Fechada, a linha mostra a distância típica e o principal destino com sua %, com "Todos os cânceres" quando houver substituição. Nota visível: "Mostra onde o tratamento começou, sem contar cirurgias. Não é indicação de onde se tratar. O dado não conta quantas viagens foram feitas." Na leitura "Deslocamento para tratamento", a distância fica no bloco do topo, com os destinos; no resumo recolhido entram só a distância típica, a faixa, a frase do serviço mais próximo e os destinos com a %, e o resto da frase, o volume e as distâncias dos destinos ficam em "Ver detalhes". A Ação do TFD aparece sempre que a linha está aberta.
- **Onde se tratar:** fechada, a linha mostra o serviço mais próximo e a distância. As distâncias têm uma casa decimal; quando ela esconderia que a distância passou de um corte, o texto é "pouco mais de 50 km", pela mesma regra da linha anterior. Aberta, mostra os três mais próximos, com nome, município, distância e se têm radioterapia. Se nenhum dos três a tiver, o mais próximo que tiver entra como quarto. A radioterapia vem dos códigos de habilitação do CNES (1704, 1707, 1712, 1713 e 1715), como no pipeline: CACON inclui, e UNACON só quando habilitada. Os demais serviços ficam recolhidos, com habilitação, CNES, competência e a explicação de CACON e UNACON. Nota visível: "Distância em linha reta. A regulação define o serviço."
- **Ressalvas:** a faixa C traz o aviso e a % sem informação de tratamento; próstata tem a ressalva fixa; HPV marca a dose única e a nota do Censo 2022; mamografia explica 50–69 vs 50–74 em "Entenda este número"; Papanicolau diz "Série encerrada em 2025 pela mudança no rastreamento", sempre visível na linha aberta, com a ressalva do DNA-HPV junto da Ação; colo do útero leva a nota do ajuste do C55.
- **Nota de "Todos os cânceres"** junto ao seletor do mapa e, no Meu município, em "Entenda este número", só nesse recorte: "Cada eixo usa os registros adequados ao seu indicador. No tratamento, excluímos alguns tipos com informação incompleta. Por isso, 'Todos os cânceres' não reúne exatamente os mesmos tipos em todos os eixos."
- A página de cada município funciona sem JavaScript para a leitura básica.


## 12. Metodologia pública ("Como calculamos")

É uma seção do site, em linguagem simples e com detalhe técnico suficiente para reproduzir cada número. Ela só detalha regras desta spec e não cria regra nova. Para **cada indicador**, documenta:

1. fonte oficial e links, arquivos ou edição usados, data de extração e período coberto;
2. universo, unidade, residência ou estabelecimento, recortes de sexo e idade, códigos e exclusões;
3. numerador, denominador, fórmulas, população de referência e pesos (Segi com 80+);
4. limpeza, cruzamentos, registros ausentes, ajustes, redistribuições (C55) e regras de fallback (proporção nacional, "ajuste não calculável");
5. janela temporal, anos provisórios, consolidação, quebras de série (HPV 2024; Painel em maio de 2018 e nas cirurgias de 2024, com a escolha do recorte de quimio e radio para o valor, a Situação e a Tendência e o efeito medido) e congelamentos (Papanicolau);
6. método da Tendência (variação percentual anual, nunca pontos percentuais, com o exemplo do tabagismo: de 9% para 8% é uma queda de 11%), modelo de cada indicador, incerteza, critérios das classes (±1% como convenção do projeto, com o aviso de que amostras pequenas raramente chegam a "estável"), Referência e cortes de Situação (inclusive as duas classes do tabagismo e os valores acima do esperado);
7. mínimo de casos, substituição pela Região imediata e Dado insuficiente;
8. qualidade por UF × tipo, limitações (C26, R00–R99, C76–C80, cobertura só do SUS), diferenças em relação aos painéis oficiais (POPSVS revisto, C55, Censo 2022 no HPV) e validações feitas;
9. versões do código e dos dados, acesso aos scripts e aos agregados, e histórico das revisões que alteram resultados.

Inclui ainda: as duas definições de "Todos os cânceres"; a explicação de que o dado do município não estima o risco individual; e as condições de reutilização e a forma de citar cada Fonte (seção 2). Os links oficiais são reconferidos na execução.

## 13. Stack e arquitetura

O monorepo reúne `pipeline/` e `site/`. O site usa Astro estático, sem backend, com Mapa inicial, índice por UF, metodologia e um documento por município em `/municipio/<código>-<nome>/` (5.571 HTMLs). Taxa, razão, classe da Tendência, Situação, cascata e faixa A/B/C chegam calculadas pelo pipeline. Veja o [ADR do site estático](adr/0001-static-site-with-committed-json.md) e o [ADR dos links municipais](adr/0010-static-municipal-links.md).

O mapa é uma ilha TypeScript com MapLibre GL JS (BSD-3), sem mapa base. Usa `promoteId: "CD_MUN"` e `feature-state` para trocar Indicador e ano. As divisas e o contorno do território sob o mouse saem da topologia da malha e da origem publicada em cada camada (seção 11.1). A malha IBGE 2025 é um TopoJSON simplificado a 1–2% com mapshaper (1,5% na versão atual), com exclusão das duas lagoas.

A hospedagem usa Cloudflare Workers gratuito com assets estáticos em `workers.dev` (20.000 arquivos de até 25 MiB). GitHub Pages é a alternativa prevista (1 GB por site). O ADR do site estático registra o histórico da hospedagem, as alternativas DuckDB-WASM e PMTiles e as medições de tamanho. As estimativas iniciais (~1,3 MB na primeira visita e menos de 30 MB no site) são históricas. Em 14/11/2026, o responsável considerou satisfatório o carregamento e encerrou as pendências de tamanho e verificação da hospedagem. A avaliação de uso foi qualitativa. Acessibilidade e validação dos dados seguem obrigatórias.

## 14. Pipeline

Python e DuckDB, com pandas onde já usado. Cada `source` passa por `download` → `clean` → `compute` → `validate` → `export`. O dado bruto fica em `data/raw/`, fora do Git, com cache incremental e novas tentativas de FTP. SISCAN e a auditoria SI-PNI processam um arquivo por vez e apagam o bruto.

`clean` padroniza os insumos em `data/clean/`, em Parquet com código IBGE de seis dígitos e, conforme a Fonte, ano, tipo, sexo, faixa etária e contagem. Lê DBC com `datasus_dbc` e `dbfread` e CSVs grandes com DuckDB. Aplica exclusões de CID e marcas de ano provisório. A estatística fica em `compute`, com duas exceções: a [redistribuição de C55](#62-mortalidade), em `clean`, e as somas ponderadas e os desvios quadráticos das entrevistas do Vigitel, feitos pelo DuckDB ao ler o Parquet, para não carregar as entrevistas na memória nem mudar os últimos dígitos dos resultados. `export` produz o Contrato de dados após aprovação em `validate`.

A validação confere cobertura e plausibilidade e usa referências oficiais quando disponíveis:

| `source` | Conferência |
|---|---|
| `mesh` | Lista municipal oficial do IBGE, com contagem variável |
| `painel` | Contagens, % em até 60 dias e % sem informação contra o TabNet, ano a ano, conforme a tabela. Valor dentro da margem. Fluxo de tratamento: destinos na malha, com 10 casos ou mais e somando o total da origem; porcentagens entre 0 e 100; e fluxo para toda origem com dado no até 60 dias. Deslocamento: distância típica em toda origem com dado e distância em todo destino, nenhuma negativa ou acima do limite para o Brasil, e faixa igual à da distância; faixa de volume em toda região com dado, igual à que sai das contagens, e em nenhum município. Quedas de patamar na série nacional por mês e modalidade geram alerta sem bloquear. [Evidência das quebras](data/painel-series-breaks.md). |
| `sim` | Contagens exatas e taxas com tolerância de ±3% contra o Atlas do INCA, considerando POPSVS revisto. [Conferência do Atlas](data/sim-atlas-check.md). |
| `hpv` | Denominadores do Censo 2022 e coberturas contra o painel oficial. [Insumos e conferências](data/hpv-official-inputs.md). |
| `vigitel` | Total ponderado das capitais e DF com tolerância de ±3%. [Referência](data-sources.md#vigitel). |
| `siscan`, `siscan_cytopathology` | Presença dos municípios e valores plausíveis |
| `cnes` | Cobertura, competência e faixas por UF. Serviço mais próximo em todo município, com distância igual à das listas de Onde se tratar, e "até 50 km" conforme a distância sem arredondar |
| `popsvs`, `inca` | Consistência interna de cobertura, faixas e totais, conforme a `source` |

O pacote `pipeline/` tem na raiz só a entrada, o CLI, os caminhos e um [README](../pipeline/README.md) com o mapa das pastas e o significado das siglas. `commands/` guarda o fluxo de cada comando do terminal (`run`, atualização, Release e auditoria do HPV). `sources/` guarda o ETL: uma `source` por pacote, a base que todas implementam (protocolo `Source` e etapas) e o registro. `shared/` guarda o apoio que várias `source`s usam (`download`, `statistics`, `contract` e `territory`, com capitais, centros dos municípios e das Regiões imediatas e distância em linha reta). `tests/` espelha essa árvore. As dependências vão do CLI para `commands`, de `commands` para o registro, do registro para as `source`s e delas para `shared`, que importa só os caminhos da raiz e os próprios módulos. Nenhuma `source` importa outra. Em `commands`, só a auditoria do HPV importa diretamente o pacote de uma `source`. A regra completa e onde entra uma `source` nova ficam no [guia de desenvolvimento](development.md#organização-do-pacote).

Insumos, referências e limiares específicos ficam em [Fontes de dados](data-sources.md). Os comandos de processamento e seleção por `source` ou etapa ficam no [guia de desenvolvimento](development.md).

## 15. Contrato de dados

O Contrato de dados é a única fronteira entre `pipeline/` e `site/`. O Astro é compilado com os JSON commitados em [`site/public/dados/`](../site/public/dados/).

- **Mapa** (`map/<indicador>/<tipo>.json`). Um JSON por Indicador × Tipo de câncer cobre os 5.571 municípios com classe da Tendência, valor, classe da Situação (`status`: `below_25`, `from_25_to_50`, `from_50_to_reference` ou `reached`; nulo sem Situação ou com Dado insuficiente), `origin` (`"municipality"`, `"immediate_region"` ou `"insufficient"`) e `quality_band`. Conforme o Indicador, inclui `quality`, `has_status`, `status_note` e `adjustment_note`, com `quality_years`, `value_cases` e `trend_cases` no período. No 60 dias, `value_years` traz o primeiro e o último ano somados no valor e na % sem informação, e `ci_low` e `ci_high`, os limites da margem, nulos com Dado insuficiente. Sem `value_years`, o valor é o de `latest`, o último ano consolidado. A variação numérica (`trend_estimate`) fica fora da publicação.
- **Perfil** (`profiles/<UF>.json`). Série completa dos Indicadores e Tipos de câncer dos municípios da UF, carregada ao selecionar um município. No tabagismo, `status` é `reached` ou `above_reference`.
- **Fluxo de tratamento** (`treatment_flow/<tipo>.json`). Um documento por Tipo de câncer, separado da camada do mapa para não aumentar a primeira carga, com `source` e `period`. Em `municipalities`, cada município traz `origin` e, conforme ela, seus destinos ou só o código em `immediate_region`. Os destinos regionais ficam uma vez em `immediate_regions`, também das regiões em que todos os municípios têm dado próprio. Cada município com dado próprio e cada região trazem `typical_distance_km`, com três casas, e `distance_band`: `up_to_50`, `from_50_to_100`, `from_100_to_200` ou `over_200`. A faixa vem da distância antes do arredondamento. Só as regiões trazem `volume_band`: `under_50`, `from_50_to_100`, `from_100_to_300` (100 a menos de 300) ou `from_300` (300 ou mais casos por ano). Cada destino tem `municipality`, `percent` inteiro e `distance_km`, com uma casa; o regional tem ainda `on_national_map`. `others` é `{"percent": n}`, `{"less_than": n}` ou nulo. A troca para “Todos os cânceres” não vem no documento: o pipeline decide e publica a origem de cada município em cada tipo, e o site só escolhe qual dos dois documentos publicados mostrar, em um único lugar (`publishedFlow`, em `site/src/map/treatment-flow.ts`), sem calcular nada. Fora essa faixa, não há contagem, total de casos nem estabelecimento, com a limitação descrita na seção 5. As contagens por ano, residência, destino e tipo, inclusive as pequenas, ficam só no estado, em `painel/treatment_flows.parquet`, junto dos centros usados nas distâncias (`centers.geojson` e `region_centers.json`).
- **Serviço mais próximo** (`nearest_services.json`). Um documento só, porque não depende do Tipo de câncer, gerado por `cnes` com `source`, `period` (competência) e `extracted_at`. Em `municipalities`, cada município traz `distance_km`, a distância do serviço habilitado mais próximo, inclusive os só de radioterapia; `up_to_50_km`; e `radiotherapy_distance_km`. As distâncias têm três casas, e `up_to_50_km` vem da distância antes do arredondamento. `municipalities_with_service` lista os municípios com serviço. São os mesmos serviços e distâncias de Onde se tratar, sempre do próprio município. O site só junta este documento ao do Fluxo de tratamento para exibir.
- **Metadados e geografia**. `manifest.json` reúne versão do pipeline, extrações e períodos publicados. `municipalities.json` indexa os municípios e `municipalities.topojson` traz a malha.

A Versão de dados é identificada por uma tag datada como `data-2026-12-29`. A Release leva o Contrato de dados completo em Parquet e CSV, com Fonte, período, condições de reutilização e a UF de cada município e Região imediata, e permite restaurar os JSON do site sem recalcular os Indicadores. Veja o [guia do pesquisador](reproducibility.md).

## 16. Atualização e operação

O mantenedor executa a atualização localmente, sem agendamento de dados no GitHub Actions. O site serve a última versão publicada entre execuções. Painel-Oncologia, CNES e HPV têm checagem mensal. As séries anuais seguem o calendário de sua Fonte e a Estimativa INCA é conferida a cada edição. Valem as regras de consolidação, inclusive o encerramento da série de Papanicolau. Veja o [ADR da atualização manual](adr/0006-manual-local-data-update.md) e o [calendário das Fontes](data-sources.md#calendário).

`update` prepara Contrato de dados e estado em snapshot isolado, para revisão antes da Release. Indicadores e denominadores dependentes são aceitos em conjunto. Uma falha descarta a cópia do grupo, preserva sua última versão válida e a data exibida, registra o erro e retorna código 1. Os grupos independentes continuam. A incorporação dos JSON ao site exige commit e deploy. O [guia de atualização](data-update.md) descreve a revisão, a publicação e a incorporação. A [verificação conjunta da pipeline](https://github.com/kvojps/brazil-cancer-map/blob/04c2e4921f8b21f449b9f30601e900b9a12352a2/docs/data/pipeline-reorganization-verification.md) demonstra descarte e continuidade.

A Release inclui os agregados e o estado para retomada, com menos de 2 GiB por asset. O HPV usa coortes oficiais agregadas. A auditoria opcional (`hpv-audit`), os extratos de pacientes e o acervo bruto ficam locais, fora do Git e das Releases. A [prova de `data-2026-12-29`](data/traceable-version-2026-12-29.md) registra o recálculo só com os assets, e a [prova de `data-2026-11-06`](data/traceable-version.md), os limites dessa versão e a ausência de estado em `data-2026-11-05`. Os [pré-requisitos de recálculo](reproducibility.md#nível-2--recalcular-com-o-estado) dependem do commit gerador e dos insumos disponíveis.

## 17. Pendências

### Dívidas conhecidas

**1. Sessão humana de acessibilidade.** Verificar com leitor de tela os anúncios de seleção e a semântica da Lista, incluindo cabeçalhos, células e estado expandido. Registrar data, responsável, sistema, navegador e leitor de tela. A [automação do site](../site/tests/README.md#navegador) cobre parte do requisito. O roteiro e os limites registrados estão no [histórico da auditoria](https://github.com/kvojps/brazil-cancer-map/blob/b1df8352614fd664c612a9359cf8fb156a60af8c/docs/validation/accessibility-audit.md#roteiro-humano-pendente).

**2. Revisão clínica das Ações.** O código registra `reviewer: null` em todas as Ações, e o site trata a revisão como pendente: os detalhes clínicos seguem ocultos (seção 10.4). `reviewer` não é preenchido sem nome, data e versão reais. Na revisão, reconferir também os pontos com data:

- o resgate do HPV para 15–19 anos, até 31/12/2026, que o site não menciona hoje;
- o início do FIT nas UBS, previsto para novembro de 2026, que a Ação descreve como implantação gradual.

**3. Textos propostos e decisões a confirmar.** Os textos atuais continuam valendo até a decisão do responsável.

Textos propostos, ainda não aprovados:

- **Legenda:** as entradas de melhorando, piorando e Dado insuficiente ("poucos casos no município e na sua região para dizer a direção."); a nota "Municípios com poucos casos mostram o dado do município somado ao dos vizinhos, com a mesma cor."; a entrada "Hachura (faixa C)", com a explicação "Vale para todo o estado, com 35% ou mais dos casos de 2020–2024 sem informação de tratamento. As faixas A (até 15%) e B (acima de 15% e abaixo de 35%) não têm hachura."; e a frase sobre os casos tratados com quimioterapia ou radioterapia.
- **Tooltip e tabela:** as origens "Dado do próprio município" e "Poucos casos aqui para mostrar um resultado confiável", o aviso regional do HPV e os textos "quase 25%" e "menos de 1%" da seção 9; "Dado da região" na Lista e nos Eixos fechados; a linha de qualidade do registro na UF com a faixa e a %, e o aviso da faixa C no tooltip; a coluna "Qualidade do registro na UF" e a nota na legenda da tabela; e a frase sobre os casos tratados com quimioterapia ou radioterapia.
- **Ressalva da próstata:** "Na próstata, acompanhar o câncer antes de tratar (vigilância ativa) pode ser a conduta correta. Por isso, começar o tratamento depois de 60 dias não indica, sozinho, falta de acesso, e este indicador não é comparado ao prazo da lei: o mapa mostra só a Tendência."
- **Nota do 60 dias:** o texto da seção 11.2.

Decisões a confirmar:

- **Mapa no desktop:** o aviso com altura mínima de 43 px a partir de 768 px; a frase de canto "A cor mostra a porcentagem alcançada, não um ranking."; o texto sem JavaScript "O mapa e os filtros precisam de JavaScript. Consulte os municípios por UF."; e o texto da busca sem resultado, "Nenhum município encontrado."
- **Primeira tela no celular:** a folha de Filtros em `popover="manual"`; o ícone de busca como link para Municípios por UF, sem JavaScript; "Abrir consulta" fora dos resultados abaixo de 768 px; e Fontes, Código-fonte e tema no menu abaixo de 768 px.
- **Painel:** o C55 não calculável sem os pontos; "Sem dado neste recorte" com amostra neutra, sem os pontos; a ressalva sobre o mapa no celular, em que só a da próstata sai com município selecionado; "Fumantes na capital" e "Casos estimados na UF" nos títulos dos Eixos; e o toque no mapa sem mover o foco.
- **Lista:** "Tendência: Série curta, ainda sem direção" no HPV, sob o rótulo Tendência; "por 100 mil" em 12 px sob o número da mortalidade, na forma estreita; as linhas que continuam abertas ao trocar os filtros; e a Faixa C com Dado insuficiente sem a marca na linha fechada.
- **Municípios por UF e Metodologia:** `/municipios/?municipio=<código>` carregando a seleção; o índice da Metodologia que também fecha com clique fora e ao sair dele com Tab; e a linha do sumário e os resultados da busca sem preenchimento nem sublinhado.

**4. Limites do recálculo só com o estado publicado.** O nível 2 de [reprodução](reproducibility.md) registra os limites e as correções abaixo, mantidos como ressalva nos guias:

- **HPV:** corrigido no código atual: `compute` usa os anos e a data de extração do estado, preservando período, provisoriedade e último consolidado. O teste empacota/restaura agregados e Censo e compara o contrato com referência independente em 2026, 2027 e 2030 simulados. O código gerador de `data-2026-11-06` continua sujeito ao limite antigo; nenhuma Release foi alterada. Evidência e limites em [Recálculo temporal do HPV](https://github.com/kvojps/brazil-cancer-map/blob/04c2e4921f8b21f449b9f30601e900b9a12352a2/docs/data/hpv-temporal-recalculation.md).
- **`mesh`:** corrigido no código atual: `clean` preserva a lista municipal efetivamente usada em `clean/mesh/ibge_municipalities.json`; `validate` e `export` leem somente essa cópia do snapshot. O asset `state-mesh.tar.gz` a inclui, sem o ZIP da malha nem outros brutos. A prova restaura estado e contrato fora do diretório original, sem rede, e compara conteúdo, tipos e metadados com referência independente. Estados antigos continuam exigindo o insumo externo correspondente; nenhuma Release foi alterada. Evidência em [Restauração da referência da malha](https://github.com/kvojps/brazil-cancer-map/blob/04c2e4921f8b21f449b9f30601e900b9a12352a2/docs/data/mesh-state-recalculation.md).
- **`painel`:** corrigido no código atual: `clean` preserva em `clean/painel/tabnet/` as duas tabelas oficiais de cada ano observado; `validate` e `export` usam somente essa cópia. A prova prepara e restaura estado e contrato pela CLI, remove os originais, bloqueia rede e compara JSON, tipos e metadados com referência anterior à mudança. Páginas ausentes, inválidas ou divergentes bloqueiam a publicação. Estados antigos continuam exigindo as páginas correspondentes; nenhuma Release foi alterada. Evidência em [Restauração das referências do tratamento](https://github.com/kvojps/brazil-cancer-map/blob/04c2e4921f8b21f449b9f30601e900b9a12352a2/docs/data/painel-state-recalculation.md).

### Requisitos antes de publicar

Já cumpridos: `LICENSE`, declarações de licença no README e link para o código-fonte no rodapé; validação da série completa ajustada pelo C55; reconferência dos links oficiais da metodologia. A medição do SI-PNI em CI deixou de ser requisito com a atualização manual.

Continuam abertos:

- revisor clínico convidado e revisão registrada (seção 10.4 e dívida 2);
- reconferência das fontes das Ações: 50–74 na mamografia, FIT, resgate do HPV e listas de sinais;

### Após o MVP

- Substituto da razão de Papanicolaus (Papanicolau + DNA-HPV, SIGTAP 02.02.10.025-1), quando houver dado aberto por município de residência e uma Referência oficial.
- Itens de v2 da seção 3 e a possível parceria com o Oncoguia.
