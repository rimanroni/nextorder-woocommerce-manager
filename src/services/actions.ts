import * as Crypto from 'expo-crypto';
import {
  addLocalNote, enqueueOp, setLocalOrderStatus, setProductPriceLocal, setProductStockLocal,
} from '@/database/repositories';
import { isOnline } from './network';
import { flushPendingOps } from './sync';

/** All writes are local-first: update SQLite immediately, queue, then reconcile with WooCommerce. */
async function dispatch(storeId: string) {
  if (await isOnline()) await flushPendingOps(storeId);
}

export async function changeOrderStatus(storeId: string, orderId: number, status: string): Promise<void> {
  await setLocalOrderStatus(storeId, orderId, status);
  await enqueueOp({
    id: Crypto.randomUUID(), storeId, resource: 'order', resourceId: orderId,
    action: 'update_order_status', payload: { status },
  });
  await dispatch(storeId);
}

export async function submitOrderNote(storeId: string, orderId: number, note: string): Promise<void> {
  const tempId = await addLocalNote(storeId, orderId, note);
  await enqueueOp({
    id: Crypto.randomUUID(), storeId, resource: 'order', resourceId: orderId,
    action: 'add_order_note', payload: { note, tempId },
  });
  await dispatch(storeId);
}

export async function changeProductStock(storeId: string, productId: number, quantity: number): Promise<void> {
  await setProductStockLocal(storeId, productId, quantity);
  await enqueueOp({
    id: Crypto.randomUUID(), storeId, resource: 'product', resourceId: productId,
    action: 'update_product_stock', payload: { stock_quantity: quantity },
  });
  await dispatch(storeId);
}

export async function changeProductPrice(storeId: string, productId: number, price: string, salePrice = ''): Promise<void> {
  await setProductPriceLocal(storeId, productId, price, salePrice);
  await enqueueOp({
    id: Crypto.randomUUID(), storeId, resource: 'product', resourceId: productId,
    action: 'update_product_price', payload: { price, sale_price: salePrice },
  });
  await dispatch(storeId);
}
