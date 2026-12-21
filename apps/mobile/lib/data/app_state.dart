import 'dart:async';
import 'dart:convert';
import 'dart:math';

import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../api/api_client.dart';
import '../api/models.dart';
import 'content_repo.dart';
import 'device.dart';
import 'events.dart';
import 'lesson_overlay.dart';
import 'outbox.dart';

enum SessionStatus { loading, signedOut, signedIn }

/// O que o app sabe: a sessão, o snapshot que o servidor devolveu e a fila de eventos.
///
/// O app é fino: não calcula progresso. Cada atividade vira um evento gravado no aparelho
/// (N2), o sync envia a fila e o snapshot da resposta é o que as telas mostram.
class AppState extends ChangeNotifier {
  AppState({
    required this.api,
    required this.prefs,
    DateTime Function()? clock,
    Random? random,
    Future<String> Function(DateTime now)? timeZone,
  }) : _clock = clock ?? DateTime.now,
       _random = random ?? Random.secure(),
       _timeZone = timeZone ?? deviceTimeZone,
       content = ContentRepo(api, prefs);

  static const _sessionKey = 'pawnly.session';
  static String _snapshotKey(String userId) => 'pawnly.snapshot.$userId';
  static String _gameKey(String userId) => 'pawnly.game.$userId';
  static String _puzzlesKey(String userId) => 'pawnly.puzzles.$userId';
  static String _puzzleHelpKey(String userId) => 'pawnly.puzzleHelp.$userId';

  final ApiClient api;
  final SharedPreferences prefs;
  final ContentRepo content;
  final DateTime Function() _clock;
  final Random _random;
  final Future<String> Function(DateTime now) _timeZone;

  SessionStatus status = SessionStatus.loading;
  Session? session;

  Snapshot? _snapshot;

  /// O último progresso que o servidor devolveu, visto no dia de hoje, ou `null` antes do
  /// primeiro sync.
  Snapshot? get snapshot =>
      _snapshot?.asOf(localDateOf(_clock()), [for (final event in pendingEvents) event.localDate]);

  /// A sessão venceu ou foi encerrada: a tela de entrar avisa.
  bool sessionExpired = false;

  /// O último sync não chegou ao servidor: o app está sem rede.
  bool offline = false;

  Outbox? _outbox;
  Future<bool>? _running;
  Future<bool>? _queued;

  DateTime now() => _clock();
  Random get random => _random;

  /// Quantas atividades esperam a rede para ir ao servidor.
  int get pendingCount => _outbox?.pendingCount ?? 0;
  List<PawnlyEvent> get pendingEvents => _outbox?.pending ?? const [];

  /// Abre o app: recupera a sessão e o último snapshot guardados e tenta sincronizar.
  Future<void> restore() async {
    final stored = prefs.getString(_sessionKey);
    if (stored == null) {
      status = SessionStatus.signedOut;
      notifyListeners();
      return;
    }
    _open(Session.fromJson((jsonDecode(stored) as Map).cast<String, dynamic>()));
    notifyListeners();
    await sync();
  }

  void _open(Session value) {
    session = value;
    api.token = value.token;
    _outbox = Outbox(prefs, value.userId);
    final saved = prefs.getString(_snapshotKey(value.userId));
    _snapshot = saved == null ? null : Snapshot.fromJson((jsonDecode(saved) as Map).cast<String, dynamic>());
    status = SessionStatus.signedIn;
    sessionExpired = false;
  }

  Future<void> _enter(Session value) async {
    await prefs.setString(_sessionKey, jsonEncode(value.toJson()));
    _open(value);
    notifyListeners();
    await sync();
  }

  /// Entra com e-mail e senha. Erros saem como [ApiException] ou [NetworkException].
  Future<void> signIn({required String email, required String password}) async =>
      _enter(await api.login(email: email, password: password));

  /// Cria a conta e já entra.
  Future<void> signUp({required String email, required String password}) async =>
      _enter(await api.signup(email: email, password: password));

  /// Envia a fila e troca o snapshot pelo do servidor. Devolve `true` se o servidor respondeu.
  ///
  /// Roda um sync por vez. Um pedido feito durante um sync em curso vira mais uma rodada logo
  /// depois dele, para levar o que entrou na fila nesse meio tempo.
  Future<bool> sync() {
    final running = _running;
    if (running == null) return _running = _sync().whenComplete(() => _running = null);
    return _queued ??= running.then((_) => true, onError: (_) => false).then((_) {
      _queued = null;
      return sync();
    });
  }

  Future<bool> _sync() async {
    final current = session;
    final outbox = _outbox;
    if (current == null || outbox == null) return false;
    try {
      final tz = await _timeZone(_clock());
      while (true) {
        final batch = outbox.pending.take(kSyncMaxEvents).toList();
        final result = await api.sync(tz: tz, events: batch);
        if (session?.userId != current.userId) return false;
        await outbox.settle(accepted: result.accepted, rejected: result.rejected);
        _snapshot = result.snapshot;
        await prefs.setString(_snapshotKey(current.userId), jsonEncode(result.snapshot.toJson()));
        final settled = result.accepted.length + result.rejected.length;
        if (batch.isEmpty || settled == 0 || outbox.pendingCount == 0) break;
      }
      offline = false;
      // O roteiro fica no aparelho assim que há rede, para abrir sem ela (RGM-08).
      unawaited(content.roadmap().then<void>((_) {}, onError: (_) {}));
      notifyListeners();
      return true;
    } on ApiException catch (error) {
      if (error.status == 401) {
        await _expire();
      } else {
        offline = true;
        notifyListeners();
      }
      return false;
    } catch (_) {
      // Sem rede, tempo esgotado ou resposta fora do contrato: a fila fica como está.
      offline = true;
      notifyListeners();
      return false;
    }
  }

  /// Registra uma atividade: grava o evento no aparelho (N2) e dispara o sync sem esperar por
  /// ele. Quando termina, o evento já está guardado; o snapshot novo chega pela notificação.
  Future<PawnlyEvent> record(String kind, Json payload) async {
    final outbox = _outbox;
    if (outbox == null) throw StateError('sem conta aberta');
    final instant = _clock();
    final event = newEvent(kind, payload, now: instant, tz: await _timeZone(instant), random: _random);
    await outbox.add(event);
    notifyListeners();
    unawaited(sync());
    return event;
  }

  /// `true` enquanto o evento ainda espera o servidor.
  bool isPending(String eventId) => pendingEvents.any((event) => event.id == eventId);

  /// O estado de cada lição, já com o que espera na fila do aparelho.
  /// As posições cujo prazo venceu, sem as que já foram revistas e esperam o sync.
  List<ReviewItem> get reviewDue {
    final today = localDateOf(_clock());
    final solved = {
      for (final event in pendingEvents)
        if (event.kind == EventKinds.reviewSolved) event.payload['key'] as String,
    };
    return [
      for (final item in snapshot?.review ?? const <ReviewItem>[])
        if (item.due.compareTo(today) <= 0 && !solved.contains(item.key)) item,
    ];
  }

  /// O lance do dia de hoje já foi resolvido, no servidor ou ainda na fila.
  bool get dailyDone {
    final today = localDateOf(_clock());
    return (snapshot?.dailyDone ?? false) ||
        pendingEvents.any((event) => event.kind == EventKinds.dailySolved && event.localDate == today);
  }

  /// As metas marcadas à mão e o rating do roteiro, já com o que espera na fila (RGM-06).
  ({Set<String> goals, int? rating}) get roadmapMarks {
    final goals = {...?snapshot?.roadmapGoals};
    var rating = snapshot?.roadmapRating;
    for (final event in pendingEvents) {
      if (event.kind == EventKinds.roadmapGoalMarked) {
        final id = event.payload['goalId'] as String;
        event.payload['done'] as bool ? goals.add(id) : goals.remove(id);
      } else if (event.kind == EventKinds.roadmapRatingSet) {
        final value = event.payload['rating'] as int;
        rating = value == 0 ? null : value;
      }
    }
    return (goals: goals, rating: rating);
  }

  Map<String, LessonItem> lessonItems(TrailView trail) => lessonItemsWithPending(trail, snapshot, pendingEvents);

  /// Sessão vencida ou encerrada (401): apaga só o token. A fila e o snapshot ficam no
  /// aparelho e o sync retoma quando a pessoa entrar de novo na mesma conta.
  Future<void> _expire() async {
    await prefs.remove(_sessionKey);
    api.token = null;
    session = null;
    _outbox = null;
    _snapshot = null;
    status = SessionStatus.signedOut;
    sessionExpired = true;
    notifyListeners();
  }

  /// Sai da conta. Sincroniza antes; se ainda houver atividade não enviada e [discardPending]
  /// for `false`, não sai e devolve quantas seriam apagadas (DA-07).
  Future<int> signOut({bool discardPending = false}) async {
    final current = session;
    final outbox = _outbox;
    if (current == null || outbox == null) return 0;
    await sync();
    if (session == null) return 0;
    final waiting = outbox.pendingCount;
    if (waiting > 0 && !discardPending) return waiting;
    try {
      await api.logout();
    } catch (_) {
      // Sem rede, o token deixa de existir só neste aparelho; no servidor ele vence sozinho.
    }
    await outbox.clear();
    await prefs.remove(_sessionKey);
    await prefs.remove(_snapshotKey(current.userId));
    await prefs.remove(_gameKey(current.userId));
    await prefs.remove(_puzzlesKey(current.userId));
    await prefs.remove(_puzzleHelpKey(current.userId));
    api.token = null;
    session = null;
    _outbox = null;
    _snapshot = null;
    status = SessionStatus.signedOut;
    notifyListeners();
    return 0;
  }

  // ---- documentos do aparelho, por conta ----

  /// A partida guardada neste aparelho (PLY-08).
  GameDoc? get localGame {
    final current = session;
    final saved = current == null ? null : prefs.getString(_gameKey(current.userId));
    return saved == null ? null : GameDoc.fromJson((jsonDecode(saved) as Map).cast<String, dynamic>());
  }

  /// Guarda a partida no aparelho e, se der, na conta (DA-22). A cópia do aparelho vem primeiro.
  Future<void> saveGame(GameDoc doc) async {
    final current = session;
    if (current == null) return;
    await prefs.setString(_gameKey(current.userId), jsonEncode(doc.toJson()));
    unawaited(api.putGame(doc).then<void>((_) {}, onError: (_) {}));
  }

  /// A partida mais nova entre a do aparelho e a da conta.
  Future<GameDoc?> loadGame() async {
    final local = localGame;
    try {
      final remote = await api.getGame();
      if (remote != null && (local == null || remote.updatedAt.compareTo(local.updatedAt) > 0)) {
        final current = session;
        if (current != null) await prefs.setString(_gameKey(current.userId), jsonEncode(remote.toJson()));
        return remote;
      }
    } catch (_) {
      // Sem rede ou sem a rota: vale a cópia do aparelho.
    }
    return local;
  }

  /// O lote de quebra-cabeças baixado (até 20), para resolver sem rede.
  List<Puzzle> get puzzleBatch {
    final current = session;
    final saved = current == null ? null : prefs.getString(_puzzlesKey(current.userId));
    if (saved == null) return const [];
    return [for (final item in jsonDecode(saved) as List) Puzzle.fromJson((item as Map).cast<String, dynamic>())];
  }

  Future<void> savePuzzleBatch(List<Puzzle> batch) async {
    final current = session;
    if (current == null) return;
    await prefs.setString(_puzzlesKey(current.userId), jsonEncode([for (final puzzle in batch) puzzle.toJson()]));
  }

  // ---- ajuda usada nos quebra-cabeças ainda abertos ----

  Json get _puzzleHelps {
    final current = session;
    final saved = current == null ? null : prefs.getString(_puzzleHelpKey(current.userId));
    return saved == null ? <String, dynamic>{} : (jsonDecode(saved) as Map).cast<String, dynamic>();
  }

  /// Erros (PUZ-03) e dica (PUZ-04) do quebra-cabeça ainda não resolvido.
  ({int misses, bool hintUsed}) puzzleHelp(String puzzleId) {
    final help = _puzzleHelps[puzzleId] as Map?;
    return (misses: help?['misses'] as int? ?? 0, hintUsed: help?['hintUsed'] as bool? ?? false);
  }

  /// Guarda a ajuda até o quebra-cabeça ser resolvido, para reabrir não apagar; [help] nulo esquece.
  Future<void> savePuzzleHelp(String puzzleId, ({int misses, bool hintUsed})? help) async {
    final current = session;
    if (current == null) return;
    final helps = _puzzleHelps..remove(puzzleId);
    if (help != null) helps[puzzleId] = {'misses': help.misses, 'hintUsed': help.hintUsed};
    await prefs.setString(_puzzleHelpKey(current.userId), jsonEncode(helps));
  }
}
