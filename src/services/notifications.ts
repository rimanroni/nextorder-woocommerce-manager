import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import Constants from 'expo-constants';
import type { NotificationRecord, Order, Store } from '@/types';
import { saveExpoPushToken } from './credentials';
import { registerBridgeDevice } from './bridge';
import { emitNewOrderAlert, recordNotification } from './notificationsShared';
import { formatMoney } from '@/utils/format';

export { onNewOrderAlert } from './notificationsShared';

let configured = false;

/** Call once from the root layout. Registers the foreground handler and push token. */
export async function configureNotifications(): Promise<void> {
  if (Platform.OS === 'web') return;
  if (configured) return;
  configured = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });
  await Notifications.setNotificationChannelAsync('orders', {
    name: 'Orders',
    importance: AndroidImportance.MAX,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: '#29A9E8',
    sound: 'default',
  });
  await registerPushToken();
}

export function onNotificationResponse(handler: (response: Notifications.NotificationResponse) => void) {
  if (Platform.OS === 'web') return { remove: () => undefined };
  try {
    return Notifications.addNotificationResponseReceivedListener(handler);
  } catch {
    return { remove: () => undefined };
  }
}

/** Handles the notification that launched the app (cold start). */
export async function getLastNotificationResponse(): Promise<Notifications.NotificationResponse | null> {
  if (Platform.OS === 'web') return null;
  return Notifications.getLastNotificationResponseAsync().catch(() => null);
}

export async function getNotificationPermission(): Promise<{ granted: boolean }> {
  if (Platform.OS === 'web') return { granted: false };
  return Notifications.getPermissionsAsync().catch(() => ({ granted: false }));
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const current = await getNotificationPermission();
  if (current.granted) return true;
  const next = await Notifications.requestPermissionsAsync().catch(() => ({ granted: false }));
  return next.granted;
}

export async function registerPushToken(): Promise<string | null> {
  const granted = await requestNotificationPermission();
  if (!granted) return null;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
  if (!projectId || projectId.startsWith('00000000')) {
    // No EAS project configured yet — local notifications still work.
    return null;
  }
  try {
    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    if (token) {
      await saveExpoPushToken(token);
      // Best effort: the core app works even if the bridge is not configured.
      await registerBridgeDevice().catch(() => undefined);
    }
    return token;
  } catch {
    return null;
  }
}

export async function presentLocalNotification(input: {
  title: string;
  body: string;
  storeId: string;
  orderId?: number;
  type: NotificationRecord['type'];
  record?: boolean;
}): Promise<void> {
  const data = { storeId: input.storeId, orderId: input.orderId, type: input.type, kind: 'nextorder' };
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: input.title,
        body: input.body,
        data,
        sound: true,
      },
      // SDK 58: the Android channel belongs on the trigger, not on the content.
      trigger: Platform.OS === 'android' ? { channelId: 'orders' } : null,
    });
  } catch {
    // Native notifications can be unavailable in Expo Go — history still records the event.
  }
  await recordNotification({
    title: input.title,
    body: input.body,
    storeId: input.storeId,
    orderId: input.orderId,
    type: input.type,
    record: input.record,
  });
}

export async function notifyNewOrder(store: Store, order: Order): Promise<void> {
  emitNewOrderAlert(order);
  await presentLocalNotification({
    title: `New order ${order.number}`,
    body: `${order.customerName} · ${formatMoney(order.total, order.currencySymbol)}`,
    storeId: store.id,
    orderId: order.id,
    type: 'new_order',
  });
}

export async function notifyStatusChange(store: Store, order: Order): Promise<void> {
  await presentLocalNotification({
    title: `Order ${order.number} updated`,
    body: `Status changed to ${order.status}`,
    storeId: store.id,
    orderId: order.id,
    type: 'status_change',
  });
}

export async function notifySync(store: Store, message: string): Promise<void> {
  await presentLocalNotification({
    title: 'NextOrder sync',
    body: `${store.name}: ${message}`,
    storeId: store.id,
    type: 'sync',
  });
}
