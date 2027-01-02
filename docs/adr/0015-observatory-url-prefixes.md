# Um prefixo de URL por Observatório, com a raiz para o conjunto

**Vale para:** todos

Com mais de um Observatório no mesmo site, a raiz deixa de poder ser o mapa do câncer. Decidimos em 01/01/2027 que cada Observatório fica sob um prefixo próprio, `/cancer/` e `/coracao-e-avc/`, com as mesmas páginas dentro dele, e que a raiz é a página do conjunto:

```
/                                       página do conjunto
/cancer/                                Mapa inicial
/cancer/municipio/<código>-<nome>/      município selecionado
/cancer/municipios/                     índice por UF
/cancer/metodologia/                    metodologia
/cancer/dados/                          dados do Observatório
/dados/                                 só dados usados por mais de um Observatório
```

A página municipal é **uma por Observatório**. Os parâmetros do Endereço não mudam. O [ADR 10](0010-static-municipal-links.md) continua valendo dentro de cada prefixo; só o caminho dele muda.

Nada foi movido ainda. Os prefixos entram na mesma publicação da troca de endereço do [ADR 14](0014-collection-name-and-permanent-redirect.md).

## Links antigos

No endereço antigo, cada caminho leva ao equivalente sob `/cancer/` no novo, inclusive a raiz e os arquivos de `/dados/`. Um arquivo que passe a ser comum leva a `/dados/`. O redirecionamento não distingue a raiz com parâmetros da raiz sem eles, então o endereço antigo puro também abre o mapa do câncer, e não a página do conjunto.

O redirecionamento começa temporário (302) e passa a permanente (301) depois da conferência no ar, porque o navegador pode guardar um 301 errado por muito tempo.

O 302 dura **14 dias sem problemas** antes do 301. Nesse período, um número errado, uma página fora do ar ou um link antigo quebrado faz o endereço antigo voltar a servir o site completo até a correção. Depois do 301, só se corrige no endereço novo. Por isso o site novo é publicado e conferido antes de o endereço antigo começar a redirecionar.

No endereço novo, caminhos sem prefixo, como `/municipio/…`, não existem: nenhum link assim terá sido publicado.

## Alternativas consideradas

- **Câncer na raiz e só o novo sob prefixo:** descartado. Não sobraria lugar para a página do conjunto.
- **Página municipal única com todos os temas:** descartada. Economizaria arquivos, mas misturaria os temas, aumentaria um HTML já pesado e faria a atualização de um Observatório mexer na página do outro.
- **`/coracao/` ou `/coracao-avc/`:** descartados. O primeiro esconde o AVC; o segundo se afasta do nome do Observatório.

## Evidências

- Em 01/01/2027, num teste local com `wrangler dev`, o `_redirects` manteve os parâmetros depois do `?` ao mandar para outro domínio, na raiz e em `/municipio/*`. Falta confirmar no ar.
- O [limite](https://developers.cloudflare.com/workers/static-assets/redirects/) é de 2.000 regras fixas e 100 com curinga. Uma regra com curinga cobre todos os municípios.
- O site tem 5.645 arquivos, para um limite de 20.000. Dois Observatórios somam cerca de 11.300 e três, 16.900.

## Consequências

- Trocar de Observatório sem perder o município é trocar o prefixo.
- Um quarto Observatório com uma página por município não cabe no limite gratuito: exigiria rever a hospedagem ou o formato.
- Estas passam a ser as URLs públicas. Mudar um prefixo depois exige novo redirecionamento.
- A conferência no ar, antes do 301, cobre a raiz com parâmetros, município, metodologia, índice, dados e âncoras.
