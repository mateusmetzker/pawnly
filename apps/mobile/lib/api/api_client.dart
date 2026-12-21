import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;

import 'models.dart';

/// Uma rota de `/v1` que o app usa. Um teste de paridade confere cada uma contra
/// `openapi/pawnly-v1.json`: método, caminho e se exige `Authorization: Bearer`.
class ApiRoute {
  const ApiRoute(this.method, this.path, {this.auth = false});

  final String method;

  /// Caminho no formato do OpenAPI, com `{param}`.
  final String path;
  final bool auth;
}

/// A mesma api da web e do PWA (API-01): um prefixo só, `/v1`.
abstract final class ApiRoutes {
  static const health = ApiRoute('GET', '/v1/health');
  static const contentTrail = ApiRoute('GET', '/v1/content/trail');
  static const contentLesson = ApiRoute('GET', '/v1/content/lessons/{id}');
  static const contentOpenings = ApiRoute('GET', '/v1/content/openings');
  static const contentOpening = ApiRoute('GET', '/v1/content/openings/{id}');
  static const contentRoadmap = ApiRoute('GET', '/v1/content/roadmap');
  static const puzzlesNext = ApiRoute('GET', '/v1/puzzles/next');
  static const authSignup = ApiRoute('POST', '/v1/auth/signup');
  static const authLogin = ApiRoute('POST', '/v1/auth/login');
  static const authLogout = ApiRoute('POST', '/v1/auth/logout', auth: true);
  static const me = ApiRoute('GET', '/v1/me', auth: true);
  static const sync = ApiRoute('POST', '/v1/sync', auth: true);
  static const meGameGet = ApiRoute('GET', '/v1/me/game', auth: true);
  static const meGamePut = ApiRoute('PUT', '/v1/me/game', auth: true);

  static const List<ApiRoute> all = [
    health,
    contentTrail,
    contentLesson,
    contentOpenings,
    contentOpening,
    contentRoadmap,
    puzzlesNext,
    authSignup,
    authLogin,
    authLogout,
    me,
    sync,
    meGameGet,
    meGamePut,
  ];
}

/// Os códigos de erro do contrato (`ErrorCode` no OpenAPI). A tela traduz pelo código.
const List<String> kApiErrorCodes = [
  'validation_error',
  'invalid_token',
  'invalid_credentials',
  'invalid_code',
  'signup_failed',
  'too_many_attempts',
  'not_found',
  'rate_limited',
  'unavailable',
  'internal',
  'not_implemented',
];

/// A api respondeu com erro: `{ "error": { "code", "message", "details"? } }`.
class ApiException implements Exception {
  const ApiException(this.status, this.code, this.message, [this.details = const {}]);

  final int status;
  final String code;

  /// Texto para quem desenvolve, em inglês. A tela não mostra.
  final String message;
  final Json details;

  @override
  String toString() => 'ApiException($status, $code, $message)';
}

/// O pedido não chegou à api ou a resposta não voltou: sem rede, tempo esgotado, corpo ilegível.
class NetworkException implements Exception {
  const NetworkException(this.cause);
  final Object cause;

  @override
  String toString() => 'NetworkException($cause)';
}

/// Limites do contrato que o app respeita antes de enviar.
const int kSyncMaxEvents = 200;
const int kPuzzleBatch = 20;
const int kPuzzleExcludeMax = 200;

/// Cliente da api `/v1`, escrito à mão sobre `package:http`.
class ApiClient {
  ApiClient({required String baseUrl, http.Client? httpClient, this.timeout = const Duration(seconds: 15)})
    : baseUrl = baseUrl.endsWith('/') ? baseUrl.substring(0, baseUrl.length - 1) : baseUrl,
      _http = httpClient ?? http.Client();

  final String baseUrl;
  final http.Client _http;
  final Duration timeout;

  /// O token da sessão. Com ele, as rotas protegidas mandam `Authorization: Bearer`.
  String? token;

  Uri uriOf(ApiRoute route, {Map<String, String> params = const {}, Map<String, String> query = const {}}) {
    var path = route.path;
    params.forEach((name, value) => path = path.replaceAll('{$name}', Uri.encodeComponent(value)));
    final uri = Uri.parse('$baseUrl$path');
    return query.isEmpty ? uri : uri.replace(queryParameters: query);
  }

  /// Faz o pedido e devolve o corpo JSON de sucesso, ou `null` quando a resposta não tem corpo (204).
  Future<Json?> send(
    ApiRoute route, {
    Map<String, String> params = const {},
    Map<String, String> query = const {},
    Json? body,
  }) async {
    final request = http.Request(route.method, uriOf(route, params: params, query: query));
    request.headers['accept'] = 'application/json';
    if (route.auth) {
      final current = token;
      if (current == null) throw const ApiException(401, 'invalid_token', 'no session token on this device');
      request.headers['authorization'] = 'Bearer $current';
    }
    if (body != null) {
      request.headers['content-type'] = 'application/json';
      request.body = jsonEncode(body);
    }
    final http.Response response;
    try {
      response = await http.Response.fromStream(await _http.send(request).timeout(timeout)).timeout(timeout);
    } on ApiException {
      rethrow;
    } catch (error) {
      throw NetworkException(error);
    }
    if (response.statusCode >= 200 && response.statusCode < 300) {
      if (response.statusCode == 204 || response.bodyBytes.isEmpty) return null;
      try {
        return (jsonDecode(utf8.decode(response.bodyBytes)) as Map).cast<String, dynamic>();
      } catch (error) {
        throw NetworkException(error);
      }
    }
    throw _errorOf(response);
  }

  ApiException _errorOf(http.Response response) {
    try {
      final error = ((jsonDecode(utf8.decode(response.bodyBytes)) as Map)['error'] as Map).cast<String, dynamic>();
      final details = error['details'];
      return ApiException(
        response.statusCode,
        error['code'] as String,
        (error['message'] as String?) ?? '',
        details is Map ? details.cast<String, dynamic>() : const {},
      );
    } catch (_) {
      // Resposta de erro que não veio da api (um proxy no caminho, por exemplo).
      return ApiException(response.statusCode, response.statusCode >= 500 ? 'unavailable' : 'internal', 'unreadable error body');
    }
  }

  Future<Json> _json(
    ApiRoute route, {
    Map<String, String> params = const {},
    Map<String, String> query = const {},
    Json? body,
  }) async {
    final json = await send(route, params: params, query: query, body: body);
    if (json == null) throw const NetworkException('empty body');
    return json;
  }

  Future<Json> health() => _json(ApiRoutes.health);

  // ---- conteúdo ----

  Future<Json> trailJson() => _json(ApiRoutes.contentTrail);
  Future<Json> lessonJson(String id) => _json(ApiRoutes.contentLesson, params: {'id': id});
  Future<Json> roadmapJson() => _json(ApiRoutes.contentRoadmap);
  Future<Json> openingsJson() => _json(ApiRoutes.contentOpenings);
  Future<Json> openingJson(String id) => _json(ApiRoutes.contentOpening, params: {'id': id});

  /// Um lote de quebra-cabeças a até 100 pontos de [rating] (PUZ-05). [exclude] leva os ids já
  /// resolvidos; o contrato aceita até 200, então vão os mais recentes.
  Future<List<Puzzle>> nextPuzzles({required int rating, int count = kPuzzleBatch, List<String> exclude = const []}) async {
    final recent = exclude.length > kPuzzleExcludeMax ? exclude.sublist(exclude.length - kPuzzleExcludeMax) : exclude;
    final json = await _json(
      ApiRoutes.puzzlesNext,
      query: {
        'rating': '${rating.clamp(600, 2000)}',
        'count': '$count',
        if (recent.isNotEmpty) 'exclude': recent.join(','),
      },
    );
    return [for (final item in json['puzzles'] as List) Puzzle.fromJson((item as Map).cast<String, dynamic>())];
  }

  // ---- conta ----

  /// Cria a conta e já entra. `age13: true` é o "Tenho 13 anos ou mais" marcado (DA-05).
  Future<Session> signup({required String email, required String password}) async =>
      Session.fromJson(await _json(ApiRoutes.authSignup, body: {'email': email, 'password': password, 'age13': true}));

  Future<Session> login({required String email, required String password}) async =>
      Session.fromJson(await _json(ApiRoutes.authLogin, body: {'email': email, 'password': password}));

  Future<void> logout() => send(ApiRoutes.authLogout);

  Future<Account> me() async => Account.fromJson(await _json(ApiRoutes.me));

  // ---- sync e partida ----

  /// Envia eventos (0 a 200) e recebe o progresso recalculado pelo servidor.
  Future<SyncResult> sync({required String tz, required List<PawnlyEvent> events}) async {
    assert(events.length <= kSyncMaxEvents);
    return SyncResult.fromJson(
      await _json(ApiRoutes.sync, body: {'tz': tz, 'events': [for (final event in events) event.toJson()]}),
    );
  }

  Future<GameDoc?> getGame() async {
    final game = (await _json(ApiRoutes.meGameGet))['game'];
    return game == null ? null : GameDoc.fromJson((game as Map).cast<String, dynamic>());
  }

  /// Guarda a partida se for mais nova que a guardada; devolve a que ficou no servidor.
  Future<GameDoc> putGame(GameDoc doc) async =>
      GameDoc.fromJson(((await _json(ApiRoutes.meGamePut, body: doc.toJson()))['game'] as Map).cast<String, dynamic>());

  void close() => _http.close();
}
