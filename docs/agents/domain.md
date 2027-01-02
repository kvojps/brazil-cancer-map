# Documentação de domínio

## Leitura

Antes de explorar uma área, leia `GLOSSARY.md` na raiz e os ADRs
pertinentes em `docs/adr/`. A linha "Vale para" de cada ADR diz a que
Observatório ele se aplica.

As regras vigentes ficam em duas specs, com os mesmos números de seção:
`docs/spec.md`, a comum, e `docs/cancer/spec.md`, a do câncer. Leia a seção nas
duas. Uma regra comum vale para todos os Observatórios.

No código, cite `common spec, section N` ou `cancer spec, section N`. Nos
documentos, "spec comum, seção N" ou "spec do câncer, seção N".

O projeto usa contexto único, compartilhado por pipeline e site.
Se um documento não existir, prossiga sem exigir sua criação.

## Vocabulário

Use os termos do glossário ao nomear conceitos em issues,
propostas, código e testes. Respeite as traduções estabelecidas.
Lacunas podem ser tratadas pela skill domain-modeling.

## Decisões

Se uma proposta contrariar um ADR, explicite o conflito.
Em divergência, vale o ADR mais recente.
