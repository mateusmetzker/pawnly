import 'position.dart';

const Map<String, String> _enToPt = {'N': 'C', 'B': 'B', 'R': 'T', 'Q': 'D', 'K': 'R'};
const Map<String, String> _ptToEn = {'C': 'N', 'B': 'B', 'T': 'R', 'D': 'Q', 'R': 'K'};

/// Troca as letras inglesas de um lance pelas de PT-BR: `Nf3` vira `Cf3`, `Rxe1+` vira `Txe1+`,
/// `e8=Q#` vira `e8=D#`. Roque e lance de peão ficam iguais.
String sanPtBr(String san) {
  if (san.startsWith('O-O')) return san;
  return san.replaceAllMapped(RegExp('[NBRQK]'), (match) => _enToPt[match.group(0)]!);
}

/// Lê um lance digitado: coordenadas (`g1f3`, `g1-f3`, `e7e8q`) ou notação algébrica com letras
/// PT-BR (C, B, T, D, R) ou inglesas. Na colisão de `R`, tenta primeiro Rei e depois Torre.
/// Devolve o lance em UCI, ou `null` se o texto não descreve um lance legal em [position].
String? parseTypedMove(String input, Position position) {
  final text = input.trim();
  if (text.isEmpty) return null;
  final coords = RegExp(r'^([a-h][1-8])-?([a-h][1-8])=?([qrbnQRBNdtcDTC])?$').firstMatch(text);
  if (coords != null) {
    final letter = coords.group(3);
    // Em coordenadas, `q r b n` são as letras do UCI; `d t c` são Dama, Torre e Cavalo.
    final promotion = letter == null ? '' : (const {'d': 'q', 't': 'r', 'c': 'n'}[letter.toLowerCase()] ?? letter.toLowerCase());
    final uci = '${coords.group(1)}${coords.group(2)}$promotion';
    return position.play(uci)?.move.uci;
  }
  final asPt = text.replaceAllMapped(RegExp('[CTDR]'), (match) => _ptToEn[match.group(0)]!);
  for (final san in {asPt, text}) {
    final uci = position.uciOfSan(san);
    if (uci != null) return uci;
  }
  return null;
}

/// A lista de lances em PT-BR, em pares numerados: `[(1, 'e4', 'e5'), (2, 'Cf3', null)]`.
List<({int number, String white, String? black})> movePairsPtBr(List<String> sans) => [
  for (var i = 0; i < sans.length; i += 2)
    (number: i ~/ 2 + 1, white: sanPtBr(sans[i]), black: i + 1 < sans.length ? sanPtBr(sans[i + 1]) : null),
];

/// O texto corrido da lista de lances: `1. e4 e5 2. Cf3`.
String moveListPtBr(List<String> sans) => [
  for (final pair in movePairsPtBr(sans)) '${pair.number}. ${pair.white}${pair.black == null ? '' : ' ${pair.black}'}',
].join(' ');
