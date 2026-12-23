# Como contribuir

O Pawnly é código aberto sob a licença MIT. Toda ajuda é bem-vinda: código, correção de texto, lição nova, revisão de xadrez, relato de defeito.

Ao contribuir você concorda em publicar a sua contribuição sob a licença MIT, a mesma do projeto.

## Antes de começar

- Leia `README.md` para rodar o projeto e `docs/desenvolvimento.md` para saber onde cada coisa mora.
- Cada requisito tem um ID (`LES-03`, `PUZ-05`), que aparece no nome dos testes que o provam: busque o ID no código para ver o que já está coberto. Requisito novo ganha o próximo número da mesma área.
- Mudança grande: abra uma [issue](https://github.com/mateusmetzker/pawnly/issues) antes, para combinar o caminho.

## Preparar o ambiente

```bash
npm ci
npm run gate                 # lint, typecheck e testes de unidade
scripts/e2e-docker.sh        # e2e no Docker (precisa do Docker)
```

## Regras do código

- **Teste com o ID do requisito.** O nome de todo teste começa pelo ID que ele prova: `LES-03 avança ao próximo passo em até 500 ms`. O teste nasce do critério do spec, não do código. Nada de `skip`, `only` ou asserção afrouxada para passar.
- **Regras no core.** O que muda o que a pessoa vê (legalidade, sequência de dias, rating) fica em `packages/core`, sem I/O, e é usado igual no navegador e no servidor. Toda mudança de posição passa por `tryMove`.
- **Texto em arquivo de tradução.** Nenhum texto fica no TSX: vai para `features/<nome>/i18n/pt-BR.json`. Um teste varre os arquivos.
- **O tom do Pip.** Uma frase curta, que incentiva e nunca cobra. Nada de culpa, ameaça ou urgência; um teste confere todo texto.
- **Nada de terceiros.** Nenhum SDK, fonte, imagem ou script de outra origem, e nenhum analytics. Os testes de `PRV-01` falham se o build ganhar um endereço de fora.
- **Acessibilidade.** Alvo de toque de 44 px, teclado em tudo, todo desenho do Pip com `aria-hidden` e a fala dele em texto, e animação em laço só dentro de `prefers-reduced-motion: no-preference`.
- **Estilo.** O Biome formata e confere: `npm run lint:fix`.

## Commits e pull requests

- Mensagem em [Conventional Commits](https://www.conventionalcommits.org/pt-br/), em português: `feat(trilha): mostra a lição que falta para desbloquear`.
- Um assunto por pull request, com o gate verde.
- Diga no pull request qual requisito a mudança atende e como você conferiu.

## Conteúdo de xadrez

Lições e aberturas são arquivos JSON em `packages/content/data/`, com validadores que rodam como teste e no boot da api.

- **Lição** (`lessons/<id>.json`): de 3 a 8 passos; cada passo é um lance, com a instrução, a dica (até 140 caracteres) e a frase de acerto (até 100).
- **Abertura** (`openings/<id>.json`): cada variação é uma linha inteira, e cada lance traz o porquê no mesmo nó (até 280 caracteres). As explicações são texto escrito por gente, nunca gerado na hora.
- **Quebra-cabeça**: só de fonte cuja licença permite redistribuir, com a fonte e a licença gravadas em cada item. O importador está em `packages/content/scripts/`.

Todo FEN é completo e legal, com os dois reis. Conteúdo com lance ilegal não carrega.

### Precisamos de enxadristas para revisar

As lições e as explicações de abertura da v1 foram escritas a partir de linhas de teoria conhecidas e conferidas só por validadores automáticos. Eles pegam lance ilegal e texto fora do tamanho, mas não pegam uma explicação de xadrez errada. Por isso o campo `reviewedBy` de cada variação diz hoje "revisão automática".

Se você joga xadrez com experiência (jogador de clube, professor, treinador), a sua revisão é a contribuição que mais falta:

1. Escolha uma abertura em `packages/content/data/openings/` ou uma lição em `packages/content/data/lessons/`.
2. Confira cada lance e cada explicação: a ideia está certa? A frase diz o que o lance faz? Um iniciante entenderia?
3. Corrija o que precisar e troque `reviewedBy` pelo seu nome (ou apelido) na variação que você revisou.
4. Abra um pull request dizendo o que conferiu. Se preferir só apontar o erro, abra uma issue com o arquivo e o lance.

Uma revisão parcial já vale: uma variação conferida é uma variação a menos.

## Conteúdo e peças de terceiros

Só entra o que a licença deixa redistribuir. Toda peça de terceiro ganha um arquivo em `docs/third-party/` (o que é, de onde veio, versão, licença) e uma linha em `THIRD_PARTY.md`. O teste de `OSS-01` confere.

## Relatar um defeito

Abra uma issue com o que você fez, o que esperava e o que apareceu, e em que navegador e tamanho de tela. Falha de segurança: avise quem mantém o repositório em privado antes de publicar o detalhe.
