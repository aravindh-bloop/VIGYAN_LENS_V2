// A light tap under the finger (Android vibration through Capacitor; nothing in a browser).
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { isNative } from './native';

export function tap() { if (isNative) void Haptics.impact({ style: ImpactStyle.Light }).catch(() => {}); }
export function success() { if (isNative) void Haptics.notification({ type: NotificationType.Success }).catch(() => {}); }
export function warn() { if (isNative) void Haptics.notification({ type: NotificationType.Warning }).catch(() => {}); }
