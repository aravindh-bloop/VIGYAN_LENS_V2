// The Android shell (Capacitor): the hardware back button walks back through the app's screens and only leaves the
// app from the home screen.
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';

export const isNative = Capacitor.isNativePlatform();

export function installNativeHandlers() {
  if (!isNative) return;
  void App.addListener('backButton', () => {
    // a sheet (the quiz) closes first
    const close = document.querySelector<HTMLButtonElement>('.sheet [aria-label^="Close"]');
    if (close) { close.click(); return; }
    if (location.pathname === '/' || location.pathname === '') void App.exitApp();
    else history.back();
  });
}
