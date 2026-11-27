import { getActiveStore, getSetting, setSetting } from '@/database/repositories';
import type { Store } from '@/types';
import { validateSiteUrl } from '@/utils/url';
import { getBridgeToken, getCredentials, getExpoPushToken, saveBridgeToken } from './credentials';
import { registerWebhooks } from './woocommerce';

const BRIDGE_URL_KEY = 'bridgeUrl';

export interface BridgeResult {
  ok: boolean;
  message: string;
}

/** The Worker URL is a setting, not a hardcoded secret. */
export async function getBridgeUrl(): Promise<string | null> {
  const url = await getSetting<string | null>(BRIDGE_URL_KEY, null);
  return url || null;
}

export async function setBridgeUrl(input: string): Promise<BridgeResult> {
  const validation = validateSiteUrl(input);
  if (!validation.ok || !validation.url) {
    return { ok: false, message: validation.error || 'Invalid bridge URL.' };
  }
  const url = validation.url.replace(/\/$/, '');
  await setSetting(BRIDGE_URL_KEY, url);
  return { ok: true, message: `Bridge set to ${url}` };
}

async function post(path: string, body: Record<string, unknown>, bridgeToken?: string | null): Promise<Record<string, any>> {
  const bridgeUrl = await getBridgeUrl();
  if (!bridgeUrl) throw new Error('Set your Cloudflare Worker URL first.');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(`${bridgeUrl}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(bridgeToken ? { 'X-Bridge-Token': bridgeToken } : {}),
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const data: any = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data?.error || `Bridge request failed (${response.status}).`);
    return data;
  } finally {
    clearTimeout(timer);
  }
}

/** Registers this device's Expo push token with the Worker for the active store. */
export async function registerBridgeDevice(): Promise<BridgeResult> {
  const store: Store | null = await getActiveStore();
  if (!store) return { ok: false, message: 'Connect a store first.' };
  if (!store.pushEnabled) return { ok: false, message: 'Push is disabled for this store.' };
  const token = await getExpoPushToken();
  if (!token) return { ok: false, message: 'No push token yet. Enable notifications first.' };

  try {
    const result = await post('/register', {
      storeId: store.id,
      token,
      secret: store.bridgeSecret,
      platform: token.includes('[iOS]') ? 'ios' : 'android',
    });
    if (result.bridgeToken) await saveBridgeToken(String(result.bridgeToken));
    return { ok: true, message: `Device registered for ${store.name}.` };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : 'Could not register this device.' };
  }
}

export async function unregisterBridgeDevice(): Promise<BridgeResult> {
  const store = await getActiveStore();
  const token = await getExpoPushToken();
  if (!store || !token) return { ok: true, message: 'Nothing to unregister.' };
  try {
    const bridgeToken = await getBridgeToken();
    await post('/unregister', { storeId: store.id, token }, bridgeToken);
    return { ok: true, message: 'Device unregistered from the bridge.' };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : 'Could not unregister this device.' };
  }
}

/** Asks WooCommerce to create the webhooks that POST to the Worker. */
export async function registerWooWebhooks(): Promise<BridgeResult> {
  const store = await getActiveStore();
  if (!store) return { ok: false, message: 'Connect a store first.' };
  const bridgeUrl = await getBridgeUrl();
  if (!bridgeUrl) return { ok: false, message: 'Set your Cloudflare Worker URL first.' };
  const creds = await getCredentials(store.id);
  if (!creds) return { ok: false, message: 'Saved credentials are missing. Reconnect this store.' };

  try {
    const result = await registerWebhooks(store.siteUrl, creds, bridgeUrl, store.id, store.bridgeSecret);
    const parts: string[] = [];
    if (result.created.length) parts.push(`Created ${result.created.join(', ')}.`);
    if (result.skipped.length) parts.push(`Already present or skipped: ${result.skipped.join(', ')}.`);
    return {
      ok: true,
      message: parts.join(' ') || 'No webhooks were created. Check WooCommerce permissions.',
    };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : 'Could not register webhooks.' };
  }
}

/** Sends a test push through the Worker to verify the full delivery path. */
export async function sendBridgeTest(): Promise<BridgeResult> {
  const store = await getActiveStore();
  if (!store) return { ok: false, message: 'Connect a store first.' };
  try {
    const bridgeToken = await getBridgeToken();
    const result = await post('/test', { storeId: store.id }, bridgeToken);
    return { ok: true, message: String(result.message || 'Test notification queued.') };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : 'Could not send the test notification.' };
  }
}
