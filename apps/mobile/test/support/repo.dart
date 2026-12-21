import 'dart:convert';
import 'dart:io';

/// A raiz do repositório: a primeira pasta, subindo a partir de onde o teste roda, que tem o
/// contrato da api. Os testes de paridade leem os arquivos da web, do core e do conteúdo de lá.
Directory repoRoot() {
  var dir = Directory.current.absolute;
  while (true) {
    if (File('${dir.path}/openapi/pawnly-v1.json').existsSync()) return dir;
    final parent = dir.parent;
    if (parent.path == dir.path) throw StateError('raiz do repositório não encontrada a partir de ${Directory.current.path}');
    dir = parent;
  }
}

File repoFile(String relative) => File('${repoRoot().path}/$relative');

String readRepo(String relative) => repoFile(relative).readAsStringSync();

dynamic readRepoJson(String relative) => jsonDecode(readRepo(relative));

/// Os arquivos `.json` de uma pasta do repositório, em ordem de nome. Pasta sem arquivo devolve lista vazia.
List<File> repoJsonFiles(String relative) {
  final dir = Directory('${repoRoot().path}/$relative');
  if (!dir.existsSync()) return const [];
  return [
    for (final entry in dir.listSync())
      if (entry is File && entry.path.endsWith('.json')) entry,
  ]..sort((a, b) => a.path.compareTo(b.path));
}
