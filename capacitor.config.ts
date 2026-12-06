import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.opencal.app',
  appName: 'OpenCal',
  webDir: 'dist',
  android: {
    backgroundColor: '#0F0F11',
    allowMixedContent: true,
  },
  plugins: {
    CapacitorHttp: {
      // Leave global fetch unpatched so local WebView assets and blob URLs keep working;
      // API adapters call CapacitorHttp.request() directly via platformBridge.httpFetch.
      enabled: false,
    },
    StatusBar: {
      overlaysWebView: false,
      style: 'DARK',
      backgroundColor: '#0F0F11',
    },
  },
};

export default config;
