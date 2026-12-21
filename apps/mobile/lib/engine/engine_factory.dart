import 'chess_engine.dart';
// Android e iOS usam o Stockfish nativo; na web (sem dart:ffi) entra um motor ausente.
import 'engine_native.dart' if (dart.library.js_interop) 'engine_web.dart' as impl;

ChessEngine createEngine() => impl.createEngine();
