import * as Haptics from 'expo-haptics';

/** Tactile feedback helpers; silently no-op on unsupported devices or tests. */
export const haptics = {
  tap() {
    Haptics.selectionAsync().catch(() => undefined);
  },
  light() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
  },
  success() {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
  },
  warning() {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
  },
};
