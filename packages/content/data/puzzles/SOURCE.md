# Quebra-cabeças: fonte e licença

- **Fonte**: banco de quebra-cabeças do Lichess, https://database.lichess.org/#puzzles
- **Arquivo**: `lichess_db_puzzle.csv.zst` (https://database.lichess.org/lichess_db_puzzle.csv.zst), seleção feita em 2026-12-20
- **Licença**: Creative Commons CC0 1.0 (domínio público). O texto do site está em `docs/third-party/lichess.md`.
- **Itens**: 600, em `lichess.json`. Cada item guarda `source`, `sourceUrl` e `license`.

## Como a seleção foi feita

- Pisos: `Popularity >= 90`, `NbPlays >= 527`, `RatingDeviation <= 90`.
- Faixas de 100 pontos de rating, de 400 a 2199; 600 itens no total: 34 em cada faixa de 400 a 999 e 33 em cada faixa de 1000 a 2199.
- O lance do adversário (o primeiro de `Moves`) já vem aplicado: `fen` é a posição que a pessoa vê e `lastMove` é esse lance.
- `goal` vem dos temas `mateIn1` a `mateIn5`. `sourceUrl` é `https://lichess.org/training/<id>`.
- Todos os lances foram conferidos com o chess.js 1.4 pelo validador do conteúdo (`packages/content/src/validate/puzzles.ts`).

Esta primeira seleção foi feita sobre uma parte do arquivo e convertida para o formato do Pawnly pela função `toPuzzle` do importador. Rodar o importador sobre o arquivo inteiro aplica os mesmos pisos e faixas, mas pode escolher outros itens, porque em cada faixa entram os mais populares do que foi lido.

Para refazer (o comando regrava este arquivo e o `lichess.json`):

```bash
node --import tsx packages/content/scripts/import-lichess.ts lichess_db_puzzle.csv.zst
```
