import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import * as Crypto from 'expo-crypto';
import type { Order, Store } from '@/types';
import {
  getStores, getActiveStore, getStore, saveStore, setActiveStore, clearActiveStore, deleteStoreData,
  updateStoreField, countPendingOps, getSetting, setSetting,
} from '@/database/repositories';
import { saveCredentials, deleteCredentials } from '@/services/credentials';
import { isOnline } from '@/services/network';
import { verifyConnection, type VerifiedSite } from '@/services/woocommerce';
import { syncStore, type SyncResult } from '@/services/sync';
import { configureNotifications, onNewOrderAlert, registerPushToken } from '@/services/notifications';
import { DatabaseBusyError } from '@/database';

export interface AppSettings {
  language: 'en' | 'bn';
  instantPush: boolean;
  backgroundSync: boolean;
  chartPeriod: 'daily' | 'weekly' | 'monthly';
  haptics: boolean;
}

const DEFAULT_SETTINGS: AppSettings = {
  language: 'en',
  instantPush: true,
  backgroundSync: true,
  chartPeriod: 'weekly',
  haptics: true,
};

function describeFatalError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (
    error instanceof DatabaseBusyError
    || /Access Handles cannot be created|another open Access Handle|Writable stream associated with the same file/i.test(message)
  ) {
    return 'NextOrder is already open in another browser tab. Close that tab, then refresh this one.';
  }
  return 'NextOrder could not open its local database. Refresh this page, or restart the app.';
}

interface AppContextValue {
  ready: boolean;
  fatalError: string | null;
  stores: Store[];
  activeStore: Store | null;
  online: boolean;
  syncing: boolean;
  lastResult: SyncResult | null;
  pendingCount: number;
  newOrderAlert: Order | null;
  dismissNewOrderAlert: () => void;
  settings: AppSettings;
  connectStore: (siteUrl: string, username: string, password: string) => Promise<Store>;
  switchStore: (id: string) => Promise<void>;
  refresh: (notify?: boolean) => Promise<SyncResult | null>;
  disconnectStore: (id: string, removeData: boolean) => Promise<void>;
  updateSetting: <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => Promise<void>;
  setPushEnabled: (enabled: boolean) => Promise<void>;
  reload: () => Promise<void>;
  refreshPendingCount: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [fatalError, setFatalError] = useState<string | null>(null);
  const [stores, setStores] = useState<Store[]>([]);
  const [activeStore, setActiveStoreState] = useState<Store | null>(null);
  const [online, setOnline] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [lastResult, setLastResult] = useState<SyncResult | null>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [newOrderAlert, setNewOrderAlert] = useState<Order | null>(null);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const syncLock = useRef(false);

  const dismissNewOrderAlert = useCallback(() => setNewOrderAlert(null), []);

  useEffect(() => {
    const sub = onNewOrderAlert((order) => setNewOrderAlert(order));
    return () => { sub.remove(); };
  }, []);

  const reload = useCallback(async () => {
    setFatalError(null);
    try {
      const [storeList, active, connected, loadedSettings, pending] = await Promise.all([
        getStores(),
        getActiveStore(),
        isOnline(),
        getSetting<AppSettings>('settings', DEFAULT_SETTINGS),
        countPendingOps(),
      ]);
      setStores(storeList);
      setActiveStoreState(active);
      setOnline(connected);
      setSettings({ ...DEFAULT_SETTINGS, ...loadedSettings });
      setPendingCount(pending);
      setReady(true);
    } catch (error) {
      setReady(false);
      setFatalError(describeFatalError(error));
    }
  }, []);

  const refreshPendingCount = useCallback(async () => {
    setPendingCount(await countPendingOps());
  }, []);

  useEffect(() => {
    (async () => {
      await reload();
      await configureNotifications().catch(() => undefined);
    })();
  }, [reload]);

  const refresh = useCallback(async (notify = true): Promise<SyncResult | null> => {
    if (syncLock.current) return null;
    const store = await getActiveStore();
    if (!store) return null;
    syncLock.current = true;
    setSyncing(true);
    try {
      const result = await syncStore(store.id, { notify });
      setLastResult(result);
      const updated = await getStore(store.id);
      if (updated) {
        setActiveStoreState(updated);
        setStores((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      }
      await refreshPendingCount();
      return result;
    } finally {
      setSyncing(false);
      syncLock.current = false;
    }
  }, [refreshPendingCount]);

  // Refresh network + data when the app returns to the foreground.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      (async () => {
        const connected = await isOnline();
        setOnline(connected);
        if (connected) await refresh(true);
        else await reload();
      })();
    });
    return () => subscription.remove();
  }, [refresh, reload]);

  const connectStore = useCallback(async (siteUrl: string, username: string, password: string): Promise<Store> => {
    const verified: VerifiedSite = await verifyConnection(siteUrl, username, password);
    const id = Crypto.randomUUID();
    const store: Store = {
      id,
      siteUrl: verified.siteUrl,
      name: verified.name,
      description: verified.description,
      currency: verified.currency,
      currencySymbol: verified.currencySymbol,
      locale: undefined,
      authType: 'app_password',
      username: username.trim(),
      bridgeSecret: Crypto.randomUUID().replace(/-/g, '') + Crypto.randomUUID().replace(/-/g, ''),
      pushEnabled: true,
      isActive: true,
      wcVersion: verified.wcVersion,
      createdAt: Date.now(),
      lastSyncOrders: null,
      lastSyncProducts: null,
      lastSyncCustomers: null,
    };
    await saveCredentials(id, { username: username.trim(), appPassword: password });
    await saveStore(store);
    await setActiveStore(id);
    await registerPushToken().catch(() => undefined);
    await reload();
    return store;
  }, [reload]);

  const switchStore = useCallback(async (id: string) => {
    await setActiveStore(id);
    const next = await getActiveStore();
    setActiveStoreState(next);
    await reload();
  }, [reload]);

  const disconnectStore = useCallback(async (id: string, removeData: boolean) => {
    await deleteCredentials(id).catch(() => undefined);
    if (removeData) {
      await deleteStoreData(id);
    } else {
      const store = await getStore(id);
      if (store) await saveStore({ ...store, isActive: false });
    }
    const remaining = await getStores();
    // Never reactivate the store the user just disconnected. With another store
    // connected, fall back to it; otherwise leave the app logged out.
    const fallback = remaining.find((s) => s.id !== id && s.isActive)
      || remaining.find((s) => s.id !== id);
    if (fallback) await setActiveStore(fallback.id);
    else await clearActiveStore();
    await reload();
  }, [reload]);

  const updateSetting = useCallback(async <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
    await setSetting('settings', { ...settings, [key]: value });
  }, [settings]);

  const setPushEnabled = useCallback(async (enabled: boolean) => {
    if (!activeStore) return;
    await updateStoreField(activeStore.id, 'push_enabled', enabled ? 1 : 0);
    if (enabled) await registerPushToken().catch(() => undefined);
    await reload();
  }, [activeStore, reload]);

  const value = useMemo<AppContextValue>(() => ({
    ready, fatalError, stores, activeStore, online, syncing, lastResult, pendingCount,
    newOrderAlert, dismissNewOrderAlert, settings,
    connectStore, switchStore, refresh, disconnectStore, updateSetting, setPushEnabled,
    reload, refreshPendingCount,
  }), [
    ready, fatalError, stores, activeStore, online, syncing, lastResult, pendingCount,
    newOrderAlert, dismissNewOrderAlert, settings,
    connectStore, switchStore, refresh, disconnectStore, updateSetting, setPushEnabled, reload, refreshPendingCount,
  ]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
