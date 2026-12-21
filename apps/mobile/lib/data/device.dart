import 'package:flutter/services.dart';

/// O fuso como deslocamento fixo (`-03:00`, `+05:30`), para quando o aparelho não diz o nome
/// IANA. O servidor aceita os dois formatos; fuso que ele não conhece vira `UTC`.
String offsetTimeZone(Duration offset) {
  if (offset == Duration.zero) return 'UTC';
  final minutes = offset.inMinutes.abs();
  final hours = (minutes ~/ 60).toString().padLeft(2, '0');
  final rest = (minutes % 60).toString().padLeft(2, '0');
  return '${offset.isNegative ? '-' : '+'}$hours:$rest';
}

/// O fuso do aparelho: o nome IANA (`America/Sao_Paulo`) que o Android informa, ou o
/// deslocamento atual quando a plataforma não responde.
Future<String> deviceTimeZone(DateTime now) async {
  try {
    final id = await const MethodChannel('pawnly/device').invokeMethod<String>('timeZone');
    if (id != null && id.isNotEmpty && id.length <= 64) return id;
  } catch (_) {
    // Plataforma sem o canal (iOS, testes): usa o deslocamento.
  }
  return offsetTimeZone(now.timeZoneOffset);
}
