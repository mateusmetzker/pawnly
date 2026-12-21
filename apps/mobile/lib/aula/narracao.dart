/// A legenda da fala, com os controles e o aviso de que a voz é de IA.
library;

import 'package:flutter/material.dart';

import '../l10n/texts.dart';
import '../theme/tokens.dart';
import '../ui/kit.dart';
import '../ui/theme.dart';
import 'controlador.dart';
import 'roteiro.dart';

class Narracao extends StatelessWidget {
  const Narracao({super.key, required this.aula, required this.passo});

  final ControladorDaAula aula;
  final AulaPasso passo;

  @override
  Widget build(BuildContext context) {
    final tk = context.tk;
    return ListenableBuilder(
      listenable: aula,
      builder: (context, _) => GlassCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // A dica e o elogio já estão no balão do Pip, que é a legenda deles.
            if (aula.fala != null && aula.fala != passo.dica && aula.fala != passo.acerto)
              Semantics(
                label: aula.fala!.texto,
                child: ExcludeSemantics(
                  child: Text.rich(
                    key: const ValueKey('aula-legenda'),
                    TextSpan(
                      children: [
                        for (final (i, palavra) in aula.palavras.indexed)
                          TextSpan(
                            text: '${palavra.texto} ',
                            style: TextStyle(color: i < aula.ditas ? tk.ink : tk.ash),
                          ),
                      ],
                    ),
                    style: ts(context, size: 1.15, height: 1.45).copyWith(fontFamily: kDisplayFamily),
                  ),
                ),
              ),
            SizedBox(height: context.em * .6),
            ButtonRow(
              children: [
                PButton(
                  aula.pausado ? T.aulaContinuar : T.aulaPausar,
                  ghost: true,
                  compact: true,
                  onPressed: aula.falando ? aula.pausar : null,
                ),
                PButton(T.aulaRepetir, ghost: true, compact: true, onPressed: () => aula.dizer(passo.abertura)),
              ],
            ),
            if (passo.porque case final porque?) ...[
              SizedBox(height: context.em * .5),
              PButton(T.aulaPorque, ghost: true, compact: true, onPressed: () => aula.dizer([porque])),
            ],
            SizedBox(height: context.em * .5),
            Segmented<double>(
              label: T.aulaVelocidade,
              options: [for (final ritmo in const [.75, 1.0, 1.25]) (ritmo, T.aulaRitmo(ritmo))],
              value: aula.ritmo,
              onChanged: aula.velocidade,
            ),
            SizedBox(height: context.em * .5),
            ButtonRow(
              children: [
                PButton(T.aulaPular, ghost: true, compact: true, onPressed: aula.falando ? aula.pular : null),
                PButton(aula.mudo ? T.aulaComSom : T.aulaMudo, ghost: true, compact: true, onPressed: aula.alternarMudo),
              ],
            ),
            if (aula.modo != ModoDeVoz.legenda)
              Text(
                aula.modo == ModoDeVoz.audio ? T.aulaVozIa : T.aulaVozAparelho,
                style: ts(context, size: .78, color: tk.ink2),
              ),
          ],
        ),
      ),
    );
  }
}
