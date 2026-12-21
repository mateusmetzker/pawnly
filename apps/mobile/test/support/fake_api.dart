import 'dart:convert';

import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:pawnly/api/models.dart';

import 'fixtures.dart';
import 'repo.dart';

/// Uma api `/v1` em memória, com as respostas no formato do contrato. Guarda o que recebeu,
/// para o teste conferir o que o app enviou.
class FakeApi {
  FakeApi({Json? snapshot}) : snapshot = snapshot ?? snapshotJson();

  static const String base = 'http://api.test';

  /// Contas: e-mail -> senha.
  final Map<String, String> accounts = {'ana@pawnly.test': 'senha-da-ana'};
  final Map<String, String> _tokens = {'token-ana': 'ana@pawnly.test'};

  /// O progresso que o próximo sync devolve.
  Json snapshot;

  /// Chamado a cada sync com os eventos novos; o que devolver vira o snapshot.
  Json Function(List<Json> fresh)? onSync;

  /// Todos os eventos que o servidor guardou, sem repetição de id.
  final List<Json> events = [];

  /// Os corpos de cada `POST /v1/sync` recebido.
  final List<Json> syncBodies = [];
  final List<http.Request> requests = [];

  /// Sem rede: todo pedido falha antes de chegar.
  bool offline = false;

  /// Quantas respostas de sync se perdem no caminho de volta: o servidor grava, o app não fica sabendo.
  int lostSyncResponses = 0;

  /// As rotas (`MÉTODO caminho`) que respondem 501, como a api antes de contas e sync entrarem.
  final Set<String> notImplemented = {};

  /// O token deixa de valer: as rotas protegidas respondem 401.
  bool sessionRevoked = false;

  Json trail = trailJson;
  Json roadmap = (readRepoJson('packages/content/data/roadmap.json') as Map).cast<String, dynamic>();
  final Map<String, Json> lessons = {
    'o-peao': lessonJson('o-peao', 'O peão'),
    'o-cavalo': lessonJson('o-cavalo', 'O cavalo', icon: 'knight'),
    'o-xeque': lessonJson('o-xeque', 'O xeque', icon: 'king'),
    'garfo': lessonJson('garfo', 'Garfo de cavalo', icon: 'target'),
  };
  List<Json> openings = [italianJson, caroKannJson];
  List<Json> puzzles = [puzzleJson('pz-1'), puzzleJson('pz-2', rating: 660), puzzleJson('pz-3', rating: 580)];
  Json? game;

  http.Client get client => MockClient(_handle);

  Iterable<http.Request> requestsTo(String method, String path) =>
      requests.where((request) => request.method == method && request.url.path == path);

  static const String sessionExpiresAt = '2027-01-20T12:00:00.000Z';

  Json sessionFor(String email, String token) => {
    'token': token,
    'expiresAt': sessionExpiresAt,
    'user': {'id': userIdOf(email), 'email': email},
  };

  /// Um UUID v4 estável por e-mail.
  static String userIdOf(String email) {
    final hex = email.codeUnits.fold<int>(7, (hash, unit) => (hash * 31 + unit) & 0xFFFFFFFF).toRadixString(16).padLeft(8, '0');
    return '$hex-0000-4000-8000-000000000000';
  }

  http.Response _json(int status, Object body) => http.Response.bytes(
    utf8.encode(jsonEncode(body)),
    status,
    headers: {'content-type': 'application/json; charset=utf-8'},
  );

  http.Response _error(int status, String code, [Json? details]) => _json(status, {
    'error': {'code': code, 'message': 'fake api: $code', 'details': ?details},
  });

  String? _userOf(http.Request request) {
    if (sessionRevoked) return null;
    final header = request.headers['authorization'] ?? '';
    return header.startsWith('Bearer ') ? _tokens[header.substring(7)] : null;
  }

  Future<http.Response> _handle(http.Request request) async {
    requests.add(request);
    if (offline) throw http.ClientException('sem rede', request.url);
    final path = request.url.path;
    final route = '${request.method} $path';
    if (notImplemented.contains(route)) return _error(501, 'not_implemented');
    final body = request.body.isEmpty ? <String, dynamic>{} : (jsonDecode(request.body) as Map).cast<String, dynamic>();

    if (route == 'GET /v1/content/trail') return _json(200, trail);
    if (route == 'GET /v1/content/roadmap') return _json(200, roadmap);
    if (request.method == 'GET' && path.startsWith('/v1/content/lessons/')) {
      final lesson = lessons[path.split('/').last];
      return lesson == null ? _error(404, 'not_found') : _json(200, lesson);
    }
    if (route == 'GET /v1/content/openings') {
      return _json(200, {
        'openings': [
          for (final opening in openings)
            {
              'id': opening['id'],
              'name': opening['name'],
              'color': opening['color'],
              'level': opening['level'],
              'variations': [
                for (final variation in opening['variations'] as List) {'id': variation['id'], 'name': variation['name']},
              ],
            },
        ],
      });
    }
    if (request.method == 'GET' && path.startsWith('/v1/content/openings/')) {
      final id = path.split('/').last;
      final found = openings.where((opening) => opening['id'] == id);
      return found.isEmpty ? _error(404, 'not_found') : _json(200, found.first);
    }
    if (route == 'GET /v1/puzzles/next') {
      final exclude = (request.url.queryParameters['exclude'] ?? '').split(',').toSet();
      return _json(200, {
        'puzzles': [
          for (final puzzle in puzzles)
            if (!exclude.contains(puzzle['id'])) puzzle,
        ],
      });
    }
    if (route == 'POST /v1/auth/signup') {
      final email = (body['email'] as String).toLowerCase();
      if (body['age13'] != true || (body['password'] as String).length < 8) return _error(400, 'validation_error');
      if (accounts.containsKey(email)) return _error(422, 'signup_failed');
      accounts[email] = body['password'] as String;
      _tokens['token-$email'] = email;
      return _json(201, sessionFor(email, 'token-$email'));
    }
    if (route == 'POST /v1/auth/login') {
      final email = (body['email'] as String).toLowerCase();
      if (accounts[email] != body['password']) return _error(401, 'invalid_credentials');
      _tokens['token-$email'] = email;
      return _json(200, sessionFor(email, 'token-$email'));
    }

    final email = _userOf(request);
    if (email == null) return _error(401, 'invalid_token');
    if (route == 'POST /v1/auth/logout') return http.Response('', 204);
    if (route == 'GET /v1/me') {
      return _json(200, {
        'user': {
          'id': userIdOf(email),
          'email': email,
          'createdAt': '2026-12-01T10:00:00.000Z',
          'hasPassword': true,
          'google': false,
        },
      });
    }
    if (route == 'POST /v1/sync') {
      syncBodies.add(body);
      final sent = [for (final event in body['events'] as List) (event as Map).cast<String, dynamic>()];
      final known = {for (final event in events) event['id']};
      final fresh = [
        for (final event in sent)
          if (!known.contains(event['id'])) event,
      ];
      events.addAll(fresh);
      final next = onSync?.call(fresh);
      if (next != null) snapshot = next;
      if (lostSyncResponses > 0) {
        lostSyncResponses--;
        throw http.ClientException('a resposta se perdeu', request.url);
      }
      return _json(200, {
        'accepted': [for (final event in sent) event['id']],
        'rejected': <Json>[],
        'state': {
          'schema': 1,
          'events': events.length,
          'activeDates': <String>[],
          'lessons': <String, dynamic>{},
          'puzzles': {'rating': 600, 'solved': <String, dynamic>{}, 'gainByDate': <String, dynamic>{}, 'last': null},
          'openings': <String, dynamic>{},
          'games': {'played': 0, 'wins': 0, 'draws': 0, 'losses': 0, 'finished': <String>[]},
        },
        'snapshot': snapshot,
      });
    }
    if (route == 'GET /v1/me/game') return _json(200, {'game': game});
    if (route == 'PUT /v1/me/game') {
      final current = game;
      final applied = current == null || (body['updatedAt'] as String).compareTo(current['updatedAt'] as String) > 0;
      if (applied) game = body;
      return _json(200, {'game': game, 'applied': applied});
    }
    return _error(404, 'not_found');
  }
}
