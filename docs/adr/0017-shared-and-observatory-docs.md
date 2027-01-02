# Documentos comuns e por Observatório, com a mesma numeração de seções

**Vale para:** todos

A spec mistura regras que valem para qualquer tema, como a Tendência e a cascata, com regras só do câncer, e o código a cita por seção em mais de 60 lugares. Decidimos em 01/01/2027 que haverá uma spec comum e uma por Observatório, **com os mesmos números de seção em todas**, e que o glossário e a sequência de ADRs continuam únicos.

O glossário já foi reorganizado, a spec, o contrato de interface e as Fontes de dados já foram divididos, as evidências já estão em `docs/cancer/data/` e cada ADR já diz para quem vale. O resto muda na estruturação do monorepo, junto com o código.

## Estrutura

```
AGENTS.md  README.md  GLOSSARY.md
docs/
  spec.md  ui-contract.md  data-sources.md      o que vale para todos
  development.md  data-update.md  architecture.md  reproducibility.md
  adr/                                          uma sequência só
  cancer/
    spec.md  ui-contract.md  data-sources.md  data/
  heart-stroke/                                 nasce com a v1
```

## Regras

- **O que é comum:** o texto segue o código do [ADR 16](0016-observatory-folders-and-dependencies.md). A regra fica no documento comum quando o código dela está no comum; o resto fica no câncer até o segundo Observatório de fato usar.
- **Sem repetição:** o documento de um Observatório só acrescenta ao comum ou registra uma exceção a ele.
- **Seções:** a seção 7 é a Tendência em todas as specs. A seção sem conteúdo numa delas só aponta para a outra. O código cita `common spec, section 7` ou `cancer spec, section 7`.
- **Glossário:** um arquivo com um grupo comum e um por Observatório. Cada palavra tem um só significado.
- **ADRs:** cada um ganha a linha "Vale para: todos" ou "Vale para: câncer", que diz se um Observatório novo herda a decisão.
- **Guias únicos:** têm seções por Observatório quando preciso. `reproducibility.md` não muda de caminho, porque as Releases publicadas apontam para ele.
- **Evidências:** `docs/data/` vai para `docs/cancer/data/`. Em `docs/data/methodology-links.md` fica um arquivo curto que aponta para o novo lugar, porque a metodologia publicada o cita.

## Alternativas consideradas

- **Uma spec única:** descartada. Dobraria um texto de 15 mil palavras, e quem trabalha num tema leria os dois.
- **Uma spec completa por Observatório:** descartada. As regras comuns seriam repetidas e acabariam divergindo.
- **Numeração própria em cada spec:** descartada. Invalidaria as citações que o código já faz.
- **`GLOSSARY-MAP.md` com um glossário por tema:** descartado. Serve para quando a mesma palavra muda de sentido, e aqui os Observatórios falam a mesma língua.
- **ADRs por Observatório:** descartados. Duas sequências dariam dois ADRs 12, e o código cita só o número.

## Consequências

- Mudar uma regra comum afeta todos os Observatórios, e a mudança precisa ser conferida em cada um.
- Ler a regra completa de um tema pode exigir duas specs.
- Links externos para seções da `spec.md` que forem para o câncer abrem a spec comum, na seção que aponta para a do câncer.
