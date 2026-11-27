import type { Order, OrderNote, Product, Customer, Category, Store } from '@/types';
import { apiBase, validateSiteUrl } from '@/utils/url';
import { wcDateToMs } from '@/utils/format';
import type { WooCredentials } from './credentials';

export class WooError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'WooError';
    this.status = status;
    this.code = code;
  }
}

function base64Ascii(input: string): string {
  const table = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < input.length; i += 3) {
    const a = input.charCodeAt(i);
    const b = i + 1 < input.length ? input.charCodeAt(i + 1) : -1;
    const c = i + 2 < input.length ? input.charCodeAt(i + 2) : -1;
    const n = (a << 16) | ((b < 0 ? 0 : b) << 8) | (c < 0 ? 0 : c);
    out += table[(n >> 18) & 63] + table[(n >> 12) & 63];
    out += b < 0 ? '=' : table[(n >> 6) & 63];
    out += c < 0 ? '=' : table[n & 63];
  }
  return out;
}

function authHeader(creds: WooCredentials): string {
  return `Basic ${base64Ascii(`${creds.username}:${creds.appPassword}`)}`;
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = 25000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (error: any) {
    if (error?.name === 'AbortError') throw new WooError('The website took too long to respond. Check your connection and try again.', 0, 'timeout');
    if (error?.message?.includes('Network')) throw new WooError('Cannot reach the website. Check your internet connection.', 0, 'network');
    throw new WooError(error?.message || 'Network request failed.', 0, 'network');
  } finally {
    clearTimeout(timer);
  }
}

async function request<T>(siteUrl: string, creds: WooCredentials, path: string, init: RequestInit = {}): Promise<T> {
  const url = `${apiBase(siteUrl)}${path}`;
  const response = await fetchWithTimeout(url, {
    ...init,
    headers: {
      Authorization: authHeader(creds),
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });
  if (!response.ok) {
    let message = `Request failed (${response.status}).`;
    let code: string | undefined;
    try {
      const body = await response.json();
      message = body?.message || body?.code || message;
      code = body?.code;
    } catch { /* non-JSON error */ }
    if (response.status === 401) {
      message = 'Authentication failed. Use a WordPress Application Password — your normal login password does not grant REST API access.';
    }
    throw new WooError(message, response.status, code);
  }
  return (await response.json()) as T;
}

/* ------------------------------------------------------------- connection */

export interface VerifiedSite {
  name: string;
  description: string;
  siteUrl: string;
  currency: string;
  currencySymbol: string;
  wcVersion?: string;
  hasWoo: boolean;
}

const CURRENCY_SYMBOLS: Record<string, string> = {
  BDT: '৳', USD: '$', EUR: '€', GBP: '£', INR: '₹', PKR: '₨', NPR: 'रू', JPY: '¥',
};

export async function verifyConnection(siteUrlInput: string, username: string, password: string): Promise<VerifiedSite> {
  const validation = validateSiteUrl(siteUrlInput);
  if (!validation.ok || !validation.url) throw new WooError(validation.error || 'Invalid URL.', 0, 'invalid_url');
  const siteUrl = validation.url;

  // Public discovery endpoint — no credentials sent.
  let root: any;
  try {
    const response = await fetchWithTimeout(`${siteUrl}/wp-json`, { headers: { Accept: 'application/json' } }, 20000);
    if (!response.ok) throw new WooError('This website did not return a WordPress REST API. Make sure it is a WordPress + WooCommerce site with pretty permalinks enabled.', response.status, 'no_wp');
    root = await response.json();
  } catch (error: any) {
    if (error instanceof WooError) throw error;
    throw new WooError('Cannot reach this website. Check the URL and your internet connection.', 0, 'network');
  }

  const namespaces: string[] = root?.namespaces || [];
  const hasWoo = namespaces.includes('wc/v3');
  if (!hasWoo) {
    throw new WooError('WooCommerce REST API (wc/v3) was not found on this site. Install and activate WooCommerce, then try again.', 0, 'no_woo');
  }

  // Authenticated probe.
  const creds: WooCredentials = { username: username.trim(), appPassword: password };
  let currency = 'BDT';
  try {
    const orders = await request<any[]>(siteUrl, creds, '/orders?per_page=1');
    if (orders?.[0]?.currency) currency = orders[0].currency;
  } catch (error) {
    if (error instanceof WooError && error.status === 401) throw error;
    // A read-only account may not list orders; still verify with system_status.
    try {
      const status = await request<any>(siteUrl, creds, '/system_status');
      if (status?.settings?.currency) currency = status.settings.currency;
    } catch (inner) {
      if (inner instanceof WooError && inner.status === 401) throw inner;
      throw new WooError('Could not verify WooCommerce API access. Check the username and Application Password.', 0, 'auth');
    }
  }

  return {
    name: String(root?.name || new URL(siteUrl).hostname),
    description: String(root?.description || ''),
    siteUrl,
    currency,
    currencySymbol: CURRENCY_SYMBOLS[currency] || currency,
    wcVersion: namespaces.includes('wc/v3') ? 'v3' : undefined,
    hasWoo,
  };
}

/* --------------------------------------------------------------- mappers */

const first = (v: any) => Array.isArray(v) ? v[0] : v;
const src = (image: any): string | undefined => {
  const v = first(image);
  return typeof v === 'string' ? v : v?.src;
};

function mapAddress(a: any) {
  return {
    firstName: a?.first_name ?? '',
    lastName: a?.last_name ?? '',
    company: a?.company ?? '',
    address1: a?.address_1 ?? '',
    address2: a?.address_2 ?? '',
    city: a?.city ?? '',
    state: a?.state ?? '',
    postcode: a?.postcode ?? '',
    country: a?.country ?? '',
    phone: a?.phone ?? '',
    email: a?.email ?? '',
  };
}

export function mapOrder(raw: any, store: Store): Order {
  return {
    storeId: store.id,
    id: raw.id,
    number: String(raw.number || `#${raw.id}`),
    status: raw.status || 'pending',
    dateCreated: wcDateToMs(raw.date_created_gmt || raw.date_created),
    dateModified: wcDateToMs(raw.date_modified_gmt || raw.date_modified),
    currency: raw.currency || store.currency,
    currencySymbol: CURRENCY_SYMBOLS[raw.currency] || store.currencySymbol,
    total: String(raw.total ?? '0'),
    subtotal: String(raw.subtotal ?? '0'),
    shippingTotal: String(raw.shipping_total ?? '0'),
    discountTotal: String(raw.discount_total ?? '0'),
    taxTotal: String(raw.tax_total ?? '0'),
    paymentMethod: raw.payment_method || '',
    paymentMethodTitle: raw.payment_method_title || '',
    paymentStatus: raw.payment_status || '',
    customerId: raw.customer_id ?? 0,
    customerName: [raw.billing?.first_name, raw.billing?.last_name].filter(Boolean).join(' ') || raw.customer_name || 'Guest',
    customerEmail: raw.billing?.email || '',
    customerPhone: raw.billing?.phone || '',
    billing: mapAddress(raw.billing),
    shipping: mapAddress(raw.shipping),
    customerNote: raw.customer_note || '',
    lineItems: (raw.line_items || []).map((li: any) => ({
      id: li.id, name: li.name || 'Item', productId: li.product_id, variationId: li.variation_id,
      sku: li.sku, quantity: li.quantity ?? 1, price: String(li.price ?? '0'),
      subtotal: String(li.subtotal ?? '0'), total: String(li.total ?? '0'), image: src(li.image),
      metaData: (li.meta_data || []).map((m: any) => ({ key: m.key, value: String(m.value ?? '') })),
    })),
    shippingLines: (raw.shipping_lines || []).map((s: any) => ({ methodTitle: s.method_title || 'Shipping', total: String(s.total ?? '0') })),
    // Full response: keep every field WooCommerce sent, untouched.
    raw,
    orderKey: raw.order_key || undefined,
    parentId: raw.parent_id ?? 0,
    version: raw.version || undefined,
    createdVia: raw.created_via || undefined,
    datePaid: raw.date_paid ? wcDateToMs(raw.date_paid) : null,
    dateCompleted: raw.date_completed ? wcDateToMs(raw.date_completed) : null,
    pricesIncludeTax: !!raw.prices_include_tax,
    shippingTax: String(raw.shipping_tax ?? '0'),
    cartTax: String(raw.cart_tax ?? '0'),
    feeLines: raw.fee_lines || [],
    couponLines: raw.coupon_lines || [],
    taxLines: raw.tax_lines || [],
    refunds: raw.refunds || [],
    metaData: (raw.meta_data || []).map((m: any) => ({ key: m.key, value: m.value })),
    links: raw._links || {},
    customerIpAddress: raw.customer_ip_address || undefined,
    customerUserAgent: raw.customer_user_agent || undefined,
    syncStatus: 'synced',
    syncedAt: Date.now(),
  };
}

export function mapProduct(raw: any, store: Store): Product {
  return {
    storeId: store.id,
    id: raw.id,
    name: raw.name || 'Untitled product',
    slug: raw.slug || '',
    sku: raw.sku || '',
    status: raw.status || 'publish',
    description: raw.description || '',
    shortDescription: raw.short_description || '',
    price: String(raw.price ?? '0'),
    regularPrice: String(raw.regular_price ?? '0'),
    salePrice: String(raw.sale_price ?? ''),
    stockStatus: raw.stock_status || 'instock',
    stockQuantity: raw.stock_quantity ?? null,
    manageStock: !!raw.manage_stock,
    categories: (raw.categories || []).map((c: any) => ({ id: c.id, name: c.name, slug: c.slug })),
    images: (raw.images || []).map((i: any) => ({ id: i.id, src: i.src, alt: i.alt })),
    variations: (raw.variations || []).map((v: any) => ({
      id: v.id,
      attributes: (v.attributes || []).map((a: any) => ({ name: a.name, option: a.option })),
      price: String(v.price ?? '0'), sku: v.sku,
      stockStatus: v.stock_status, stockQuantity: v.stock_quantity ?? null,
    })),
    totalSales: raw.total_sales ?? 0,
    syncStatus: 'synced',
    syncedAt: Date.now(),
  };
}

export function mapCustomer(raw: any, store: Store): Customer {
  return {
    storeId: store.id,
    id: raw.id,
    name: [raw.first_name, raw.last_name].filter(Boolean).join(' ') || raw.username || raw.email || 'Customer',
    username: raw.username || undefined,
    firstName: raw.first_name || undefined,
    lastName: raw.last_name || undefined,
    role: raw.role || undefined,
    email: raw.email || '',
    phone: raw.billing?.phone || '',
    avatarUrl: raw.avatar_url || undefined,
    billing: mapAddress(raw.billing),
    shipping: mapAddress(raw.shipping),
    ordersCount: raw.orders_count ?? 0,
    totalSpent: String(raw.total_spent ?? '0'),
    dateRegistered: wcDateToMs(raw.date_registered),
    dateModified: raw.date_modified ? wcDateToMs(raw.date_modified) : undefined,
    locale: raw.locale || undefined,
    metaData: Array.isArray(raw.meta_data) ? raw.meta_data : [],
    links: raw.links || undefined,
    /** Untouched response — nothing from WooCommerce is dropped. */
    raw,
    syncedAt: Date.now(),
  };
}

export function mapCategory(raw: any, store: Store): Category {
  return {
    storeId: store.id, id: raw.id, name: raw.name, slug: raw.slug || '',
    parentId: raw.parent ?? 0, count: raw.count ?? 0, syncedAt: Date.now(),
  };
}

/** Stable negative ID for guest orders so they never collide with registered customer IDs. */
function stableNegativeId(key: string): number {
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return -1 - Math.abs(hash % 2_000_000_000);
}

function fillAddress(target: Record<string, any>, source: Record<string, any>): void {
  for (const [key, value] of Object.entries(source)) {
    if (!target[key] && value) target[key] = value;
  }
}

/**
 * Builds customer records from order billing data. This keeps "All customers" usable
 * when WooCommerce hides or denies /customers, and fills missing phone/address fields.
 * The first complete order response is kept in `raw` so the full JSON view still works.
 */
export function customersFromOrders(rawOrders: any[], store: Store): Customer[] {
  const byKey = new Map<string, Customer>();

  for (const raw of rawOrders) {
    const billing = mapAddress(raw?.billing);
    const shipping = mapAddress(raw?.shipping);
    const email = billing.email || '';
    const phone = billing.phone || '';
    const name = [billing.firstName, billing.lastName].filter(Boolean).join(' ') || raw?.customer_name || 'Guest';
    const customerId = Number(raw?.customer_id || 0);
    const emailKey = email.trim().toLowerCase();
    const phoneKey = phone.replace(/\D/g, '');
    const key = customerId > 0
      ? `id:${customerId}`
      : emailKey ? `email:${emailKey}` : phoneKey ? `phone:${phoneKey}` : `name:${name.trim().toLowerCase()}`;
    const id = customerId > 0 ? customerId : stableNegativeId(key);
    const total = Number(raw?.total || 0) || 0;
    const orderDate = wcDateToMs(raw?.date_created_gmt || raw?.date_created) || Date.now();
    const modified = wcDateToMs(raw?.date_modified_gmt || raw?.date_modified) || undefined;
    const existing = byKey.get(key);

    if (!existing) {
      byKey.set(key, {
        storeId: store.id,
        id,
        name,
        firstName: billing.firstName || undefined,
        lastName: billing.lastName || undefined,
        role: customerId > 0 ? 'Customer' : 'Guest customer',
        email,
        phone,
        billing,
        shipping,
        ordersCount: 1,
        totalSpent: total.toFixed(2),
        dateRegistered: orderDate,
        dateModified: modified,
        raw,
        syncedAt: Date.now(),
      });
      continue;
    }

    existing.ordersCount += 1;
    existing.totalSpent = ((Number(existing.totalSpent) || 0) + total).toFixed(2);
    if (!existing.name || existing.name === 'Guest') existing.name = name;
    if (!existing.firstName) existing.firstName = billing.firstName || undefined;
    if (!existing.lastName) existing.lastName = billing.lastName || undefined;
    if (!existing.email) existing.email = email;
    if (!existing.phone) existing.phone = phone;
    if (!existing.dateRegistered || orderDate < existing.dateRegistered) existing.dateRegistered = orderDate;
    if (modified && (!existing.dateModified || modified > existing.dateModified)) existing.dateModified = modified;
    fillAddress(existing.billing, billing);
    fillAddress(existing.shipping, shipping);
  }

  return [...byKey.values()];
}

/* -------------------------------------------------------------- fetch APIs */

export async function fetchOrders(
  siteUrl: string, creds: WooCredentials, opts: { page?: number; perPage?: number; after?: string; status?: string } = {},
): Promise<any[]> {
  const params = new URLSearchParams({
    page: String(opts.page ?? 1),
    per_page: String(Math.min(opts.perPage ?? 50, 100)),
    orderby: 'date',
    order: 'desc',
  });
  if (opts.after) params.set('after', opts.after);
  if (opts.status && opts.status !== 'all') params.set('status', opts.status);
  return request<any[]>(siteUrl, creds, `/orders?${params.toString()}`);
}

/** Full single-order response, including fields not present in list views. */
export function fetchOrderById(siteUrl: string, creds: WooCredentials, id: number): Promise<any> {
  return request<any>(siteUrl, creds, `/orders/${id}`);
}

export async function fetchProducts(
  siteUrl: string, creds: WooCredentials, opts: { page?: number; perPage?: number; after?: string } = {},
): Promise<any[]> {
  const params = new URLSearchParams({
    page: String(opts.page ?? 1),
    per_page: String(Math.min(opts.perPage ?? 50, 100)),
    orderby: 'date',
    order: 'desc',
  });
  if (opts.after) params.set('after', opts.after);
  return request<any[]>(siteUrl, creds, `/products?${params.toString()}`);
}

export async function fetchCustomers(
  siteUrl: string, creds: WooCredentials, opts: { page?: number; perPage?: number } = {},
): Promise<any[]> {
  const params = new URLSearchParams({
    page: String(opts.page ?? 1),
    per_page: String(Math.min(opts.perPage ?? 50, 100)),
    orderby: 'name',
    order: 'asc',
  });
  return request<any[]>(siteUrl, creds, `/customers?${params.toString()}`);
}

export async function fetchCategories(siteUrl: string, creds: WooCredentials): Promise<any[]> {
  return request<any[]>(siteUrl, creds, '/product_categories?per_page=100');
}

export async function fetchOrderNotes(siteUrl: string, creds: WooCredentials, orderId: number): Promise<OrderNote[]> {
  const raw = await request<any[]>(siteUrl, creds, `/orders/${orderId}/notes?per_page=100`);
  return raw.map((n) => ({
    id: n.id, orderId, author: n.author || 'System', authorEmail: n.author_email || undefined,
    content: n.note || '', dateCreated: wcDateToMs(n.date_created_gmt || n.date_created), isLocal: false,
  }));
}

/* -------------------------------------------------------------- write APIs */

export async function updateOrderStatus(siteUrl: string, creds: WooCredentials, id: number, status: string): Promise<any> {
  return request<any>(siteUrl, creds, `/orders/${id}`, { method: 'PUT', body: JSON.stringify({ status }) });
}

export async function createOrderNote(siteUrl: string, creds: WooCredentials, id: number, note: string): Promise<any> {
  return request<any>(siteUrl, creds, `/orders/${id}/notes`, {
    method: 'POST', body: JSON.stringify({ note, customer_note: false }),
  });
}

export async function updateProduct(siteUrl: string, creds: WooCredentials, id: number, payload: Record<string, unknown>): Promise<any> {
  return request<any>(siteUrl, creds, `/products/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
}

/* --------------------------------------------------------------- webhooks */

export async function registerWebhooks(
  siteUrl: string, creds: WooCredentials, bridgeUrl: string, storeId: string, secret: string,
): Promise<{ created: string[]; skipped: string[] }> {
  const topics = ['woocommerce_new_order', 'woocommerce_order_status_changed'];
  const existing = await request<any[]>(siteUrl, creds, '/webhooks?per_page=100').catch(() => [] as any[]);
  const deliveryUrl = `${bridgeUrl.replace(/\/$/, '')}/webhook/woocommerce?store=${encodeURIComponent(storeId)}`;
  const created: string[] = [];
  const skipped: string[] = [];
  for (const topic of topics) {
    const already = existing.some((w) => w.topic === topic && w.delivery_url === deliveryUrl);
    if (already) { skipped.push(topic); continue; }
    try {
      await request(siteUrl, creds, '/webhooks', {
        method: 'POST',
        body: JSON.stringify({
          topic,
          delivery_url: deliveryUrl,
          secret,
          status: 'active',
          format: 'payload',
        }),
      });
      created.push(topic);
    } catch {
      skipped.push(topic);
    }
  }
  return { created, skipped };
}
