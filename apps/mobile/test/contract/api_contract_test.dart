@Tags(['contract'])
library;

import 'dart:io';
import 'dart:math';

import 'package:flutter_test/flutter_test.dart';
import 'package:pawnly/api/api_client.dart';
import 'package:pawnly/api/models.dart';
import 'package:pawnly/data/app_state.dart';
import 'package:pawnly/data/events.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../support/schema.dart';

/// O `ApiClient` contra a api real (MOB-02). Roda por `scripts/mobile.sh test`.
/// Sem binding de widgets: o `flutter_test` não troca o HTTP e os pedidos saem de verdade.
const String _password = 'senha-de-teste-1';

final _random = Random.secure();

String get _base {
  final base = Platform.environment['PAWNLY_API_BASE'];
  if (base == null || base.isEmpty) fail('defina PAWNLY_API_BASE (rode por scripts/mobile.sh test)');
  return base;
}

ApiClient _client() {
  final api = ApiClient(baseUrl: _base);
  addTearDown(api.close);
  return api;
}

String _newEmail() => 'mob-${uuidV4(_random)}@pawnly.test';

/// Cria uma conta, como a web faz, e devolve o cliente já com o token.
Future<(ApiClient, Session)> _account() async {
  final api = _client();
  final session = await api.signup(email: _newEmail(), password: _password);
  api.token = session.token;
  return (api, session);
}

PawnlyEvent _event(String kind, Json payload) =>
    newEvent(kind, payload, now: DateTime.now(), tz: 'UTC', random: _random);

/// Uma atividade de cada tipo, com o conteúdo que a api serve e o payload que as telas montam.
Future<List<(String, Json)>> _activities(ApiClient api) async {
  final lesson = TrailView.fromJson(await api.trailJson()).lessons.first;
  final puzzle = (await api.nextPuzzles(rating: 600, count: 1)).single;
  final opening = Opening.fromJson(await api.openingJson('italiana'));
  final line = {'openingId': opening.id, 'variationId': opening.variations.first.id};
  return [
    for (var step = 0; step < lesson.steps; step++) (EventKinds.lessonStepDone, {'lessonId': lesson.id, 'step': step}),
    (EventKinds.lessonCompleted, {'lessonId': lesson.id}),
    (
      EventKinds.puzzleSolved,
      {'puzzleId': puzzle.id, 'puzzleRating': puzzle.rating, 'misses': 0, 'hintUsed': false},
    ),
    (EventKinds.openingTrainingStarted, {...line, 'chosen': true}),
    (EventKinds.openingLineCompleted, line),
    (
      EventKinds.gameFinished,
      {'gameId': uuidV4(_random), 'level': 1, 'color': 'white', 'result': 'win', 'reason': 'checkmate', 'plies': 7},
    ),
  ];
}

Matcher _apiError(int status, String code) =>
    throwsA(isA<ApiException>().having((e) => e.status, 'status', status).having((e) => e.code, 'code', code));

void main() {
  test('MOB-02 contrato: eventos enviados numa sessão aparecem no snapshot de quem entra na mesma conta', () async {
    final (web, session) = await _account();
    final events = [for (final (kind, payload) in await _activities(web)) _event(kind, payload)];

    final sent = await web.sync(tz: 'UTC', events: events);
    expect(sent.rejected, isEmpty);
    expect(sent.accepted, unorderedEquals([for (final event in events) event.id]));
    expect(violations('Snapshot', sent.snapshot.raw), isEmpty);
    expect(sent.snapshot.streakCurrent, 1);
    expect(sent.snapshot.activeToday, isTrue);
    expect(sent.snapshot.lessonsDone, 1);
    expect(sent.snapshot.puzzlesSolved, 1);
    expect(sent.snapshot.openingsSeen, 1);
    expect(sent.snapshot.gamesWon, 1);

    final app = _client();
    app.token = (await app.login(email: session.email, password: _password)).token;
    expect(app.token, isNot(web.token));
    expect((await app.sync(tz: 'UTC', events: const [])).snapshot.raw, sent.snapshot.raw);

    // PRG-06: reenviar não soma de novo.
    final again = await app.sync(tz: 'UTC', events: events);
    expect(again.accepted, unorderedEquals(sent.accepted));
    expect(again.snapshot.raw, sent.snapshot.raw);
  });

  test('MOB-02 contrato: o app entra com a conta da web, mostra o mesmo progresso e devolve o que fez nele', () async {
    final (web, session) = await _account();
    final activities = await _activities(web);
    final before = await web.sync(tz: 'UTC', events: [for (final (kind, payload) in activities) _event(kind, payload)]);

    SharedPreferences.setMockInitialValues({});
    final state = AppState(api: _client(), prefs: await SharedPreferences.getInstance());
    await state.signIn(email: session.email, password: _password);
    expect(state.offline, isFalse);
    expect(state.snapshot!.raw, before.snapshot.raw);

    for (final (kind, payload) in await _activities(web)) {
      await state.record(kind, payload);
    }
    expect(await state.sync(), isTrue);
    expect(state.pendingCount, 0);

    final after = (await web.sync(tz: 'UTC', events: const [])).snapshot;
    expect(after.gamesWon, before.snapshot.gamesWon + 1);
    expect(state.snapshot!.raw, after.raw);
    expect(await state.signOut(), 0);
  });

  test('MOB-02 contrato: o fuso que o aparelho informa (nome IANA ou deslocamento) vale para o "hoje"', () async {
    final (api, _) = await _account();
    for (final (tz, offset) in const [('Pacific/Kiritimati', 14), ('+14:00', 14), ('-11:00', -11), ('UTC', 0)]) {
      String day() => DateTime.now().toUtc().add(Duration(hours: offset)).toIso8601String().substring(0, 10);
      final first = day();
      final today = (await api.sync(tz: tz, events: const [])).snapshot.today;
      expect(today, anyOf(first, day()), reason: tz);
    }
  });

  test('MOB-02 contrato: a partida guardada na conta volta igual e a cópia mais velha não a troca', () async {
    final (api, _) = await _account();
    expect(await api.getGame(), isNull);
    final doc = GameDoc(
      gameId: uuidV4(_random),
      status: 'in_progress',
      level: 3,
      humanColor: 'black',
      allowTakeback: true,
      moves: const ['e2e4', 'c7c5'],
      updatedAt: instantOf(DateTime.now()),
    );
    expect((await api.putGame(doc)).toJson(), doc.toJson());
    final older = doc.copyWith(moves: const [], updatedAt: instantOf(DateTime.now().subtract(const Duration(hours: 1))));
    expect((await api.putGame(older)).toJson(), doc.toJson());
    expect((await api.getGame())!.toJson(), doc.toJson());
  });

  test('MOB-01 contrato: cada resposta de conteúdo e de conta é lida pelos modelos do app', () async {
    final (api, session) = await _account();
    expect((await api.health()), isNotEmpty);
    final me = await api.me();
    expect((me.id, me.email), (session.userId, session.email));

    final trail = TrailView.fromJson(await api.trailJson());
    for (final lesson in trail.lessons) {
      expect(Lesson.fromJson(await api.lessonJson(lesson.id)).steps, hasLength(lesson.steps), reason: lesson.id);
    }
    final openings = (await api.openingsJson())['openings'] as List;
    for (final item in openings) {
      final summary = OpeningSummary.fromJson((item as Map).cast<String, dynamic>());
      expect(Opening.fromJson(await api.openingJson(summary.id)).variations, hasLength(summary.variations.length));
    }
    final batch = await api.nextPuzzles(rating: 600);
    expect(batch, hasLength(kPuzzleBatch));
    final next = await api.nextPuzzles(rating: 600, exclude: [for (final puzzle in batch) puzzle.id]);
    expect(next.map((p) => p.id).toSet().intersection(batch.map((p) => p.id).toSet()), isEmpty);
  });

  test('MOB-01 contrato: os erros da api chegam ao app com o status e o código do contrato', () async {
    final (api, session) = await _account();
    await expectLater(_client().signup(email: session.email, password: _password), _apiError(422, 'signup_failed'));
    await expectLater(_client().login(email: session.email, password: 'errada-123'), _apiError(401, 'invalid_credentials'));
    await expectLater(api.lessonJson('nao-existe'), _apiError(404, 'not_found'));

    final bad = _event(EventKinds.lessonCompleted, {'lessonId': 'x', 'extra': true});
    final result = await api.sync(tz: 'UTC', events: [bad]);
    expect(result.accepted, isEmpty);
    expect(result.rejected, [bad.id]);

    await api.logout();
    await expectLater(api.me(), _apiError(401, 'invalid_token'));
  });

  test('RGM-01 RGM-06 contrato: o app lê o roteiro da api real e as marcas voltam no snapshot', () async {
    final (api, _) = await _account();
    final roadmap = Roadmap.fromJson(await api.roadmapJson());
    expect(roadmap.phases, hasLength(8));
    final goal = roadmap.phases.first.goals.last.id;
    final result = await api.sync(
      tz: 'UTC',
      events: [
        _event(EventKinds.roadmapGoalMarked, {'goalId': goal, 'done': true}),
        _event(EventKinds.roadmapRatingSet, {'rating': 1500}),
      ],
    );
    expect(result.rejected, isEmpty);
    expect(result.snapshot.roadmapGoals, [goal]);
    expect(result.snapshot.roadmapRating, 1500);
    expect(violations('Snapshot', result.snapshot.raw), isEmpty);
  });
}
