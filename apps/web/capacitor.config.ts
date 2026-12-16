// The Android app: this web build, served inside the app from https://localhost. The server (Gemini, the voice tutor)
// stays separate: VITE_API_BASE at build time, or Settings → Server address on the phone.
import type { CapacitorConfig } from '@capacitor/cli';

// CAP_ALLOW_HTTP=1 when syncing a test build that talks to a laptop over plain http on the Wi-Fi network
// (http://localhost through `adb reverse` works without it).
const allowHttp = process.env.CAP_ALLOW_HTTP === '1';

const config: CapacitorConfig = {
  appId: 'in.vigyanlens.app',
  appName: 'VIGYAN LENS',
  webDir: 'dist',
  android: {
    allowMixedContent: allowHttp,
    webContentsDebuggingEnabled: true,
  },
};

export default config;
