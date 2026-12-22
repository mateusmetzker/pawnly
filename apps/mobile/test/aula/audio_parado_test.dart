import 'package:audioplayers/audioplayers.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pawnly/aula/controlador.dart';
import 'package:pawnly/aula/roteiro.dart';
import 'package:pawnly/ui/sound.dart';

import '../support/fake_voz.dart';

const _um = Fala(texto: 'Um lance.', voz: '000000000001', cenas: []);
const _dois = Fala(texto: 'Outro lance.', voz: '000000000002', cenas: []);

void main() {
  test('AB-43 o estalo da peça não pede o foco de áudio, que pausaria a fala', () {
    expect(kClackContext.android.audioFocus, AndroidAudioFocus.none);
  });

  testWidgets('AB-43 um áudio que o sistema pausou não prende a aula: passa para a fala seguinte', (tester) async {
    final voz = FakeVoz();
    final aula = ControladorDaAula(voz)..dizer([_um, _dois]);
    await tester.pump(const Duration(seconds: 3));
    expect((aula.fala, aula.falando), (_um, true));
    for (var i = 0; i < 25; i++) {
      await tester.pump(const Duration(milliseconds: 100));
    }
    expect(aula.fala, _dois);
    aula.dispose();
  });
}
