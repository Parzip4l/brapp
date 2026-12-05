import 'dart:collection';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_inappwebview/flutter_inappwebview.dart';
import 'package:path_provider/path_provider.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:share_plus/share_plus.dart';
import 'package:url_launcher/url_launcher.dart';

import 'services/background_gps_service.dart';

const String kAppUrl = String.fromEnvironment(
  'APP_URL',
  defaultValue: 'https://brapp.gm-tekno.com/',
);

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await BackgroundGpsService.instance.init();
  SystemChrome.setSystemUIOverlayStyle(
    const SystemUiOverlayStyle(
      statusBarColor: Colors.transparent,
      statusBarIconBrightness: Brightness.light,
      statusBarBrightness: Brightness.dark,
    ),
  );
  runApp(const BrendyApp());
}

class BrendyApp extends StatelessWidget {
  const BrendyApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Brendy App',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        brightness: Brightness.dark,
        scaffoldBackgroundColor: const Color(0xFF111417),
        colorScheme: const ColorScheme.dark(
          primary: Color(0xFFF5C400),
          onPrimary: Color(0xFF15181B),
          surface: Color(0xFF1B1F23),
        ),
        useMaterial3: true,
      ),
      home: const BrendyHomeScreen(),
    );
  }
}

class BrendyHomeScreen extends StatefulWidget {
  const BrendyHomeScreen({super.key});

  @override
  State<BrendyHomeScreen> createState() => _BrendyHomeScreenState();
}

class _BrendyHomeScreenState extends State<BrendyHomeScreen> with WidgetsBindingObserver {
  InAppWebViewController? _web;
  bool _initialLoaded = false;
  bool _hasError = false;
  String _errorMessage = '';
  double _progress = 0;

  final Uri _appOrigin = Uri.parse(kAppUrl);

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      BackgroundGpsService.instance.refreshPermissionStatus();
    }
  }

  Future<bool> _handleExternalUrl(Uri uri) async {
    final scheme = uri.scheme.toLowerCase();
    // Skema non-web (SMS SOS, telepon, WhatsApp, email, geo) -> buka aplikasi native
    if (scheme == 'sms' ||
        scheme == 'tel' ||
        scheme == 'mailto' ||
        scheme == 'whatsapp' ||
        scheme == 'geo' ||
        scheme == 'intent') {
      await launchUrl(uri, mode: LaunchMode.externalApplication);
      return true;
    }

    // Link eksternal yang memang ditujukan ke aplikasi luar (WA, Google Maps)
    final host = uri.host.toLowerCase();
    if (host == 'wa.me' ||
        host.endsWith('.whatsapp.com') ||
        host == 'maps.google.com' ||
        host == 'maps.app.goo.gl') {
      await launchUrl(uri, mode: LaunchMode.externalApplication);
      return true;
    }

    // Tetap di dalam WebView untuk domain Brendy App sendiri
    if (host == _appOrigin.host.toLowerCase() || scheme == 'about' || scheme == 'blob' || scheme == 'data') {
      return false;
    }

    // Link situs lain dibuka di browser eksternal
    await launchUrl(uri, mode: LaunchMode.externalApplication);
    return true;
  }

  void _registerJsHandlers(InAppWebViewController controller) {
    controller.addJavaScriptHandler(
      handlerName: 'brendySyncAuth',
      callback: (args) async {
        final map = args.isNotEmpty && args.first is Map ? Map<String, dynamic>.from(args.first as Map) : <String, dynamic>{};
        await BackgroundGpsService.instance.syncAuth(
          token: map['token'] as String?,
          apiBase: map['apiBase'] as String?,
        );
        return true;
      },
    );

    controller.addJavaScriptHandler(
      handlerName: 'brendyStartRide',
      callback: (args) async {
        final map = args.isNotEmpty && args.first is Map ? Map<String, dynamic>.from(args.first as Map) : <String, dynamic>{};
        final tourId = (map['tourId'] ?? '').toString();
        final tourName = (map['tourName'] ?? 'Touring').toString();
        final apiBase = map['apiBase'] as String?;
        if (tourId.isNotEmpty) {
          await BackgroundGpsService.instance.startRide(
            tourId: tourId,
            tourName: tourName,
            apiBase: apiBase,
          );
        }
        return true;
      },
    );

    controller.addJavaScriptHandler(
      handlerName: 'brendyStopRide',
      callback: (_) async {
        await BackgroundGpsService.instance.stopRide();
        return true;
      },
    );

    controller.addJavaScriptHandler(
      handlerName: 'brendySharePng',
      callback: (args) async {
        try {
          final map = args.isNotEmpty && args.first is Map ? Map<String, dynamic>.from(args.first as Map) : <String, dynamic>{};
          final b64 = (map['base64'] ?? '').toString();
          final filename = (map['filename'] ?? 'brendy-story').toString().replaceAll(RegExp(r'[^a-zA-Z0-9._-]'), '_');
          final text = (map['text'] ?? 'Brendy App').toString();
          if (b64.isEmpty) return false;

          final bytes = base64Decode(b64);
          final dir = await getTemporaryDirectory();
          final file = File('${dir.path}/$filename.png');
          await file.writeAsBytes(bytes, flush: true);

          await Share.shareXFiles(
            [XFile(file.path, mimeType: 'image/png')],
            text: text,
            subject: 'Brendy App Story',
          );
          return true;
        } catch (_) {
          return false;
        }
      },
    );
  }

  void _showTrackingSheet(RideTrackingState st) {
    showModalBottomSheet<void>(
      context: context,
      backgroundColor: const Color(0xFF1B1F23),
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) {
        return SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(20, 16, 20, 20),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Container(
                      width: 10,
                      height: 10,
                      decoration: const BoxDecoration(
                        color: Color(0xFF46B47A),
                        shape: BoxShape.circle,
                      ),
                    ),
                    const SizedBox(width: 10),
                    const Expanded(
                      child: Text(
                        'GPS Lock-Screen Aktif',
                        style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: Colors.white),
                      ),
                    ),
                    IconButton(
                      onPressed: () => Navigator.pop(ctx),
                      icon: const Icon(Icons.close, color: Color(0xFF8F99A3)),
                    ),
                  ],
                ),
                Text(
                  'Tour: ${st.tourName ?? "-"} · Terkirim ${st.sentCount} titik${st.queuedCount > 0 ? " · ${st.queuedCount} antre offline" : ""}',
                  style: const TextStyle(fontSize: 14, color: Color(0xFF9BA5B0)),
                ),
                const SizedBox(height: 14),
                _permRow(
                  ok: st.hasAlwaysPermission,
                  title: 'Izin Lokasi "Selalu / Always"',
                  subtitle: st.hasAlwaysPermission
                      ? 'Aktif — GPS tetap jalan meski layar dikunci.'
                      : 'Disarankan pilih "Izinkan selalu" agar tidak berhenti di lock screen.',
                  actionLabel: st.hasAlwaysPermission ? null : 'Buka Pengaturan',
                  onAction: () => openAppSettings(),
                ),
                if (Platform.isAndroid) ...[
                  const SizedBox(height: 10),
                  _permRow(
                    ok: st.batteryIgnored,
                    title: 'Bebas Penghemat Baterai',
                    subtitle: st.batteryIgnored
                        ? 'Aktif — Android tidak akan mematikan GPS di latar belakang.'
                        : 'Matikan pembatasan baterai agar HP Xiaomi/Samsung/Oppo tidak membekukan GPS.',
                    actionLabel: st.batteryIgnored ? null : 'Aktifkan',
                    onAction: () async {
                      await BackgroundGpsService.instance.requestIgnoreBatteryOptimizations();
                      if (ctx.mounted) Navigator.pop(ctx);
                    },
                  ),
                ],
              ],
            ),
          ),
        );
      },
    );
  }

  Widget _permRow({
    required bool ok,
    required String title,
    required String subtitle,
    String? actionLabel,
    VoidCallback? onAction,
  }) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: const Color(0xFF242A2F),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: ok ? const Color(0xFF46B47A).withValues(alpha: 0.45) : const Color(0xFFF5C400).withValues(alpha: 0.45)),
      ),
      child: Row(
        children: [
          Icon(ok ? Icons.check_circle : Icons.warning_amber_rounded, color: ok ? const Color(0xFF46B47A) : const Color(0xFFF5C400)),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(title, style: const TextStyle(fontWeight: FontWeight.w700, color: Colors.white)),
                const SizedBox(height: 2),
                Text(subtitle, style: const TextStyle(fontSize: 12, color: Color(0xFF9BA5B0))),
              ],
            ),
          ),
          if (actionLabel != null && onAction != null)
            TextButton(
              onPressed: onAction,
              style: TextButton.styleFrom(foregroundColor: const Color(0xFFF5C400)),
              child: Text(actionLabel, style: const TextStyle(fontWeight: FontWeight.w700)),
            ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) async {
        if (didPop) return;
        if (_web != null && await _web!.canGoBack()) {
          await _web!.goBack();
        } else if (context.mounted) {
          SystemNavigator.pop();
        }
      },
      child: Scaffold(
        backgroundColor: const Color(0xFF111417),
        body: SafeArea(
          bottom: false,
          child: Stack(
            children: [
              InAppWebView(
                initialUrlRequest: URLRequest(url: WebUri(kAppUrl)),
                initialUserScripts: UnmodifiableListView<UserScript>([
                  UserScript(
                    source: 'window.__BRENDY_NATIVE__ = true;',
                    injectionTime: UserScriptInjectionTime.AT_DOCUMENT_START,
                  ),
                ]),
                initialSettings: InAppWebViewSettings(
                  javaScriptEnabled: true,
                  domStorageEnabled: true,
                  databaseEnabled: true,
                  geolocationEnabled: true,
                  mediaPlaybackRequiresUserGesture: false,
                  allowsInlineMediaPlayback: true,
                  transparentBackground: false,
                  supportZoom: false,
                  useHybridComposition: true,
                  cacheEnabled: true,
                  clearCache: false,
                  thirdPartyCookiesEnabled: true,
                  applicationNameForUserAgent: 'BrendyAppFlutter/1.0',
                ),
                onWebViewCreated: (controller) {
                  _web = controller;
                  _registerJsHandlers(controller);
                },
                onLoadStart: (_, _) {
                  setState(() {
                    _hasError = false;
                  });
                },
                onProgressChanged: (_, p) {
                  setState(() {
                    _progress = p / 100.0;
                    if (p >= 90 && !_initialLoaded) _initialLoaded = true;
                  });
                },
                onLoadStop: (_, _) {
                  setState(() {
                    _initialLoaded = true;
                    _progress = 1.0;
                  });
                },
                onReceivedError: (_, req, err) {
                  if (req.isForMainFrame ?? true) {
                    setState(() {
                      _hasError = true;
                      _initialLoaded = true;
                      _errorMessage = err.description;
                    });
                  }
                },
                onPermissionRequest: (_, request) async {
                  // Minta izin mikrofon / kamera OS untuk fitur Intercom WebRTC
                  final resources = request.resources;
                  if (resources.contains(PermissionResourceType.MICROPHONE)) {
                    await Permission.microphone.request();
                  }
                  if (resources.contains(PermissionResourceType.CAMERA)) {
                    await Permission.camera.request();
                  }
                  return PermissionResponse(
                    resources: resources,
                    action: PermissionResponseAction.GRANT,
                  );
                },
                onGeolocationPermissionsShowPrompt: (_, origin) async {
                  final status = await Permission.locationWhenInUse.request();
                  return GeolocationPermissionShowPromptResponse(
                    origin: origin,
                    allow: status.isGranted,
                    retain: true,
                  );
                },
                shouldOverrideUrlLoading: (_, navAction) async {
                  final raw = navAction.request.url;
                  if (raw == null) return NavigationActionPolicy.ALLOW;
                  final handled = await _handleExternalUrl(Uri.parse(raw.toString()));
                  return handled ? NavigationActionPolicy.CANCEL : NavigationActionPolicy.ALLOW;
                },
              ),

              // Progress bar kuning marka tipis saat pindah/muat awal
              if (_progress > 0 && _progress < 1)
                Positioned(
                  top: 0,
                  left: 0,
                  right: 0,
                  child: LinearProgressIndicator(
                    value: _progress,
                    minHeight: 2.5,
                    color: const Color(0xFFF5C400),
                    backgroundColor: Colors.transparent,
                  ),
                ),

              // Indikator melayang kecil saat Background GPS Lock-Screen aktif
              ValueListenableBuilder<RideTrackingState>(
                valueListenable: BackgroundGpsService.instance.state,
                builder: (_, st, _) {
                  if (!st.active) return const SizedBox.shrink();
                  final needsAttention = !st.hasAlwaysPermission || (Platform.isAndroid && !st.batteryIgnored);
                  return Positioned(
                    top: 6,
                    left: 0,
                    right: 0,
                    child: Center(
                      child: GestureDetector(
                        onTap: () => _showTrackingSheet(st),
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                          decoration: BoxDecoration(
                            color: const Color(0xFF15181B).withValues(alpha: 0.88),
                            borderRadius: BorderRadius.circular(99),
                            border: Border.all(
                              color: needsAttention ? const Color(0xFFF5C400) : const Color(0xFF46B47A),
                              width: 1.2,
                            ),
                            boxShadow: const [BoxShadow(color: Colors.black38, blurRadius: 8)],
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Container(
                                width: 7,
                                height: 7,
                                decoration: BoxDecoration(
                                  color: needsAttention ? const Color(0xFFF5C400) : const Color(0xFF46B47A),
                                  shape: BoxShape.circle,
                                ),
                              ),
                              const SizedBox(width: 6),
                              Text(
                                st.queuedCount > 0
                                    ? 'GPS Background · ${st.queuedCount} antre offline'
                                    : needsAttention
                                        ? 'GPS Background · Ketuk optimalkan lock screen'
                                        : 'GPS Lock-Screen Aktif',
                                style: const TextStyle(
                                  fontSize: 11,
                                  fontWeight: FontWeight.w700,
                                  color: Colors.white,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                  );
                },
              ),

              // Layar Splash awal Brendy App (sama persis tema aspal + kuning marka)
              if (!_initialLoaded)
                Container(
                  color: const Color(0xFF111417),
                  alignment: Alignment.center,
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Image.asset('assets/logo_badge.png', height: 150),
                      const SizedBox(height: 22),
                      const SizedBox(
                        width: 28,
                        height: 28,
                        child: CircularProgressIndicator(
                          strokeWidth: 3,
                          color: Color(0xFFF5C400),
                        ),
                      ),
                    ],
                  ),
                ),

              // Layar Offline / Gagal muat
              if (_hasError)
                Container(
                  color: const Color(0xFF111417),
                  padding: const EdgeInsets.all(28),
                  alignment: Alignment.center,
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Image.asset('assets/logo_badge.png', height: 112),
                      const SizedBox(height: 18),
                      const Text(
                        'Koneksi terputus',
                        style: TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: Colors.white),
                      ),
                      const SizedBox(height: 8),
                      Text(
                        _errorMessage.isNotEmpty
                            ? 'Tidak dapat terhubung ke server Brendy App ($_errorMessage). Periksa koneksi internet lalu coba lagi.'
                            : 'Tidak dapat terhubung ke server Brendy App. Periksa koneksi internet lalu coba lagi.',
                        textAlign: TextAlign.center,
                        style: const TextStyle(fontSize: 14, color: Color(0xFF9BA5B0)),
                      ),
                      const SizedBox(height: 22),
                      FilledButton(
                        style: FilledButton.styleFrom(
                          backgroundColor: const Color(0xFFF5C400),
                          foregroundColor: const Color(0xFF15181B),
                          padding: const EdgeInsets.symmetric(horizontal: 28, vertical: 14),
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                        ),
                        onPressed: () {
                          setState(() {
                            _hasError = false;
                            _progress = 0.1;
                          });
                          _web?.loadUrl(urlRequest: URLRequest(url: WebUri(kAppUrl)));
                        },
                        child: const Text('Coba lagi', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
                      ),
                    ],
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}
