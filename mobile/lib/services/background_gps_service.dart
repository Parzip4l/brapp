import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:geolocator/geolocator.dart';
import 'package:http/http.dart' as http;
import 'package:permission_handler/permission_handler.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:wakelock_plus/wakelock_plus.dart';

class RideTrackingState {
  final bool active;
  final String? tourId;
  final String? tourName;
  final bool hasAlwaysPermission;
  final bool batteryIgnored;
  final int sentCount;
  final int queuedCount;
  final DateTime? lastSentAt;
  final String? lastError;

  const RideTrackingState({
    this.active = false,
    this.tourId,
    this.tourName,
    this.hasAlwaysPermission = false,
    this.batteryIgnored = false,
    this.sentCount = 0,
    this.queuedCount = 0,
    this.lastSentAt,
    this.lastError,
  });

  RideTrackingState copyWith({
    bool? active,
    String? tourId,
    String? tourName,
    bool? hasAlwaysPermission,
    bool? batteryIgnored,
    int? sentCount,
    int? queuedCount,
    DateTime? lastSentAt,
    String? lastError,
    bool clearError = false,
  }) {
    return RideTrackingState(
      active: active ?? this.active,
      tourId: tourId ?? this.tourId,
      tourName: tourName ?? this.tourName,
      hasAlwaysPermission: hasAlwaysPermission ?? this.hasAlwaysPermission,
      batteryIgnored: batteryIgnored ?? this.batteryIgnored,
      sentCount: sentCount ?? this.sentCount,
      queuedCount: queuedCount ?? this.queuedCount,
      lastSentAt: lastSentAt ?? this.lastSentAt,
      lastError: clearError ? null : (lastError ?? this.lastError),
    );
  }
}

/// Service native untuk menjaga GPS & sinkronisasi posisi tetap aktif saat HP di-lock screen.
/// Android: menggunakan Foreground Service Notification (via geolocator AndroidSettings).
/// iOS: menggunakan AppleSettings(allowBackgroundLocationUpdates: true, pauseLocationUpdatesAutomatically: false).
class BackgroundGpsService {
  BackgroundGpsService._();
  static final BackgroundGpsService instance = BackgroundGpsService._();

  static const _kTokenKey = 'brapp_native_token';
  static const _kApiBaseKey = 'brapp_native_api_base';
  static const _kQueuePrefix = 'brapp_native_gps_q_';
  static const _maxQueuePoints = 1500;
  static const _postIntervalSec = 10;

  final ValueNotifier<RideTrackingState> state = ValueNotifier(const RideTrackingState());

  StreamSubscription<Position>? _sub;
  String? _token;
  String _apiBase = 'https://brapp.gm-tekno.com/api';
  DateTime? _lastPostedAt;
  bool _flushing = false;

  Future<void> init() async {
    final prefs = await SharedPreferences.getInstance();
    _token = prefs.getString(_kTokenKey);
    _apiBase = prefs.getString(_kApiBaseKey) ?? _apiBase;
    await refreshPermissionStatus();
  }

  Future<void> syncAuth({String? token, String? apiBase}) async {
    final prefs = await SharedPreferences.getInstance();
    if (apiBase != null && apiBase.isNotEmpty) {
      _apiBase = apiBase.replaceAll(RegExp(r'/+$'), '');
      await prefs.setString(_kApiBaseKey, _apiBase);
    }
    _token = (token != null && token.isNotEmpty) ? token : null;
    if (_token != null) {
      await prefs.setString(_kTokenKey, _token!);
    } else {
      await prefs.remove(_kTokenKey);
      await stopRide();
    }
  }

  Future<void> refreshPermissionStatus() async {
    final always = await Permission.locationAlways.isGranted;
    final batt = Platform.isAndroid ? await Permission.ignoreBatteryOptimizations.isGranted : true;
    state.value = state.value.copyWith(
      hasAlwaysPermission: always,
      batteryIgnored: batt,
    );
  }

  Future<bool> requestBackgroundPermissions() async {
    // 1. Izin notifikasi (Android 13+) agar Foreground Service notification tampil
    if (Platform.isAndroid) {
      await Permission.notification.request();
    }
    // 2. Izin lokasi saat digunakan terlebih dahulu
    var whenInUse = await Permission.locationWhenInUse.status;
    if (!whenInUse.isGranted) {
      whenInUse = await Permission.locationWhenInUse.request();
    }
    if (!whenInUse.isGranted) {
      await refreshPermissionStatus();
      return false;
    }
    // 3. Upgrade ke lokasi "Selalu / Always" agar tetap hidup saat lock screen
    var always = await Permission.locationAlways.status;
    if (!always.isGranted) {
      always = await Permission.locationAlways.request();
    }
    await refreshPermissionStatus();
    return whenInUse.isGranted;
  }

  Future<void> requestIgnoreBatteryOptimizations() async {
    if (!Platform.isAndroid) return;
    await Permission.ignoreBatteryOptimizations.request();
    await refreshPermissionStatus();
  }

  Future<void> startRide({
    required String tourId,
    required String tourName,
    String? apiBase,
  }) async {
    if (apiBase != null && apiBase.isNotEmpty) {
      _apiBase = apiBase.replaceAll(RegExp(r'/+$'), '');
    }

    // Jika tour yang sama sudah aktif, tidak perlu restart stream
    if (state.value.active && state.value.tourId == tourId && _sub != null) {
      return;
    }

    await stopRide();

    final ok = await requestBackgroundPermissions();
    if (!ok) {
      state.value = state.value.copyWith(
        active: false,
        lastError: 'Izin lokasi belum diberikan. Aktifkan izin Lokasi di pengaturan HP.',
      );
      return;
    }

    try {
      await WakelockPlus.enable();
    } catch (_) {}

    final existingQueue = await _loadQueue(tourId);
    state.value = state.value.copyWith(
      active: true,
      tourId: tourId,
      tourName: tourName,
      sentCount: 0,
      queuedCount: existingQueue.length,
      clearError: true,
    );

    final LocationSettings settings;
    if (Platform.isAndroid) {
      settings = AndroidSettings(
        accuracy: LocationAccuracy.bestForNavigation,
        distanceFilter: 8,
        intervalDuration: const Duration(seconds: 6),
        foregroundNotificationConfig: ForegroundNotificationConfig(
          notificationTitle: 'Brendy App · $tourName',
          notificationText: 'GPS aktif merekam rute touring (tetap terhubung di lock screen)',
          enableWakeLock: true,
          setOngoing: true,
          notificationIcon: const AndroidResource(name: 'ic_launcher', defType: 'mipmap'),
        ),
      );
    } else if (Platform.isIOS) {
      settings = AppleSettings(
        accuracy: LocationAccuracy.bestForNavigation,
        activityType: ActivityType.automotiveNavigation,
        distanceFilter: 8,
        pauseLocationUpdatesAutomatically: false,
        allowBackgroundLocationUpdates: true,
        showBackgroundLocationIndicator: true,
      );
    } else {
      settings = const LocationSettings(
        accuracy: LocationAccuracy.high,
        distanceFilter: 8,
      );
    }

    _lastPostedAt = null;
    _sub = Geolocator.getPositionStream(locationSettings: settings).listen(
      (pos) => _onPosition(tourId, pos),
      onError: (Object err) {
        state.value = state.value.copyWith(lastError: 'Sinyal GPS terganggu: $err');
      },
    );

    // Flush antrean offline bila masih ada sisa dari sesi sebelumnya
    if (existingQueue.isNotEmpty) {
      unawaited(_flushQueue(tourId));
    }
  }

  Future<void> stopRide() async {
    final curTour = state.value.tourId;
    await _sub?.cancel();
    _sub = null;
    try {
      await WakelockPlus.disable();
    } catch (_) {}
    if (curTour != null) {
      unawaited(_flushQueue(curTour));
    }
    state.value = state.value.copyWith(active: false, clearError: true);
  }

  Future<void> _onPosition(String tourId, Position pos) async {
    final now = DateTime.now();
    if (_lastPostedAt != null && now.difference(_lastPostedAt!).inSeconds < _postIntervalSec) {
      return;
    }
    _lastPostedAt = now;

    final point = <String, dynamic>{
      'lat': pos.latitude,
      'lng': pos.longitude,
      'heading': pos.heading >= 0 ? pos.heading : null,
      'speed': pos.speed >= 0 ? pos.speed : null,
      'accuracy': pos.accuracy >= 0 ? pos.accuracy : null,
      'altitude': pos.altitude,
      'recorded_at': now.millisecondsSinceEpoch ~/ 1000,
    };

    if (_token == null || _token!.isEmpty) {
      await _enqueue(tourId, point);
      return;
    }

    try {
      final res = await http
          .post(
            Uri.parse('$_apiBase/tours/$tourId/position'),
            headers: _headers(),
            body: jsonEncode(point),
          )
          .timeout(const Duration(seconds: 8));

      if (res.statusCode >= 200 && res.statusCode < 300) {
        state.value = state.value.copyWith(
          sentCount: state.value.sentCount + 1,
          lastSentAt: now,
          clearError: true,
        );
        if (state.value.queuedCount > 0) {
          unawaited(_flushQueue(tourId));
        }
      } else {
        await _enqueue(tourId, point);
      }
    } catch (_) {
      await _enqueue(tourId, point);
    }
  }

  Map<String, String> _headers() {
    final headers = <String, String>{
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'X-Brapp': '1',
    };
    if (_token != null) {
      headers['Authorization'] = 'Bearer $_token';
      headers['X-Brapp-Token'] = _token!;
    }
    return headers;
  }

  Future<List<Map<String, dynamic>>> _loadQueue(String tourId) async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString('$_kQueuePrefix$tourId');
    if (raw == null || raw.isEmpty) return [];
    try {
      final list = jsonDecode(raw) as List<dynamic>;
      return list.whereType<Map<String, dynamic>>().toList();
    } catch (_) {
      return [];
    }
  }

  Future<void> _saveQueue(String tourId, List<Map<String, dynamic>> list) async {
    final prefs = await SharedPreferences.getInstance();
    if (list.isEmpty) {
      await prefs.remove('$_kQueuePrefix$tourId');
    } else {
      await prefs.setString('$_kQueuePrefix$tourId', jsonEncode(list));
    }
    state.value = state.value.copyWith(queuedCount: list.length);
  }

  Future<void> _enqueue(String tourId, Map<String, dynamic> pt) async {
    final list = await _loadQueue(tourId);
    list.add(pt);
    final trimmed = list.length > _maxQueuePoints ? list.sublist(list.length - _maxQueuePoints) : list;
    await _saveQueue(tourId, trimmed);
  }

  Future<void> _flushQueue(String tourId) async {
    if (_flushing || _token == null || _token!.isEmpty) return;
    _flushing = true;
    try {
      var list = await _loadQueue(tourId);
      while (list.isNotEmpty) {
        final chunk = list.take(100).toList();
        final res = await http
            .post(
              Uri.parse('$_apiBase/tours/$tourId/positions/batch'),
              headers: _headers(),
              body: jsonEncode({'points': chunk}),
            )
            .timeout(const Duration(seconds: 12));
        if (res.statusCode < 200 || res.statusCode >= 300) break;
        list = list.sublist(chunk.length);
        await _saveQueue(tourId, list);
      }
    } catch (_) {
      /* tetap simpan di antrean lokal untuk dicoba lagi saat sinyal kembali */
    } finally {
      _flushing = false;
    }
  }
}
