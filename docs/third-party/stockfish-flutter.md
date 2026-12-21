# Stockfish no app Flutter (GPL-3.0)

O código do Pawnly é MIT. O app Android e iOS leva junto o motor Stockfish, que é GPL-3.0.

| Item | Valor |
| --- | --- |
| Plugin | [`stockfish` 1.8.1](https://pub.dev/packages/stockfish), repositório [ArjanAswal/Stockfish](https://github.com/ArjanAswal/stockfish) |
| Motor | Stockfish 18, fonte em https://github.com/official-stockfish/Stockfish |
| Licença | GPL-3.0, texto em `apps/mobile/third_party/stockfish/LICENSE` |
| Cópia no repositório | `apps/mobile/third_party/stockfish/` |
| Código-fonte do motor na cópia | `apps/mobile/third_party/stockfish/ios/Stockfish/src/` |

O app só fala com o motor por UCI, atrás da interface `ChessEngine` (`apps/mobile/lib/engine/`).
Nenhum outro arquivo do app importa o plugin. O APK e qualquer binário que leve o motor seguem a
GPL-3.0 (decisão Q-A do spec): quem distribuir o binário entrega junto a licença e o
código-fonte correspondente.

## O que mudou em relação ao pacote publicado

O pacote publicado não compila no Gradle 9 do Flutter 3.44 (`Could not find method jcenter()`).
Por isso o `pubspec.yaml` do app aponta para a cópia com `dependency_overrides`. Mudanças:

1. `android/build.gradle`: saíram os blocos `buildscript { ... }` e
   `rootProject.allprojects { ... }`, que usavam `jcenter()` e o Android Gradle Plugin 3.5.0. Os
   repositórios e o plugin vêm do projeto do app.
2. `android/build.gradle`: `abiFilters` ficou em `arm64-v8a` e `x86_64` (saiu `armeabi-v7a`).
3. Saíram arquivos de IDE (`stockfish.iml`).

O código Dart, o C++ do motor e o `CMakeLists.txt` são os do pacote.

## No build

O `CMakeLists.txt` do plugin baixa as duas redes NNUE de `tests.stockfishchess.org` (108,9 MB e
3,5 MB) na primeira compilação de cada ABI. O build do APK precisa de rede nesse momento.
