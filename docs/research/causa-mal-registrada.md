# Causa mal registrada e Tendência da mortalidade por infarto e AVC

Pesquisa da issue [#171](https://github.com/kvojps/brazil-cancer-map/issues/171), feita em 31/12/2026, dentro do [mapa #153](https://github.com/kvojps/brazil-cancer-map/issues/153). Continua a [pesquisa sobre dados do coração (#167)](https://github.com/kvojps/brazil-cancer-map/blob/research/coracao/docs/research/coracao.md). **Não escolhe a regra**: isso cabe ao ticket "Definir a regra para a causa mal registrada".

## Resumo

- **Nenhum método é comprovadamente correto.** Todos partem do mesmo atestado incompleto. Não existe, em dado aberto, uma lista das causas verdadeiras para conferir.
- **O que é mais firme:** a Tendência do Brasil. Nos três grupos, ela é "melhorando" em todas as regras testadas†.
- **Conjunto do coração e da circulação: o mais estável.** Repartir as mortes mal definidas muda a classe de 69 das 510 Regiões imediatas (14%)†. Trocar os detalhes dessa conta muda de 9 a 23 regiões.
- **AVC: sensível à regra.** Repartir só as mal definidas muda 50 de 498 regiões. Repartir também as causas vagas do coração muda 89 (18%)†.
- **Infarto: o de destino mais incerto.** Repartir mal definidas e vagas muda de 38 a 85 de 497 regiões, conforme a regra†. De cada 100 mortes registradas como insuficiência cardíaca, uma regra manda 3 para o infarto e outra manda 78†. Não encontrei base para dizer qual está certa.
- **Quase nunca a Tendência se inverte.** As mudanças são, em geral, entrar ou sair de "sem direção clara". Nas regiões, houve uma só inversão, no conjunto, na regra básica†.
- **O erro mais visível está em "piorando".** No conjunto, 19 regiões pioram no dado bruto e só 4 continuam piorando depois da correção. Das 19, 12 são da Bahia, onde o registro melhorou muito†.
- **Bloquear por qualidade ajuda pouco.** Nenhum dos cortes testados separa bem as regiões cuja classe muda das que não mudam†.
- **O número de "151 de 510" é um teste extremo.** Ele soma todas as mal definidas ao coração. Refeito aqui, deu 153, ou 162 com a taxa que o site usa†.

## O que foi verificado e o que foi só lido

| Verificado nos dados (†) | Só lido na fonte | Não confirmado |
|---|---|---|
| SIM de 2014 a 2025, arquivos finais completos | Método da OMS, de 2026, e do estudo de carga global (GBD) | Tendência corrigida por UF depois de 2017: não achei tabela aberta |
| Investigação do óbito (campo `CAUSABAS_O`) e linhas do atestado | Artigos brasileiros sobre redistribuição | Frações exatas do GBD por código: não as reproduzi |
| Estimativas da OMS para o Brasil, 2000–2023, pela consulta aberta | Tabelas do GBD 2023 por UF, na Estatística Cardiovascular 2026 | Texto completo de dois artigos: só li o resumo (ver [Limites](#limites)) |
| Regra da OMS, refeita aqui e comparada com o resultado dela | Caderno de Indicadores e Livro da Ripsa | Correção oficial do Ministério aplicada a infarto ou AVC: não achei |

**Conferências:**

- As mortes circulatórias (I00–I99) deram 340.284 em 2014, 362.091 em 2016 e 358.882 em 2017†, iguais às de [Malta e colegas](https://pmc.ncbi.nlm.nih.gov/articles/PMC8384283/).
- Rodei a etapa `compute` do próprio pipeline com as mortes brutas dos três grupos. As classes saíram iguais às da minha conta nos 5.571 municípios, nos três grupos†.
- A regra da OMS refeita aqui deu 164.192 mortes isquêmicas do coração em 2016. A [OMS publica](https://xmart-api-public.who.int/DEX_CMS/GHE_FULL) 166.227†.
- Pelas linhas do atestado, 22,6% das mortes com insuficiência cardíaca vão para as doenças coronarianas e 26,0% para as hipertensivas e renais†. Um [artigo com dados de 2008–2012](https://scielo.br/j/csp/a/jsrZMTBfZ4btPPY7R73qK8v/?lang=en) achou 22,6% e 25,3%, em pessoas de 55 anos ou mais.

### Números da pesquisa anterior

| Número da #167 | Aqui† | Reproduz? |
|---|---|---|
| Causas pouco específicas: 29,4% (2016) e 28,6% (2025) | 29,4% e 28,6% | Sim |
| Mal definidas: 5,8% (2016) e 4,2% (2025) | 5,8% e 4,27% | Quase; as contagens somadas são iguais (141.491) |
| Circulatório + mal definidas muda 151 de 510 | 153 com ajuste indireto por taxas médias; 162 com a taxa do site | Quase |
| Infarto + causas vagas muda 164 de 497 | 164 a 166, conforme o ano das taxas; 142 com a taxa do site | Sim |
| Classes do circulatório: 1.622, 149, 3.799 e 1 | 1.622, 149, 3.799 e 1 | Sim |
| Municípios com mais de 10% mal definidas: 819 | 821 | Quase |
| Variação por UF (BA, AM, AP, RJ, ES) | Mesmo sentido; até 3 pontos de diferença | Em parte |

**Ressalva sobre os 164:** a lista incluía o AVC sem tipo (I64). Somá-lo ao infarto não faz sentido clínico. Sem ele, são 162 pelo ajuste indireto e 141 pela taxa do site†. As contagens deste documento usam a **taxa padronizada do site**, e não o ajuste indireto da #167.

## O problema em duas partes

1. **Morte mal definida (R00–R99).** O atestado não diz a causa. Ela pode ser do coração ou não.
2. **Causa vaga dentro do coração.** O atestado diz "parada cardíaca", "insuficiência cardíaca" ou "hipertensão". A morte já está no conjunto, mas não se sabe se foi infarto ou AVC.

O conjunto sofre só com a primeira parte. O infarto e o AVC sofrem com as duas. A literatura chama esses registros de "códigos garbage".

O que distorce a **Tendência** é a mudança do registro ao longo do tempo. Um registro ruim, mas sempre igual, erra o nível e pouco a direção.

### O registro está mudando?

| Brasil† | 2016 | 2017 | 2018 | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Mal definidas, % de todas as mortes | 5,8 | 5,5 | 5,4 | 5,6 | 5,8 | 5,1 | 5,3 | 4,9 | 4,5 | 4,3 |
| Vagas do coração, % das circulatórias | 29,5 | 28,0 | 26,9 | 27,0 | 31,4 | 31,5 | 30,5 | 28,9 | 28,7 | 28,7 |
| Hipertensão (I10), % das circulatórias | 6,9 | 7,1 | 7,2 | 7,3 | 10,5 | 10,4 | 9,8 | 8,9 | 8,8 | 9,1 |
| AVC sem tipo (I64), % das circulatórias | 11,3 | 10,1 | 9,4 | 9,3 | 9,8 | 9,4 | 9,0 | 8,7 | 8,5 | 7,9 |

Nesta tabela, "vagas do coração" são os oito códigos da #167 mais a taquicardia ventricular (I47.2), que soma menos de 0,1 ponto.

- **As mal definidas caem** 2,8% ao ano (de −4,3% a −1,4%). Sem contar as mortes por covid no total, a queda fica sem direção clara, porque a pandemia aumentou o total de mortes†.
- **As vagas do coração não caem.** Saltam em 2020 e voltam devagar. O salto vem sobretudo da hipertensão.
- **Por UF, a mudança é desigual.** As mal definidas caem com clareza em 11 UFs (AM, AP, CE, PB, BA, MG, SP, PR, SC, MT e GO) e sobem em MS†.
- **As vagas do coração** caem em PA, RN, PB e ES, e sobem em RO, TO, MG, RJ e MS†.
- **Nas 510 regiões**, a parte mal definida cai com clareza em 151 e sobe em 51†.

| Mudança entre 2016–2018 e 2023–2025† | Mal definidas, % de todas | Vagas, % das circulatórias |
|---|---:|---:|
| BA | 12,7 → 6,9 | 39,8 → 38,7 |
| AM | 12,3 → 7,5 | 29,4 → 31,2 |
| AP | 7,3 → 4,7 | 34,5 → 36,3 |
| RJ | 6,7 → 7,5 | 30,3 → 37,9 |
| MS | 2,0 → 3,4 | 15,7 → 24,7 |
| ES | 0,8 → 0,4 | 16,2 → 2,4 |
| Brasil | 5,5 → 4,5 | 28,1 → 28,8 |

## Métodos que existem e quem usa

| Método | Como funciona | Quem usa |
|---|---|---|
| **Mostrar o bruto e avisar** | Publica a causa registrada, com ressalva | Ministério da Saúde: o [Caderno de Indicadores](https://bvsms.saude.gov.br/bvs/publicacoes/caderno_indicadores_plano_dant2021_2030.pdf) cita os códigos garbage como limitação. O [livro da Ripsa](http://tabnet.datasus.gov.br/tabdata/livroidb/2ed/indicadores.pdf) aponta "restrição de uso" quando há muitas mal definidas |
| **Usar um grupo amplo** | Soma todo o aparelho circulatório | É um dos recortes de [Malta e colegas](https://pmc.ncbi.nlm.nih.gov/articles/PMC8384283/) |
| **Repartir as mal definidas em proporção** | Cada morte sem causa segue a divisão das mortes com causa | [OMS](https://cdn.who.int/media/docs/default-source/gho-documents/global-health-estimates/ghe2023_cod_methods.pdf), só entre causas não externas; Malta e colegas, no "SIM corrigido" |
| **Repartir pela investigação** | Usa o que se descobriu ao investigar mortes mal definidas | [França e colegas](https://pmc.ncbi.nlm.nih.gov/articles/PMC4181094/), com apoio do Ministério |
| **Repartir as vagas do coração com frações fixas** | Uma tabela diz quanto vai para cada doença | OMS; [estudo brasileiro de infarto](https://www.scielo.br/j/abc/a/NDqZmKFPN798DtVbVw3HXVR/?lang=en) |
| **Causas múltiplas** | Olha as outras linhas do atestado em mortes com causa boa | [GBD](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC8170729/); [estudo brasileiro](https://scielo.br/j/csp/a/jsrZMTBfZ4btPPY7R73qK8v/?lang=en) |
| **Modelo completo** | Junta redistribuição, sub-registro e modelos estatísticos | GBD |
| **Classificar ou excluir por qualidade** | Mede a parte útil do registro e aplica cortes | OMS, para países. O Brasil é "alta", com 73% a 86% de registros úteis |

Pontos que pesam na escolha:

- **O GBD não usa uma regra só.** A repartição proporcional cobriu [39,6% das mortes com código garbage](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC8170729/). O próprio artigo avisa que ela supõe que toda causa tem a mesma chance de ser mal registrada.
- **A investigação contradiz essa suposição.** Em 2010, o circulatório era 30,6% das causas definidas, mas [42,4% das mortes esclarecidas](https://pmc.ncbi.nlm.nih.gov/articles/PMC4181094/). As causas externas eram 9,3% das esclarecidas, então excluí-las também é uma simplificação.
- **Dois métodos discordam.** O estudo brasileiro de insuficiência cardíaca comparou o atestado com o prontuário de internação. Os resultados foram [tão diferentes que os autores questionam a validade de ambos](https://scielo.br/j/csp/a/jsrZMTBfZ4btPPY7R73qK8v/?lang=en).
- **O Ministério reconhece o problema.** O documento [Caminhando para 2030](https://www.gov.br/saude/pt-br/centrais-de-conteudo/publicacoes/svsa/doencas-cronicas-nao-transmissiveis-dcnt/caminhando-para-2030.pdf) diz que essas causas comprometem a interpretação das tendências, e lista algoritmos de redistribuição entre as ações. Não achei um coeficiente oficial para infarto ou AVC.
- **Existe proposta para municípios.** Teixeira e colegas [redistribuem e suavizam](https://doi.org/10.1590/1980-549720210004.supl.1) as taxas de doenças crônicas com um método bayesiano. O [ADR 8](../adr/0008-territorial-cascade.md) já descartou esse tipo de suavização no site.

## O que dá para reproduzir aqui

| Método | Dado aberto basta? | O que o pipeline já tem |
|---|---|---|
| Bruto e grupo amplo | Sim | Leitura, taxa padronizada, Tendência e cascata |
| Mal definidas em proporção | Sim | A mesma ideia do C55 ([ADR 9](../adr/0009-c55-redistribution-cervix-only.md)): UF × ano × idade, com o país quando a UF não tem casos |
| Vagas do coração em proporção | Sim | Idem, com mais códigos e destinos |
| Frações da OMS | Sim, a tabela é pública | Nada; e exige supor quanto das isquêmicas é infarto |
| Investigação | Sim: `CAUSABAS_O` traz a causa original | Campo ainda não lido |
| Causas múltiplas | Sim: `LINHAA` a `LINHAD` | Campos ainda não lidos |
| GBD completo | Não o reproduzi | – |
| Aviso ou bloqueio | Sim | As faixas A/B/C |

**Diferença em relação ao C55.** No colo do útero, a causa vaga tem só dois destinos possíveis, C53 e C54. Aqui são dezenas de destinos, alguns fora do coração. A precisão do ajuste do C55 não se transfere.

**Diferença em relação às faixas A/B/C.** Elas medem casos de câncer sem informação de tratamento, por UF. Os cortes de 15% e 35% foram feitos para isso e não servem para a causa da morte. Só a forma da regra se aproveita.

**O [ADR 9](../adr/0009-c55-redistribution-cervix-only.md) já descartou redistribuir R00–R99 no câncer.** Aplicar isso ao coração criaria duas regras no projeto, o que pede justificativa.

## Teste com os dados

### Como foi feito

- **Dados:** `DOBR2014.dbc` a `DOBR2025.dbc`, todos finais, sem ano provisório. Janela da Tendência: 2016–2025. Óbitos não fetais, por município de residência.
- **População:** POPSVS revisto, em uso no site desde 28/12/2026. É o de `data/update-2026-12-28-popsvs/`; o de `data/clean/` ainda é o anterior.
- **Funções do pipeline:** `quasi_poisson_trend`, `data_origins` e a população padrão da `source` `sim`.
- **Grupos:** infarto I21–I22; AVC I60–I69; conjunto I00–I99, como na #167.
- **Vagas do coração (8 códigos):** I10, I46, I49, I50, I51, I70 e I99, mais o I64. O I64 já é AVC, então nunca é repartido.
- **Regra básica das mal definidas:** cada morte R00–R99 é repartida pela divisão das causas não externas, na mesma UF, ano, sexo e faixa de cinco anos. Sem casos na UF, vale o país no mesmo ano.
- **Regra básica das vagas:** o mesmo, mas só entre as causas circulatórias específicas.
- **Cascata:** a origem do dado (município, região ou insuficiente) fica fixa pela contagem bruta. Assim, a tabela mede só a mudança de classe.

"Na tela" é o que o cidadão veria depois da cascata, nos 5.571 municípios. "Municípios" são só os que têm dado próprio.

### Dado bruto

| † | Municípios com dado próprio | Regiões com o mínimo | Na tela: melhorando | Piorando | Sem direção clara | Estável | Dado insuficiente |
|---|---:|---:|---:|---:|---:|---:|---:|
| Conjunto | 2.926 | 510 | 1.663 | 144 | 3.756 | 8 | 0 |
| Infarto | 790 | 497 | 2.440 | 206 | 2.871 | 0 | 54 |
| AVC | 848 | 498 | 2.151 | 60 | 3.314 | 0 | 46 |

### Quantos mudam de classe, em relação ao bruto

| Regra† | Conjunto: regiões | Municípios | Na tela | Infarto: regiões | Municípios | Na tela | AVC: regiões | Municípios | Na tela |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **Só mal definidas (regra básica)** | **69** | **197** | **498** | **35** | **30** | **362** | **50** | **57** | **496** |
| … incluindo causas externas | 63 | 180 | 461 | 31 | 28 | 327 | 44 | 56 | 449 |
| … pesos da grande região | 76 | 201 | 529 | 40 | 33 | 411 | 45 | 58 | 478 |
| … pesos do país | 75 | 194 | 521 | 40 | 32 | 436 | 46 | 58 | 483 |
| … pesos fixos nos dez anos | 62 | 176 | 471 | 32 | 30 | 350 | 38 | 54 | 392 |
| … sem idade e sexo | 73 | 198 | 529 | 34 | 28 | 361 | 48 | 62 | 480 |
| … só metade das mal definidas | 39 | 87 | 278 | 17 | 14 | 190 | 17 | 27 | 169 |
| … pesos da investigação | 83 | 242 | 635 | 31 | 27 | 341 | 32 | 49 | 333 |
| **Mal definidas e vagas (regra básica)** | igual† | igual† | igual† | **67** | **106** | **787** | **89** | **131** | **960** |
| … só vagas, sem as mal definidas | 0 | 0 | 0 | 43 | 94 | 477 | 80 | 119 | 881 |
| … pesos do país | – | – | – | 67 | 109 | 812 | 78 | 122 | 834 |
| … pesos fixos nos dez anos | – | – | – | 65 | 104 | 733 | 74 | 125 | 770 |
| … sinais do coração só para o coração | – | – | – | 79 | 128 | 922 | 69 | 99 | 645 |
| … lista de códigos do GBD | – | – | – | 83 | 116 | 919 | 101 | 153 | 1.062 |
| … tabela da OMS | 73 | 222 | 538 | 85 | 140 | 1.010 | 73 | 109 | 720 |
| … frações do estudo de infarto | – | – | – | 85 | 136 | 1.055 | – | – | – |
| … pela investigação | 86 | 332 | 710 | 38 | 49 | 420 | 43 | 61 | 423 |
| … por causas múltiplas | 80 | 274 | 616 | 54 | 75 | 629 | 54 | 73 | 496 |

"Igual" quer dizer que a morte vaga já estava no conjunto e continua nele. O traço marca combinação que não se aplica.

### De onde para onde

M = melhorando, P = piorando, ? = sem direção clara, E = estável.

| Regra básica† | Lugar | ?→M | M→? | P→? | ?→P | M→P | P→M | Com estável |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Conjunto, mal definidas | Regiões | 37 | 15 | 13 | 0 | 0 | 1 | 3 |
| | Municípios | 101 | 49 | 45 | 2 | 0 | 0 | 0 |
| | Na tela | 263 | 128 | 83 | 2 | 0 | 10 | 12 |
| Infarto, mal definidas e vagas | Regiões | 36 | 19 | 12 | 0 | 0 | 0 | 0 |
| | Municípios | 52 | 37 | 16 | 1 | 0 | 0 | 0 |
| | Na tela | 464 | 185 | 137 | 1 | 0 | 0 | 0 |
| AVC, mal definidas e vagas | Regiões | 41 | 39 | 6 | 3 | 0 | 0 | 0 |
| | Municípios | 65 | 51 | 9 | 5 | 1 | 0 | 0 |
| | Na tela | 481 | 395 | 55 | 28 | 1 | 0 | 0 |

- **Inversões são raras.** As 10 da tela são municípios que mostram o dado de uma mesma região. Em outras regras do conjunto, são no máximo 2 regiões e 12 municípios na tela.
- **"Piorando" é a classe mais frágil.** Na tela, passa de 144 para 51 no conjunto, de 206 para 70 no infarto e de 60 para 34 no AVC.
- **O ajuste costuma ser menor que a margem.** No conjunto, a variação anual das regiões muda 0,27 ponto (mediana), e a margem é de ±1,9. A classe muda sobretudo perto da fronteira.
- **Há exceções grandes.** No conjunto, 63 regiões mudam mais de 1 ponto ao ano. No infarto, com as vagas, são 194.
- **O ajuste segue o registro.** No conjunto, quanto mais as mal definidas caem numa região, mais o ajuste baixa a Tendência. A correlação é de 0,98.

**Com a origem decidida pela contagem ajustada**, como no C55, mais municípios teriam dado próprio: de 790 para 1.101 no infarto, de 848 para 1.231 no AVC e de 2.926 para 3.068 no conjunto†. Parte dessa contagem seria estimada, não registrada.

### Quanto o resultado depende das escolhas

| Duas versões da mesma ideia† | Conjunto: regiões que diferem | Infarto | AVC |
|---|---:|---:|---:|
| Mal definidas: UF ou país | 9 | 9 | 11 |
| Mal definidas: sem ou com externas | 10 | 4 | 7 |
| Mal definidas: peso anual ou fixo | 21 | 13 | 17 |
| Mal definidas: proporção ou investigação | 23 | 12 | 20 |
| Com vagas: 8 códigos ou lista do GBD | – | 26 | 26 |
| Com vagas: proporção ou tabela da OMS | 18 | 30 | 50 |
| Com vagas: proporção ou investigação | 47 | 41 | 68 |
| Com vagas: tabela da OMS ou investigação | 31 | 61 | 54 |

- **Usar UF, região ou país** pesa pouco. **O destino das vagas** pesa muito.
- **Acordo geral.** Comparei o bruto e as correções plausíveis: 10 versões no conjunto, 19 no infarto e no AVC. Todas dão a mesma classe a 393 de 510 regiões no conjunto, 360 de 497 no infarto e 347 de 498 no AVC†.
- **Na tela**, o acordo é de 4.615 de 5.571 municípios no conjunto (83%), 3.978 de 5.517 no infarto (72%) e 3.892 de 5.525 no AVC (70%)†. Acordo não prova acerto: as versões partem do mesmo dado.

Para onde cada regra manda 100 mortes por **insuficiência cardíaca**†:

| Regra | Infarto | AVC | Fora do conjunto |
|---|---:|---:|---:|
| Proporção, 8 códigos | 29 | 36 | 0 |
| Só para o coração | 45 | 0 | 0 |
| Tabela da OMS | 60 | 0 | 24 |
| Estudo brasileiro de infarto | 78 | 0 | 0 |
| Causas múltiplas | 15 | 2 | 39 |
| Investigação | 3 | 4 | 41 |

Para as **mal definidas**, as regras concordam mais. Quando só elas são repartidas, vão para o infarto de 7 a 8 em cada 100, para o AVC de 7 a 8 e para o conjunto de 28 a 40†.

**Cuidado com a investigação.** Entre 2016 e 2025, 30% das mortes mal definidas foram esclarecidas, mas só 7% das por insuficiência cardíaca e 5% das por hipertensão ganharam causa específica†. Quem é investigado pode ser diferente de quem não é. A parte das mal definidas que vai para o conjunto também variou: 41% em 2016–2019 e 39% em 2023–2025.

### Incerteza

A morte repartida não é uma contagem comum. É uma estimativa e não segue a distribuição de Poisson.

- **O modelo já lida com parte disso.** O quasi-Poisson aceita frações e mede a dispersão real da série.
- **Teste extra.** Sorteei 20 vezes o destino de cada morte e os pesos, e juntei os resultados pelas regras de Rubin, que somam a variação dentro e entre os sorteios.
- **A margem cresce pouco.** Na mediana, 1% a 2% com as mal definidas e 5% a 6% com as vagas†. Essa incerteza sozinha muda 6 regiões no conjunto, 30 no infarto e 43 no AVC.
- **O que fica de fora é o maior risco:** a regra pode estar errada para todos ao mesmo tempo. Nenhum intervalo de confiança mostra isso.

### Aviso ou bloqueio por qualidade

O teste pergunta: o corte acerta os lugares cuja classe muda com a correção? "Mudam" compara o bruto com a regra básica de cada grupo. O nível usa 2021–2025, e a mudança compara 2016–2018 com 2023–2025.

| Corte, nas regiões† | Conjunto: marcadas | Mudam entre marcadas / não marcadas | Infarto: marcadas | Mudam entre marcadas / não marcadas | AVC: marcadas | Mudam entre marcadas / não marcadas |
|---|---:|---:|---:|---:|---:|---:|
| Mal definidas acima de 5% | 241 | 19% / 9% | 230 | 14% / 13% | 231 | 17% / 18% |
| Mal definidas acima de 10% | 48 | 31% / 12% | 47 | 23% / 12% | 48 | 19% / 18% |
| Mal definidas e vagas acima de 50% | 177 | 20% / 10% | 170 | 18% / 11% | 172 | 19% / 17% |
| Mal definidas mudaram mais de 2 pontos | 206 | 24% / 7% | 198 | 21% / 9% | 198 | 18% / 18% |
| Mal definidas e vagas mudaram mais de 10 pontos | 126 | 20% / 11% | 121 | 17% / 12% | 119 | 30% / 14% |
| UF com mal definidas acima de 8% | 48 | 40% / 11% | 48 | 27% / 12% | 48 | 29% / 17% |

- **A mudança do registro avisa melhor que o nível**, no conjunto. O corte de 2 pontos marca 40% das regiões e pega 49 das 69 que mudam.
- **No AVC, o corte das mal definidas não distingue nada.** Funciona melhor o que inclui as vagas.
- **Mesmo entre as marcadas, a maioria não muda.** O bloqueio tiraria da tela muito resultado que resiste à correção.
- **Na tela, o corte de 2 pontos** marcaria 2.441 municípios no conjunto, 2.054 no infarto e 2.058 no AVC†.
- **Um corte por UF** é simples, mas mistura regiões boas e ruins. O de 8% marca só 48 regiões e deixa passar 50 das 69 mudanças do conjunto.
- **Cortes da literatura.** França e colegas citam [5% para mortes antes dos 65 anos](https://pmc.ncbi.nlm.nih.gov/articles/PMC4181094/), e um [estudo do Rio](https://pmc.ncbi.nlm.nih.gov/articles/PMC13686309/) cita 10% de códigos garbage. Não são cortes para Tendência.

## Comparação com números corrigidos já publicados

### Nível, Brasil e UFs

Mortes em 2023. O GBD 2023 vem da [Estatística Cardiovascular 2026](https://pmc.ncbi.nlm.nih.gov/articles/PMC13843685/), e a OMS, da [consulta aberta](https://xmart-api-public.who.int/DEX_CMS/GHE_FULL). As duas publicam **doença isquêmica do coração** (I20–I25), não infarto. Por isso a comparação usa a isquêmica.

| Mortes em 2023 | Conjunto | Isquêmica do coração | AVC |
|---|---:|---:|---:|
| Bruto† | 388.177 | 118.082 | 104.988 |
| Só mal definidas† | 410.473 | 124.734 | 110.998 |
| Mal definidas e vagas, proporção† | 410.473 | 154.522 | 140.948 |
| Mal definidas e vagas, tabela da OMS† | 397.224 | 171.506 | 127.821 |
| Pela investigação† | 369.970 | 135.873 | 115.901 |
| Por causas múltiplas† | 379.295 | 145.158 | 119.553 |
| **GBD 2023, publicado** | **379.657** | **158.100** | **127.163** |
| **OMS, publicado** | **410.056** | **177.733** | **130.700** |

Razão entre a minha conta e o GBD, por UF†:

| Regra | Conjunto (23 UFs) | Isquêmica (27 UFs) | AVC (27 UFs) |
|---|---|---|---|
| Bruto | 0,90 a 1,15 | 0,60 (MG) a 0,91 (AC) | 0,72 (RO) a 1,06 (RR) |
| Mal definidas e vagas, proporção | 0,96 a 1,21 | 0,86 a 1,19 | 0,95 a 1,39 |
| Tabela da OMS | 0,93 a 1,16 | 0,94 a 1,29 | 0,87 a 1,23 |

- **No conjunto, o bruto já fica perto** do GBD, a 2% no país. O GBD usa uma definição mais estreita de doença cardiovascular, então parte da semelhança é compensação.
- **Na isquêmica e no AVC, o bruto fica 25% e 17% abaixo** do GBD.
- **Nenhuma regra chega perto do GBD nos três grupos.** A proporção se aproxima na isquêmica e passa 11% no AVC. A da OMS se aproxima no AVC e passa 8% na isquêmica.
- **GBD e OMS também diferem entre si:** 12% na isquêmica e 8% no conjunto.
- **Não é prova independente.** GBD e OMS partem do mesmo SIM e usam regras parecidas.
- Na tabela do GBD para o conjunto, faltam DF, GO, MT e MS na versão que consegui ler.

### Direção

**Brasil, 2016–2023**, variação anual pela função do pipeline†:

| Série | Conjunto | Isquêmica do coração | AVC |
|---|---:|---:|---:|
| Bruto | −1,6% | −2,6% | −2,4% |
| Só mal definidas | −1,7% | −2,7% | −2,5% |
| Mal definidas e vagas, proporção | −1,7% | −2,0% | −1,7% |
| Tabela da OMS, refeita | −1,8% | −1,7% | −1,7% |
| **Estimativa da OMS** | **−1,8%** | **−1,8%** | **−1,9%** |

A direção é a mesma. O bruto cai mais depressa que a estimativa da OMS na isquêmica e no AVC. Uma explicação possível é o aumento das causas vagas na pandemia. Repartir só as mal definidas não aproxima as duas séries.

**UFs, 2000–2017.** No dado bruto de [Malta e colegas](https://pmc.ncbi.nlm.nih.gov/articles/PMC8384283/), a taxa cardiovascular subia em 12 estados do Norte e do Nordeste. No corrigido e no GBD, caía em todas as UFs. Em 2017, a correção deles aumenta a taxa da Bahia em 26%; a minha, em 18%†. A deles inclui também o sub-registro. Entre as UFs, as duas correções têm correlação de 0,85.

**UFs, 2016–2025†:**

| UF | Conjunto: bruto → mal definidas | Infarto: bruto → com vagas | AVC: bruto → com vagas |
|---|---|---|---|
| BA | +0,5% (?) → −0,6% (M) | +0,2% (?) → −0,5% (?) | −0,2% (E) → −0,9% (M) |
| AM | +1,1% (P) → −0,1% (E) | −0,2% (?) → −0,7% (?) | +0,2% (?) → −0,3% (?) |
| AP | +1,5% (P) → +0,8% (P) | +1,5% (?) → +1,3% (?) | +0,2% (?) → −0,2% (?) |
| RJ | −2,4% (M) → −2,2% (M) | −5,0% (M) → −3,4% (M) | −1,5% (M) → +0,2% (?) |
| MS | −1,2% (M) → −1,0% (?) | −3,0% (M) → −1,5% (?) | −3,4% (M) → −1,9% (M) |

**Um resultado que aponta para o outro lado.** Um [estudo de 2025](https://doi.org/10.1590/1413-81232025303.00492024) sobre mortes prematuras por doenças crônicas, de 2010 a 2019, diz no resumo que as correções quase não mudaram as tendências, embora tenham mudado o nível. Isso combina com o que vi no país, e não com o que vi em regiões da Bahia.

**Não achei** direção corrigida por UF para 2016–2025, nem número corrigido por município para infarto ou AVC.

## Método por método

### 1. Causa bruta, sem ajuste

- **Resolve:** é o número oficial, fácil de conferir e sem suposição escondida.
- **Não resolve:** confunde melhora do registro com piora da saúde, e o contrário. Na Bahia, 12 regiões aparecem piorando no conjunto, e 11 deixam de piorar com o ajuste.
- **Custo:** nenhum cálculo novo. O custo é o risco de enganar, sobretudo no infarto.
- **Ao cidadão:** "Este número conta só as mortes em que o médico escreveu infarto. Algumas mortes por infarto são registradas com outro nome."

### 2. Só o conjunto amplo

- **Resolve:** hipertensão, parada e insuficiência cardíaca já ficam dentro. Dá dado próprio a 2.926 municípios e não deixa nenhum com Dado insuficiente.
- **Não resolve:** as mal definidas continuam fora, e parte das vagas pode nem ser do coração. Perde a separação entre infarto e AVC, que têm sinais diferentes.
- **Custo:** baixo no cálculo. É alto na mensagem, porque o grupo diz menos sobre o que fazer.
- **Ao cidadão:** "Somamos todas as doenças do coração e da circulação, porque o atestado nem sempre diz qual foi."

### 3. Repartir só as mortes mal definidas

- **Resolve:** o principal viés do conjunto. É o ajuste menos sensível às escolhas.
- **Não resolve:** a troca entre infarto, AVC e causas vagas. Supõe que as mortes sem causa se parecem com as outras, e a investigação mostra que não é bem assim.
- **Custo:** médio. Lembra o C55, mas exige contar todas as causas de morte e explicar por que o número difere do TabNet.
- **Ao cidadão:** "Algumas mortes não têm a causa registrada. Estimamos quantas seriam do coração, olhando mortes parecidas no mesmo estado."

### 4. Repartir também as causas vagas do coração

- **Resolve:** aproxima o **nível** da isquêmica e do AVC ao do GBD e da OMS.
- **Não resolve:** a dúvida sobre o destino. No infarto, a resposta vai de 3% a 78% conforme a regra. Não é confiável para a Tendência municipal do infarto; no AVC, exige cautela parecida.
- **Custo:** alto. Pede lista de códigos, tabela de destinos, validação própria e revisão quando a referência mudar. O infarto teria 31% mais mortes que o registrado em 2025†.
- **Ao cidadão:** "Parte deste número é estimada. Dividimos as mortes com causa vaga, como parada cardíaca, entre as doenças mais prováveis."

### 5. Pesos tirados da investigação ou do próprio atestado

- **Resolve:** usa evidência brasileira e aberta, em vez de supor igualdade. Admite que parte das mortes vagas não é do coração.
- **Não resolve:** só uma parte pequena e escolhida das mortes vagas foi investigada. O atestado mostra doenças que aparecem juntas, não a causa certa. Os dois discordam entre si.
- **Custo:** alto. Lê campos novos e precisa refazer as frações a cada ano.
- **Ao cidadão:** "Quando a equipe de saúde investiga uma morte sem causa, descobre o motivo em parte dos casos. Usamos essas descobertas para estimar as outras."

### 6. Avisar por qualidade

- **Resolve:** é honesto, simples e mantém o número oficial. Pode vir junto com qualquer outro método.
- **Não resolve:** a cor do mapa continua a mesma, e muita gente não lê o aviso. Nenhum corte separa bem os casos.
- **Custo:** baixo no cálculo e médio no texto. Exige escolher cortes novos.
- **Ao cidadão:** "Nesta região, o registro da causa da morte mudou bastante. Parte da mudança pode ser do registro, não da saúde."

### 7. Bloquear por qualidade

- **Resolve:** evita mostrar a Tendência onde o risco é maior.
- **Não resolve:** deixa passar mudanças e esconde resultados que resistem à correção. O corte de 2 pontos marca 206 regiões no conjunto, e em 157 delas a classe não mudaria.
- **Custo:** baixo no cálculo e alto na cobertura. Pode apagar justamente os lugares que melhoraram o registro. Seria preciso um motivo diferente de "Dado insuficiente", que significa poucos casos.
- **Ao cidadão:** "Não mostramos a direção aqui porque o registro da causa da morte mudou demais no período."

### 8. Mostrar a classe só quando bruto e corrigido concordam

Variante que surgiu do teste. Não achei quem a use em painel público.

- **Resolve:** não depende de uma única regra e ataca o alvo certo, que é a classe que muda.
- **Não resolve:** não prova que a classe comum esteja certa. Depende de quais correções entram na comparação.
- **Custo:** alto, porque exige calcular as correções. Se todas as versões tivessem de concordar, 17% dos municípios perderiam a classe no conjunto, 28% no infarto e 30% no AVC†. São menos com só duas versões: 9%, 14% e 17%.
- **Ao cidadão:** "Fizemos a conta de mais de um jeito. Como as respostas não bateram, não dizemos a direção."

### Existe um método confiável?

| Grupo | Nível | Tendência do Brasil | Tendência de regiões e municípios |
|---|---|---|---|
| **Conjunto** | Razoável, mesmo no bruto | Firme: mesma classe em todas as regras | Melhor com as mal definidas tratadas; estável às escolhas, mas sem prova independente |
| **AVC** | Bruto fica abaixo do GBD e da OMS | Firme na direção; o tamanho da queda varia | Sensível: 18% das regiões mudam na regra com vagas |
| **Infarto** | Nenhuma referência direta; varia muito com a regra | Firme na direção; o tamanho da queda varia | **Nenhum método confiável** para corrigir. O bruto também não é seguro onde o registro mudou |

## Limites

- **Sub-registro.** Não corrigi as mortes que não chegaram ao SIM. Onde a cobertura cresceu, a Tendência ainda pode parecer pior do que é.
- **Pandemia.** Os anos de 2020 a 2022 estão no meio da janela e mudaram o registro da hipertensão e das mal definidas. Não testei a retirada desses anos.
- **Mesma fonte.** Todas as correções, inclusive GBD e OMS, partem do SIM.
- **"Mudou de classe" não quer dizer "estava errado".** Os testes medem sensibilidade, não acerto.
- **Infarto na regra da OMS.** A OMS só estima a isquêmica. Supus que a parte do infarto é a mesma das mortes isquêmicas registradas na UF, no ano, no sexo e na idade.
- **Lista do GBD.** Foi deduzida da lista de códigos válidos publicada por [Malta e colegas](https://pmc.ncbi.nlm.nih.gov/articles/PMC8384283/). Só a lista vem do GBD; a repartição foi proporcional. A parte vaga deu 45,8% em 2016 e 44,0% em 2017†, contra 44,1% e 42,1% no artigo, que separa 1,8% de outros códigos.
- **Frações do estudo de infarto.** O texto em inglês tem erros nas faixas de idade. Interpretei como 70% (30–59 anos) e 80% (60 ou mais) na insuficiência cardíaca, e 75% e 60% nos outros códigos.
- **Só li o resumo** de Teixeira e colegas (2021) e do estudo de 2025 sobre 2010–2019, porque o site bloqueou a leitura automática.
- **GBD por UF e ano.** Não baixei a série da [ferramenta de resultados](https://vizhub.healthdata.org/gbd-results/) e não fiz cadastro nem login. Usei as tabelas publicadas, que só trazem 1990 e 2023. O artigo do [GBD 2023 para as UFs](https://doi.org/10.1016/j.lana.2026.101441) não abriu.

## Perguntas para a decisão

- O site quer uma Tendência do **infarto** municipal, mesmo sabendo que nenhuma correção é confiável?
- A mesma regra vale para os três grupos, ou cada grupo pode ter a sua?
- Se houver ajuste, o mínimo de 20 mortes por ano conta mortes registradas ou estimadas?
- O que fazer com "piorando", a classe que mais some depois do ajuste?
- Como justificar a redistribuição de R00–R99 no coração, se o ADR 9 a descartou no câncer?
- O aviso deve olhar a **mudança** do registro, e não só o nível, como fazem as faixas A/B/C?
- A pandemia pede tratamento próprio na janela de dez anos?

## Apêndice: como repetir

**Códigos.** `CAUSABAS` com três ou quatro caracteres.

| Conjunto de códigos | Conteúdo |
|---|---|
| Mal definidas | R00–R99 |
| Vagas, 8 códigos | I10, I46, I49, I50, I51, I64, I70, I99 (I64 não é repartido) |
| Vagas, OMS | I46, I47.2, I49.0, I50, I51.4, I51.5, I51.6, I51.9, I70.9; e I10 à parte |
| Vagas, GBD | I00–I99 fora da lista válida de Malta e colegas; as de I60–I69 seguem no AVC |
| Causas externas | V01–Y98 |
| Covid (só para o total sem covid) | B34.2, U04, U07, U09, U10 |

**Fórmula.** Para o grupo *T* e a célula *c* (UF × ano × sexo × faixa etária):

```text
mortes_T(município, c) = Σ_k N_k(município, c) · W_k→T(c)

W_k→T = 1                       se a causa k já é de T
W_k→T = 0                       se k é outra causa específica
W_g→T = N_T* / N_específicas    se g é uma causa vaga do coração
W_R→T = Σ_k (N_k / N_não_externas) · W_k→T     nas mal definidas
```

`N_T*` são as mortes específicas de *T*. `N_específicas` são as circulatórias sem os códigos vagos. As proporções somam a UF inteira, inclusive o município ignorado. Célula vazia usa o país no mesmo ano e depois o país no período. O sexo ignorado usa os dois sexos juntos. A idade ignorada conta no volume e fica fora da taxa, como no pipeline.

**Tabela da OMS.** Usei a tabela 4.4 do [documento de 2026](https://cdn.who.int/media/docs/default-source/gho-documents/global-health-estimates/ghe2023_cod_methods.pdf), "todos os outros países", por sexo e idade. A partir dos 50 anos, a isquêmica recebe de 91% (homens de 50–54) a 69% (homens de 80 ou mais), e o resto vai para a doença pulmonar crônica. Antes dos 50, parte vai também para outras doenças do coração. A hipertensão (I10) é repartida entre isquêmica, AVC e doença renal (N00–N19). Não apliquei as regras da OMS para J69 e J96, nem as específicas da pandemia.

**Investigação.** Entre as mortes de 2014 a 2025 com `CAUSABAS_O` vaga e `CAUSABAS` definida, calculei a parte que terminou em cada causa. Por sexo e cinco faixas (0–29, 30–49, 50–69, 70–79 e 80+), para o país todo. Nas mal definidas, basta sair de R00–R99.

**Causas múltiplas.** Entre as mortes de 2016 a 2025 com causa básica específica e o código vago em `LINHAA` a `LINHAD`, a divisão das causas básicas. Mesmas faixas. As mal definidas seguem a proporção.

**Tendência.** Por área e ano, `eventos = taxa padronizada × população / 100.000`, e depois `quasi_poisson_trend(anos, eventos, população, higher_is_better=False)`.

**Sorteios.** Peso de cada célula por uma Beta com o tamanho do denominador; destino das mortes por uma binomial; 20 repetições. Variância total = média das variâncias + (1 + 1/20) × variância entre as repetições, com 8 graus de liberdade.

Núcleo do cálculo, em Python com NumPy:

```python
# N[ano, município, sexo, idade, causa] são contagens; U é a soma por UF, no mesmo formato
def share(numerator, denominator):
    n, d = U[..., numerator].sum(-1), U[..., denominator].sum(-1)
    return np.where(d > 0, n / d, national_share(numerator, denominator))

def weights(target, vague, specific, non_external):
    w = np.zeros(U.shape)
    w[..., target] = 1
    kept = [k for k in target if k in specific]
    for g in vague:                      # vazio na regra "só mal definidas"
        w[..., g] = share(kept, specific)
    w[..., ILL_DEFINED] = sum(share([k], non_external) * w[..., k] for k in non_external)
    return w

adjusted = np.einsum("ymsak,ymsak->yma", N, weights_of_each_municipality_uf)
```
