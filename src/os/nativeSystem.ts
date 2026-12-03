import { Capacitor, registerPlugin } from '@capacitor/core';

export type HapticStyle = 'light' | 'medium' | 'heavy' | 'success' | 'warning' | 'error';

export interface DeviceStatus {
  batteryLevel: number | null;
  isCharging: boolean;
  brightness: number | null;
  torchOn: boolean;
}

export interface BiometricAuthResult {
  success: boolean;
  biometryType: string;
  error?: string;
}

export interface NativeNotificationOptions {
  id: string;
  title: string;
  body: string;
  delaySeconds?: number;
  hour?: number;
  minute?: number;
  repeats?: boolean;
}

export interface HardwareTelemetry {
  ramTotalGB: number;
  processorCount: number;
  thermalState: 'normal' | 'morno' | 'quente' | 'critico';
  lowPowerMode: boolean;
  systemUptimeSec: number;
  freeStorageGB: number;
  totalStorageGB: number;
}

interface UbuntuSystemPluginApi {
  getDeviceStatus(): Promise<{
    batteryLevel: number;
    isCharging: boolean;
    batteryState: string;
    brightness: number;
    torchOn: boolean;
  }>;
  setBrightness(options: { level: number }): Promise<{ brightness: number }>;
  setTorch(options: { enabled: boolean }): Promise<{ enabled: boolean; available: boolean }>;
  haptic(options: { style: HapticStyle }): Promise<void>;
  authenticateBiometric(): Promise<BiometricAuthResult>;
  scheduleNotification(options: NativeNotificationOptions): Promise<{ scheduled: boolean }>;
  cancelNotification(options: { id: string }): Promise<void>;
  getHardwareTelemetry(): Promise<HardwareTelemetry>;
  captureScreenshot(): Promise<{ base64: string; width: number; height: number }>;
  speakText(options: { text: string; rate?: number }): Promise<void>;
  stopSpeaking(): Promise<void>;
}

const UbuntuSystem = registerPlugin<UbuntuSystemPluginApi>('UbuntuSystem');

export async function getDeviceStatus(): Promise<DeviceStatus> {
  if (Capacitor.isNativePlatform()) {
    try {
      const res = await UbuntuSystem.getDeviceStatus();
      return {
        batteryLevel: res.batteryLevel >= 0 ? res.batteryLevel : null,
        isCharging: Boolean(res.isCharging),
        brightness: typeof res.brightness === 'number' ? res.brightness : null,
        torchOn: Boolean(res.torchOn),
      };
    } catch {
      return { batteryLevel: null, isCharging: false, brightness: null, torchOn: false };
    }
  }

  try {
    const nav = navigator as Navigator & {
      getBattery?: () => Promise<{ level: number; charging: boolean }>;
    };
    if (typeof navigator !== 'undefined' && typeof nav.getBattery === 'function') {
      const bat = await nav.getBattery();
      return {
        batteryLevel: Math.round(bat.level * 100),
        isCharging: Boolean(bat.charging),
        brightness: null,
        torchOn: false,
      };
    }
  } catch {}

  return { batteryLevel: null, isCharging: false, brightness: null, torchOn: false };
}

export async function setNativeBrightness(level: number): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await UbuntuSystem.setBrightness({ level });
  } catch {}
}

export async function setNativeTorch(enabled: boolean): Promise<{ enabled: boolean; available: boolean }> {
  if (!Capacitor.isNativePlatform()) {
    return { enabled: false, available: false };
  }
  try {
    return await UbuntuSystem.setTorch({ enabled });
  } catch {
    return { enabled: false, available: false };
  }
}

export function triggerNativeHaptic(style: HapticStyle = 'light'): void {
  if (Capacitor.isNativePlatform()) {
    void UbuntuSystem.haptic({ style }).catch(() => {});
    return;
  }
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(style === 'error' ? [20, 30, 20] : style === 'heavy' ? 22 : 12);
    }
  } catch {}
}

export async function authenticateBiometric(): Promise<BiometricAuthResult> {
  if (!Capacitor.isNativePlatform()) {
    return {
      success: false,
      biometryType: 'none',
      error: 'Biometria disponível no aplicativo nativo.',
    };
  }
  try {
    return await UbuntuSystem.authenticateBiometric();
  } catch (err) {
    return {
      success: false,
      biometryType: 'none',
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function scheduleNativeNotification(opts: NativeNotificationOptions): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    try {
      const res = await UbuntuSystem.scheduleNotification(opts);
      return Boolean(res.scheduled);
    } catch {
      return false;
    }
  }

  try {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'default') {
        await Notification.requestPermission();
      }
      if (Notification.permission === 'granted' && opts.delaySeconds && opts.delaySeconds <= 3600) {
        window.setTimeout(() => {
          new Notification(opts.title, { body: opts.body });
        }, Math.max(1000, Math.round(opts.delaySeconds * 1000)));
        return true;
      }
    }
  } catch {}
  return false;
}

export async function cancelNativeNotification(id: string): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await UbuntuSystem.cancelNotification({ id });
  } catch {}
}

export async function getHardwareTelemetry(): Promise<HardwareTelemetry> {
  if (Capacitor.isNativePlatform()) {
    try {
      return await UbuntuSystem.getHardwareTelemetry();
    } catch {}
  }
  const nav = (typeof navigator !== 'undefined' ? navigator : {}) as Navigator & {
    deviceMemory?: number;
  };
  return {
    ramTotalGB: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : 8,
    processorCount: typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : 6,
    thermalState: 'normal',
    lowPowerMode: false,
    systemUptimeSec: typeof performance !== 'undefined' ? Math.round(performance.now() / 1000) : 120,
    freeStorageGB: 42.5,
    totalStorageGB: 128,
  };
}

export async function captureNativeScreenshot(): Promise<string | null> {
  if (Capacitor.isNativePlatform()) {
    try {
      const res = await UbuntuSystem.captureScreenshot();
      if (res.base64) return `data:image/jpeg;base64,${res.base64}`;
    } catch {}
  }
  return null;
}

export async function speakText(text: string, rate = 0.5): Promise<void> {
  const clean = text.trim();
  if (!clean) return;
  if (Capacitor.isNativePlatform()) {
    try {
      await UbuntuSystem.speakText({ text: clean, rate });
      return;
    } catch {}
  }
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utt = new SpeechSynthesisUtterance(clean);
      utt.lang = 'pt-BR';
      utt.rate = Math.max(0.6, Math.min(1.6, rate * 2));
      window.speechSynthesis.speak(utt);
    }
  } catch {}
}

export async function stopSpeaking(): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    try {
      await UbuntuSystem.stopSpeaking();
      return;
    } catch {}
  }
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  } catch {}
}
