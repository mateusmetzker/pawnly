import 'dart:async';

import 'package:flutter/material.dart';

import 'data/app_state.dart';
import 'engine/chess_engine.dart';
import 'features/auth/auth_screen.dart';
import 'features/inicio/home_screen.dart';
import 'features/progresso/progress_screen.dart';
import 'features/treinar/train_screen.dart';
import 'features/trilha/trail_screen.dart';
import 'l10n/texts.dart';
import 'pip/pip.dart';
import 'rules/stages.dart';
import 'theme/tokens.dart';
import 'ui/kit.dart';
import 'ui/theme.dart';

/// O que toda tela alcança: o estado do app, o motor e a aba em uso.
class AppScope extends InheritedNotifier<AppState> {
  const AppScope({
    super.key,
    required AppState state,
    required this.engine,
    required this.tab,
    required this.theme,
    required super.child,
  }) : super(notifier: state);

  final ChessEngine engine;
  final ValueNotifier<AppTab> tab;

  /// Claro, escuro ou automático (o do aparelho), a escolha da pessoa.
  final ValueNotifier<ThemeMode> theme;

  /// O estado do app; quem chama é redesenhado quando ele muda.
  static AppState of(BuildContext context) => context.dependOnInheritedWidgetOfExactType<AppScope>()!.notifier!;

  static AppScope scopeOf(BuildContext context) => context.getInheritedWidgetOfExactType<AppScope>()!;

  /// O estado do app, sem pedir redesenho.
  static AppState read(BuildContext context) => scopeOf(context).notifier!;
}

const _themeKey = 'pawnly.tema';

/// Guarda a escolha do tema no aparelho; o automático não grava nada.
void chooseTheme(BuildContext context, ThemeMode mode) {
  final scope = AppScope.scopeOf(context);
  scope.theme.value = mode;
  final prefs = scope.notifier!.prefs;
  unawaited(mode == ThemeMode.system ? prefs.remove(_themeKey) : prefs.setString(_themeKey, mode.name));
}

/// Vai para uma aba, fechando o que estiver aberto por cima.
void goToTab(BuildContext context, AppTab tab) {
  final scope = AppScope.scopeOf(context);
  Navigator.of(context).popUntil((route) => route.isFirst);
  scope.tab.value = tab;
}

/// Abre uma tela por cima da atual.
Future<void> openScreen(BuildContext context, Widget screen) =>
    Navigator.of(context).push<void>(MaterialPageRoute(builder: (_) => screen));

class PawnlyApp extends StatefulWidget {
  const PawnlyApp({super.key, required this.state, required this.engine});

  final AppState state;
  final ChessEngine engine;

  @override
  State<PawnlyApp> createState() => _PawnlyAppState();
}

class _PawnlyAppState extends State<PawnlyApp> with WidgetsBindingObserver {
  final _navigator = GlobalKey<NavigatorState>();
  final _tab = ValueNotifier<AppTab>(AppTab.inicio);
  late final _theme = ValueNotifier<ThemeMode>(switch (widget.state.prefs.getString(_themeKey)) {
    'light' => ThemeMode.light,
    'dark' => ThemeMode.dark,
    _ => ThemeMode.system,
  });
  late SessionStatus _status = widget.state.status;
  Timer? _retry;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    widget.state.addListener(_onState);
    // O que ficou esperando a rede é tentado de novo de tempos em tempos (PRG-06).
    _retry = Timer.periodic(const Duration(seconds: 30), (_) {
      final state = widget.state;
      if (state.status == SessionStatus.signedIn && (state.pendingCount > 0 || state.offline)) state.sync();
    });
  }

  void _onState() {
    final status = widget.state.status;
    if (status == _status) return;
    _status = status;
    // Entrou ou saiu da conta: fecha o que estava aberto e volta para o começo.
    _navigator.currentState?.popUntil((route) => route.isFirst);
    _tab.value = AppTab.inicio;
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    // Ao voltar para o app: busca o progresso de novo (outro aparelho pode ter mudado) e "hoje".
    if (state == AppLifecycleState.resumed && widget.state.status == SessionStatus.signedIn) widget.state.sync();
  }

  @override
  void dispose() {
    _retry?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    widget.state.removeListener(_onState);
    _tab.dispose();
    _theme.dispose();
    widget.engine.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AppScope(
    state: widget.state,
    engine: widget.engine,
    tab: _tab,
    theme: _theme,
    child: ValueListenableBuilder<ThemeMode>(
      valueListenable: _theme,
      builder: (context, mode, _) => MaterialApp(
      title: T.appName,
      debugShowCheckedModeBanner: false,
      navigatorKey: _navigator,
      // Claro e escuro, seguindo o sistema (MOB-03) ou a escolha da pessoa.
      theme: materialThemeFor(PawnlyTokens.light),
      darkTheme: materialThemeFor(PawnlyTokens.darkTheme),
      themeMode: mode,
      builder: (context, child) => PawnlyScope(
        child: Builder(
          builder: (context) => PipStage(stage: pipStageOf(AppScope.of(context).snapshot?.lessonsDone ?? 0), child: child!),
        ),
      ),
      home: const RootScreen(),
      ),
    ),
  );
}

/// A porta do app: sem conta aberta, a tela de entrar; com conta, as abas (DA-10).
class RootScreen extends StatelessWidget {
  const RootScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    return Scaffold(
      backgroundColor: context.tk.appBg,
      body: switch (state.status) {
        SessionStatus.loading => const ShellBackground(child: Center(child: Mark(size: 64))),
        SessionStatus.signedOut => const AuthScreen(),
        SessionStatus.signedIn => const _Tabs(),
      },
    );
  }
}

class _Tabs extends StatelessWidget {
  const _Tabs();

  @override
  Widget build(BuildContext context) {
    final tab = AppScope.scopeOf(context).tab;
    return ValueListenableBuilder<AppTab>(
      valueListenable: tab,
      builder: (context, current, _) => KeyedSubtree(
        key: ValueKey(current),
        child: switch (current) {
          AppTab.inicio => const HomeScreen(),
          AppTab.trilha => const TrailScreen(),
          AppTab.treinar => const TrainScreen(),
          AppTab.progresso => const ProgressScreen(),
        },
      ),
    );
  }
}

/// Uma tela aberta por cima das abas, com o mesmo chão.
class ScreenFrame extends StatelessWidget {
  const ScreenFrame({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) => Scaffold(backgroundColor: context.tk.appBg, body: child);
}
