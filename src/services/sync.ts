import {
  getAllOrderIds, getOrder, getOrdersForExport, getOrderStatusMap, getStore, getPendingOps,
  upsertOrders, upsertProducts, upsertCustomers, upsertCategories, updateStoreSync, setSyncState,
  updateOp, deleteOp, setOrderSyncStatus, setLocalOrderStatus, setProductStockLocal,
  setProductPriceLocal, markProductSynced, addRemoteNote, deleteNote,
} from '@/database/repositories';
import { getCredentials } from './credentials';
import { isOnline } from './network';
import {
  fetchOrders, fetchOrderById, fetchProducts, fetchCustomers, fetchCategories, fetchOrderNotes,
  mapOrder, mapProduct, mapCustomer, mapCategory, customersFromOrders, updateOrderStatus,
  createOrderNote, updateProduct, WooError,
} from './woocommerce';
import type { Customer, Order, OrderAddress } from '@/types';
import { notifyNewOrder, notifyStatusChange, notifySync } from './notifications';

export interface SyncResult {
  ok: boolean;
  orders: number;
  products: number;
  customers: number;
  categories: number;
  appliedOps: number;
  failedOps: number;
  message: string;
}

const PER_PAGE = 50;
const MAX_PAGES = 40;

function toIso(ts: number | null): string | undefined {
  return ts ? new Date(ts - 60_000).toISOString() : undefined;
}

async function paginate<T>(loader: (page: number) => Promise<T[]>): Promise<T[]> {
  const output: T[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const batch = await loader(page);
    output.push(...batch);
    if (batch.length < PER_PAGE) break;
  }
  return output;
}

function addressToRaw(address?: OrderAddress): Record<string, any> {
  return {
    first_name: address?.firstName ?? '',
    last_name: address?.lastName ?? '',
    company: address?.company ?? '',
    address_1: address?.address1 ?? '',
    address_2: address?.address2 ?? '',
    city: address?.city ?? '',
    state: address?.state ?? '',
    postcode: address?.postcode ?? '',
    country: address?.country ?? '',
    phone: address?.phone ?? '',
    email: address?.email ?? '',
  };
}

/** Rebuilds a Woo-like raw order from cached data so old orders can still supply customer details. */
function orderToRaw(order: Order): Record<string, any> {
  return {
    id: order.id,
    number: order.number,
    customer_id: order.customerId,
    customer_name: order.customerName,
    billing: addressToRaw(order.billing),
    shipping: addressToRaw(order.shipping),
    total: order.total,
    date_created: new Date(order.dateCreated).toISOString(),
    date_modified: new Date(order.dateModified).toISOString(),
  };
}

function normEmail(value?: string): string {
  return (value || '').trim().toLowerCase();
}

function normPhone(value?: string): string {
  return (value || '').replace(/\D/g, '');
}

function fillCustomer(target: Customer, source: Customer): void {
  if (!target.name) target.name = source.name;
  if (!target.firstName) target.firstName = source.firstName;
  if (!target.lastName) target.lastName = source.lastName;
  if (!target.email) target.email = source.email;
  if (!target.phone) target.phone = source.phone;
  if (!target.dateRegistered && source.dateRegistered) target.dateRegistered = source.dateRegistered;
  if (!target.dateModified && source.dateModified) target.dateModified = source.dateModified;
  if (!target.ordersCount && source.ordersCount) target.ordersCount = source.ordersCount;
  if ((Number(target.totalSpent) || 0) < (Number(source.totalSpent) || 0)) target.totalSpent = source.totalSpent;
  for (const address of ['billing', 'shipping'] as const) {
    for (const [key, value] of Object.entries(source[address] as Record<string, any>)) {
      if (!(target[address] as Record<string, any>)[key] && value) {
        (target[address] as Record<string, any>)[key] = value;
      }
    }
  }
}

/** Keeps registered customers authoritative while filling gaps from order billing data. */
function mergeCustomers(registered: Customer[], derived: Customer[]): Customer[] {
  const merged = [...registered];
  const byEmail = new Map<string, Customer>();
  const byPhone = new Map<string, Customer>();
  const index = (customer: Customer) => {
    const email = normEmail(customer.email);
    const phone = normPhone(customer.phone);
    if (email) byEmail.set(email, customer);
    if (phone) byPhone.set(phone, customer);
  };
  for (const customer of merged) index(customer);

  for (const incoming of derived) {
    const existing = merged.find((c) => c.id === incoming.id)
      || byEmail.get(normEmail(incoming.email))
      || byPhone.get(normPhone(incoming.phone));
    if (existing) {
      fillCustomer(existing, incoming);
      index(existing);
    } else {
      merged.push(incoming);
      index(incoming);
    }
  }
  return merged;
}

/** Pull the complete WooCommerce response for one order and replace the local copy. */
export async function refreshOrderDetails(storeId: string, orderId: number): Promise<boolean> {
  if (!(await isOnline())) return false;
  const [store, creds, local] = await Promise.all([
    getStore(storeId), getCredentials(storeId), getOrder(storeId, orderId),
  ]);
  if (!store || !creds) return false;
  try {
    const raw = await fetchOrderById(store.siteUrl, creds, orderId);
    const mapped = mapOrder(raw, store);
    await upsertOrders(storeId, [mapped]);
    // A locally edited order keeps its pending status until the queued action is sent.
    if (local?.syncStatus === 'pending') await setLocalOrderStatus(storeId, orderId, local.status);
    return true;
  } catch {
    return false;
  }
}

/** Full synchronization pass for one store. Safe to call repeatedly. */
export async function syncStore(storeId: string, options: { notify?: boolean } = {}): Promise<SyncResult> {
  const result: SyncResult = { ok: false, orders: 0, products: 0, customers: 0, categories: 0, appliedOps: 0, failedOps: 0, message: '' };
  const store = await getStore(storeId);
  if (!store) { result.message = 'Store not found on this device.'; return result; }
  if (!(await isOnline())) { result.message = 'You are offline. Showing locally cached data.'; return result; }
  const creds = await getCredentials(storeId);
  if (!creds) { result.message = 'Saved credentials are missing. Reconnect this store.'; return result; }

  const beforeIds = options.notify ? new Set(await getAllOrderIds(storeId)) : null;
  const beforeStatus = options.notify ? await getOrderStatusMap(storeId) : null;
  const firstOrdersSync = store.lastSyncOrders === null;

  try {
    await setSyncState(storeId, 'orders', 'syncing');
    const rawOrders = await paginate((page) =>
      fetchOrders(store.siteUrl, creds, { page, perPage: PER_PAGE, after: toIso(store.lastSyncOrders) }),
    );
    if (rawOrders.length) {
      const mapped = rawOrders.map((raw) => mapOrder(raw, store));
      await upsertOrders(storeId, mapped);
      result.orders = mapped.length;

      if (beforeIds && beforeStatus && !firstOrdersSync) {
        for (const order of mapped) {
          if (!beforeIds.has(order.id)) {
            if (options.notify) await notifyNewOrder(store, order);
          } else if (beforeStatus[order.id] && beforeStatus[order.id] !== order.status) {
            if (options.notify) await notifyStatusChange(store, order);
          }
        }
      }
    }
    const ordersTs = Date.now();
    await updateStoreSync(storeId, 'orders', ordersTs);
    await setSyncState(storeId, 'orders', 'idle', ordersTs);
    result.orders = rawOrders.length;

    await setSyncState(storeId, 'products', 'syncing');
    const rawProducts = await paginate((page) =>
      fetchProducts(store.siteUrl, creds, { page, perPage: PER_PAGE, after: toIso(store.lastSyncProducts) }),
    );
    if (rawProducts.length) {
      await upsertProducts(storeId, rawProducts.map((raw) => mapProduct(raw, store)));
    }
    const productsTs = Date.now();
    await updateStoreSync(storeId, 'products', productsTs);
    await setSyncState(storeId, 'products', 'idle', productsTs);
    result.products = rawProducts.length;

    // Customers: use the WooCommerce endpoint when available, then always fill gaps
    // from order billing data so guest buyers and hidden customer records still appear.
    let registeredCustomers: Customer[] = [];
    let customersError: unknown = null;
    try {
      const rawCustomers = await paginate((page) => fetchCustomers(store.siteUrl, creds, { page, perPage: PER_PAGE }));
      registeredCustomers = rawCustomers.map((raw) => mapCustomer(raw, store));
    } catch (error) {
      customersError = error;
    }

    const localOrders = await getOrdersForExport(storeId);
    const rawByOrderId = new Map<number, Record<string, any>>();
    for (const raw of [...rawOrders, ...localOrders.map(orderToRaw)]) {
      const id = Number(raw?.id);
      if (Number.isFinite(id) && id) rawByOrderId.set(id, raw);
    }
    const orderCustomers = customersFromOrders([...rawByOrderId.values()], store);
    const allCustomers = mergeCustomers(registeredCustomers, orderCustomers);
    if (allCustomers.length) await upsertCustomers(storeId, allCustomers);
    const customersTs = Date.now();
    await updateStoreSync(storeId, 'customers', customersTs);
    await setSyncState(
      storeId,
      'customers',
      'idle',
      customersTs,
      customersError ? `Customers API unavailable; used order data. ${errorMessage(customersError)}` : undefined,
    );
    result.customers = allCustomers.length;

    try {
      const rawCategories = await fetchCategories(store.siteUrl, creds);
      if (rawCategories.length) await upsertCategories(storeId, rawCategories.map((raw) => mapCategory(raw, store)));
      result.categories = rawCategories.length;
    } catch { /* category permissions are optional */ }

    const flush = await flushPendingOps(storeId);
    result.appliedOps = flush.applied;
    result.failedOps = flush.failed;

    result.ok = true;
    result.message = `Synced ${result.orders} orders, ${result.products} products and ${result.customers} customers.`;
    if (options.notify) await notifySync(store, result.message).catch(() => undefined);
    return result;
  } catch (error) {
    const message = errorMessage(error);
    await setSyncState(storeId, 'orders', 'error', undefined, message).catch(() => undefined);
    result.message = message;
    return result;
  }
}

export async function syncOrderNotes(storeId: string, orderId: number): Promise<number> {
  const store = await getStore(storeId);
  const creds = await getCredentials(storeId);
  if (!store || !creds || !(await isOnline())) return 0;
  try {
    const notes = await fetchOrderNotes(store.siteUrl, creds, orderId);
    for (const note of notes) await addRemoteNote(storeId, orderId, note);
    return notes.length;
  } catch {
    return 0;
  }
}

/** Applies queued offline operations once connectivity returns. */
export async function flushPendingOps(storeId: string): Promise<{ applied: number; failed: number }> {
  const store = await getStore(storeId);
  const creds = await getCredentials(storeId);
  if (!store || !creds || !(await isOnline())) return { applied: 0, failed: 0 };
  const ops = await getPendingOps(storeId);
  let applied = 0;
  let failed = 0;

  for (const op of ops) {
    await updateOp(op.id, { status: 'processing' });
    try {
      switch (op.action) {
        case 'update_order_status': {
          const status = String(op.payload.status);
          await updateOrderStatus(store.siteUrl, creds, op.resourceId, status);
          await setOrderSyncStatus(storeId, op.resourceId, 'synced');
          break;
        }
        case 'add_order_note': {
          const note = String(op.payload.note);
          const created = await createOrderNote(store.siteUrl, creds, op.resourceId, note);
          await addRemoteNote(storeId, op.resourceId, {
            id: created?.id ?? Date.now(),
            orderId: op.resourceId,
            author: created?.author || 'You',
            content: created?.note || note,
            dateCreated: Date.now(),
            isLocal: false,
          });
          const tempId = Number(op.payload.tempId);
          if (Number.isFinite(tempId)) await deleteNote(storeId, op.resourceId, tempId);
          break;
        }
        case 'update_product_stock': {
          const stockQuantity = Number(op.payload.stock_quantity);
          await updateProduct(store.siteUrl, creds, op.resourceId, { stock_quantity: stockQuantity, manage_stock: true });
          await setProductStockLocal(storeId, op.resourceId, stockQuantity);
          await markProductSynced(storeId, op.resourceId);
          break;
        }
        case 'update_product_price': {
          const price = String(op.payload.price);
          const salePrice = String(op.payload.sale_price ?? '');
          await updateProduct(store.siteUrl, creds, op.resourceId, { price, sale_price: salePrice });
          await setProductPriceLocal(storeId, op.resourceId, price, salePrice);
          await markProductSynced(storeId, op.resourceId);
          break;
        }
        default:
          throw new WooError('Unsupported offline action.', 0, 'unsupported');
      }
      await deleteOp(op.id);
      applied += 1;
    } catch (error) {
      const message = errorMessage(error);
      const attempts = op.attempts + 1;
      await updateOp(op.id, {
        status: attempts >= 5 ? 'failed' : 'pending',
        attempts,
        lastError: message,
      });
      failed += 1;
    }
  }
  return { applied, failed };
}

function errorMessage(error: unknown): string {
  if (error instanceof WooError) return error.message;
  if (error instanceof Error) return error.message;
  return 'Unknown synchronization error.';
}
