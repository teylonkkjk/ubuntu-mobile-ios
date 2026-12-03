import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';

export async function openUrlNative(rawUrl: string, toolbarColor = '#1E293B'): Promise<void> {
  const url = rawUrl.trim();
  if (!url) return;

  if (!/^https?:\/\//i.test(url)) {
    window.location.href = url;
    return;
  }

  if (Capacitor.isNativePlatform()) {
    await Browser.open({
      url,
      toolbarColor,
      presentationStyle: 'popover',
    });
    return;
  }

  window.open(url, '_blank', 'noopener,noreferrer');
}
