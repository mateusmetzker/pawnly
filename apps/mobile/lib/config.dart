/// A base da api `/v1`, fixada no build: `--dart-define=API_BASE=http://...`.
/// O padrão é o computador que hospeda o emulador Android.
const String kApiBase = String.fromEnvironment('API_BASE', defaultValue: 'http://10.0.2.2:8480');
