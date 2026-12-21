/// Os colegas do Pip, um por peça, e o que o Pip veste em cada fase: as mesmas formas da web
/// (`apps/web/src/ui/Pip/characters.tsx`), num quadro de 120 x 132.
library;

import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';

import '../theme/tokens.dart';
import '../ui/theme.dart';

const Map<String, String> kCharacters = {
  'p': r'<ellipse class="pip-sh" cx="80" cy="128.5" rx="38" ry="3"/><g class="pip-b"><path class="pb" d="M46 60h28c0 18 8 32 18 48H28c10-16 18-30 18-48z"/><rect class="pb" x="21" y="106" width="78" height="18" rx="9"/><circle class="pb" cx="60" cy="35" r="22"/><rect class="pv pvs" x="33" y="56" width="54" height="11" rx="5.5"/><g class="pip-e"><circle class="pf" cx="51" cy="33" r="3.6"/><circle class="pf" cx="69" cy="33" r="3.6"/></g><path class="pfs" d="M51 42q9 8 18 0"/></g>',
  'n': r'<path class="pb" d="M44 68h32c0 14 8 26 14 40H30c6-14 14-26 14-40z"/><rect class="pb" x="21" y="106" width="78" height="18" rx="9"/><path class="pb" d="M40 66c-2-18 6-26 4-32l-18 8c-6 2-10-6-4-12l22-20 4-9 10 9c20 4 30 26 20 56z"/><rect class="pv pvs" x="33" y="62" width="54" height="11" rx="5.5"/><circle class="pf" cx="56" cy="30" r="3.8"/><path class="pfs" d="M30 39q7 3 12-1M72 22q10 10 9 26"/>',
  'b': r'<path class="pb" d="M44 68h32c0 14 8 26 14 40H30c6-14 14-26 14-40z"/><rect class="pb" x="21" y="106" width="78" height="18" rx="9"/><path class="pb" d="M60 6c20 12 30 30 22 46-4 8-12 12-22 12s-18-4-22-12C30 36 40 18 60 6z"/><circle class="pb" cx="60" cy="7" r="6"/><path class="pfs" d="M70 20L58 34"/><rect class="pv pvs" x="33" y="62" width="54" height="11" rx="5.5"/><circle class="pf" cx="51" cy="42" r="3.6"/><circle class="pf" cx="69" cy="42" r="3.6"/><path class="pfs" d="M51 50q9 8 18 0"/>',
  'r': r'<path class="pb" d="M36 40h48l-4 30 8 38H32l8-38z"/><rect class="pb" x="21" y="106" width="78" height="18" rx="9"/><path class="pb" d="M28 14h14v10h11V14h14v10h11V14h14v28H28z"/><circle class="pf" cx="51" cy="58" r="3.6"/><circle class="pf" cx="69" cy="58" r="3.6"/><path class="pfs" d="M51 68q9 8 18 0"/><rect class="pv pvs" x="33" y="84" width="54" height="11" rx="5.5"/>',
  'q': r'<path class="pb" d="M44 68h32c0 14 8 26 14 40H30c6-14 14-26 14-40z"/><rect class="pb" x="21" y="106" width="78" height="18" rx="9"/><path class="pb" d="M30 20l14 18L60 10l16 28 14-18-8 46H38z"/><circle class="pv pvs" cx="30" cy="18" r="6"/><circle class="pv pvs" cx="60" cy="10" r="6"/><circle class="pv pvs" cx="90" cy="18" r="6"/><rect class="pv pvs" x="33" y="62" width="54" height="11" rx="5.5"/><circle class="pf" cx="51" cy="48" r="3.6"/><circle class="pf" cx="69" cy="48" r="3.6"/><path class="pfs" d="M51 54q9 8 18 0"/>',
  'k': r'<path class="pb" d="M44 68h32c0 14 8 26 14 40H30c6-14 14-26 14-40z"/><rect class="pb" x="21" y="106" width="78" height="18" rx="9"/><path class="pfs" d="M60 4v24M50 13h20"/><path class="pb" d="M34 28h52l-6 38H40z"/><rect class="pv pvs" x="33" y="62" width="54" height="11" rx="5.5"/><circle class="pf" cx="51" cy="42" r="3.6"/><circle class="pf" cx="69" cy="42" r="3.6"/><path class="pfs" d="M48 54q6-5 12 0 6-5 12 0"/>',
};

const List<String> kStageBehind = [
  r'',
  r'',
  r'',
  r'',
  r'<path class="pv pvs" d="M40 62L8 118h22l18-52zM80 62l32 56H90L72 66z"/>',
  r'',
];

const List<String> kStageFront = [
  r'',
  r'<path class="pv pvs" d="M38 58h44v11H38zM66 66l12 26-11 4-9-27z"/>',
  r'<circle class="pfs" cx="50" cy="33" r="9"/><circle class="pfs" cx="70" cy="33" r="9"/><path class="pfs" d="M59 33h2"/>',
  r'<path class="pf" d="M40 16h40v6H40zM46 16l3-20h22l3 20z"/><path class="pv" d="M47 9h26v5H47z"/>',
  r'',
  r'<path class="pv pvs" d="M38 20l-6-28 16 14 12-20 12 20 16-14-6 28z"/>',
];

String _hex(Color color) => '#${(color.toARGB32() & 0xFFFFFF).toRadixString(16).padLeft(6, '0')}';

/// As classes do desenho viram atributos, com as cores do tema.
String stageSvg(String shapes, PawnlyTokens tk, {String viewBox = '0 0 120 132'}) {
  final line = 'stroke="${_hex(tk.pipLine)}" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round"';
  final body = shapes
      .replaceAll('class="pb"', 'fill="${_hex(tk.pipFill)}" $line')
      .replaceAll('class="pv pvs"', 'fill="${_hex(tk.pipCol)}" $line')
      .replaceAll('class="pv"', 'fill="${_hex(tk.pipCol)}"')
      .replaceAll('class="pfs"', 'fill="none" $line')
      .replaceAll('class="pf"', 'fill="${_hex(tk.pipLine)}"');
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="$viewBox">$body</svg>';
}

/// O personagem de uma peça (`p`, `n`, `b`, `r`, `q`, `k`), com o acessório da fase quando é o Pip.
class Character extends StatelessWidget {
  const Character(this.piece, {super.key, required this.width, this.stage = 0});

  final String piece;
  final double width;
  final int stage;

  @override
  Widget build(BuildContext context) => ExcludeSemantics(
    child: SvgPicture.string(
      stageSvg(
        '${kStageBehind[stage]}${kCharacters[piece]!}${kStageFront[stage]}',
        context.tk,
        viewBox: '0 -24 120 156',
      ),
      width: width,
      height: width * 156 / 120,
    ),
  );
}
