import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

import '../api/models.dart';

/// A fila de eventos do aparelho, em `shared_preferences`, uma por conta.
///
/// Todo evento é gravado aqui antes de a tela contar a atividade (N2). Sem rede ele espera;
/// só sai quando o servidor devolve o id em `accepted`. Reenviar é seguro: o servidor ignora
/// id repetido (PRG-06).
class Outbox {
  Outbox(this._prefs, this.userId);

  final SharedPreferences _prefs;
  final String userId;

  static String keyOf(String userId) => 'pawnly.outbox.$userId';
  String get _key => keyOf(userId);

  List<Json> _read() => [
    for (final line in _prefs.getStringList(_key) ?? const <String>[]) (jsonDecode(line) as Map).cast<String, dynamic>(),
  ];

  Future<void> _write(List<Json> entries) async {
    final saved = await _prefs.setStringList(_key, [for (final entry in entries) jsonEncode(entry)]);
    if (!saved) throw StateError('não foi possível guardar o evento no aparelho');
  }

  /// Os eventos que ainda esperam o servidor, na ordem em que aconteceram.
  List<PawnlyEvent> get pending => [
    for (final entry in _read())
      if (entry['rejected'] == null) PawnlyEvent.fromJson((entry['event'] as Map).cast<String, dynamic>()),
  ];

  /// Os eventos que o servidor recusou: ficam no aparelho e não são reenviados.
  List<PawnlyEvent> get rejected => [
    for (final entry in _read())
      if (entry['rejected'] != null) PawnlyEvent.fromJson((entry['event'] as Map).cast<String, dynamic>()),
  ];

  int get pendingCount => pending.length;

  /// Guarda o evento. Só termina depois de gravado no aparelho.
  Future<void> add(PawnlyEvent event) async {
    final entries = _read();
    if (entries.any((entry) => (entry['event'] as Map)['id'] == event.id)) return;
    await _write([...entries, {'event': event.toJson()}]);
  }

  /// Aplica a resposta do sync: tira os aceitos e marca os recusados.
  Future<void> settle({required Iterable<String> accepted, required Iterable<String> rejected}) async {
    final gone = accepted.toSet();
    final refused = rejected.toSet();
    final entries = [
      for (final entry in _read())
        if (!gone.contains((entry['event'] as Map)['id']))
          refused.contains((entry['event'] as Map)['id']) ? {...entry, 'rejected': 'invalid_event'} : entry,
    ];
    await _write(entries);
  }

  /// Apaga a fila desta conta (ao sair, depois da confirmação).
  Future<void> clear() => _prefs.remove(_key);
}
