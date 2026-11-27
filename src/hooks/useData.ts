import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import type { AnalyticsSnapshot, Order, Product } from '@/types';
import { queryOrders, queryProducts } from '@/database/repositories';
import { computeAnalytics, type AnalyticsPeriod } from '@/services/analytics';
import { useApp } from '@/context/AppContext';

/** Reloads cached data once a sync finishes. Deferred so the effect body never sets state directly. */
function useReloadAfterSync(syncing: boolean, reload: () => Promise<void>) {
  useEffect(() => {
    if (syncing) return;
    const timer = setTimeout(() => { void reload(); }, 0);
    return () => clearTimeout(timer);
  }, [syncing, reload]);
}

export function useOrders(options: { status?: string; search?: string; limit?: number } = {}) {
  const { activeStore, syncing } = useApp();
  const { status, search, limit } = options;
  const [orders, setOrders] = useState<Order[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    if (!activeStore) { setOrders([]); setLoading(false); return; }
    const result = await queryOrders(activeStore.id, { status, search, limit });
    setOrders(result.items);
    setTotal(result.total);
    setLoading(false);
  }, [activeStore, status, search, limit]);

  useFocusEffect(useCallback(() => { void reload(); }, [reload]));
  useReloadAfterSync(syncing, reload);

  return { orders, total, loading, reload };
}

export function useProducts(options: { search?: string; stock?: 'all' | 'instock' | 'low' | 'outofstock'; limit?: number } = {}) {
  const { activeStore, syncing } = useApp();
  const { search, stock, limit } = options;
  const [products, setProducts] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    if (!activeStore) { setProducts([]); setLoading(false); return; }
    const result = await queryProducts(activeStore.id, { search, stock, limit });
    setProducts(result.items);
    setTotal(result.total);
    setLoading(false);
  }, [activeStore, search, stock, limit]);

  useFocusEffect(useCallback(() => { void reload(); }, [reload]));
  useReloadAfterSync(syncing, reload);

  return { products, total, loading, reload };
}

export function useAnalytics(period: AnalyticsPeriod) {
  const { activeStore, syncing } = useApp();
  const [snapshot, setSnapshot] = useState<AnalyticsSnapshot | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    if (!activeStore) { setSnapshot(null); setLoading(false); return; }
    const result = await computeAnalytics(activeStore.id, period);
    setSnapshot(result);
    setLoading(false);
  }, [activeStore, period]);

  useFocusEffect(useCallback(() => { void reload(); }, [reload]));
  useReloadAfterSync(syncing, reload);

  return { snapshot, loading, reload };
}
