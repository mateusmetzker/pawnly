import java.util.Properties

plugins {
    id("com.android.application")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
}

// A chave do release fica fora do repositório: `PAWNLY_KEYSTORE_DIR` aponta para a pasta com
// `pawnly-release.jks` e `key.properties` (scripts/mobile.sh release cria e monta).
val keystoreDir = System.getenv("PAWNLY_KEYSTORE_DIR")?.let { file(it) }

android {
    namespace = "dev.pawnly"
    compileSdk = flutter.compileSdkVersion
    ndkVersion = flutter.ndkVersion

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    defaultConfig {
        applicationId = "dev.pawnly"
        minSdk = flutter.minSdkVersion
        targetSdk = flutter.targetSdkVersion
        versionCode = flutter.versionCode
        versionName = flutter.versionName
    }

    // Só arm64-v8a e x86_64: o motor não é compilado para as outras ABIs, e um APK com
    // bibliotecas soltas de armeabi-v7a instalaria num aparelho 32 bits sem o Flutter.
    packaging {
        jniLibs {
            excludes += listOf("lib/armeabi-v7a/**", "lib/x86/**")
            // O motor compila x86_64 mesmo quando o build é só arm64, e seriam mais 114 MB no APK.
            if (project.findProperty("target-platform") == "android-arm64") excludes += "lib/x86_64/**"
        }
    }

    signingConfigs {
        if (keystoreDir != null) {
            create("release") {
                val keys = Properties().apply { keystoreDir.resolve("key.properties").inputStream().use { load(it) } }
                storeFile = keystoreDir.resolve("pawnly-release.jks")
                storePassword = keys.getProperty("password")
                keyAlias = keys.getProperty("alias")
                keyPassword = keys.getProperty("password")
            }
        }
    }

    buildTypes {
        release {
            // Sem a pasta da chave, assina com a de debug, para `flutter run --release`.
            signingConfig = signingConfigs.getByName(if (keystoreDir != null) "release" else "debug")
        }
    }
}

kotlin {
    compilerOptions {
        jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17
    }
}

flutter {
    source = "../.."
}
