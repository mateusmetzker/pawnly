/// Os colegas do Pip, um por peça, em pelúcia como ele: as mesmas imagens da web
/// (`apps/web/src/ui/Pip/characters.tsx`), no mesmo quadro do Pip.
library;

import 'package:flutter/material.dart';

import 'pip.dart';

class Character extends StatelessWidget {
  const Character(this.piece, {super.key, required this.width, this.stage = 0});

  final String piece;
  final double width;
  final int stage;

  @override
  Widget build(BuildContext context) {
    final height = width * 156 / 120;
    final front = kPipFront[stage];
    return ExcludeSemantics(
      child: SizedBox(
        width: width,
        height: height,
        child: Stack(
          clipBehavior: Clip.none,
          children: [
            // As camadas contam do quadro do Pip, 24 abaixo do topo deste.
            Positioned(
              left: 0,
              top: width * 24 / 120,
              width: width,
              height: width * 132 / 120,
              child: Stack(
                clipBehavior: Clip.none,
                children: piece == 'p'
                    ? [
                        if (stage == kPipCapeStage) PipLayer(kPipCape, width: width),
                        PipLayer('base', width: width),
                        PipLayer('olhos-feliz', width: width),
                        PipLayer('rosto-feliz', width: width),
                        if (front != null) PipLayer(front, width: width),
                      ]
                    : [PipLayer('colega-$piece', width: width)],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
