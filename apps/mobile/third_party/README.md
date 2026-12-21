# Componentes de terceiros do app

O código do Pawnly é MIT. Esta pasta guarda o que entra no app com outra licença.

## stockfish/ (GPL-3.0)

Cópia do plugin Flutter [`stockfish` 1.8.1](https://pub.dev/packages/stockfish) (repositório
[ArjanAswal/Stockfish](https://github.com/ArjanAswal/stockfish)), que embute o motor Stockfish 18.
A licença é a GPL-3.0 e está em `stockfish/LICENSE`. O código-fonte do motor está em
`stockfish/ios/Stockfish/src/` e em https://github.com/official-stockfish/Stockfish.

O app só fala com o motor por UCI, atrás da interface `ChessEngine` (`lib/engine/`). Nenhum outro
arquivo do app importa o plugin. O APK e qualquer binário que leve o motor seguem a GPL-3.0
(decisão Q-A do spec).

### O que mudou em relação ao pacote publicado

O pacote publicado não compila no Gradle 9 do Flutter 3.44 (`Could not find method jcenter()`).
Por isso o `pubspec.yaml` do app aponta para esta cópia com `dependency_overrides`. Mudanças:

1. `stockfish/android/build.gradle`: saíram os blocos `buildscript { ... }` e
   `rootProject.allprojects { ... }`, que usavam `jcenter()` e o Android Gradle Plugin 3.5.0. Os
   repositórios e o plugin vêm do projeto do app.
2. `stockfish/android/build.gradle`: `abiFilters` ficou em `arm64-v8a` e `x86_64` (saiu
   `armeabi-v7a`). Cada ABI embute as duas redes NNUE do motor, cerca de 112 MB.
3. Saíram arquivos de IDE (`stockfish.iml`).

Nada mais foi alterado: o código Dart, o C++ do motor e o `CMakeLists.txt` são os do pacote.

### No build

O `CMakeLists.txt` do plugin baixa as duas redes NNUE de `tests.stockfishchess.org` (108,9 MB e
3,5 MB) na primeira compilação de cada ABI. O build do APK precisa de rede nesse momento.
