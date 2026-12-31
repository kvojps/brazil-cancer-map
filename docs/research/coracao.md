# Dados abertos sobre doenças do coração e AVC

Pesquisa da issue [#167](https://github.com/kvojps/brazil-cancer-map/issues/167), feita em 31/12/2026. Compara o tema com os critérios do [mapa #153](https://github.com/kvojps/brazil-cancer-map/issues/153) e não diz se ele deve ser escolhido.

## Resumo

- **O SIM sustenta o tema.** É oficial, municipal, anual, tem licença CC BY e já é baixado pelo pipeline. Em 2025 foram 400.307 mortes por doenças do aparelho circulatório†, 26% de todas.
- **Os cinco critérios eliminatórios passam** com o SIM. A licença do SIH segue **não confirmada**: a ficha oficial existe, mas o campo de licença está vazio.
- **Há volume.** Nas mortes por todo o aparelho circulatório, 2.926 municípios têm dado próprio e nenhum fica com Dado insuficiente. No infarto são 790 com dado próprio e 54 insuficientes; no AVC, 848 e 46.
- **Maior risco: a causa registrada.** Cerca de 29% das mortes cardiovasculares têm causa pouco específica. Somar as mortes mal definidas muda a Tendência de 151 das 510 Regiões imediatas†.
- **Há meta oficial, mas não só do coração.** O Plano de DCNT e o ODS 3.4 pedem reduzir em um terço a mortalidade prematura por quatro grupos de doenças somados. A meta é nacional e relativa a 2015.
- **Lacuna:** números municipais já existem em painéis técnicos. Não encontrei consulta para o cidadão com incerteza, Dado insuficiente e Ação.

## O que foi verificado e o que foi só lido

| Verificado em amostra ou consulta (†) | Só lido na fonte | Não confirmado |
|---|---|---|
| SIM nacional de 2015 a 2025, arquivos completos | Plano de DCNT, Caderno de Indicadores e PNS 2024–2027 | Licença do SIH e das demais bases sem o campo preenchido |
| SIH: tabelas nacionais do TabNet, 2016–2025, e microdados de outubro de 2025 (PE, MA, SC) e de 2019 (PE) | Nota do indicador C5 (hipertensão) | Download público do C5 por município |
| CNES, habilitações de setembro de 2026 | Páginas do IEPS Data, Proadess e do painel de DCNT | Conteúdo do Hub da SBC: só li notícias |
| SAMU, Farmácia Popular, internações sensíveis (CSV do portal) | PNS (IBGE) e dicionário do Vigitel | Se a Farmácia Popular conta por residência ou por farmácia |
| SISAB de 2024 (CSV do portal) | Relatório público do SISAB, sem baixar | |

Os números com † são cálculo próprio e exploratório. **Conferências:** a soma de 2016 e 2025 deu 762.398 mortes circulatórias e 141.491 mal definidas, igual ao [TabNet](http://tabnet.datasus.gov.br/cgi/deftohtm.exe?sim/cnv/obt10br.def). A taxa prematura por DCNT deu 290,3 (2015), 277,9 (2018) e 268,9 (2021), contra 290,9, 278,7 e 268,6 no [Caderno de Indicadores](https://bvsms.saude.gov.br/bvs/publicacoes/caderno_indicadores_plano_dant2021_2030.pdf). As taxas brutas nacionais de 2023 batem com o [arquivo da Ripsa](https://dadosabertos.saude.gov.br/dataset/ripsa-mortalidade-dimensao-5-mortalidade-por-doencas-cronicas-nao-transmissiveis): 183,4 no circulatório, 55,8 nas isquêmicas e 49,6 nas cerebrovasculares por 100 mil.

## Fontes

| Fonte | O que mede e quem responde | Formato e tamanho | Recorte e cobertura | Período e defasagem | Licença |
|---|---|---|---|---|---|
| **SIM** | Óbitos por causa. Ministério da Saúde (SVSA) | [FTP, DBC](ftp://ftp.datasus.gov.br/dissemin/publicos/SIM/CID10/DORES/), 105–147 MB por ano; [CSV](https://dadosabertos.saude.gov.br/dataset/sim) | Município de residência e de ocorrência, todo o país | Anual. 2025 final em dezembro de 2026 | [CC BY na ficha](https://dadosabertos.saude.gov.br/dataset/sim) |
| **SIH** | Internações pagas pelo SUS. Ministério da Saúde (SAES) | [FTP, DBC](ftp://ftp.datasus.gov.br/dissemin/publicos/SIHSUS/200801_/Dados/) por UF e mês: 1,1 GB em 2025 e 9,3 GB em 2016–2025†; [TabNet](http://tabnet.datasus.gov.br/cgi/deftohtm.exe?sih/cnv/nrbr.def) | Município de residência e do hospital | Mensal. Outubro de 2026 já publicado; os [últimos seis meses mudam](http://tabnet.datasus.gov.br/cgi/deftohtm.exe?sih/cnv/nrbr.def) | **Não confirmada** (ver abaixo) |
| **Internações sensíveis à atenção primária** | Contagem pronta por grupo, idade e sexo. Ripsa e Ministério | [CSV](https://dadosabertos.saude.gov.br/dataset/ripsa-morbidade-dimensao-4-morbidade-hospitalar), 46 MB compactado | Município, 5.570† | 2000–2024† | Campo vazio na ficha |
| **Mortalidade por DCNT (Ripsa)** | Taxas brutas prontas: circulatório, isquêmicas do coração e cerebrovasculares | [CSV](https://dadosabertos.saude.gov.br/dataset/ripsa-mortalidade-dimensao-5-mortalidade-por-doencas-cronicas-nao-transmissiveis), 32 MB compactado | Município, 5.570† | 2012–2023 no arquivo cardiovascular†; não achei a edição de 2024 | Campo vazio na ficha |
| **CNES** | Hospitais habilitados em cardiologia e AVC. Ministério (SAES) | [FTP, DBC](ftp://ftp.datasus.gov.br/dissemin/publicos/CNES/200508_/Dados/HB/), ~1 MB por mês | Estabelecimento | Mensal | [Campo vazio na ficha de serviços](https://dadosabertos.saude.gov.br/dataset/cnes_servicos_especializados) |
| **SAMU 192** | População coberta | [CSV](https://dadosabertos.saude.gov.br/dataset/mgdi-servico-de-atendimento-movel-de-urgencia-samu-192), menos de 1 MB | 5.571 municípios† | Dezembro de cada ano desde 2016 e outubro de 2026† | Campo vazio na ficha |
| **Farmácia Popular** | Pessoas atendidas com remédio para hipertensão | [CSV](https://dadosabertos.saude.gov.br/dataset/mgdi-programa-farmacia-popular-do-brasil), 1 MB | 5.571 municípios† | Dezembro de cada ano desde 2016 e novembro de 2026† | Campo vazio na ficha |
| **SISAB** | Hipertensos com consulta e pressão aferida no semestre. Ministério (SAPS) | [Relatório com CSV](https://sisab.saude.gov.br/paginas/acessoRestrito/relatorio/federal/indicadores/indicadorPainel.xhtml) | Município | Quadrimestres de 2022 a 2025; os de 2024 Q2 em diante aparecem como "descontinuado" | [Campo vazio na ficha](https://dadosabertos.saude.gov.br/dataset/indicadores_desempenho_sisab) |
| **Vigitel** | Hipertensão referida e em tratamento | [CSV](https://dadosabertos.saude.gov.br/dataset/vigitel), 87 MB no arquivo consolidado | **Só capitais e DF** | 2006–2024 | Campo vazio na ficha |
| **PNS (IBGE)** | Hipertensão, tratamento e controle referidos | [Publicação](https://biblioteca.ibge.gov.br/visualizacao/livros/liv101764.pdf) | **Só UF e capitais** | 2013 e 2019. A de 2026 [foi a campo em julho](https://agenciadenoticias.ibge.gov.br/pt/agencia-noticias/47518-ibge-inicia-coleta-em-todo-o-pais-da-pesquisa-nacional-de-saude-2026.html?lang=pt-BR) | Não verificada |

**Licença do SIH, em detalhe:**

- A [ficha do SIH no portal do SUS](https://dadosabertos.saude.gov.br/dataset/sih_producao_hospitalar), criada em agosto de 2026, tem o campo de licença vazio†. A do [SIM](https://dadosabertos.saude.gov.br/dataset/sim) traz "Creative Commons Atribuição".
- O rodapé do portal aplica CC BY-**ND** 3.0 ao "conteúdo deste site". Não está claro se isso alcança as bases.
- O [Plano de Dados Abertos 2024–2026](https://www.gov.br/saude/pt-br/acesso-a-informacao/dados-abertos/pda/plano-de-dados-abertos-ms-2024-2026.pdf/@@download/file) classifica a base como passível de abertura e promete explicitar as licenças no portal.
- O CSV dessa ficha **não serve ao tema**: segundo o [dicionário](https://s3.sa-east-1.amazonaws.com/ckan.saude.gov.br/saes/drac/pdf/SIH_prod_procedimentos_hospitalares_SUS.pdf), ele traz procedimento e município do paciente, mas não o diagnóstico. Seria preciso o FTP ou o TabNet.
- É a mesma situação já aceita para outras bases do projeto ([regras comuns](../data-sources.md#regras-comuns)). Vale perguntar ao Ministério antes de publicar.

## SIM: volume e série

| Óbitos no Brasil† | 2016 | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Aparelho circulatório (I00–I99) | 362.091 | 364.132 | 357.741 | 382.507 | 400.154 | 388.177 | 398.605 | 400.307 |
| Infarto (I21–I22) | 94.363 | 95.757 | 90.621 | 95.920 | 98.158 | 94.169 | 94.421 | 92.419 |
| AVC e outras cerebrovasculares (I60–I69) | 102.965 | 101.074 | 98.843 | 103.054 | 107.322 | 104.988 | 106.182 | 107.472 |
| Doenças hipertensivas (I10–I15) | 49.640 | 53.796 | 65.146 | 68.529 | 67.691 | 63.367 | 65.558 | 66.765 |
| Circulatório, 30 a 69 anos | 140.994 | 138.507 | 134.362 | 142.874 | 148.407 | 146.228 | 149.203 | 147.854 |

- **A idade muda a conclusão.** Entre 2016 e 2025, a taxa bruta do aparelho circulatório sobe 1,0% ao ano. Ajustada por idade, cai 1,5% ao ano†. O Indicador só pode usar taxa ajustada.
- **Ajustadas por idade**, caem também infarto (−2,8% ao ano) e AVC (−2,3% ao ano)†.
- **Residência:** em 22,5% das mortes circulatórias de 2025 a pessoa morreu fora do município onde morava†. A residência é o recorte certo, como no câncer.
- **Onde se morre de infarto:** 47% em hospital e 34% em casa, em 2025†.
- **Pandemia:** 2020 a 2022 têm salto nas causas vagas e nas hipertensivas. A janela de dez anos atravessa esse período.

## Maior risco: a causa registrada

**Mortes mal definidas (R00–R99).** Caíram de 5,8% dos óbitos em 2016 para 4,2% em 2025†. A queda foi desigual: na Bahia, de 13,7% para 5,9%; no Rio de Janeiro subiu, de 5,5% para 7,0%. Em 819 municípios, mais de 10% das mortes de 2023–2025 são mal definidas†. Quando esse registro melhora, mortes que eram "sem causa" passam a contar no coração.

**Causas cardiovasculares pouco específicas.** Contei oito códigos: hipertensão essencial (I10), parada cardíaca (I46), arritmias (I49), insuficiência cardíaca (I50), I51, AVC sem tipo (I64), aterosclerose (I70) e I99. Somam 28,6% das mortes circulatórias em 2025, contra 29,4% em 2016†. O recorte é meu. Com a classificação internacional, mais ampla, [Malta e colegas](https://www.scielo.br/j/abc/a/mX3zDLy43CbWt6sjm6J6GDc/?lang=en) acharam 42,1% em 2017 e citam parada e insuficiência cardíaca como exemplos. O mesmo estudo mostra que, no dado bruto, vários estados do Norte e do Nordeste pareciam piorar, e no corrigido todos melhoravam.

**O efeito que medi**, comparando 2016–2018 com 2023–2025, com ajuste de idade†:

| UF | Circulatório | Circulatório + mal definidas | Infarto | Causas vagas, antes e depois |
|---|---:|---:|---:|---:|
| BA | +4,2% | −13,3% | +1,2% | 60,5% → 51,4% |
| AM | +8,7% | −11,9% | −1,9% | 57,7% → 48,7% |
| AP | +12,1% | −0,6% | +12,8% | 52,0% → 46,8% |
| RJ | −15,5% | −11,6% | −31,0% | 43,4% → 51,5% |
| ES | −7,9% | −8,5% | −11,6% | 18,5% → 3,8% |

"Causas vagas" são as mal definidas mais as oito pouco específicas, sobre circulatório mais mal definidas.

- Na Bahia e no Amazonas, a "piora" some quando se contam as mal definidas. No Rio, parte da queda do infarto pode ser registro pior.
- **Nas regiões:** somar as mal definidas muda a classe da Tendência circulatória em 151 de 510. Somar ao infarto as causas pouco específicas muda 164 de 497†.
- Somar **todas** as mal definidas é um teste extremo, porque nem todas são do coração. O sinal é que a classe é sensível, não que a correta seja a outra.
- **Consequência:** o recorte amplo é menos frágil que o infarto isolado, mas nenhum dispensa uma regra de qualidade, como a faixa A/B/C que o projeto já usa por UF.

## Municípios pequenos

Regra do [ADR 8](../adr/0008-territorial-cascade.md), média de 20 por ano†:

| Contagem que decide | Janela | Município | Região imediata | Dado insuficiente |
|---|---|---:|---:|---:|
| Mortes circulatórias | 2016–2025 | 2.926 | 2.645 | 0 |
| Mortes circulatórias, 30–69 anos | 2016–2025 | 1.122 | 4.436 | 13 |
| Mortes por DCNT, 30–69 anos (a da meta) | 2016–2025 | 2.327 | 3.244 | 0 |
| Mortes por infarto | 2016–2025 | 790 | 4.727 | 54 |
| Mortes por infarto, 30–69 anos | 2016–2025 | 325 | 4.532 | 714 |
| Mortes por AVC (I60–I69) | 2016–2025 | 848 | 4.677 | 46 |
| Mortes por AVC, 30–69 anos | 2016–2025 | 282 | 4.235 | 1.054 |
| Mortes por insuficiência cardíaca | 2016–2025 | 225 | 4.280 | 1.066 |
| Internações por infarto | 2016–2025 | 1.101 | 4.398 | 72 |
| Internações por AVC | 2016–2025 | 1.921 | 3.640 | 10 |
| Internações por insuficiência cardíaca | 2016–2025 | 1.896 | 3.650 | 25 |
| Internações sensíveis do coração e circulação | 2015–2024 | 3.809 | 1.762 | 0 |

A última linha soma hipertensão, angina, insuficiência cardíaca e doenças cerebrovasculares (grupos 9 a 12). Em 2025, só 8 municípios não tiveram morte circulatória, e 428 não tiveram morte por infarto†.

**Teste da Tendência** com `quasi_poisson_trend` e ajuste de idade, em municípios do mapa†:

| Indicador | Melhorando | Piorando | Sem direção clara | Estável | Dado insuficiente |
|---|---:|---:|---:|---:|---:|
| Circulatório, todas as idades | 1.622 | 149 | 3.799 | 1 | 0 |
| Infarto, todas as idades | 2.427 | 221 | 2.869 | 0 | 54 |
| AVC, todas as idades | 2.195 | 54 | 3.276 | 0 | 46 |
| DCNT, 30–69 anos | 1.118 | 145 | 4.275 | 33 | 0 |

"Sem direção clara" vai de 51% (infarto) a 77% (DCNT prematura). O ajuste foi indireto, pelas taxas nacionais por idade, e difere da taxa padronizada que o projeto publica.

## SIH: internações

| Brasil, TabNet† | Internações 2016 | Internações 2025 | Morte no hospital 2016 | Morte no hospital 2025 |
|---|---:|---:|---:|---:|
| Infarto | 107.616 | 199.879 | 11,4% | 7,0% |
| AVC (hemorragia, infarto cerebral e sem tipo) | 195.431 | 270.798 | 17,2% | 14,7% |
| Insuficiência cardíaca | 214.460 | 214.115 | 11,0% | 11,6% |

- **Mais internação não é mais doença.** As por infarto subiram 86% enquanto as mortes ficaram quase iguais. Acesso, registro e transferências podem explicar; não separei os efeitos. Sem direção "boa", uma Tendência pintaria de "piorando" 369 das 494 regiões com dado.
- **Conta internação, não pessoa.** Em PE, em outubro de 2025, 320 das 1.406 internações por AVC terminaram com o código de saída 31†, que entendo ser transferência (tabela não conferida). O mesmo doente aparece de novo no segundo hospital.
- **Só SUS.** Quem usa plano ou morre antes de internar fica fora. A letalidade municipal mistura gravidade, idade e transferência, e não mede sozinha a qualidade do hospital.
- **Deslocamento é possível.** Nos microdados de outubro de 2025, 34% das internações por infarto de PE, 30% das do MA e 13% das de SC foram a mais de 50 km de casa, em linha reta†. O tempo até o atendimento **não existe** na base.

## Acesso ao cuidado

- **AVC:** 128 hospitais têm habilitação como centro de urgência (códigos 1615 a 1617), em 106 municípios de 18 UFs. São 1.481 municípios a até 50 km de um deles e 2.570 a mais de 100 km†. A [habilitação](https://www.gov.br/pt-br/servicos/obter-habilitacao-para-estabelecimento-como-centro-de-atendimento-de-urgencia-aos-pacientes-com-avc) tem três tipos. Hospital sem habilitação também pode atender AVC, então a lista não é "onde ir".
- **Cardiologia de alta complexidade** (0801 a 0803): 311 hospitais em 171 municípios de 26 UFs; 2.096 municípios a até 50 km†.
- **SAMU:** em outubro de 2026, 4.397 municípios tinham cobertura e 1.174 não. O campo municipal só vale 0 ou 100†. No país, 90,0% da população.
- **Farmácia Popular:** 4,9 milhões de pessoas com remédio para hipertensão em novembro de 2026; 992 municípios com zero†. Sem número de hipertensos por município, a contagem não vira cobertura.
- **Pressão aferida (SISAB):** o indicador existia, com [parâmetro de 100% e meta de 50%](https://s3.sa-east-1.amazonaws.com/ckan.saude.gov.br/sisab/indicadores_desempenho/Nota_tecnica_2022_2024_indicador_6.pdf). O programa [acabou em 2024](https://dadosabertos.saude.gov.br/dataset/indicadores_desempenho_sisab), e os CSV de 2024 que abri no portal não trazem o indicador de hipertensão†.
- **Sucessor (SIAPS):** o [C5](https://www.gov.br/saude/pt-br/composicao/saps/publicacoes/fichas-tecnicas/equipe-de-atencao-primaria-e-saude-da-familia/nota-metodologica-c5-cuidado-da-pessoa-com-hipertensao) soma pontos de quatro práticas, e a pressão aferida vale 25 de 100. Quebra a série.

## Metas oficiais

| Meta | Valor | Serve de Referência municipal? |
|---|---|---|
| [Plano de DCNT 2021–2030](https://bvsms.saude.gov.br/bvs/publicacoes/plano_enfrentamento_doencas_cronicas_agravos_2021_2030.pdf) | Reduzir em 1/3 a taxa prematura (30–69 anos) por DCNT, com base em 2015: de [290,9 para 193,9 por 100 mil](https://bvsms.saude.gov.br/bvs/publicacoes/caderno_indicadores_plano_dant2021_2030.pdf) | **Em parte.** O Caderno sugere análise por município, mas só calcula metas para país, regiões e UFs. Junta coração, câncer, diabetes e doença respiratória |
| [ODS 3.4](https://www.ipea.gov.br/ods/ods3.html) | Reduzir em 1/3 a mortalidade prematura por doenças não transmissíveis até 2030 | Mesma limitação; nacional |
| [PNS 2024–2027](https://www.gov.br/saude/pt-br/acesso-a-informacao/gestao-do-sus/instrumentos-de-planejamento/pns/plano-nacional-de-saude-pns-2024-2027), SAMU | 100% da população coberta (era 87% em 2023) | **Sim, por extensão:** o valor vale igual para todo lugar, mas a meta é do país |
| PNS 2024–2027, risco cardiovascular | 40% das pessoas de 40 a 74 anos atendidas na atenção primária com risco avaliado (era 0,27%) | Não: sem dado municipal aberto encontrado |
| PNS 2024–2027, Farmácia Popular | 26 milhões de usuários por ano | Não: total nacional |
| SISAB, hipertensão | 50% | Programa encerrado |

- **Não achei** meta própria para mortes por infarto, por AVC ou só do coração, nem para internações.
- O PNS lista a [mortalidade prematura por DCNT](https://www.gov.br/saude/pt-br/acesso-a-informacao/gestao-do-sus/instrumentos-de-planejamento/pns/plano-nacional-de-saude-pns-2024-2027) como indicador geral, com índice de 9,1% em 2021 e sem valor-alvo nessa tabela.
- **Aplicando a meta de DCNT a cada lugar:** em 2025, estariam na trajetória 478 dos 2.327 municípios com dado próprio e 22 das 510 regiões†. É conta sem margem de erro.
- **Problema da base:** a meta é relativa a 2015. Naquele ano, 3.388 municípios tiveram menos de 20 mortes prematuras por DCNT†, um ponto de partida instável.
- **Sobreposição:** a meta inclui câncer, que já é tema do primeiro Observatório.

## Indicadores possíveis

As Ações são propostas a validar.

| Indicador | Fonte | Ação | Referência | Observação |
|---|---|---|---|---|
| Mortes do coração e circulação, com Tendência | SIM, POPSVS | Medir a pressão na UBS e seguir o tratamento | Não achei | Melhor cobertura; exige aviso de qualidade |
| Mortes por infarto e por AVC | SIM, POPSVS | [Ligar 192](https://www.gov.br/saude/pt-br/assuntos/saude-de-a-a-z/i/infarto) aos primeiros [sinais](https://www.gov.br/saude/pt-br/assuntos/saude-de-a-a-z/a/avc) | Não achei | Mais compreensível e mais sensível à causa vaga |
| Mortes antes dos 70 por DCNT | SIM, POPSVS | Parar de fumar, medir pressão e glicose | Redução de 1/3 | Única com meta; inclui câncer |
| Cobertura do SAMU | Ministério | Saber se o 192 atende; se não, cobrar e conhecer a porta de urgência | 100% | Sim ou não; não mede tempo de resposta |
| Distância até centro de AVC ou cardiologia | CNES | Saber qual é a referência da região | Não há | Contexto, como o Deslocamento |
| Internações sensíveis do coração | Ripsa ou SIH | Acompanhar a hipertensão na UBS | Não achei | Volume bom; depende de licença e de leitos |
| Hipertensos com pressão aferida | SISAB, SIAPS | Medir a pressão a cada seis meses | 50%, encerrada | Série quebrada em 2025 |
| Remédio para hipertensão na Farmácia Popular | Ministério | Retirar o [remédio gratuito](https://www.gov.br/saude/pt-br/composicao/sectics/farmacia-popular) com receita | Não há | Falta denominador |
| Adultos com hipertensão | Vigitel | Medir a pressão | Não achei | Só capitais |

## Critérios eliminatórios

| Critério | Resultado | Motivo |
|---|---|---|
| 1. Oficial, aberto, gratuito, sem pedido nem login | **Passa** | SIM, SIH, CNES, SAMU e Farmácia Popular baixados sem cadastro |
| 2. Cobertura nacional por município | **Passa** com SIM e SIH | Vigitel e PNS não passam |
| 3. Série de 5 anos e atualização anual | **Passa** com SIM e SIH | SISAB e SIAPS não têm série homogênea |
| 4. Licença que permita republicar | **Passa** com SIM (CC BY) | **Não confirmado** no SIH e nas demais bases, que têm o campo vazio |
| 5. Um Indicador com Ação clara | **Passa** | Sinais de infarto e AVC com o 192; medir a pressão. A ligação entre a Ação e a taxa de mortes é indireta |

## Iniciativas parecidas e lacuna

- **Ministério da Saúde:** o [painel de mortalidade prematura por DCNT](https://svs.aids.gov.br/daent/centrais-de-conteudos/paineis-de-monitoramento/mortalidade/dcnt/) tem filtros de abrangência e localidade e exporta CSV. Não confirmei no uso se chega a cada município. O portal também publica [taxas municipais prontas](https://dadosabertos.saude.gov.br/dataset/ripsa-mortalidade-dimensao-5-mortalidade-por-doencas-cronicas-nao-transmissiveis), com o total cardiovascular, as isquêmicas do coração e as cerebrovasculares, mas não o infarto isolado†.
- **SBC:** a [Estatística Cardiovascular](https://www.scielo.br/j/abc/a/jzFMcdN5y3w6CtjVgdJdSdR/?lang=pt) é uma publicação científica. O novo Hub mostra dados [por estado, sexo e idade](https://medicinasa.com.br/mortes-doenca-cardiovascular/), segundo notícia do setor. Não achei recorte municipal nem consegui abrir a ferramenta.
- **[IEPS Data](https://iepsdata.org.br/):** panorama de cada município desde 2010. O [dicionário](https://gitlab.com/ieps-data/indicadores/-/raw/atualiza%C3%A7%C3%A3o_2025/codebook.xlsx) traz internações sensíveis e atendimentos por hipertensão, sem mortalidade específica do coração†.
- **[Proadess, Fiocruz](https://www.proadess.icict.fiocruz.br/):** indicadores e mapas por município e região de saúde, e um [boletim da meta de 2030](https://proadess.fiocruz.br/Boletim%20n15_mortalidade%20prematura_marco%202026.pdf). Não conferi a lista municipal.

**Lacuna que resta, na minha leitura:** traduzir. Não encontrei quem junte, para qualquer município, Tendência com incerteza, aviso sobre a causa mal registrada, troca explícita pelo dado da região e uma Ação. O dado em si já é público, e há ferramentas municipais para gestores e pesquisadores.

## Reaproveitamento de `pipeline/`

| Peça | Reaproveita? |
|---|---|
| [`shared/download.py`](../../pipeline/shared/download.py), `popsvs`, `mesh`, `territory.py` | Inteiro |
| [`cascade.py`](../../pipeline/shared/statistics/cascade.py) e [`trend.py`](../../pipeline/shared/statistics/trend.py) | Inteiro, como testado aqui |
| DBC brutos do SIM | Os mesmos arquivos: nenhum download novo |
| [`sim/clean.py`](../../pipeline/sources/sim/clean.py) | Em parte. Só conta câncer; leitura, idade e taxa padronizada teriam de virar código comum |
| Redistribuição do C55 | A ideia serve às causas vagas, mas o método do coração seria novo e mais difícil |
| [`cnes`](../../pipeline/sources/cnes/) | Quase inteiro: mudam os códigos de habilitação |
| [`status.py`](../../pipeline/shared/statistics/status.py) | Serve para cobertura. Não serve para meta relativa a 2015 |
| [`vigitel`](../../pipeline/sources/vigitel/) | Serve, com outra pergunta, só para capitais |

**Novo:** `source` do SIH (324 arquivos por ano), se entrar, e a do SAMU, pequena.

## Os 5 Indicadores mais fortes para uma v1

1. **Mortes do coração e circulação, com Tendência** (SIM). Todos os municípios têm dado próprio ou da região, e quase todo o código existe. Sem Referência.
2. **Mortes por AVC e por infarto, separadas** (SIM). A Ação mais clara: reconhecer os sinais e ligar 192. Pede a regra de qualidade da causa.
3. **Mortes antes dos 70 por DCNT** (SIM). Única mortalidade com meta oficial, mas mistura câncer e pede regra para base pequena.
4. **Cobertura do SAMU** (Ministério). Resposta para todos os municípios e meta de 100%. Licença a confirmar.
5. **Distância até centro habilitado em AVC ou cardiologia** (CNES). Reaproveita o que já existe, como contexto.

Na reserva: **internações sensíveis do coração**, com o melhor volume (3.809 municípios com dado próprio), se a licença for confirmada.

## Pontos em aberto

- Licença do SIH, do SAMU, da Farmácia Popular e das tabelas da Ripsa.
- Como avisar ou corrigir a causa vaga sem confundir o cidadão: faixa por UF, recorte amplo ou redistribuição.
- Se o projeto aceita uma meta relativa a 2015, que inclui câncer, como Referência.
- Se o C5 do SIAPS pode ser baixado por município, sem login. As duas rotas que tentei responderam 404.
- Conferência das contagens municipais com o TabNet: só os totais nacionais foram conferidos.
