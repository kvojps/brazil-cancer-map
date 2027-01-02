# Volume do Deslocamento publicado em faixas, por região

**Vale para:** câncer

O Fluxo de tratamento publica só porcentagens, sem nenhuma contagem. Para quem planeja serviços, isso não basta: 400 km com 20 casos por ano é diferente de 160 km com 300. Decidimos em 29/12/2026 publicar, **só por Região imediata**, quantos casos por ano começam o tratamento a mais de 50 km de casa, em **quatro faixas**: menos de 50, 50 a 100, 100 a 300 e 300 ou mais.

É a média anual dos três anos somados do Fluxo. Aparece no painel e nos dados abertos. Os destinos continuam só em porcentagem, e o município não recebe volume próprio.

## Alternativas consideradas

- **Não publicar volume:** descartada. O gestor não distinguiria um vazio com muitos casos de um com poucos.
- **Número arredondado:** descartada. Sugere uma precisão que o registro não tem e facilita deduzir contagens pequenas.
- **Faixa por município:** descartada. Aproximaria a publicação das contagens pequenas.

## Consequências

- É uma exceção à regra de não publicar contagens, válida só para esta medida. A limitação já aceita sobre contagens dedutíveis continua descrita na [spec do câncer, seção 5](../cancer/spec.md#5-indicadores).
- O volume conta só os casos registrados com quimioterapia ou radioterapia como primeiro tratamento. Não é a demanda por um serviço, e o texto não pode apresentá-lo assim.
- A faixa vale para a região inteira, mesmo quando o painel mostra a distância do próprio município. O texto diz "na região".
