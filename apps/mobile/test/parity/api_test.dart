import 'package:flutter_test/flutter_test.dart';
import 'package:pawnly/api/api_client.dart';
import 'package:pawnly/data/events.dart';

import '../support/fake_api.dart';
import '../support/fixtures.dart';
import '../support/schema.dart';

void main() {
  test('MOB-01 api: cada rota que o app usa existe no contrato da web, com o mesmo método e a mesma exigência de token', () {
    final paths = (openApi['paths'] as Map).cast<String, dynamic>();
    expect(ApiRoutes.all, isNotEmpty);
    for (final route in ApiRoutes.all) {
      final operation = (paths[route.path] as Map?)?[route.method.toLowerCase()] as Map?;
      expect(operation, isNotNull, reason: '${route.method} ${route.path}');
      expect((operation!['security'] as List?)?.isNotEmpty ?? false, route.auth, reason: route.path);
      expect(route.path, startsWith('/v1/'));
    }
  });

  test('MOB-01 api: os códigos de erro e os tipos de evento do app são os do contrato', () {
    final schemas = (openApi['components'] as Map)['schemas'] as Map;
    expect(kApiErrorCodes, (schemas['ErrorCode'] as Map)['enum']);
    expect([
      EventKinds.lessonStepDone,
      EventKinds.lessonCompleted,
      EventKinds.puzzleSolved,
      EventKinds.openingTrainingStarted,
      EventKinds.openingLineCompleted,
      EventKinds.gameFinished,
      EventKinds.mistakeMade,
      EventKinds.reviewSolved,
      EventKinds.dailySolved,
      EventKinds.roadmapGoalMarked,
      EventKinds.roadmapRatingSet,
    ], unorderedEquals((schemas['EventKind'] as Map)['enum'] as List));
  });

  test('MOB-01 api: as respostas da api falsa dos testes têm o formato do contrato', () {
    final api = FakeApi();
    expect(violations('TrailView', trailJson), isEmpty);
    for (final lesson in api.lessons.values) {
      expect(violations('Lesson', lesson), isEmpty);
    }
    expect(violations('OpeningList', openingsJson), isEmpty);
    expect(violations('Roadmap', api.roadmap), isEmpty);
    expect(violations('Opening', italianJson), isEmpty);
    expect(violations('Opening', caroKannJson), isEmpty);
    for (final puzzle in api.puzzles) {
      expect(violations('Puzzle', puzzle), isEmpty);
    }
    expect(violations('Session', api.sessionFor('ana@pawnly.test', 'token-ana')), isEmpty);
    expect(violations('Snapshot', snapshotJson()), isEmpty);
    expect(
      violations(
        'Snapshot',
        snapshotJson(
          streak: 12,
          best: 19,
          activeToday: true,
          rating: 652,
          lastPuzzle: {'puzzleId': 'pz-1', 'delta': 12},
          openingsSeen: {
            'italiana': ['giuoco-piano'],
          },
          wins: 1,
        ),
      ),
      isEmpty,
    );
  });

  test('MOB-01 api: o validador dos testes recusa o que foge do contrato', () {
    expect(violations('Session', {'token': 'x'}), isNotEmpty);
    expect(violations('Session', {...FakeApi().sessionFor('a@b.test', 't'), 'extra': 1}), isNotEmpty);
    expect(violations('Snapshot', {...snapshotJson(), 'level': 9}), isNotEmpty);
  });
}
