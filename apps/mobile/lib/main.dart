import 'package:flutter/widgets.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'api/api_client.dart';
import 'app.dart';
import 'config.dart';
import 'data/app_state.dart';
import 'engine/engine_factory.dart';
import 'ui/sound.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final prefs = await SharedPreferences.getInstance();
  final state = AppState(api: ApiClient(baseUrl: kApiBase), prefs: prefs);
  pieceSounds = prefs.getBool('pawnly.sons') ?? true;
  pieceSoundPlayer = assetSounds();
  runApp(PawnlyApp(state: state, engine: createEngine()));
  await state.restore();
}
