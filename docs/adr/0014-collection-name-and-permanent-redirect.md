# Nome do conjunto, com o endereço antigo mantido como redirecionamento

**Vale para:** todos

O site passa a reunir mais de um Observatório, e `brazil-cancer-map` descreve só o primeiro. Decidimos em 01/01/2027 que o conjunto se chama **Observatórios do Brasil**, o repositório atual será renomeado para `brazil-observatories` e o site irá para `observatorios-do-brasil.kvojps.workers.dev`. O endereço antigo continuará no ar **sem prazo para acabar**, num Worker que só redireciona, porque citações e links já compartilhados dependem dele.

A troca ainda não foi feita. Repositório e endereço mudam juntos, no fim da estruturação do monorepo e antes do lançamento do Observatório do Coração e AVC, para que uma quebra de link não se confunda com o Observatório novo.

## Alternativas consideradas

- **"Observatório dos Dados Abertos no Brasil":** descartado. Parece avaliar os próprios dados abertos, e o singular confunde o conjunto com um Observatório.
- **"Observatórios da Saúde no Brasil":** descartado. Excluiria um tema futuro fora da saúde.
- **Repositório novo:** descartado. Separaria histórico, issues e Releases.
- **Manter os nomes atuais:** descartado. O endereço diria "câncer" para quem consulta outro tema.

## Consequências

- O nome `brazil-cancer-map` nunca pode ser reutilizado no GitHub: isso [desfaz os redirecionamentos](https://docs.github.com/en/repositories/creating-and-managing-repositories/renaming-a-repository).
- O Worker `brazil-cancer-map` não pode ser apagado, e o subdomínio `kvojps` da conta não muda.
- As Versões de dados já publicadas não são alteradas e continuam citando o endereço antigo do repositório.
- O redirecionamento do Cloudflare manteve, em teste local, os parâmetros depois do `?`, que guardam o estado do mapa. Os caminhos e a conferência no ar estão no [ADR 15](0015-observatory-url-prefixes.md).
- Falta testar, logo depois da troca, se os links das Releases antigas abrem: a documentação consultada não diz.
- O nome do conjunto é genérico e aparece com uma frase de apoio, a princípio "Dados abertos sobre a saúde de cada município", que pode mudar se entrar outro tema.
