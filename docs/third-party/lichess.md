# Lichess: banco de quebra-cabeças

Os quebra-cabeças do Pawnly (`packages/content/data/puzzles/lichess.json`) vêm do banco aberto do Lichess.

- **Fonte**: https://database.lichess.org/#puzzles (arquivo `lichess_db_puzzle.csv.zst`)
- **Licença**: Creative Commons CC0 1.0 Universal (domínio público), https://creativecommons.org/publicdomain/zero/1.0/
- **Identificador SPDX**: `CC0-1.0`
- **O que usamos**: uma seleção de 600 quebra-cabeças, de 400 a 2199 pontos de rating. De cada um: a posição, os lances, o rating e os temas.
- **O que mudamos**: aplicamos o primeiro lance (o do adversário) à posição, para guardar o tabuleiro como a pessoa vê, e derivamos o objetivo "mate em N" dos temas.

## Texto da licença no site

Em https://database.lichess.org/, conferido em 2026-12-20:

> Database exports are released under the Creative Commons CC0 license. Use them for research, commercial purpose, publication, anything you like. You can download, modify and redistribute them, without asking for permission.

A CC0 não exige atribuição. Mesmo assim cada item guarda a fonte (`source`), o link de origem (`sourceUrl`, `https://lichess.org/training/<id>`) e a licença (`license`), e a tela do quebra-cabeça mostra "Fonte: Lichess · CC0".

## Como a seleção é feita

`packages/content/scripts/import-lichess.ts` lê o arquivo do Lichess, aplica os pisos de qualidade e escolhe os mais populares de cada faixa de 100 pontos. Os filtros e a data do arquivo ficam em `packages/content/data/puzzles/SOURCE.md`. O importador não faz chamada de rede: o arquivo é baixado antes, à mão.

```bash
node --import tsx packages/content/scripts/import-lichess.ts lichess_db_puzzle.csv.zst
```

Outras partes do banco do Lichess têm outras licenças (o site cita CC BY-SA 4.0 para alguns conjuntos). O Pawnly usa só os quebra-cabeças.
