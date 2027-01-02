# Uma Versão de dados por Observatório

**Vale para:** todos

Até aqui havia um só Observatório, e cada Release `data-AAAA-MM-DD` era a do câncer. Decidimos em 01/01/2027 que cada Observatório publica a **própria Versão de dados**, no seu ritmo, e que o `manifest.json` dele diz qual é. Assim, uma Versão nova sempre indica mudança naquele tema, e quem pesquisa um tema baixa e cita só o que usa.

A mudança faz parte da estruturação do monorepo e é feita em partes. Os arquivos de estado já saem com o nome novo. O resto ainda não mudou no código, e nenhuma Release foi publicada no formato novo.

## Regras

- **Tags:** `data-cancer-AAAA-MM-DD` e `data-coracao-e-avc-AAAA-MM-DD`, com o prefixo de URL do [ADR 15](0015-observatory-url-prefixes.md). Uma segunda Versão no mesmo dia leva `-2` no fim.
- **Versões já publicadas:** de `data-2026-11-05` a `data-2026-12-29`, são do câncer e não mudam de nome nem de conteúdo.
- **Nome no manifesto:** o `manifest.json` de cada Observatório traz o nome da Versão, definido ao preparar a atualização. O comando de Release lê a tag dali. A metodologia mostra o nome, preenche a citação e leva direto àquela Release.
- **Release completa:** cada uma traz também a malha, a lista de municípios e o estado de `mesh` e `popsvs` que usou.
- **Insumo comum novo:** recalcula todos os Observatórios, e cada um ganha uma Versão. Todas entram no site na mesma publicação; se um falhar, nenhum avança. Mudar só um tema gera Versão só dele.
- **Edição nova do Vigitel:** também atualiza o câncer e o Coração e AVC juntos, porque os dois publicam o mesmo número de fumantes. Um teste exige valores iguais. SIM e CNES podem ser atualizados em datas diferentes em cada tema.
- **"Latest" do GitHub:** fica sempre com o câncer, porque os links antigos para `releases/latest` levavam a ele. O site e o README apontam para a Versão exata de cada tema.
- **Comandos:** `export-release` e `release` exigem `--observatory cancer` ou `--observatory heart_stroke`. Os de restauração descobrem o Observatório pelos arquivos.
- **Estado:** `state-<grupo>-<source>.tar.gz`, com o grupo `common`, `cancer` ou `heart_stroke` (por exemplo, `state-common-popsvs.tar.gz` e `state-cancer-sim.tar.gz`).
- **Tabelas:** os nomes não mudam. A coluna `file` passa a trazer o caminho do site, como `cancer/dados/map/...` e `dados/municipalities.json`.

## Alternativas consideradas

- **Uma Versão conjunta:** descartada. Atualizar um tema geraria uma Versão "nova" do outro sem mudança, e um problema em um poderia segurar sempre o outro.
- **Manter `data-AAAA-MM-DD` para o câncer:** descartado. O nome não diria o tema.
- **Uma Release só para os insumos comuns:** descartada. Obrigaria a combinar duas Versões para reproduzir uma.
- **Deixar cada Observatório adotar o insumo comum quando puder:** descartado. O site mostraria temas com populações diferentes.

## Consequências

- A estruturação termina com uma Versão nova do câncer, com os mesmos números de `data-2026-12-29`. Sem ela, o site não seria igual à Versão que diz usar.
- A malha e a população se repetem nas Releases, com cerca de 30 MB em cada uma.
- Uma falha em um Observatório pode atrasar uma população ou malha nova no outro.
- Quem filtra as tabelas pela coluna `file` precisa ajustar o script ao trocar de Versão. A nota da primeira Release no formato novo avisa disso.
- Versões antigas continuam sendo restauradas e recalculadas com o código gerador de cada uma, como no [guia do pesquisador](../reproducibility.md).
