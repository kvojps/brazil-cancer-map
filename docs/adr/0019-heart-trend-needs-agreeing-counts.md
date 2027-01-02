# No Coração e AVC, a Tendência de mortes só sai quando as contas concordam

**Vale para:** Coração e AVC

Cerca de 4% das mortes do país não têm causa definida no atestado (R00–R99), e perto de 29% das mortes do coração e da circulação têm causa vaga, como parada cardíaca. Quando esse registro muda, a Tendência muda junto, mesmo que a saúde não mude. Nenhuma correção é comprovadamente certa. Decidimos em 01/01/2027 que a Tendência das mortes por infarto, por AVC e pelo conjunto usa as mortes registradas e só é publicada quando **dá a mesma classe nas contas corrigidas**. Quando não dá, fica "sem direção clara".

A regra vale só para o Observatório do Coração e AVC no Brasil, no Brasil, nas Regiões imediatas e nos municípios. Ela ainda não está no código.

## Regra

| Grupo | CID-10 | Contas que precisam concordar |
|---|---|---|
| Conjunto | I00–I99 | registrada; mal definidas repartidas |
| AVC | I60–I69 | as duas acima; mal definidas e causas vagas repartidas em proporção |
| Infarto | I21–I22 | as duas primeiras; mal definidas repartidas e causas vagas do coração em frações fixas |

- **Mal definidas (R00–R99):** seguem a divisão das mortes de causa não externa, na mesma UF, ano, sexo e faixa de cinco anos. Sem casos na UF, vale o país no mesmo ano.
- **Causas vagas, no AVC:** I10, I46, I49, I50, I51, I70 e I99 seguem a divisão das demais causas circulatórias, nas mesmas células. O I64 já é AVC e não se reparte.
- **Causas vagas, no infarto:** vão para o infarto 70% das mortes por I50 dos 30 aos 59 anos e 80% a partir dos 60; em I46, I49 e I51, 75% e 60%. Antes dos 30 anos, seguem a divisão das demais causas circulatórias. I10, I70 e I99 não vão para o infarto. As frações são de [Ferreira e colegas, 2020](https://doi.org/10.36660/abc.20190438).
- **Na tela:** taxa, gráfico e mínimo de 20 mortes por ano usam só as mortes registradas. A conta corrigida nunca aparece como número.
- **Janela:** os mesmos dez anos do câncer, com a pandemia dentro.
- **Nota, só onde as contas discordam:** "Não dá para dizer se melhora ou piora: o resultado muda conforme a forma de contar as mortes com causa mal registrada."
- **Em "Entenda este número", sempre:** "Contamos as mortes como foram registradas. Algumas não têm causa ou têm uma causa vaga, como parada cardíaca. Só mostramos uma direção quando ela se mantém ao estimar o destino dessas mortes. Isso não garante que o registro esteja certo."

O [ADR 9](0009-c55-redistribution-cervix-only.md) continua valendo no câncer. Lá, repartir R00–R99 mudaria o número publicado; aqui, só testa a direção.

## Alternativas consideradas

- **Publicar a Tendência corrigida:** descartada. Obrigaria a escolher uma correção sem prova. De 100 mortes por insuficiência cardíaca, uma regra manda 3 para o infarto e outra, 78.
- **Publicar a registrada com aviso:** descartada. O mapa continuaria com a cor errada.
- **Bloquear onde o registro é ruim:** descartada. No conjunto, o melhor corte marca 206 regiões, e 157 delas não mudariam de classe.
- **Não publicar o infarto por município:** descartada. A concordância já tira a direção onde a escolha da correção importa.
- **Mandar também a hipertensão (I10) e as demais causas vagas para o infarto:** descartada. O estudo não faz isso, e a perda de direção subiria de 392 para cerca de 830 municípios.
- **Exigir concordância também sem 2020–2022:** descartada. Parte da perda viria só de usar 7 anos em vez de 10.

## Evidências

SIM 2016–2025, população POPSVS revisada, depois da cascata. As contas reproduzem as da [pesquisa](https://github.com/kvojps/brazil-cancer-map/blob/research/causa-mal-registrada/docs/research/causa-mal-registrada.md), salvo a do infarto com frações fixas, em que a lista de códigos é diferente. As classes coincidem com as da função do pipeline em 120 séries sorteadas.

| Municípios na tela | Conjunto | Infarto | AVC |
|---|---:|---:|---:|
| Com dado | 5.571 | 5.517 | 5.525 |
| Com direção na conta registrada | 1.815 | 2.646 | 2.211 |
| Perdem a direção com a regra | 230 | 392 | 507 |
| Melhorando | 1.535 | 2.199 | 1.699 |
| Piorando | 49 | 55 | 5 |
| Estável | 1 | 0 | 0 |

- O Brasil fica em "melhorando" em todas as contas, nos três grupos.
- Sem 2020–2022, nenhum município com direção publicada passa à direção oposta na conta registrada.
- O estudo define infarto só como I21, usa uma lista de códigos mais detalhada e não diz a fração de I50 entre 60 e 80 anos. Usamos 80% a partir dos 60 anos.

## Consequências

- Concordar não prova que a classe está certa: todas as contas partem dos mesmos atestados. A metodologia diz isso.
- O gráfico pode parecer cair ou subir num lugar "sem direção clara". A nota explica.
- "Piorando" fica rara: no conjunto, passa de 144 para 49 municípios.
- O pipeline precisa contar todas as causas de morte, e não só as do tema, e o Contrato de dados precisa dizer onde as contas discordam.
- O sub-registro de mortes não é corrigido e entra como limitação declarada.
