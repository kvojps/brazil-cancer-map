# Spec comum — Observatórios do Brasil

Esta é a spec viva comum: as regras que valem hoje para todos os Observatórios. As regras de cada Observatório ficam na spec dele, que só acrescenta a esta ou registra uma exceção a ela: hoje, a [spec do câncer](cancer/spec.md). Quem trabalha num tema lê as duas, que têm os mesmos números de seção; uma seção sem conteúdo aponta para a outra spec. O código as cita como `common spec, section N` e `cancer spec, section N`. Dentro de cada uma, "seção N" é a da própria spec.

As decisões difíceis de reverter têm contexto e alternativas em [`adr/`](adr/); em divergência, vale o ADR mais recente. Os termos em maiúscula (Eixo, Indicador, Tendência, Situação, Referência, Ação, Região imediata, Dado insuficiente, Mapa inicial, Meu município, Tipo de câncer, Fonte, Contrato de dados, Versão de dados) seguem o [`GLOSSARY.md`](../GLOSSARY.md). **Fonte** é o provedor oficial; `source`, em código, é a unidade do pipeline.

Os detalhes operacionais, as evidências e as decisões de apresentação ficam na documentação de Fontes ([comum](data-sources.md) e [do câncer](cancer/data-sources.md)), nas [evidências de dados](cancer/data/) e no contrato de interface ([comum](ui-contract.md) e [do câncer](cancer/ui-contract.md)).

---

## 1. Decisão e posicionamento

Nada comum aqui: veja a [spec do câncer, seção 1](cancer/spec.md#1-decisão-e-posicionamento).

## 2. Identidade, licenças e requisitos de lançamento

- **Endereço:** o subdomínio gratuito da hospedagem, hoje <https://brazil-cancer-map.kvojps.workers.dev>. Domínio próprio pago não entra no MVP.
- **Custo zero:** hospedagem, endereço e execução do pipeline não podem gerar custo, e o acesso é gratuito.
- **Código:** `AGPL-3.0-or-later`. O repositório tem um arquivo `LICENSE` com o texto da AGPL-3.0, a declaração da licença no README e um link para o código-fonte no rodapé do site. Motivo e custo: [ADR 7](adr/0007-licenses.md).
- **Textos do projeto** (Ações, metodologia, notas, ressalvas e glossário): CC BY-SA 4.0.
- **Dados:** os dados de terceiros seguem as condições de cada Fonte, e os arquivos que o pipeline gera não são cobertos pela licença do código. A metodologia e cada arquivo exportado identificam a Fonte, o período e as condições de reutilização. Quem citar o Observatório deve citar também as Fontes originais.
- **Contribuições:** entram sob a licença da parte alterada, sem CLA.
- **Tipografia:** Inter em subconjunto próprio, hospedada no site, com a licença publicada em `site/public/fonts/OFL.txt`.
- **Crédito do mantenedor:** o rodapé identifica quem mantém o site, com links para o GitHub e o LinkedIn. É um crédito, não um canal de atendimento: relatos de erro continuam nas GitHub Issues.
- **Aviso de site em construção:** uma faixa fixa no topo de todas as páginas, sem botão de fechar, com o texto: **"Em construção. Dados ainda não validados; podem conter erros e mudar."**
  - **Forma:** como o site não lembra nada entre visitas ([spec do câncer, seção 11.1](cancer/spec.md#111-mapa-inicial)), um botão de fechar faria a faixa voltar a cada visita. A redação curta permanece integral e pode ganhar destaque. No dashboard mobile com JavaScript, a abertura normal em retrato mostra a mensagem integral, sem corte nem rolagem interna. Quando faltar altura para o texto e a interface nas dimensões e ampliação atuais, a faixa apresenta **“Em construção · Ler aviso”**, sem reduzir fontes. “Ler aviso” abre a mensagem completa sobre o dashboard, com rolagem interna quando necessária, Fechar alcançável, Esc, foco visível e retorno ao acionador. Fechar a leitura mantém a faixa compacta. Recuperar espaço restaura automaticamente a faixa integral; uma leitura já aberta permanece disponível e seu foco é preservado. Se o acionador desaparecer com foco, o destino é Fechar na leitura aberta ou a mensagem integral. Desktop, documentos de leitura e acesso sem JavaScript conservam a apresentação integral. Ela é texto, não só cor, e não usa as cores da Tendência nem vermelho, para não ser lida como uma classe do mapa.
  - **Texto:** é genérico para não mudar a cada item resolvido. Evita "provisório" e "preliminar", que aqui querem dizer os anos recentes do dado ([spec do câncer, seção 6.4](cancer/spec.md#64-anos-provisórios-e-séries-especiais)), e não diz "não use estes dados", para não afastar o público.
  - **Saída:** por decisão do responsável pelo projeto, e não por um critério fixo. Os arquivos de dados abertos não levam o aviso.
- **Acessibilidade** (requisito de lançamento, sem certificação formal de WCAG ou eMAG): todas as interações funcionam pelo teclado, toda informação do mapa tem alternativa em texto ou tabela e nenhuma informação depende só de cor. A [verificação com leitor de tela](cancer/spec.md#17-pendências) está pendente.

## 3. Escopo

- **Geografia:** o Brasil inteiro, com os 5.571 municípios da malha IBGE 2025, inclusive Boa Esperança do Norte (MT, 510183), instalado em 2025. Nenhuma UF fica de fora.
- **Fora deste projeto:** dados individuais (só agregados públicos), orientação médica personalizada, infraestrutura paga, backend ou banco de dados.

## 4. Fontes de dados

Endereços, tamanhos, armadilhas e calendário de cada Fonte estão em `docs/data-sources.md` (comuns) e em `docs/cancer/data-sources.md` (do câncer).

| Fonte | Uso no MVP | Granularidade | Acesso | Ritmo de publicação | Volume |
|---|---|---|---|---|---|
| POPSVS (MS/SVS) | Denominador de taxas e razões | Município × sexo × idade simples (0–79, 80+), 2000–2025 | `POPSBR<aa>.zip` no FTP | Anual (out/nov) | ~3,4 MB/ano |
| Malha municipal IBGE 2025 | Geometria e Região imediata | Município | Shapefile | Anual (fev–abr de X+1) | — |

Os endereços do FTP do DATASUS são estáveis.

## 5. Indicadores

Nada comum aqui: veja a [spec do câncer, seção 5](cancer/spec.md#5-indicadores).

## 6. Regras de método

### 6.1 Denominadores

Decisão e alternativas: [ADR 5](adr/0005-population-denominators.md).

- O POPSVS é o denominador padrão. A série 2000–2025 foi refeita pós-Censo 2022, sem quebra. Números oficiais publicados antes de 2025 **não batem** com ele (a estimativa antiga superestimava ~5,8%), e a validação precisa levar isso em conta.
- Ano sem arquivo de população: usa o do ano imediatamente anterior, só se faltar o arquivo inteiro, e marca o resultado como provisório. Município ausente é erro, e cada município × ano tem 162 células.
- O código do município tem 6 dígitos. A malha 2025 é a referência territorial, e o município novo tem série a partir de quando passou a existir, sem recalcular o município de origem.

### 6.2 Mortalidade

Nada comum aqui: veja a [spec do câncer, seção 6.2](cancer/spec.md#62-mortalidade).

### 6.3 Qualidade do Acesso ao tratamento (faixas A/B/C)

Nada comum aqui: veja a [spec do câncer, seção 6.3](cancer/spec.md#63-qualidade-do-acesso-ao-tratamento-faixas-abc).

### 6.4 Anos provisórios e séries especiais

Nada comum aqui: veja a [spec do câncer, seção 6.4](cancer/spec.md#64-anos-provisórios-e-séries-especiais).

## 7. Tendência

Escala, faixa e métodos descartados: [ADR 2](adr/0002-trend-as-relative-annual-change.md).

- **Cálculo:** uma única variação anual sobre os últimos até 10 anos consolidados, com IC 95%. Não há Joinpoint nem Prais-Winsten no MVP. Uma virada recente aparece no gráfico, não na classe.
- **Escala única:** toda Tendência é uma **variação percentual anual**, relativa ao próprio valor do indicador. Nunca se usam pontos percentuais nem razão de chances.
- **Modelos:**
  - quasi-Poisson com offset de população;
  - quasi-Poisson com ligação log e offset `log(casos)` ("Poisson modificado");
  - regressão ponderada de `log(prevalência)` contra o ano, com peso 1/EP² e EP do log = EP/prevalência.
- **Classes:**
  - **estável** quando o IC inteiro cabe em **±1% ao ano (relativo)**, com o mesmo corte para todos os indicadores. É uma convenção do projeto, mais tolerante que a do NCI (±0,5%). Estável tem precedência: um IC dentro de ±1% é estável mesmo excluindo zero;
  - **melhorando** ou **piorando** quando o IC exclui zero (o sentido de "melhorando" depende do indicador);
  - **sem direção clara** quando o IC é largo e inclui zero.
- **Dado insuficiente** não é uma classe (seção 8).
- **Esperado:** com amostras pequenas, "estável" quase nunca aparece.

## 8. Municípios pequenos

Decisão e alternativas: [ADR 8](adr/0008-territorial-cascade.md).

- **Mínimo:** média de pelo menos 20 por ano na janela, contando os anos sem caso. Nas taxas, conta o numerador. Nas proporções e coberturas, conta o denominador da Tendência.
- **Cascata por indicador × tipo**, igual para a Tendência e para a Situação: o município usa o próprio dado se passar do mínimo; se não passar, usa o da **Região imediata** (IBGE, 510 regiões, código já na malha) se ela passar; senão fica como **Dado insuficiente**. Nunca se sobe para a UF. A região soma todos os seus municípios, inclusive os que têm dado próprio.
- **A origem vale para a camada inteira:** o município com dado da região recebe a classe, o valor com a margem e a Situação da região.
- **Dado insuficiente:** a camada exporta `value` e a margem nulos, porque uma porcentagem de poucos casos revelaria a contagem bruta. A contagem bruta do município com Dado insuficiente não é exibida.
- **Classe não calculável:** aparece como Dado insuficiente.
- A suavização bayesiana foi descartada.
- A mesma regra vale no mapa e no Meu município. Todo o cálculo fica no pipeline.

## 9. Referência e Situação

- **Situação** é o valor do último ano consolidado comparado à Referência.
- **"Como está hoje": 4 classes fixas** ([ADR 11](adr/0011-four-fixed-status-classes.md)), nunca quantis, porque quantil é ranking disfarçado. O valor é comparado sem arredondar, e o limite inferior pertence à classe:
  - **menos de 25%:** valor < 25%;
  - **25% a 50%:** 25% ≤ valor < 50%;
  - **50% até a meta:** 50% ≤ valor < Ref;
  - **atingiu a meta:** valor ≥ Ref. O nome segue o indicador.
- Os cortes ficam na escala do próprio indicador.
- Quando menos é melhor, há só 2 classes: **atingiu a meta** (≤ Ref) ou **acima da meta**.
- Valores acima do possível entram na última classe, sem cortar o número, com a nota "valor acima do esperado, provavelmente erro no registro ou na estimativa de população".

## 10. Ações

Nada comum aqui: veja a [spec do câncer, seção 10](cancer/spec.md#10-ações).

### 10.1 Comportamento

Nada comum aqui: veja a [spec do câncer, seção 10.1](cancer/spec.md#101-comportamento).

### 10.2 Textos curtos aprovados

Nada comum aqui: veja a [spec do câncer, seção 10.2](cancer/spec.md#102-textos-curtos-aprovados).

### 10.3 Eixos sem indicador e diferenças por tipo

Nada comum aqui: veja a [spec do câncer, seção 10.3](cancer/spec.md#103-eixos-sem-indicador-e-diferenças-por-tipo).

### 10.4 Validação editorial (requisito de publicação)

Nada comum aqui: veja a [spec do câncer, seção 10.4](cancer/spec.md#104-validação-editorial-requisito-de-publicação).

## 11. Experiência

Nada comum aqui: veja a [spec do câncer, seção 11](cancer/spec.md#11-experiência).

### 11.1 Mapa inicial

Nada comum aqui: veja a [spec do câncer, seção 11.1](cancer/spec.md#111-mapa-inicial).

### 11.2 Meu município (consulta integrada)

Nada comum aqui: veja a [spec do câncer, seção 11.2](cancer/spec.md#112-meu-município-consulta-integrada).

## 12. Metodologia pública ("Como calculamos")

Nada comum aqui: veja a [spec do câncer, seção 12](cancer/spec.md#12-metodologia-pública-como-calculamos).

## 13. Stack e arquitetura

O monorepo reúne `pipeline/` e `site/`. O site usa Astro estático, sem backend. Taxa, razão, classe da Tendência, Situação e cascata chegam calculadas pelo pipeline. Veja o [ADR do site estático](adr/0001-static-site-with-committed-json.md).

A malha IBGE 2025 é um TopoJSON simplificado a 1–2% com mapshaper (1,5% na versão atual), com exclusão das duas lagoas.

A hospedagem usa Cloudflare Workers gratuito com assets estáticos em `workers.dev` (20.000 arquivos de até 25 MiB). GitHub Pages é a alternativa prevista (1 GB por site). O ADR do site estático registra o histórico da hospedagem, as alternativas DuckDB-WASM e PMTiles e as medições de tamanho. As estimativas iniciais (~1,3 MB na primeira visita e menos de 30 MB no site) são históricas. Em 14/11/2026, o responsável considerou satisfatório o carregamento e encerrou as pendências de tamanho e verificação da hospedagem. A avaliação de uso foi qualitativa. Acessibilidade e validação dos dados seguem obrigatórias.

## 14. Pipeline

Python e DuckDB, com pandas onde já usado. Cada `source` passa por `download` → `clean` → `compute` → `validate` → `export`. O dado bruto fica em `data/raw/`, fora do Git, com cache incremental e novas tentativas de FTP.

`clean` padroniza os insumos em `data/clean/<grupo>/<source>/`, em Parquet com código IBGE de seis dígitos e, conforme a Fonte, ano, tipo, sexo, faixa etária e contagem. A estatística fica em `compute`. `export` produz o Contrato de dados após aprovação em `validate`.

A validação confere cobertura e plausibilidade e usa referências oficiais quando disponíveis:

| `source` | Conferência |
|---|---|
| `mesh` | Lista municipal oficial do IBGE, com contagem variável |
| `popsvs` | Consistência interna de cobertura, faixas e totais, conforme a `source` |

O pacote `pipeline/` tem na raiz só a entrada, o CLI, os caminhos e um [README](../pipeline/README.md) com o mapa das pastas e o significado das siglas. `commands/` guarda o fluxo de cada comando do terminal (`run`, atualização, Release e auditoria do HPV). `sources/` guarda o ETL: uma `source` por pacote, em `common/` ou na pasta do Observatório, a base que todas implementam (protocolo `Source` e etapas) e o registro. `shared/` guarda o apoio que várias `source`s usam (`download`, `statistics`, `contract` e `territory`, com capitais, centros dos municípios e das Regiões imediatas e distância em linha reta). `tests/` espelha essa árvore. As dependências vão do CLI para `commands`, de `commands` para o registro, do registro para as `source`s e delas para `shared`, que importa só os caminhos da raiz e os próprios módulos. Nenhuma `source` importa outra, e só o registro conhece as de todos os Observatórios. Em `commands`, só a auditoria do HPV importa diretamente o pacote de uma `source`. A regra completa e onde entra uma `source` nova ficam no [guia de desenvolvimento](development.md#organização-do-pacote).

Insumos, referências e limiares específicos ficam em Fontes de dados, [comuns](data-sources.md) e [do câncer](cancer/data-sources.md). Os comandos de processamento e seleção por Observatório, `source` ou etapa ficam no [guia de desenvolvimento](development.md).

## 15. Contrato de dados

O Contrato de dados é a única fronteira entre `pipeline/` e `site/`. O Astro é compilado com os JSON commitados em [`site/public/dados/`](../site/public/dados/).

- **Perfil** (`profiles/<UF>.json`). Série completa dos Indicadores e Tipos de câncer dos municípios da UF, carregada ao selecionar um município.
- **Metadados e geografia**. `manifest.json` reúne versão do pipeline, extrações e períodos publicados. `municipalities.json` indexa os municípios e `municipalities.topojson` traz a malha.

A Versão de dados é identificada por uma tag datada como `data-2026-12-29`. A Release leva o Contrato de dados completo em Parquet e CSV, com Fonte, período, condições de reutilização e a UF de cada município e Região imediata, e permite restaurar os JSON do site sem recalcular os Indicadores. Veja o [guia do pesquisador](reproducibility.md).

## 16. Atualização e operação

O mantenedor executa a atualização localmente, sem agendamento de dados no GitHub Actions. O site serve a última versão publicada entre execuções. As séries anuais seguem o calendário de sua Fonte. Veja o [ADR da atualização manual](adr/0006-manual-local-data-update.md) e o calendário das Fontes, [comuns](data-sources.md#calendário) e [do câncer](cancer/data-sources.md#calendário).

`update` prepara Contrato de dados e estado em snapshot isolado, para revisão antes da Release. Indicadores e denominadores dependentes são aceitos em conjunto. Uma falha descarta a cópia do grupo, preserva sua última versão válida e a data exibida, registra o erro e retorna código 1. Os grupos independentes continuam. A incorporação dos JSON ao site exige commit e deploy. O [guia de atualização](data-update.md) descreve a revisão, a publicação e a incorporação. A [verificação conjunta da pipeline](https://github.com/kvojps/brazil-cancer-map/blob/04c2e4921f8b21f449b9f30601e900b9a12352a2/docs/data/pipeline-reorganization-verification.md) demonstra descarte e continuidade.

A Release inclui os agregados e o estado para retomada, com menos de 2 GiB por asset. O acervo bruto fica local, fora do Git e das Releases. Os [pré-requisitos de recálculo](reproducibility.md#nível-2--recalcular-com-o-estado) dependem do commit gerador e dos insumos disponíveis.

## 17. Pendências

### Dívidas conhecidas

As dívidas 1 a 3 estão na [spec do câncer, seção 17](cancer/spec.md#dívidas-conhecidas).

**4. Limites do recálculo só com o estado publicado.** O nível 2 de [reprodução](reproducibility.md) registra os limites e as correções abaixo, mantidos como ressalva nos guias:

- **`mesh`:** corrigido no código atual: `clean` preserva a lista municipal efetivamente usada em `data/clean/common/mesh/ibge_municipalities.json`; `validate` e `export` leem somente essa cópia do snapshot. O asset de estado da malha (`state-common-mesh.tar.gz`; `state-mesh.tar.gz` até `data-2026-12-29`) a inclui, sem o ZIP da malha nem outros brutos. A prova restaura estado e contrato fora do diretório original, sem rede, e compara conteúdo, tipos e metadados com referência independente. Estados antigos continuam exigindo o insumo externo correspondente; nenhuma Release foi alterada. Evidência em [Restauração da referência da malha](https://github.com/kvojps/brazil-cancer-map/blob/04c2e4921f8b21f449b9f30601e900b9a12352a2/docs/data/mesh-state-recalculation.md).

### Requisitos antes de publicar

Já cumpridos: `LICENSE`, declarações de licença no README e link para o código-fonte no rodapé.

### Após o MVP

Nada comum aqui: veja a [spec do câncer, seção 17, Após o MVP](cancer/spec.md#após-o-mvp).
