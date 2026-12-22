import 'package:pawnly/aula/meios.dart';
import 'package:pawnly/aula/roteiro.dart';

/// Um tocador que o teste termina quando quer.
class FakeTocador implements Tocador {
  FakeTocador(this.voz);
  final String voz;
  bool pausado = false;
  void Function()? _fim;

  void acabar() => _fim?.call();

  @override
  int posicao = 0;
  @override
  set velocidade(double ritmo) {}
  @override
  set aoTerminar(void Function() fim) => _fim = fim;
  @override
  Future<void> play() async => pausado = false;
  @override
  Future<void> pause() async => pausado = true;
  @override
  Future<void> dispose() async {}
}

/// Cada fala carregada vira um [FakeTocador]; com [semVoz], não há áudio nem voz do aparelho.
class FakeVoz implements AulaMeios {
  FakeVoz({this.semVoz = false});
  final bool semVoz;
  final List<FakeTocador> tocadores = [];

  @override
  Future<(Tocador, List<Marca>)?> carregar(String voz) async {
    if (semVoz) return null;
    final tocador = FakeTocador(voz);
    tocadores.add(tocador);
    return (tocador, const <Marca>[]);
  }

  @override
  Future<void Function()?> falarNoAparelho(String texto, void Function() fim, {double ritmo = 1}) async => null;
}
