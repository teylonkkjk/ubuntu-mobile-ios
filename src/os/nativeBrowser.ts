import { Browser } from '@capacitor/browser';
import { Capacitor, registerPlugin } from '@capacitor/core';

interface UbuntuWebViewPluginApi {
  open(options: { url: string; title?: string }): Promise<void>;
}

const UbuntuWebView = registerPlugin<UbuntuWebViewPluginApi>('UbuntuWebView');

export async function openUrlNative(rawUrl: string, toolbarColor = '#1E293B'): Promise<void> {
  const url = rawUrl.trim();
  if (!url) return;

  if (!/^https?:\/\//i.test(url)) {
    window.location.href = url;
    return;
  }

  if (Capacitor.isNativePlatform()) {
    try {
      await UbuntuWebView.open({ url });
      return;
    } catch {
      await Browser.open({
        url,
        toolbarColor,
        presentationStyle: 'popover',
      });
      return;
    }
  }

  window.open(url, '_blank', 'noopener,noreferrer');
}
