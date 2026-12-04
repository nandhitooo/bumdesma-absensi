import 'package:device_preview/device_preview.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart' show kReleaseMode;
import 'package:material_ui/material_ui.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:provider/provider.dart';
import 'core/env/env.dart';
import 'services/fcm_push_service.dart';
import 'core/theme/app_theme.dart';
import 'screens/login/login_screen.dart';
import 'services/attendance_service.dart';
import 'services/auth_service.dart';
import 'services/http_attendance_service.dart';
import 'services/http_auth_service.dart';
import 'services/http_leave_service.dart';
import 'services/http_notification_service.dart';
import 'services/http_settings_service.dart';
import 'services/leave_service.dart';
import 'services/notification_service.dart';
import 'services/settings_service.dart';
import 'state/attendance_provider.dart';
import 'state/auth_provider.dart';
import 'state/notification_provider.dart';
import 'state/settings_provider.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  await Env.load();
  await initializeDateFormatting('id_ID', null);

  // Wajib didaftarkan SEBELUM runApp supaya pesan FCM data-only yang
  // datang saat app di background/terminated tetap tampil di notif bar.
  // Notifikasi "notification payload" dari backend sudah otomatis
  // ditampilkan OS; ini jaring pengaman untuk data-only message.
  if (Env.pushNotificationsEnabled) {
    FirebaseMessaging.onBackgroundMessage(firebaseMessagingBackgroundHandler);
  }

  AuthService.instance = HttpAuthService();
  AttendanceService.instance = HttpAttendanceService();
  LeaveService.instance = HttpLeaveService();
  SettingsService.instance = HttpSettingsService();
  NotificationService.instance = HttpNotificationService();

  runApp(const AppRoot());
}

/// Root aplikasi: satu-satunya tempat yang tahu soal DevicePreview.
///
/// - `flutter run` (debug & profile) → app dibungkus DevicePreview.
/// - `flutter build --release`       → app dirender langsung, tanpa preview.
///
/// Karena [kReleaseMode] adalah const, cabang release di bawah ikut dibuang
/// saat kompilasi, jadi overlay preview tidak pernah terpasang di build rilis.
class AppRoot extends StatelessWidget {
  const AppRoot({super.key});

  @override
  Widget build(BuildContext context) {
    if (kReleaseMode) {
      return const AbsensiBumdesmaApp();
    }
    return DevicePreview(
      builder: (_) => const AbsensiBumdesmaApp(withDevicePreview: true),
    );
  }
}

class AbsensiBumdesmaApp extends StatelessWidget {
  /// Hanya `true` kalau widget ini dipasang di dalam [DevicePreview].
  ///
  /// Default-nya `false`, sehingga memakai app ini di luar preview (mis. widget
  /// test atau build release) tidak pernah menyentuh `DevicePreview.locale` /
  /// `DevicePreview.appBuilder`, yang butuh ancestor DevicePreview dan akan
  /// gagal kalau dipanggil tanpa wrapper.
  final bool withDevicePreview;

  const AbsensiBumdesmaApp({super.key, this.withDevicePreview = false});

  @override
  Widget build(BuildContext context) {
    return MultiProvider(
      providers: [
        ChangeNotifierProvider(create: (_) => AuthProvider()),
        ChangeNotifierProvider(create: (_) => AttendanceProvider()),
        ChangeNotifierProvider(create: (_) => NotificationProvider()),
        ChangeNotifierProvider(create: (_) => SettingsProvider()),
      ],
      child: MaterialApp(
        title: 'BUMDESMA',
        debugShowCheckedModeBanner: false,
        theme: AppTheme.light,
        locale: withDevicePreview ? DevicePreview.locale(context) : null,
        builder: withDevicePreview ? DevicePreview.appBuilder : null,
        home: const LoginScreen(),
      ),
    );
  }
}
