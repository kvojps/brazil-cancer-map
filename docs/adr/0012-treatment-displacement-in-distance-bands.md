# Deslocamento em faixas de distância, sem Situação

**Vale para:** câncer

A Leitura "Onde começam o tratamento" mostra só setas e não diz onde a viagem é um peso nem onde ela poderia ser menor. Decidimos em 29/12/2026 que ela passa a se chamar **"Deslocamento para tratamento"** e pinta o mapa pela **distância típica**: a mediana, em linha reta, entre o município de residência e o de início do tratamento, nos mesmos casos do Fluxo de tratamento. São quatro faixas: até 50 km, 50 a 100 km, 100 a 200 km e mais de 200 km.

Tratar-se fora do próprio município continua neutro. O peso está na distância. Não há Situação nem Referência, porque não encontramos meta oficial de distância.

## Regra

- O município com dado próprio usa a sua distância, e os demais, a da Região imediata, com a mesma origem do até 60 dias ([ADR 8](0008-territorial-cascade.md)).
- O mapa do Brasil mostra as faixas e um ponto em cada município com serviço habilitado. As setas aparecem só com um município selecionado.
- "Sem serviço habilitado a até 50 km" é um fato do lugar, mostrado no painel e como filtro do Mapa e da Lista. O texto não recomenda construir um serviço nem trocar de hospital.
- Quem procura lugares críticos usa filtros. Não há ordenação do pior para o melhor.
- O prazo de 60 dias não entra nesta Leitura.
- O endereço `modo=fluxo` não muda.

## De onde vêm os cortes

- **50 km:** o pagamento do Tratamento Fora de Domicílio (TFD) é vedado em deslocamentos menores que isso. É regra de benefício, não meta de acesso. A vedação nasceu na Portaria SAS 55/1999, revogada por consolidação, e **continua vigente** no art. 135, § 5º, da [Portaria de Consolidação SAES/MS 1/2022](https://bvsms.saude.gov.br/bvs/saudelegis/saes/2022/prc0001_31_03_2022.html), conforme consulta de 29/12/2026. A Lei 15.390/2026 a repete e entra em vigor em abril de 2027. Evidência e limites da verificação: [Vedação do TFD abaixo de 50 km](../cancer/data/tfd-50km-rule.md).
- **100 e 200 km:** escolha do projeto, declarada na metodologia.

## Alternativas consideradas

As três formas de mapa foram comparadas num protótipo descartável no mapa real.

- **Faixas com as setas do Brasil por cima:** descartada. As setas cobrem as cores no Sul, no Sudeste e no litoral do Nordeste.
- **Só os lugares acima de 50 km, em duas cores, com e sem serviço perto:** descartada como mapa, porque 60 km e 400 km ficam iguais. A separação ficou no filtro.
- **Setas coloridas pelo prazo de 60 dias:** descartada. A pergunta é a dificuldade de locomoção, e o prazo quase não varia com a distância.
- **Porcentagem que viaja mais de 50 km:** descartada como medida principal. Não distingue 60 km de 400 km.
- **Pintar só por região:** descartada. Esconderia os municípios com dado próprio em outra faixa.
- **Separar a radioterapia:** adiada. Reduziria a cobertura, e a faixa é a mesma na maioria das regiões.

## Evidências

Contagem exploratória de 2022–2024, "Todos os cânceres", para conferência e não como resultado oficial:

- 31% dos casos começam a mais de 50 km de casa, e 17%, a mais de 100 km. Dos que passam de 50 km, 72% vivem onde não há serviço habilitado a até 50 km.
- Entre as 499 regiões com 60 casos ou mais, 167 ficam até 50 km, 128 de 50 a 100, 98 de 100 a 200 e 106 acima de 200.
- 334 dos 1.445 municípios com 60 casos ou mais ficam em faixa diferente da sua região.
- Quimioterapia e radioterapia caem na mesma faixa em 294 de 350 regiões.

## Consequências

- A distância é em linha reta entre centros municipais. Subestima a estrada e o rio e vale zero para quem se trata no próprio município.
- O dado mostra onde o tratamento começou. Não conta quantas viagens foram feitas, e a interface precisa dizer isso.
- Tipos com poucos casos têm dado sobretudo perto dos grandes centros e parecem melhores do que são. O aviso de cobertura ganha destaque.
- Um município pode ter serviço habilitado e distância típica alta. O dado não explica por quê.
