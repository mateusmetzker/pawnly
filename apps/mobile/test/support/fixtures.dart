import 'package:pawnly/api/models.dart';

/// Conteúdo e respostas de exemplo, no formato do contrato `/v1`.

Json lessonJson(String id, String title, {String icon = 'pawn'}) => {
  'id': id,
  'title': title,
  'minutes': 3,
  'icon': icon,
  'steps': [
    {
      'fen': '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1',
      'instruction': 'O peão anda para frente. Leve o peão de e2 para e4.',
      'expected': ['e2e4'],
      'hint': 'Toque no peão em e2 e depois na casa e4, duas casas à frente.',
      'success': 'Isso! No primeiro lance o peão pode andar duas casas.',
    },
    {
      'fen': '4k3/8/8/8/4P3/8/8/4K3 w - - 0 1',
      'instruction': 'Agora uma casa por vez. Avance o peão de e4 para e5.',
      'expected': ['e4e5'],
      'hint': 'O peão não volta nem anda de lado: leve de e4 para e5.',
      'success': 'Boa! Agora é uma casa por vez, sempre para frente.',
    },
    {
      'fen': '4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1',
      'instruction': 'O peão captura na diagonal. Capture o peão preto em d5.',
      'expected': ['e4d5'],
      'hint': 'Para capturar, o peão vai uma casa na diagonal: de e4 para d5.',
      'success': 'Muito bem, o peão captura na diagonal!',
    },
  ],
};

final Json trailJson = {
  'levels': [
    {
      'id': 'iniciante',
      'title': 'Iniciante',
      'lessons': [
        {'id': 'o-peao', 'title': 'O peão', 'minutes': 3, 'icon': 'pawn', 'steps': 3},
        {'id': 'o-cavalo', 'title': 'O cavalo', 'minutes': 4, 'icon': 'knight', 'steps': 3},
        {'id': 'o-xeque', 'title': 'O xeque', 'minutes': 5, 'icon': 'king', 'steps': 3},
      ],
    },
    {
      'id': 'intermediario',
      'title': 'Intermediário',
      'lessons': [
        {'id': 'garfo', 'title': 'Garfo de cavalo', 'minutes': 5, 'icon': 'target', 'steps': 3},
      ],
    },
    {'id': 'avancado', 'title': 'Avançado', 'lessons': <Json>[]},
  ],
};

Json _variation(String id, String name, double weight, String tip, List<List<String>> line) => {
  'id': id,
  'name': name,
  'weight': weight,
  'tip': tip,
  'keyIdeas': ['Desenvolver as peças menores cedo.', 'Disputar o centro com os peões.'],
  'reviewedBy': 'revisão automática',
  'line': [
    for (final move in line) {'san': move[0], 'why': move[1], 'voz': _voz(move[1])},
  ],
  'aula': {
    'abre': _fala('$name: $tip Veja a linha.'),
    'ideias': [_fala('Desenvolver as peças menores cedo.'), _fala('Disputar o centro com os peões.')],
  },
};

/// Um nome de áudio por texto, no formato do contrato.
String _voz(String texto) => texto.hashCode.toUnsigned(32).toRadixString(16).padLeft(12, '0');

Json _fala(String texto) => {'texto': texto, 'voz': _voz(texto), 'cenas': <Object>[]};

const List<List<String>> _italianStem = [
  ['e4', 'O peão do rei vai a e4, ocupa o centro e abre caminho para o bispo e a dama.'],
  ['e5', 'O peão preto responde em e5 e disputa o centro de igual para igual.'],
  ['Nf3', 'O cavalo vai a f3, ataca o peão de e5 e prepara o roque.'],
  ['Nc6', 'O cavalo de c6 defende o peão de e5 e desenvolve uma peça.'],
  ['Bc4', 'O bispo vai a c4 e mira f7, o ponto mais fraco das Pretas.'],
];

/// A Italiana com três variações. A primeira diferença entre elas é sempre um lance da CPU (DA-17).
final Json italianJson = {
  'id': 'italiana',
  'name': 'Abertura Italiana',
  'color': 'white',
  'level': 'Iniciante',
  'summary': 'Desenvolvimento rápido e pressão em f7.',
  'variations': [
    _variation('giuoco-piano', 'Giuoco Piano', 3, 'o caminho mais clássico.', [
      ..._italianStem,
      ['Bc5', 'O bispo vai a c5 e mira f2, o ponto mais fraco das Brancas.'],
      ['c3', 'O peão de c3 prepara o avanço d4 para tomar o centro.'],
      ['Nf6', 'O cavalo vai a f6 e ataca o peão de e4.'],
    ]),
    _variation('dois-cavalos', 'Dois Cavalos', 2, 'as Pretas contra-atacam cedo.', [
      ..._italianStem,
      ['Nf6', 'O cavalo vai a f6 e ataca o peão de e4 em vez de defender.'],
      ['d3', 'O peão de d3 protege e4 e mantém a posição sólida.'],
      ['Be7', 'O bispo vai a e7 e prepara o roque das Pretas.'],
    ]),
    _variation('hungara', 'Defesa Húngara', 1, 'uma defesa calma e sólida.', [
      ..._italianStem,
      ['Be7', 'O bispo vai a e7, uma casa modesta que evita ataques em f7.'],
      ['d4', 'O peão vai a d4 e abre o centro enquanto as Pretas estão passivas.'],
      ['d6', 'O peão de d6 sustenta e5 e libera o bispo de c8.'],
    ]),
  ],
};

/// Uma abertura de Pretas com uma variação só: a CPU, de Brancas, joga primeiro.
final Json caroKannJson = {
  'id': 'caro-kann',
  'name': 'Defesa Caro-Kann',
  'color': 'black',
  'level': 'Intermediário',
  'summary': 'Uma defesa sólida contra e4.',
  'variations': [
    _variation('classica', 'Clássica', 1, 'a mais jogada.', [
      ['e4', 'O peão do rei vai a e4 e ocupa o centro.'],
      ['c6', 'O peão de c6 prepara d5 sem prender o bispo de c8.'],
      ['d4', 'O peão vai a d4 e forma um centro largo.'],
      ['d5', 'O peão vai a d5 e desafia o centro das Brancas.'],
    ]),
  ],
};

final Json openingsJson = {
  'openings': [
    for (final opening in [italianJson, caroKannJson])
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
};

Json puzzleJson(String id, {int rating = 640, String fen = '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', List<String> solution = const ['a1a8'], int? mateIn = 1}) => {
  'id': id,
  'fen': fen,
  'lastMove': 'h8g8',
  'solution': solution,
  'rating': rating,
  'goal': mateIn == null ? null : {'type': 'mate', 'moves': mateIn},
  'themes': ['mateIn1'],
  'source': 'lichess',
  'sourceUrl': 'https://lichess.org/training/$id',
  'license': 'CC0-1.0',
};

/// Um snapshot como o servidor devolve. Os parâmetros mudam o que cada teste precisa.
Json snapshotJson({
  String today = '2026-12-21',
  int streak = 0,
  int best = 0,
  bool activeToday = false,
  int activeWeekDays = 0,
  int rating = 600,
  int solved = 0,
  int weekGain = 0,
  Json? lastPuzzle,
  List<String> solvedIds = const [],
  List<String> lessonsDone = const [],
  Map<String, int> lessonSteps = const {},
  Map<String, List<String>> openingsSeen = const {},
  Map<String, String> openingsLast = const {},
  int wins = 0,
  int draws = 0,
  int losses = 0,
}) {
  final lessons = <String>[
    for (final level in trailJson['levels'] as List)
      for (final lesson in level['lessons'] as List) lesson['id'] as String,
  ];
  final items = <String, Json>{};
  String? previous;
  var previousDone = true;
  for (final id in lessons) {
    final done = lessonsDone.contains(id);
    items[id] = {
      'state': done ? 'done' : (previousDone ? 'available' : 'locked'),
      'step': done ? 0 : (lessonSteps[id] ?? 0),
      'requires': done || previousDone ? null : previous,
    };
    previous = id;
    previousDone = done;
  }
  String? next;
  for (final id in lessons) {
    if (items[id]!['state'] == 'available') {
      next = id;
      break;
    }
  }
  final start = DateTime.parse('${today}T00:00:00Z');
  final monday = start.subtract(Duration(days: start.weekday - 1));
  String day(DateTime date) => date.toIso8601String().substring(0, 10);
  final openingTotals = {'italiana': 3, 'caro-kann': 1};
  return {
    'schema': 1,
    'today': today,
    'streak': {'current': streak, 'best': best < streak ? streak : best, 'activeToday': activeToday},
    'week': [
      for (var i = 0; i < 7; i++)
        {'date': day(monday.add(Duration(days: i))), 'active': i < activeWeekDays, 'today': day(monday.add(Duration(days: i))) == today},
    ],
    'calendar': [
      for (var i = 34; i >= 0; i--)
        {'date': day(start.subtract(Duration(days: i))), 'active': i < streak + (activeToday ? 0 : 1) && (i > 0 || activeToday)},
    ],
    'level': (1 + (rating - 600) ~/ 200).clamp(1, 8),
    'lessons': {
      'done': lessonsDone.length,
      'total': lessons.length,
      'next': next,
      'levels': [
        for (final level in trailJson['levels'] as List)
          {
            'id': level['id'],
            'done': [for (final lesson in level['lessons'] as List) lesson['id']].where(lessonsDone.contains).length,
            'total': (level['lessons'] as List).length,
            'complete': (level['lessons'] as List).isNotEmpty &&
                [for (final lesson in level['lessons'] as List) lesson['id']].every(lessonsDone.contains),
          },
      ],
      'items': items,
    },
    'puzzles': {'rating': rating, 'solved': solved, 'weekGain': weekGain, 'last': lastPuzzle, 'solvedIds': solvedIds},
    'openings': {
      'seen': openingsSeen.values.fold<int>(0, (sum, seen) => sum + seen.length),
      'total': 4,
      'items': {
        for (final entry in openingTotals.entries)
          entry.key: {
            'seen': openingsSeen[entry.key] ?? <String>[],
            'total': entry.value,
            'last': openingsLast[entry.key],
          },
      },
    },
    'games': {'played': wins + draws + losses, 'wins': wins, 'draws': draws, 'losses': losses},
    'review': <Object>[],
    'daily': {'done': false},
    'roadmap': {'goals': <String>[], 'rating': null},
  };
}
