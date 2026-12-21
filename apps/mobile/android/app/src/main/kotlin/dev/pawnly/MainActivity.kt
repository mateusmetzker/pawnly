package dev.pawnly

import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel
import java.util.TimeZone

class MainActivity : FlutterActivity() {
    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        // O fuso IANA do aparelho (ex.: America/Sao_Paulo) vai em cada evento e em cada sync (PRG-01).
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "pawnly/device").setMethodCallHandler { call, result ->
            if (call.method == "timeZone") result.success(TimeZone.getDefault().id) else result.notImplemented()
        }
    }
}
