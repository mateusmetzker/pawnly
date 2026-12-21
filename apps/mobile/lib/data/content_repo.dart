import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

import '../api/api_client.dart';
import '../api/models.dart';

/// O conteúdo (trilha, lições, aberturas) vindo de `/v1/content/*`, com uma cópia no aparelho:
/// sem rede, o que já foi aberto continua abrindo (spec, Q-D).
class ContentRepo {
  ContentRepo(this._api, this._prefs);

  final ApiClient _api;
  final SharedPreferences _prefs;
  final Map<String, Object> _memory = {};

  Future<T> _load<T extends Object>(String key, Future<Json> Function() fetch, T Function(Json json) decode) async {
    final known = _memory[key];
    if (known is T) return known;
    final store = 'pawnly.content.$key';
    T value;
    try {
      final json = await fetch();
      value = decode(json);
      await _prefs.setString(store, jsonEncode(json));
    } on NetworkException {
      final cached = _prefs.getString(store);
      if (cached == null) rethrow;
      value = decode((jsonDecode(cached) as Map).cast<String, dynamic>());
    }
    _memory[key] = value;
    return value;
  }

  Future<TrailView> trail() => _load('trail', _api.trailJson, TrailView.fromJson);

  Future<Roadmap> roadmap() => _load('roadmap', _api.roadmapJson, Roadmap.fromJson);

  Future<Lesson> lesson(String id) => _load('lesson.$id', () => _api.lessonJson(id), Lesson.fromJson);

  Future<List<OpeningSummary>> openings() async => (await _load(
    'openings',
    _api.openingsJson,
    (json) => _Openings([
      for (final item in json['openings'] as List) OpeningSummary.fromJson((item as Map).cast<String, dynamic>()),
    ]),
  )).items;

  Future<Opening> opening(String id) => _load('opening.$id', () => _api.openingJson(id), Opening.fromJson);

  /// Esquece o que está em memória, para "Tentar de novo" buscar de novo na rede.
  void forget() => _memory.clear();
}

class _Openings {
  const _Openings(this.items);
  final List<OpeningSummary> items;
}
