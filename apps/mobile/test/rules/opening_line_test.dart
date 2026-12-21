import 'dart:convert';
import 'dart:math';

import 'package:flutter_test/flutter_test.dart';
import 'package:pawnly/api/models.dart';
import 'package:pawnly/rules/opening_line.dart';

import '../support/fixtures.dart';
import '../support/repo.dart';

/// Joga o treino até o fim seguindo o livro: a pessoa joga o lance da linha e a CPU responde.
TrainingState playToEnd(TrainingState start) {
  var state = start;
  while (state.status != TrainingStatus.done) {
    if (state.status == TrainingStatus.cpuTurn) {
      state = trainingReduce(state, const TrainingCpu());
    } else {
      final uci = state.position.uciOfSan(state.variation.line[state.ply].san)!;
      state = trainingReduce(state, TrainingMove(uci));
    }
  }
  return state;
}

/// Em cada lance da pessoa ao longo da linha, tenta todo lance legal que não é o do livro.
void expectEveryStrayMoveLeavesTheBook(Opening opening, OpeningVariation variation) {
  var state = TrainingState.start(variation, opening.color);
  while (state.status != TrainingStatus.done) {
    if (state.status == TrainingStatus.cpuTurn) {
      state = trainingReduce(state, const TrainingCpu());
      continue;
    }
    final node = variation.line[state.ply];
    final bookUci = state.position.uciOfSan(node.san)!;
    for (final uci in state.position.legalMoves()) {
      if (uci == bookUci) continue;
      final off = trainingReduce(state, TrainingMove(uci));
      final where = '${opening.id}/${variation.id} lance ${state.ply + 1}, $uci';
      expect(off.status, TrainingStatus.offBook, reason: where);
      expect(off.book!.san, node.san, reason: where);
      expect(off.book!.why, node.why, reason: where);
      expect(off.book!.why, isNotEmpty, reason: where);
      expect(off.position.fen, state.position.fen, reason: 'o lance fora do livro não vai para o tabuleiro ($where)');
      expect(off.ply, state.ply, reason: where);
    }
    state = trainingReduce(state, TrainingMove(bookUci));
  }
  expect(state.completed, isTrue);
}

void main() {
  final italian = Opening.fromJson(italianJson);
  final caroKann = Opening.fromJson(caroKannJson);
  final giuoco = italian.variations[0];

  group('sorteio da variação', () {
    test('MOB-01 abertura: a CPU nunca repete a variação do treino anterior quando há mais de uma', () {
      final random = Random(7);
      for (final last in italian.variations) {
        for (var i = 0; i < 300; i++) {
          final picked = pickVariation(italian.variations, last.id, random.nextDouble)!;
          expect(picked.id, isNot(last.id));
        }
      }
    });

    test('MOB-01 abertura: três treinos seguidos dão sempre uma variação diferente da anterior', () {
      final random = Random(1);
      String? last;
      final seen = <String>{};
      for (var training = 0; training < 60; training++) {
        final picked = pickVariation(italian.variations, last, random.nextDouble)!;
        expect(picked.id, isNot(last));
        seen.add(picked.id);
        last = picked.id;
      }
      expect(seen, {'giuoco-piano', 'dois-cavalos', 'hungara'}, reason: 'todas as variações aparecem');
    });

    test('MOB-01 abertura: com uma variação só, ela é a escolhida mesmo sendo a anterior', () {
      expect(pickVariation(caroKann.variations, 'classica', () => 0.5)!.id, 'classica');
      expect(pickVariation(caroKann.variations, null, () => 0.5)!.id, 'classica');
      expect(pickVariation(const [], null, () => 0.5), isNull);
    });

    test('MOB-01 abertura: o sorteio segue o peso de cada variação', () {
      // Sem treino anterior: pesos 3, 2 e 1, então os cortes ficam em 1/2 e 5/6.
      expect(pickVariation(italian.variations, null, () => 0)!.id, 'giuoco-piano');
      expect(pickVariation(italian.variations, null, () => 0.49)!.id, 'giuoco-piano');
      expect(pickVariation(italian.variations, null, () => 0.51)!.id, 'dois-cavalos');
      expect(pickVariation(italian.variations, null, () => 0.84)!.id, 'hungara');
      expect(pickVariation(italian.variations, null, () => 0.999999)!.id, 'hungara');
      // Fora a anterior (Giuoco Piano), sobram pesos 2 e 1: o corte fica em 2/3.
      expect(pickVariation(italian.variations, 'giuoco-piano', () => 0.6)!.id, 'dois-cavalos');
      expect(pickVariation(italian.variations, 'giuoco-piano', () => 0.7)!.id, 'hungara');
    });
  });

  group('treino', () {
    test('MOB-01 abertura: de Brancas a pessoa começa; de Pretas a CPU joga primeiro', () {
      expect(TrainingState.start(giuoco, 'white').status, TrainingStatus.yourTurn);
      final black = TrainingState.start(caroKann.variations[0], 'black');
      expect(black.status, TrainingStatus.cpuTurn);
      final afterCpu = trainingReduce(black, const TrainingCpu());
      expect(afterCpu.lastMove, 'e2e4');
      expect(afterCpu.status, TrainingStatus.yourTurn);
    });

    test('MOB-01 abertura: o lance do livro avança a linha e a CPU responde com o lance da variação', () {
      var state = TrainingState.start(giuoco, 'white');
      state = trainingReduce(state, const TrainingMove('e2e4'));
      expect(state.status, TrainingStatus.cpuTurn);
      expect(state.ply, 1);
      expect(state.played.last.san, 'e4');
      expect(state.played.last.why, giuoco.line[0].why);

      state = trainingReduce(state, const TrainingCpu());
      expect(state.status, TrainingStatus.yourTurn);
      expect(state.lastMove, 'e7e5');
      expect(state.played.last.san, 'e5');
      expect(state.played.last.why, giuoco.line[1].why, reason: 'a explicação é a do mesmo nó do lance');
    });

    test('MOB-01 abertura: a pessoa não joga na vez da CPU e a CPU não joga na vez da pessoa', () {
      final yours = TrainingState.start(giuoco, 'white');
      expect(identical(trainingReduce(yours, const TrainingCpu()), yours), isTrue);
      final cpus = trainingReduce(yours, const TrainingMove('e2e4'));
      expect(identical(trainingReduce(cpus, const TrainingMove('e7e5')), cpus), isTrue);
    });

    test('MOB-01 abertura: seguir o livro até o fim conclui a linha com todos os lances', () {
      for (final variation in italian.variations) {
        final end = playToEnd(TrainingState.start(variation, italian.color));
        expect(end.completed, isTrue, reason: variation.id);
        expect(end.left, isFalse);
        expect(end.ply, variation.line.length);
        expect([for (final move in end.played) move.san], [for (final move in variation.line) move.san]);
      }
    });

    test('MOB-01 abertura: lance fora do livro para o treino e mostra o lance do livro com o porquê', () {
      var state = TrainingState.start(giuoco, 'white');
      state = trainingReduce(state, const TrainingMove('e2e4'));
      state = trainingReduce(state, const TrainingCpu());
      final before = state.position.fen;

      final off = trainingReduce(state, const TrainingMove('f1c4'));
      expect(off.status, TrainingStatus.offBook);
      expect(off.strayUci, 'f1c4');
      expect(off.book!.san, 'Nf3');
      expect(off.book!.why, giuoco.line[2].why);
      expect(off.position.fen, before);
      expect(off.completed, isFalse);
    });

    test('MOB-01 abertura: fora do livro a CPU não joga e nenhum lance segue adiante', () {
      var state = TrainingState.start(giuoco, 'white');
      final off = trainingReduce(state, const TrainingMove('d2d4'));
      expect(off.status, TrainingStatus.offBook);
      expect(identical(trainingReduce(off, const TrainingCpu()), off), isTrue);
      expect(identical(trainingReduce(off, const TrainingMove('e2e4')), off), isTrue);
      state = off;
      expect(state.ply, 0);
    });

    test('MOB-01 abertura: "Desfazer" volta ao mesmo lance, com a posição como estava', () {
      final start = TrainingState.start(giuoco, 'white');
      final off = trainingReduce(start, const TrainingMove('d2d4'));
      final back = trainingReduce(off, const TrainingUndo());
      expect(back.status, TrainingStatus.yourTurn);
      expect(back.ply, 0);
      expect(back.book, isNull);
      expect(back.position.fen, start.position.fen);
      expect(trainingReduce(back, const TrainingMove('e2e4')).status, TrainingStatus.cpuTurn);
    });

    test('MOB-01 abertura: "Continuar mesmo assim" encerra o treino sem contar a variação como vista', () {
      final off = trainingReduce(TrainingState.start(giuoco, 'white'), const TrainingMove('d2d4'));
      final left = trainingReduce(off, const TrainingLeave());
      expect(left.status, TrainingStatus.done);
      expect(left.left, isTrue);
      expect(left.completed, isFalse);
    });

    test('MOB-01 abertura: "Desfazer" e "Continuar mesmo assim" só valem fora do livro', () {
      final yours = TrainingState.start(giuoco, 'white');
      expect(identical(trainingReduce(yours, const TrainingUndo()), yours), isTrue);
      expect(identical(trainingReduce(yours, const TrainingLeave()), yours), isTrue);
      final done = playToEnd(yours);
      expect(identical(trainingReduce(done, const TrainingMove('e2e4')), done), isTrue);
      expect(identical(trainingReduce(done, const TrainingLeave()), done), isTrue);
    });

    test('MOB-01 abertura: em toda linha, qualquer lance fora do livro leva ao aviso com o porquê', () {
      for (final opening in [italian, caroKann]) {
        for (final variation in opening.variations) {
          expectEveryStrayMoveLeavesTheBook(opening, variation);
        }
      }
    });

    test('MOB-01 abertura: as aberturas do repositório seguem até o fim e avisam todo desvio', () {
      // Enquanto o conteúdo de aberturas não entra no repositório, a pasta está vazia e este
      // teste só confere a leitura; com os arquivos, percorre todas as linhas.
      for (final file in repoJsonFiles('packages/content/data/openings')) {
        final opening = Opening.fromJson((jsonDecode(file.readAsStringSync()) as Map).cast<String, dynamic>());
        expect(opening.variations, isNotEmpty, reason: opening.id);
        for (final variation in opening.variations) {
          expectEveryStrayMoveLeavesTheBook(opening, variation);
        }
      }
    });
  });
}
