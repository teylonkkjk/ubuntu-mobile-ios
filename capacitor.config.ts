import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.ubuntu.mobile.ios',
  appName: 'Ubuntu 26.04',
  webDir: 'dist',
  ios: {
    contentInset: 'never',
    backgroundColor: '#000000',
    preferredContentMode: 'mobile',
    allowsLinkPreview: false,
  },
};

export default config;
