import { Browser } from '@capacitor/browser';
import { Capacitor, type PluginListenerHandle, registerPlugin } from '@capacitor/core';

export interface NativeBrowserDownloadEvent {
  name: string;
  mimeType: string;
  base64: string;
  size: number;
}

export interface NativeBrowserInstallAppEvent {
  title: string;
  url: string;
}

export interface NativeBrowserBookmarkEvent {
  title: string;
  url: string;
}

interface UbuntuWebViewPluginApi {
  open(options: { url: string; title?: string }): Promise<void>;
  addListener(
    eventName: 'fileDownloaded',
    listenerFunc: (data: NativeBrowserDownloadEvent) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'installWebApp',
    listenerFunc: (data: NativeBrowserInstallAppEvent) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'bookmarkPage',
    listenerFunc: (data: NativeBrowserBookmarkEvent) => void,
  ): Promise<PluginListenerHandle>;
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

export function onNativeBrowserDownload(
  cb: (ev: NativeBrowserDownloadEvent) => void,
): () => void {
  if (!Capacitor.isNativePlatform()) return () => {};
  let handle: PluginListenerHandle | null = null;
  let cancelled = false;
  void UbuntuWebView.addListener('fileDownloaded', cb).then((h) => {
    if (cancelled) {
      void h.remove();
    } else {
      handle = h;
    }
  });
  return () => {
    cancelled = true;
    if (handle) void handle.remove();
  };
}

export function onNativeBrowserInstallApp(
  cb: (ev: NativeBrowserInstallAppEvent) => void,
): () => void {
  if (!Capacitor.isNativePlatform()) return () => {};
  let handle: PluginListenerHandle | null = null;
  let cancelled = false;
  void UbuntuWebView.addListener('installWebApp', cb).then((h) => {
    if (cancelled) {
      void h.remove();
    } else {
      handle = h;
    }
  });
  return () => {
    cancelled = true;
    if (handle) void handle.remove();
  };
}

export function onNativeBrowserBookmark(
  cb: (ev: NativeBrowserBookmarkEvent) => void,
): () => void {
  if (!Capacitor.isNativePlatform()) return () => {};
  let handle: PluginListenerHandle | null = null;
  let cancelled = false;
  void UbuntuWebView.addListener('bookmarkPage', cb).then((h) => {
    if (cancelled) {
      void h.remove();
    } else {
      handle = h;
    }
  });
  return () => {
    cancelled = true;
    if (handle) void handle.remove();
  };
}
