import type { NotificationRecord, Order, Store } from '@/types';
import { emitNewOrderAlert, recordNotification } from './notificationsShared';
import { formatMoney } from '@/utils/format';

export { onNewOrderAlert } from './notificationsShared';

export async function configureNotifications(): Promise<void> {}

export function onNotificationResponse(_handler: (response: any) => void) {
  return { remove: () => undefined };
}

export async function getLastNotificationResponse(): Promise<any> {
  return null;
}

export async function getNotificationPermission(): Promise<{ granted: boolean }> {
  return { granted: false };
}

export async function requestNotificationPermission(): Promise<boolean> {
  return false;
}

export async function registerPushToken(): Promise<string | null> {
  return null;
}

export async function presentLocalNotification(input: {
  title: string;
  body: string;
  storeId: string;
  orderId?: number;
  type: NotificationRecord['type'];
  record?: boolean;
}): Promise<void> {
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
