import 'dart:async';

import 'package:flutter/material.dart';

import '../../api/models.dart';
import '../../app.dart';
import '../../aula/controlador.dart';
import '../../aula/meios.dart';
import '../../aula/palco.dart';
import '../../board/board.dart';
import '../../l10n/texts.dart';
import '../../pip/pip.dart';
import '../../rules/notation.dart';
import '../../rules/opening_lesson.dart';
import '../../theme/tokens.dart';
import '../../ui/kit.dart';
import '../../ui/theme.dart';

const _chaveMudo = 'pawnly.aula.muda';

/// A aula antes do treino: o Pip joga a linha falando e depois diz as ideias-chave.
class OpeningLesson extends StatefulWidget {
  const OpeningLesson({
    super.key,
    required this.header,
    required this.opening,
    required this.variation,
    required this.onTrain,
    required this.onChoose,
  });

  final Widget header;
  final Opening opening;
  final OpeningVariation variation;

  /// "Pular para o treino" e "Treinar esta variação": o treino desta mesma variação.
  final VoidCallback onTrain;

  /// "Escolher a variação": a lista das respostas, que abre a aula da escolhida.
  final VoidCallback onChoose;

  @override
  State<OpeningLesson> createState() => _OpeningLessonState();
}

class _OpeningLessonState extends State<OpeningLesson> {
  late final List<PassoDaAula> _passos = montarAulaDeAbertura(widget.variation, widget.opening.color) ?? const [];
  late final ControladorDaAula _aula;
  int _indice = 0;

  @override
  void initState() {
    super.initState();
    final state = AppScope.read(context);
    _aula = ControladorDaAula(
      aulaMeios,
      mudo: state.prefs.getBool(_chaveMudo) ?? false,
      aoMudar: (mudo) => unawaited(state.prefs.setBool(_chaveMudo, mudo)),
    );
    if (_passos.isNotEmpty) _aula.dizer([for (final passo in _passos) passo.fala]);
    _aula.addListener(_andou);
  }

  /// A fila anda sozinha: o passo na tela é o da fala que está sendo dita.
  void _andou() {
    final atual = _passos.indexWhere((passo) => identical(passo.fala, _aula.fala));
    setState(() {
      if (atual >= 0) _indice = atual;
    });
  }

  /// Vai a um passo e segue dali.
  void _irPara(int destino) {
    _aula.removeListener(_andou);
    _aula.dizer([for (final passo in _passos.skip(destino)) passo.fala]);
    _aula.addListener(_andou);
    setState(() => _indice = destino);
  }

  @override
  void dispose() {
    _aula.removeListener(_andou);
    _aula.dispose();
    super.dispose();
  }

  String _titulo(PassoDaAula passo) {
    if (passo.tipo == TipoDePasso.ideia) return T.aberturaIdeia;
    if (passo.lances == 0) return T.aberturaComeco;
    final ply = passo.lances - 1;
    return '${ply ~/ 2 + 1}.${ply.isOdd ? '..' : ''} ${sanPtBr(widget.variation.line[ply].san)}';
  }

  @override
  Widget build(BuildContext context) {
    final tk = context.tk;
    final em = context.em;
    if (_passos.isEmpty) return PawnlyPage(children: [widget.header, LoadError(onRetry: widget.onTrain)]);
    final passo = _passos[_indice];
    final ultimo = _indice == _passos.length - 1;
    final parada = !_aula.falando && !_aula.pausado && ultimo;
    final dizendo = identical(_aula.fala, passo.fala);
    return PawnlyPage(
      bleed: const {3},
      children: [
        widget.header,
        PipSay(T.aberturaPip(widget.variation.name), key: const ValueKey('aula-pip'), mood: PipMood.feliz),
        Text(
          '${widget.variation.name} · ${_titulo(passo)}',
          key: const ValueKey('aula-passo'),
          style: ts(context, weight: FontWeight.w500),
        ),
        BoardFrame(
          child: Stack(
            children: [
              ChessBoard(
                key: ValueKey('lesson-board-${widget.variation.id}'),
                pieces: passo.position.pieces,
                orientation: widget.opening.color,
                lastMove: passo.ultimo,
                label: T.openingBoard(widget.opening.name),
              ),
              Positioned.fill(
                child: PalcoDaAula(
                  aula: _aula,
                  pieces: passo.position.pieces,
                  orientation: widget.opening.color,
                  fixo: Desenho(seta: passo.seta),
                  pipFixo: passo.pip,
                ),
              ),
            ],
          ),
        ),
        // logo abaixo do tabuleiro, para ficarem à vista no celular
        if (passo.tipo == TipoDePasso.ideia)
          PButton(T.aberturaTreinar, key: const ValueKey('train-this'), arrow: true, onPressed: widget.onTrain),
        ButtonRow(
          children: [
            PButton(T.aberturaPular, key: const ValueKey('skip-lesson'), ghost: true, compact: true, onPressed: widget.onTrain),
            PButton(T.chooseVariation, key: const ValueKey('choose-variation'), ghost: true, compact: true, onPressed: widget.onChoose),
          ],
        ),
        GlassCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Semantics(
                label: passo.fala.texto,
                child: ExcludeSemantics(
                  child: Text.rich(
                    key: const ValueKey('aula-legenda'),
                    TextSpan(
                      children: [
                        if (dizendo)
                          for (final (i, palavra) in _aula.palavras.indexed)
                            TextSpan(
                              text: '${palavra.texto} ',
                              style: TextStyle(color: i < _aula.ditas ? tk.ink : tk.ash),
                            )
                        else
                          TextSpan(text: passo.fala.texto),
                      ],
                    ),
                    style: ts(context, size: 1.15, height: 1.45).copyWith(fontFamily: kDisplayFamily),
                  ),
                ),
              ),
              SizedBox(height: em * .6),
              ButtonRow(
                children: [
                  PButton(
                    _aula.pausado ? T.aulaContinuar : T.aulaPausar,
                    ghost: true,
                    compact: true,
                    onPressed: parada ? null : _aula.pausar,
                  ),
                  PButton(T.aberturaRepetir, ghost: true, compact: true, onPressed: () => _irPara(_indice)),
                ],
              ),
              SizedBox(height: em * .5),
              ButtonRow(
                children: [
                  PButton(
                    T.aberturaVoltar,
                    ghost: true,
                    compact: true,
                    onPressed: _indice == 0 ? null : () => _irPara(_indice - 1),
                  ),
                  PButton(
                    T.aberturaAvancar,
                    ghost: true,
                    compact: true,
                    onPressed: ultimo ? null : () => _irPara(_indice + 1),
                  ),
                ],
              ),
              SizedBox(height: em * .5),
              Segmented<double>(
                label: T.aulaVelocidade,
                options: [for (final ritmo in const [.75, 1.0, 1.25]) (ritmo, T.aulaRitmo(ritmo))],
                value: _aula.ritmo,
                onChanged: _aula.velocidade,
              ),
              SizedBox(height: em * .5),
              PButton(_aula.mudo ? T.aulaComSom : T.aulaMudo, ghost: true, compact: true, onPressed: _aula.alternarMudo),
              if (_aula.modo != ModoDeVoz.legenda)
                Text(
                  _aula.modo == ModoDeVoz.audio ? T.aulaVozIa : T.aulaVozAparelho,
                  style: ts(context, size: .78, color: tk.ink2),
                ),
            ],
          ),
        ),
      ],
    );
  }
}
