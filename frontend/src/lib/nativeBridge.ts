/**
 * Jembatan komunikasi antara Brendy Web App dan aplikasi native Flutter (Android & iOS).
 * Di browser biasa semua fungsi aman no-op; di dalam Flutter WebView ia mengaktifkan:
 * - Sinkronisasi Bearer token untuk Background GPS saat lock screen
 * - Start/Stop Android Foreground Service & iOS Background Location saat Mode Ride
 * - Native Share Sheet PNG (WhatsApp Status / Instagram Story)
 */

interface FlutterInAppWebView {
  callHandler(name: string, ...args: unknown[]): Promise<unknown>;
}

declare global {
  interface Window {
    flutter_inappwebview?: FlutterInAppWebView;
    __BRENDY_NATIVE__?: boolean;
  }
}

export function isNativeApp(): boolean {
  return Boolean(typeof window !== 'undefined' && (window.__BRENDY_NATIVE__ || window.flutter_inappwebview));
}

async function callNative(name: string, payload?: unknown): Promise<unknown> {
  if (!window.flutter_inappwebview) return null;
  try {
    return await window.flutter_inappwebview.callHandler(name, payload ?? {});
  } catch {
    return null;
  }
}

export async function nativeSyncAuth(token: string | null, userName?: string): Promise<void> {
  if (!isNativeApp()) return;
  await callNative('brendySyncAuth', {
    token,
    userName: userName ?? '',
    apiBase: `${location.origin}/api`,
  });
}

export async function nativeStartRide(tourId: string, tourName: string): Promise<void> {
  if (!isNativeApp()) return;
  await callNative('brendyStartRide', {
    tourId,
    tourName,
    apiBase: `${location.origin}/api`,
  });
}

export async function nativeStopRide(): Promise<void> {
  if (!isNativeApp()) return;
  await callNative('brendyStopRide', {});
}

export async function nativeSharePng(dataUrl: string, filename: string, text: string): Promise<boolean> {
  if (!isNativeApp()) return false;
  const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
  const res = await callNative('brendySharePng', { base64, filename, text });
  return res === true;
}
