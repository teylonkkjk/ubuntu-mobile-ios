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
