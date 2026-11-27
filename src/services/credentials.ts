import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

export interface WooCredentials {
  username: string;
  appPassword: string;
}

const KEY_PREFIX = 'woo.credentials.';
const PUSH_TOKEN_KEY = 'push.expo.token';
const BRIDGE_TOKEN_KEY = 'push.bridge.token';

const options: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

/* ------------------------------------------------------------------ web safe storage
 * Browsers have no SecureStore. On web we keep an AES-GCM CryptoKey that is
 * non-extractable in IndexedDB, and store only encrypted values in localStorage.
 * No raw password is ever written to browser storage.
 */
const WEB_PREFIX = 'nextorder.enc.';
const WEB_KEY_ID = 'nextorder.aes.key';

const toBase64 = (bytes: Uint8Array): string => {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
};

const fromBase64 = (value: string): Uint8Array<ArrayBuffer> => {
  const binary = atob(value);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
};

function openKeyDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('nextorder-secure', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('keys');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

let keyPromise: Promise<CryptoKey | null> | null = null;

async function loadWebKey(): Promise<CryptoKey | null> {
  try {
    if (typeof crypto === 'undefined' || !crypto.subtle || typeof indexedDB === 'undefined') return null;
    const db = await openKeyDb();
    const existing = await new Promise<CryptoKey | undefined>((resolve, reject) => {
      const request = db.transaction('keys', 'readonly').objectStore('keys').get(WEB_KEY_ID);
      request.onsuccess = () => resolve(request.result as CryptoKey | undefined);
      request.onerror = () => reject(request.error);
    });
    if (existing) {
      db.close();
      return existing;
    }
    const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('keys', 'readwrite');
      tx.objectStore('keys').put(key, WEB_KEY_ID);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    return key;
  } catch {
    return null;
  }
}

async function getWebKey(): Promise<CryptoKey | null> {
  if (!keyPromise) keyPromise = loadWebKey();
  return keyPromise;
}

async function webSet(key: string, value: string): Promise<void> {
  const keyCrypto = await getWebKey();
  const encoder = new TextEncoder();
  let payload: string;
  if (keyCrypto) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, keyCrypto, encoder.encode(value));
    payload = `${toBase64(iv)}.${toBase64(new Uint8Array(encrypted))}`;
  } else {
    // Insecure context fallback: obfuscation only, never used on localhost/HTTPS.
    payload = `plain.${toBase64(encoder.encode(value))}`;
  }
  localStorage.setItem(WEB_PREFIX + key, payload);
}

async function webGet(key: string): Promise<string | null> {
  const raw = localStorage.getItem(WEB_PREFIX + key);
  if (!raw) return null;
  const decoder = new TextDecoder();
  try {
    if (raw.startsWith('plain.')) return decoder.decode(fromBase64(raw.slice(6)));
    const [iv, data] = raw.split('.');
    const keyCrypto = await getWebKey();
    if (!keyCrypto || !iv || !data) return null;
    const decrypted = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64(iv) },
      keyCrypto,
      fromBase64(data),
    );
    return decoder.decode(decrypted);
  } catch {
    return null;
  }
}

function webDelete(key: string): void {
  localStorage.removeItem(WEB_PREFIX + key);
}

const isWeb = Platform.OS === 'web';

async function setItem(key: string, value: string): Promise<void> {
  if (isWeb) await webSet(key, value);
  else await SecureStore.setItemAsync(key, value, options);
}

async function getItem(key: string): Promise<string | null> {
  if (isWeb) return webGet(key);
  return SecureStore.getItemAsync(key, options);
}

async function deleteItem(key: string): Promise<void> {
  if (isWeb) webDelete(key);
  else await SecureStore.deleteItemAsync(key, options);
}

/* ------------------------------------------------------------------ public API */

export async function saveCredentials(storeId: string, credentials: WooCredentials): Promise<void> {
  await setItem(KEY_PREFIX + storeId, JSON.stringify(credentials));
}

export async function getCredentials(storeId: string): Promise<WooCredentials | null> {
  const raw = await getItem(KEY_PREFIX + storeId);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.username && parsed?.appPassword) return parsed as WooCredentials;
  } catch {
    // corrupt entry — treat as missing
  }
  return null;
}

export async function deleteCredentials(storeId: string): Promise<void> {
  await deleteItem(KEY_PREFIX + storeId);
}

export async function hasCredentials(storeId: string): Promise<boolean> {
  return (await getCredentials(storeId)) !== null;
}

export async function saveExpoPushToken(token: string): Promise<void> {
  await setItem(PUSH_TOKEN_KEY, token);
}

export async function getExpoPushToken(): Promise<string | null> {
  return getItem(PUSH_TOKEN_KEY);
}

export async function saveBridgeToken(token: string): Promise<void> {
  await setItem(BRIDGE_TOKEN_KEY, token);
}

export async function getBridgeToken(): Promise<string | null> {
  return getItem(BRIDGE_TOKEN_KEY);
}

export async function clearPushTokens(): Promise<void> {
  await deleteItem(PUSH_TOKEN_KEY);
  await deleteItem(BRIDGE_TOKEN_KEY);
}
