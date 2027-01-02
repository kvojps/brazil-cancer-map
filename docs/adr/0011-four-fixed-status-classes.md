# Situação em quatro classes fixas, e o mapa abre em “Como está hoje”

**Vale para:** todos

Com três faixas presas à Referência (até 80%, de 80% a 100% e a partir dela), "Como está hoje" pintava quase tudo igual: no 60 dias × Todos, 99% dos municípios ficavam na mais baixa, e 10% e 75% recebiam a mesma cor. Decidimos em 25/12/2026 que a Situação tem **quatro classes fixas, em porcentagem**: menos de 25%, 25% a 50%, 50% até a meta e atingiu a meta. O tabagismo, em que menos é melhor, tem só duas: atingiu a meta ou acima da meta.

Na mesma data, decidimos que o mapa **abre em “Como está hoje”**, e não mais em Tendência. No 60 dias × Todos, a Tendência deixa 67% dos municípios em “sem direção clara”, e a pessoa quer saber como está antes de saber se melhora ou piora. Com as quatro classes, a Situação passa a diferenciar os municípios.

Regras vigentes: [spec comum, seção 9](../spec.md#9-referência-e-situação) e [spec do câncer, seções 9, 11.1 e 15](../cancer/spec.md#9-referência-e-situação). Tons: [contrato de interface do câncer](../cancer/ui-contract.md#fundamentos-visuais).

## Regra

- O valor é comparado sem arredondar, e o limite inferior pertence à classe.
- Os cortes ficam na escala do próprio indicador. No HPV, 25% e 50% são cobertura, e a última classe começa em 90%. Na mamografia e no citopatológico, são a porcentagem dos exames esperados (razão × 100).
- A cor nunca depende dos outros municípios.
- Todo recorte com Situação abre em “Como está hoje”. Mortalidade e próstata no 60 dias não têm Situação e abrem em Tendência.
- O endereço omite o modo quando ele é o padrão do recorte. A Tendência usa `modo=tendencia` nos demais, e `modo=hoje` continua aceito.

## Alternativas consideradas

As opções foram comparadas no mapa real, num [protótipo descartável](https://github.com/kvojps/brazil-cancer-map/tree/1db8bb461761bd8db596879d041a187a91e52acc/site/src/prototype-distance), nos dois temas. A escolhida é a D.

- **Manter as três faixas:** descartada. Não diferencia os municípios, e o nome das faixas não diz o valor.
- **Seis faixas em tons próximos:** descartada. As cores vizinhas se confundem, e "% da Referência" é difícil de ler.
- **Passou da metade ou não:** descartada. Junta 10% e 45% na mesma cor.
- **Terços:** descartada. "Um terço" é menos direto do que 25% e 50%.
- **Um terceiro modo no mapa, ao lado de Situação e Tendência:** descartado. Acrescenta uma escolha sem resolver a leitura do modo atual.
- **Continuar abrindo em Tendência:** descartada. Começa pela pergunta mais difícil e deixa a maioria dos municípios em “sem direção clara”. A Tendência continua a um clique, com as regras do [ADR 2](0002-trend-as-relative-annual-change.md).
- **Quantis:** continuam fora, porque são ranking disfarçado.
- **Verde numa classe intermediária:** descartado. Sugere "bom" abaixo da metade.

## Evidências

Municípios por classe nos dados publicados com a mudança, sobre os 5.571:

| Indicador | Menos de 25% | 25% a 50% | 50% até a meta | Atingiu a meta | Dado insuficiente |
|---|---:|---:|---:|---:|---:|
| 60 dias × Todos (2022–2024, [ADR 3](0003-within-60-days-on-chemo-and-radio-cases.md)) | 444 | 4.110 | 944 | 0 | 73 |
| Mamografia (2025) | 3.575 | 1.600 | 362 | 29 | 5 |
| Citopatológico (2025) | 1.320 | 2.327 | 1.815 | 109 | 0 |
| HPV, total (2025) | 0 | 49 | 3.114 | 2.408 | 0 |

## Consequências

- Um link antigo sem modo mantém município, indicador e tipo, mas passa a abrir em “Como está hoje”.
- Uma classe ainda pode dominar o mapa, porque a maioria dos municípios tem valores parecidos.
- Um valor pode arredondar para o corte e ficar na classe de baixo: 24,96% é "menos de 25%". A frase segue a classe e diz "quase 25%".
- Os identificadores de `status` mudam no Contrato de dados, então pipeline, JSON e site mudam juntos. Quem usa uma Versão de dados anterior encontra os identificadores antigos.
- A checagem de tons cobre as quatro cores e também o amarelo contra o âmbar de "piorando", que aparecem em modos diferentes do mesmo mapa.
