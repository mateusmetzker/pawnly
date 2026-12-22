/// Quem conduz a aula animada: uma fila de falas, um relógio por fala e o que está aceso no
/// tabuleiro. O mesmo comportamento de `apps/web/src/features/trilha/aula/controlador.ts`.
library;

import 'dart:async';

import 'package:flutter/foundation.dart';

import 'meios.dart';
import 'roteiro.dart';

enum ModoDeVoz { audio, aparelho, legenda }

/// O que as cenas desenharam por cima do tabuleiro.
class Desenho {
  const Desenho({this.casas = const [], this.seta, this.proibido, this.nome, this.mover, this.vira});
  final List<String> casas;
  final String? seta;
  final String? proibido;
  final String? nome;
  final String? mover;
  final String? vira;
}

const _tique = Duration(milliseconds: 60);
const _pausaEntreFalas = Duration(milliseconds: 350);

/// Áudio sem sair do lugar por este tempo, sem pausa pedida, não vai acabar sozinho.
const _audioParado = Duration(seconds: 4);

class ControladorDaAula extends ChangeNotifier {
  ControladorDaAula(this.meios, {this.mudo = false, this.aoMudar});

  final AulaMeios meios;

  /// Guarda a escolha de ficar mudo.
  final void Function(bool mudo)? aoMudar;
  bool mudo;

  Fala? fala;
  List<PalavraDita> palavras = const [];
  int ditas = 0;
  Desenho desenho = const Desenho();
  String pip = 'b3';
  String? aponta;
  String? humor;
  double boca = 0;
  bool falando = false;
  bool pausado = false;
  ModoDeVoz modo = ModoDeVoz.legenda;

  List<Fala> _fila = [];
  Timer? _relogio;
  Timer? _espera;
  Tocador? _audio;

  /// A velocidade da voz e da legenda: 1 é a normal.
  double ritmo = 1;

  void velocidade(double novo) {
    ritmo = novo;
    _audio?.velocidade = novo;
    notifyListeners();
  }
  void Function()? _calarAparelho;
  List<(int, Cena)> _cenas = const [];
  int _feitas = 0;
  int _ms = 0;
  int _parado = 0;

  /// Muda a cada fala nova ou interrupção: o que chegar de uma fala velha é ignorado.
  int _vez = 0;
  bool _morto = false;

  /// Fala já, largando o que estava dizendo.
  void dizer(List<Fala> falas) {
    _parar();
    _fila = [...falas];
    unawaited(_proxima());
  }

  /// Fala depois do que já está dizendo (o passo novo espera o elogio terminar).
  void depois(List<Fala> falas) {
    if (falando) {
      _fila = [...falas];
    } else {
      dizer(falas);
    }
  }

  /// Cala e apaga o tabuleiro: a pessoa vai jogar.
  void calar() {
    _parar();
    desenho = const Desenho();
    aponta = null;
    humor = null;
    pausado = false;
    _avisar();
  }

  void _avisar() {
    if (!_morto) notifyListeners();
  }

  void _soltarAudio() {
    final audio = _audio;
    _audio = null;
    if (audio == null) return;
    audio.aoTerminar = () {};
    unawaited(audio.dispose());
  }

  void _parar() {
    _vez++;
    _fila = [];
    _relogio?.cancel();
    _espera?.cancel();
    _soltarAudio();
    _calarAparelho?.call();
    _calarAparelho = null;
    falando = false;
    boca = 0;
  }

  Future<void> _proxima() async {
    if (_fila.isEmpty) return;
    final atual = _fila.removeAt(0);
    final vez = ++_vez;
    _ms = 0;
    _parado = 0;
    _feitas = 0;
    void comecar(List<PalavraDita> ditasNovas, ModoDeVoz novo) {
      palavras = ditasNovas;
      _cenas = cenasNoTempo(atual, ditasNovas);
      fala = atual;
      ditas = 0;
      modo = novo;
      humor = null;
      falando = true;
      pausado = false;
      _relogio = Timer.periodic(_tique, (_) => _andar());
      _avisar();
    }

    if (mudo) return comecar(palavrasDaFala(atual.texto), ModoDeVoz.legenda);
    final arquivo = await meios.carregar(atual.voz);
    if (vez != _vez) {
      unawaited(arquivo?.$1.dispose());
      return;
    }
    if (arquivo != null) {
      final (tocador, marcas) = arquivo;
      _audio = tocador..aoTerminar = () => _acabar(vez);
      tocador.velocidade = ritmo;
      comecar(palavrasDaFala(atual.texto, marcas), ModoDeVoz.audio);
      unawaited(tocador.play());
      return;
    }
    final calar = await meios.falarNoAparelho(atual.texto, () => _acabar(vez), ritmo: ritmo);
    if (vez != _vez) return calar?.call();
    _calarAparelho = calar;
    comecar(palavrasDaFala(atual.texto), calar == null ? ModoDeVoz.legenda : ModoDeVoz.aparelho);
  }

  void _andar() {
    if (pausado) return;
    final antes = _ms;
    _ms = _audio?.posicao ?? _ms + (_tique.inMilliseconds * ritmo).round();
    _parado = modo == ModoDeVoz.audio && _ms == antes ? _parado + _tique.inMilliseconds : 0;
    _cenasAte(_ms);
    ditas = palavras.where((p) => p.de <= _ms).length;
    boca = bocaEm(_ms, palavras);
    _avisar();
    final fim = fimDaFala(palavras);
    if (modo == ModoDeVoz.legenda && _ms >= fim) _acabar(_vez);
    // o sistema pode pausar o áudio ou não avisar que acabou: a aula não fica presa nele
    if (_parado >= _audioParado.inMilliseconds) _acabar(_vez);
    // a voz do aparelho pode não avisar que acabou
    if (modo == ModoDeVoz.aparelho && _ms >= fim * 2 + 3000) _acabar(_vez);
  }

  void _cenasAte(int ms) {
    while (_feitas < _cenas.length && _cenas[_feitas].$1 <= ms) {
      _aplicar(_cenas[_feitas++].$2);
    }
  }

  void _aplicar(Cena cena) {
    final limpa = ['casas', 'seta', 'proibido', 'coluna', 'fileira', 'mover'].any(cena.json.containsKey);
    var d = limpa ? const Desenho() : desenho;
    var casas = [
      if (cena['coluna'] != null) for (var r = 1; r <= 8; r++) '${cena['coluna']}$r',
      if (cena['fileira'] != null) for (final f in 'abcdefgh'.split('')) '$f${cena['fileira']}',
      ...cena.casas,
      ?cena['proibido'],
    ];
    if (casas.isEmpty) casas = d.casas;
    final mover = cena['mover'];
    if (mover != null) casas = [mover.substring(0, 2), mover.substring(2, 4)];
    desenho = Desenho(
      casas: casas,
      seta: cena['seta'] ?? d.seta,
      proibido: cena['proibido'] ?? d.proibido,
      nome: cena['nome'] ?? d.nome,
      mover: mover ?? d.mover,
      vira: cena['vira'] ?? d.vira,
    );
    final andou = cena['pip'];
    pip = andou ?? pip;
    humor = cena['humor'] ?? humor;
    aponta = cena['aponta'] ?? (limpa || andou != null ? null : aponta);
  }

  void _acabar(int vez) {
    if (vez != _vez || !falando) return;
    _cenasAte(1 << 30);
    _relogio?.cancel();
    _soltarAudio();
    _calarAparelho = null;
    ditas = palavras.length;
    boca = 0;
    falando = false;
    _avisar();
    if (_fila.isNotEmpty) _espera = Timer(_pausaEntreFalas, () => unawaited(_proxima()));
  }

  void pausar() {
    if (!falando) {
      // no intervalo entre duas falas: segura a próxima, e a solta ao continuar
      if (_espera?.isActive ?? false) {
        _espera!.cancel();
        pausado = true;
        _avisar();
      } else if (pausado && _fila.isNotEmpty) {
        pausado = false;
        unawaited(_proxima());
      }
      return;
    }
    pausado = !pausado;
    final audio = _audio;
    if (audio != null) {
      unawaited(pausado ? audio.pause() : audio.play());
    } else if (_calarAparelho != null && fala != null) {
      // pausar a voz do aparelho não é confiável: ao continuar, a fala recomeça
      if (pausado) {
        _calarAparelho!.call();
      } else {
        return dizer([fala!, ..._fila]);
      }
    }
    boca = 0;
    _avisar();
  }

  /// Pula a fala atual: o que ela acenderia já fica aceso e vem a seguinte.
  void pular() {
    if (!falando) return;
    final resto = [..._fila];
    _calarAparelho?.call();
    _fila = [];
    _acabar(_vez);
    _vez++;
    _fila = resto;
    unawaited(_proxima());
  }

  void alternarMudo() {
    final atual = falando && fala != null ? [fala!, ..._fila] : <Fala>[];
    mudo = !mudo;
    aoMudar?.call(mudo);
    if (atual.isNotEmpty) {
      dizer(atual);
    } else {
      _avisar();
    }
  }

  @override
  void dispose() {
    _morto = true;
    _parar();
    super.dispose();
  }
}
