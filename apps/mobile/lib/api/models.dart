/// Os tipos do contrato `/v1` que o app lê e escreve, com os mesmos nomes de campo de
/// `openapi/pawnly-v1.json`. O app é fino: não calcula progresso, mostra o [Snapshot] do servidor.
library;

import '../aula/roteiro.dart';

typedef Json = Map<String, dynamic>;

List<T> _list<T>(Object? value, T Function(Json item) decode) =>
    [for (final item in value as List) decode((item as Map).cast<String, dynamic>())];

List<String> _strings(Object? value) => [for (final item in value as List) item as String];

Json _map(Object? value) => (value as Map).cast<String, dynamic>();

/// `Session`: o token opaco vai em `Authorization: Bearer` e vale 30 dias.
class Session {
  const Session({required this.token, required this.expiresAt, required this.userId, required this.email});

  factory Session.fromJson(Json json) {
    final user = _map(json['user']);
    return Session(
      token: json['token'] as String,
      expiresAt: json['expiresAt'] as String,
      userId: user['id'] as String,
      email: user['email'] as String,
    );
  }

  final String token;
  final String expiresAt;
  final String userId;
  final String email;

  Json toJson() => {
    'token': token,
    'expiresAt': expiresAt,
    'user': {'id': userId, 'email': email},
  };
}

/// `MeResponse.user`.
class Account {
  const Account({required this.id, required this.email, required this.createdAt});

  factory Account.fromJson(Json json) {
    final user = _map(json['user']);
    return Account(id: user['id'] as String, email: user['email'] as String, createdAt: user['createdAt'] as String);
  }

  final String id;
  final String email;
  final String createdAt;
}

class WeekDay {
  const WeekDay({required this.date, required this.active, required this.today});
  final String date;
  final bool active;
  final bool today;
}

class CalendarDay {
  const CalendarDay({required this.date, required this.active});
  final String date;
  final bool active;
}

class TrailLevelProgress {
  const TrailLevelProgress({required this.id, required this.done, required this.total, required this.complete});
  final String id;
  final int done;
  final int total;
  final bool complete;
}

/// O estado de uma lição no snapshot: `locked`, `available` ou `done`.
class LessonItem {
  const LessonItem({required this.state, required this.step, required this.requires});
  final String state;

  /// Passo em que a lição recomeça (LES-07).
  final int step;

  /// A lição que precisa ser concluída antes, quando `state` é `locked` (LES-06).
  final String? requires;

  bool get done => state == 'done';
  bool get locked => state == 'locked';
}

class OpeningProgress {
  const OpeningProgress({required this.seen, required this.total, required this.last});
  final List<String> seen;
  final int total;
  final String? last;
}

class PuzzleLast {
  const PuzzleLast({required this.puzzleId, required this.delta});
  final String puzzleId;
  final int delta;
}

/// Uma posição em revisão (CLB-09).
class ReviewItem {
  const ReviewItem({required this.key, required this.fen, required this.expected, required this.due});
  final String key;
  final String fen;
  final List<String> expected;
  final String due;
}

/// `Snapshot`: o progresso pronto para a tela, calculado pelo servidor a cada sync.
class Snapshot {
  const Snapshot._({
    required this.raw,
    required this.today,
    required this.streakCurrent,
    required this.streakBest,
    required this.activeToday,
    required this.week,
    required this.calendar,
    required this.level,
    required this.lessonsDone,
    required this.lessonsTotal,
    required this.nextLesson,
    required this.lessonLevels,
    required this.lessonItems,
    required this.puzzleRating,
    required this.puzzlesSolved,
    required this.puzzleWeekGain,
    required this.lastPuzzle,
    required this.solvedIds,
    required this.openingsSeen,
    required this.openingsTotal,
    required this.openingItems,
    required this.gamesPlayed,
    required this.gamesWon,
    required this.gamesDrawn,
    required this.gamesLost,
    this.review = const [],
    this.dailyDone = false,
    this.roadmapGoals = const [],
    this.roadmapRating,
  });

  /// Lê o corpo inteiro de uma vez: um corpo fora do contrato falha aqui, não no meio de uma tela.
  factory Snapshot.fromJson(Json json) {
    final streak = _map(json['streak']);
    final lessons = _map(json['lessons']);
    final puzzles = _map(json['puzzles']);
    final openings = _map(json['openings']);
    final games = _map(json['games']);
    final last = puzzles['last'];
    return Snapshot._(
      raw: json,
      today: json['today'] as String,
      streakCurrent: streak['current'] as int,
      streakBest: streak['best'] as int,
      activeToday: streak['activeToday'] as bool,
      week: _list(
        json['week'],
        (day) => WeekDay(date: day['date'] as String, active: day['active'] as bool, today: day['today'] as bool),
      ),
      calendar: _list(
        json['calendar'],
        (day) => CalendarDay(date: day['date'] as String, active: day['active'] as bool),
      ),
      level: json['level'] as int,
      lessonsDone: lessons['done'] as int,
      lessonsTotal: lessons['total'] as int,
      nextLesson: lessons['next'] as String?,
      lessonLevels: _list(
        lessons['levels'],
        (level) => TrailLevelProgress(
          id: level['id'] as String,
          done: level['done'] as int,
          total: level['total'] as int,
          complete: level['complete'] as bool,
        ),
      ),
      lessonItems: _map(lessons['items']).map((id, value) {
        final item = _map(value);
        return MapEntry(
          id,
          LessonItem(state: item['state'] as String, step: item['step'] as int, requires: item['requires'] as String?),
        );
      }),
      puzzleRating: puzzles['rating'] as int,
      puzzlesSolved: puzzles['solved'] as int,
      puzzleWeekGain: puzzles['weekGain'] as int,
      lastPuzzle: last == null
          ? null
          : PuzzleLast(puzzleId: _map(last)['puzzleId'] as String, delta: _map(last)['delta'] as int),
      solvedIds: _strings(puzzles['solvedIds']),
      openingsSeen: openings['seen'] as int,
      openingsTotal: openings['total'] as int,
      openingItems: _map(openings['items']).map((id, value) {
        final item = _map(value);
        return MapEntry(
          id,
          OpeningProgress(seen: _strings(item['seen']), total: item['total'] as int, last: item['last'] as String?),
        );
      }),
      gamesPlayed: games['played'] as int,
      gamesWon: games['wins'] as int,
      gamesDrawn: games['draws'] as int,
      gamesLost: games['losses'] as int,
      review: json['review'] == null
          ? const []
          : _list(
              json['review'],
              (item) => ReviewItem(
                key: item['key'] as String,
                fen: item['fen'] as String,
                expected: _strings(item['expected']),
                due: item['due'] as String,
              ),
            ),
      dailyDone: json['daily'] != null && _map(json['daily'])['done'] as bool,
      roadmapGoals: json['roadmap'] == null ? const [] : _strings(_map(json['roadmap'])['goals']),
      roadmapRating: json['roadmap'] == null ? null : _map(json['roadmap'])['rating'] as int?,
    );
  }

  /// O corpo como veio, para guardar no aparelho.
  final Json raw;

  final String today;
  final int streakCurrent;
  final int streakBest;
  final bool activeToday;

  /// 7 dias, de segunda a domingo.
  final List<WeekDay> week;

  /// 35 dias, do mais antigo até hoje.
  final List<CalendarDay> calendar;

  /// Nível da pessoa, de 1 a 8.
  final int level;
  final int lessonsDone;
  final int lessonsTotal;

  /// A primeira lição disponível na ordem da trilha, ou `null` com tudo concluído.
  final String? nextLesson;
  final List<TrailLevelProgress> lessonLevels;
  final Map<String, LessonItem> lessonItems;
  final int puzzleRating;
  final int puzzlesSolved;
  final int puzzleWeekGain;
  final PuzzleLast? lastPuzzle;
  final List<String> solvedIds;
  final int openingsSeen;
  final int openingsTotal;
  final Map<String, OpeningProgress> openingItems;
  final int gamesPlayed;
  final int gamesWon;
  final int gamesDrawn;
  final List<ReviewItem> review;
  final bool dailyDone;

  /// Metas do roteiro marcadas à mão e o rating declarado.
  final List<String> roadmapGoals;
  final int? roadmapRating;
  final int gamesLost;

  Json toJson() => raw;

  /// O snapshot visto no dia [day] do aparelho. O que ficou guardado vale para o dia em que o
  /// servidor o calculou: sem rede, um dia depois a sequência, "hoje" e a semana precisam andar
  /// (PRG-03). [pendingDates] são os dias das atividades que ainda esperam na fila.
  Snapshot asOf(String day, Iterable<String> pendingDates) {
    if (day.compareTo(today) <= 0) return this;
    DateTime parse(String date) => DateTime.parse('${date}T00:00:00Z');
    String format(DateTime date) => date.toIso8601String().substring(0, 10);
    String add(String date, int days) => format(parse(date).add(Duration(days: days)));
    String mondayOf(String date) => add(date, 1 - parse(date).weekday);

    final active = {
      for (final entry in calendar)
        if (entry.active) entry.date,
    };
    var last = active.isEmpty ? null : active.reduce((a, b) => a.compareTo(b) > 0 ? a : b);
    var streak = last == null ? 0 : streakCurrent;
    var best = streakBest;
    for (final date in pendingDates.toSet().toList()..sort()) {
      if (date.compareTo(day) > 0 || (last != null && date.compareTo(last) <= 0)) continue;
      streak = last != null && date == add(last, 1) ? streak + 1 : 1;
      if (streak > best) best = streak;
      last = date;
      active.add(date);
    }
    // Um dia inteiro sem atividade zera; o dia de hoje ainda não acabou.
    if (last == null || last.compareTo(add(day, -1)) < 0) streak = 0;
    final monday = mondayOf(day);

    return Snapshot._(
      raw: raw,
      today: day,
      streakCurrent: streak,
      streakBest: best,
      activeToday: active.contains(day),
      week: [
        for (var i = 0; i < 7; i++)
          WeekDay(date: add(monday, i), active: active.contains(add(monday, i)), today: add(monday, i) == day),
      ],
      calendar: [
        for (var i = 34; i >= 0; i--) CalendarDay(date: add(day, -i), active: active.contains(add(day, -i))),
      ],
      level: level,
      lessonsDone: lessonsDone,
      lessonsTotal: lessonsTotal,
      nextLesson: nextLesson,
      lessonLevels: lessonLevels,
      lessonItems: lessonItems,
      puzzleRating: puzzleRating,
      puzzlesSolved: puzzlesSolved,
      puzzleWeekGain: mondayOf(today) == monday ? puzzleWeekGain : 0,
      lastPuzzle: lastPuzzle,
      solvedIds: solvedIds,
      openingsSeen: openingsSeen,
      openingsTotal: openingsTotal,
      openingItems: openingItems,
      gamesPlayed: gamesPlayed,
      gamesWon: gamesWon,
      gamesDrawn: gamesDrawn,
      gamesLost: gamesLost,
      review: review,
      // O lance do dia é de cada dia: num dia novo ele está por fazer.
      dailyDone: false,
      roadmapGoals: roadmapGoals,
      roadmapRating: roadmapRating,
    );
  }

  /// Conta nova: nada feito ainda (MAS-08).
  bool get isEmpty =>
      streakBest == 0 && lessonsDone == 0 && puzzlesSolved == 0 && openingsSeen == 0 && gamesPlayed == 0;
}

class TrailLesson {
  const TrailLesson({
    required this.id,
    required this.title,
    required this.minutes,
    required this.icon,
    required this.steps,
  });

  factory TrailLesson.fromJson(Json json) => TrailLesson(
    id: json['id'] as String,
    title: json['title'] as String,
    minutes: json['minutes'] as int,
    icon: json['icon'] as String,
    steps: json['steps'] as int,
  );

  final String id;
  final String title;
  final int minutes;
  final String icon;

  /// Quantos passos a lição tem.
  final int steps;
}

class TrailLevel {
  const TrailLevel({required this.id, required this.title, required this.lessons});
  final String id;
  final String title;
  final List<TrailLesson> lessons;
}

/// `TrailView`: a trilha com o resumo de cada lição, na ordem do conteúdo.
class TrailView {
  const TrailView({required this.levels});

  factory TrailView.fromJson(Json json) => TrailView(
    levels: _list(
      json['levels'],
      (level) => TrailLevel(
        id: level['id'] as String,
        title: level['title'] as String,
        lessons: _list(level['lessons'], TrailLesson.fromJson),
      ),
    ),
  );

  final List<TrailLevel> levels;

  /// Todas as lições, na ordem da trilha.
  List<TrailLesson> get lessons => [for (final level in levels) ...level.lessons];
}

class LessonStep {
  const LessonStep({
    required this.fen,
    required this.instruction,
    required this.expected,
    required this.hint,
    required this.success,
    this.aula,
  });
  final String fen;
  final String instruction;

  /// Lances que concluem o passo, em UCI.
  final List<String> expected;
  final String hint;
  final String success;

  /// A aula animada do passo (AUL-01).
  final AulaPasso? aula;
}

class Lesson {
  const Lesson({required this.id, required this.title, required this.minutes, required this.icon, required this.steps});

  factory Lesson.fromJson(Json json) => Lesson(
    id: json['id'] as String,
    title: json['title'] as String,
    minutes: json['minutes'] as int,
    icon: json['icon'] as String,
    steps: _list(
      json['steps'],
      (step) => LessonStep(
        fen: step['fen'] as String,
        instruction: step['instruction'] as String,
        expected: _strings(step['expected']),
        hint: step['hint'] as String,
        success: step['success'] as String,
        aula: AulaPasso.fromJson(step['aula']),
      ),
    ),
  );

  final String id;
  final String title;
  final int minutes;
  final String icon;
  final List<LessonStep> steps;
}

class VariationName {
  const VariationName({required this.id, required this.name});
  final String id;
  final String name;
}

/// Um item de `OpeningList`.
class OpeningSummary {
  const OpeningSummary({
    required this.id,
    required this.name,
    required this.color,
    required this.level,
    required this.variations,
  });

  factory OpeningSummary.fromJson(Json json) => OpeningSummary(
    id: json['id'] as String,
    name: json['name'] as String,
    color: json['color'] as String,
    level: json['level'] as String,
    variations: _list(
      json['variations'],
      (variation) => VariationName(id: variation['id'] as String, name: variation['name'] as String),
    ),
  );

  final String id;
  final String name;

  /// A cor que a pessoa treina: `white` ou `black`.
  final String color;
  final String level;
  final List<VariationName> variations;
}

/// Um lance da linha, com a explicação no mesmo nó (N5).
class OpeningMove {
  const OpeningMove({required this.san, required this.why, required this.voz});

  /// SAN inglês (N, B, R, Q, K). A tela mostra com letras PT-BR.
  final String san;
  final String why;

  /// Nome do áudio gerado do `why`.
  final String voz;
}

/// O que a aula da variação fala fora dos lances: a abertura e as ideias-chave.
class AulaAbertura {
  const AulaAbertura({required this.abre, required this.ideias});

  factory AulaAbertura.fromJson(Object? value) {
    final json = _map(value);
    return AulaAbertura(
      abre: Fala.fromJson(json['abre']),
      ideias: [for (final fala in json['ideias'] as List) Fala.fromJson(fala)],
    );
  }

  final Fala abre;
  final List<Fala> ideias;
}

class OpeningVariation {
  const OpeningVariation({
    required this.id,
    required this.name,
    required this.weight,
    required this.tip,
    required this.keyIdeas,
    required this.line,
    required this.aula,
  });
  final AulaAbertura aula;
  final String id;
  final String name;
  final double weight;

  /// O que a variação tem de especial, para a frase do Pip (MAS-05).
  final String tip;
  final List<String> keyIdeas;

  /// Todos os lances, dos dois lados, desde a posição inicial.
  final List<OpeningMove> line;
}

class Opening {
  const Opening({
    required this.id,
    required this.name,
    required this.color,
    required this.level,
    required this.summary,
    required this.variations,
  });

  factory Opening.fromJson(Json json) => Opening(
    id: json['id'] as String,
    name: json['name'] as String,
    color: json['color'] as String,
    level: json['level'] as String,
    summary: json['summary'] as String,
    variations: _list(
      json['variations'],
      (variation) => OpeningVariation(
        id: variation['id'] as String,
        name: variation['name'] as String,
        weight: (variation['weight'] as num).toDouble(),
        tip: variation['tip'] as String,
        keyIdeas: _strings(variation['keyIdeas']),
        line: _list(
          variation['line'],
          (move) => OpeningMove(san: move['san'] as String, why: move['why'] as String, voz: move['voz'] as String),
        ),
        aula: AulaAbertura.fromJson(variation['aula']),
      ),
    ),
  );

  final String id;
  final String name;
  final String color;
  final String level;
  final String summary;
  final List<OpeningVariation> variations;
}

class Puzzle {
  const Puzzle({
    required this.id,
    required this.fen,
    required this.lastMove,
    required this.solution,
    required this.rating,
    required this.mateIn,
    required this.source,
    required this.license,
    required this.raw,
  });

  factory Puzzle.fromJson(Json json) {
    final goal = json['goal'];
    return Puzzle(
      id: json['id'] as String,
      fen: json['fen'] as String,
      lastMove: json['lastMove'] as String,
      solution: _strings(json['solution']),
      rating: json['rating'] as int,
      mateIn: goal == null ? null : _map(goal)['moves'] as int,
      source: json['source'] as String,
      license: json['license'] as String,
      raw: json,
    );
  }

  final String id;

  /// A posição que a pessoa vê, já com o lance do adversário aplicado.
  final String fen;

  /// O lance do adversário que levou a [fen].
  final String lastMove;

  /// Alterna pessoa, adversário, pessoa.
  final List<String> solution;
  final int rating;

  /// "Mate em N", quando o quebra-cabeça tem objetivo.
  final int? mateIn;
  final String source;
  final String license;
  final Json raw;

  Json toJson() => raw;
}

/// `GameDoc`: a partida contra o computador. A posição é refeita a partir de [moves].
class GameDoc {
  const GameDoc({
    required this.gameId,
    required this.status,
    required this.level,
    required this.humanColor,
    required this.allowTakeback,
    required this.moves,
    required this.updatedAt,
  });

  factory GameDoc.fromJson(Json json) => GameDoc(
    gameId: json['gameId'] as String,
    status: json['status'] as String,
    level: json['level'] as int,
    humanColor: json['humanColor'] as String,
    allowTakeback: json['allowTakeback'] as bool,
    moves: _strings(json['moves']),
    updatedAt: json['updatedAt'] as String,
  );

  final String gameId;

  /// `in_progress` ou `finished`.
  final String status;
  final int level;

  /// `white` ou `black`.
  final String humanColor;
  final bool allowTakeback;

  /// UCI desde a posição inicial.
  final List<String> moves;

  /// ISO 8601 em UTC, com milissegundos, do relógio do aparelho.
  final String updatedAt;

  bool get inProgress => status == 'in_progress';

  GameDoc copyWith({String? status, List<String>? moves, String? updatedAt}) => GameDoc(
    gameId: gameId,
    status: status ?? this.status,
    level: level,
    humanColor: humanColor,
    allowTakeback: allowTakeback,
    moves: moves ?? this.moves,
    updatedAt: updatedAt ?? this.updatedAt,
  );

  Json toJson() => {
    'gameId': gameId,
    'status': status,
    'level': level,
    'humanColor': humanColor,
    'allowTakeback': allowTakeback,
    'moves': moves,
    'updatedAt': updatedAt,
  };
}

/// `PawnlyEvent`: toda mudança de progresso, gerada e guardada primeiro no aparelho.
class PawnlyEvent {
  const PawnlyEvent({
    required this.id,
    required this.kind,
    required this.payload,
    required this.occurredAt,
    required this.localDate,
    required this.tz,
  });

  factory PawnlyEvent.fromJson(Json json) => PawnlyEvent(
    id: json['id'] as String,
    kind: json['kind'] as String,
    payload: _map(json['payload']),
    occurredAt: json['occurredAt'] as String,
    localDate: json['localDate'] as String,
    tz: json['tz'] as String,
  );

  /// UUID v4 em minúsculas: a chave da idempotência do sync (PRG-06).
  final String id;
  final String kind;
  final Json payload;

  /// ISO 8601 em UTC, com milissegundos.
  final String occurredAt;

  /// O dia no fuso do aparelho quando a atividade terminou. O servidor nunca o recalcula.
  final String localDate;
  final String tz;

  Json toJson() => {
    'id': id,
    'kind': kind,
    'payload': payload,
    'occurredAt': occurredAt,
    'localDate': localDate,
    'tz': tz,
  };
}

/// `SyncResponse`, sem o `state`: o app só mostra o snapshot.
class SyncResult {
  const SyncResult({required this.accepted, required this.rejected, required this.snapshot});

  factory SyncResult.fromJson(Json json) => SyncResult(
    accepted: _strings(json['accepted']),
    rejected: [for (final item in json['rejected'] as List) (item as Map)['id'] as String],
    snapshot: Snapshot.fromJson(_map(json['snapshot'])),
  );

  /// Ids gravados agora e os que o servidor já tinha.
  final List<String> accepted;
  final List<String> rejected;
  final Snapshot snapshot;
}

class RoadmapGoal {
  const RoadmapGoal({required this.id, required this.text, this.metric, this.target});
  final String id;
  final String text;
  final String? metric;
  final int? target;
}

class RoadmapPhase {
  const RoadmapPhase({
    required this.id,
    required this.title,
    required this.from,
    required this.to,
    required this.summary,
    required this.volume,
    required this.study,
    required this.inApp,
    required this.outside,
    required this.books,
    required this.goals,
  });

  factory RoadmapPhase.fromJson(Json json) => RoadmapPhase(
    id: json['id'] as String,
    title: json['title'] as String,
    from: json['from'] as int,
    to: json['to'] as int?,
    summary: json['summary'] as String,
    volume: json['volume'] as String,
    study: _strings(json['study']),
    inApp: _list(json['inApp'], (item) => (action: item['action'] as String, text: item['text'] as String)),
    outside: _strings(json['outside']),
    books: _list(json['books'], (item) => (title: item['title'] as String, author: item['author'] as String)),
    goals: _list(
      json['goals'],
      (goal) => RoadmapGoal(
        id: goal['id'] as String,
        text: goal['text'] as String,
        metric: goal['metric'] as String?,
        target: goal['target'] as int?,
      ),
    ),
  );

  final String id;
  final String title;
  final int from;
  final int? to;
  final String summary;
  final String volume;
  final List<String> study;
  final List<({String action, String text})> inApp;
  final List<String> outside;
  final List<({String title, String author})> books;
  final List<RoadmapGoal> goals;
}

/// `Roadmap`: o roteiro do zero a Grande Mestre, igual ao da web (RGM-01).
class Roadmap {
  const Roadmap({
    required this.checkedAt,
    required this.disclaimer,
    required this.ratingNote,
    required this.gmTitle,
    required this.gmCriteria,
    required this.gmNote,
    required this.gmSources,
    required this.phases,
  });

  factory Roadmap.fromJson(Json json) {
    final gm = _map(json['gm']);
    return Roadmap(
      checkedAt: json['checkedAt'] as String,
      disclaimer: json['disclaimer'] as String,
      ratingNote: json['ratingNote'] as String,
      gmTitle: gm['title'] as String,
      gmCriteria: _strings(gm['criteria']),
      gmNote: gm['note'] as String,
      gmSources: _list(gm['sources'], (item) => (label: item['label'] as String, url: item['url'] as String)),
      phases: _list(json['phases'], RoadmapPhase.fromJson),
    );
  }

  final String checkedAt;
  final String disclaimer;
  final String ratingNote;
  final String gmTitle;
  final List<String> gmCriteria;
  final String gmNote;
  final List<({String label, String url})> gmSources;
  final List<RoadmapPhase> phases;
}
