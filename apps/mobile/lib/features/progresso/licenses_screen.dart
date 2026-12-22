import 'package:flutter/material.dart';

import '../../app.dart';
import '../../l10n/texts.dart';
import '../../ui/kit.dart';
import '../../ui/theme.dart';

/// O aviso das peças de terceiros que vão no APK. O motor é GPL-3.0, e a licença pede o aviso e
/// o caminho até o código-fonte.
class LicensesScreen extends StatelessWidget {
  const LicensesScreen({super.key});

  @override
  Widget build(BuildContext context) => ScreenFrame(
    child: PawnlyPage(
      children: [
        AppHeader(
          leading: const Mark(),
          title: T.licenses,
          subtitle: T.licensesSubtitle,
          trailing: IconBtn('x', label: T.close, onPressed: () => Navigator.of(context).pop()),
        ),
        GlassCard(child: SelectableText(T.licensesEngine, style: ts(context, size: .92))),
      ],
    ),
  );
}
