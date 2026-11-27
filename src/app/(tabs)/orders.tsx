import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Check, Download, ListFilter } from 'lucide-react-native';
import { EmptyState, LoadingState, OfflineBanner, SearchField, SyncStrip, useDialog } from '@/components';
import { OrderCard } from '@/components/cards';
import { useApp } from '@/context/AppContext';
import { useOrders } from '@/hooks/useData';
import { getOrdersSince } from '@/database/repositories';
import { changeOrderStatus } from '@/services/actions';
import { shareOrdersCsv } from '@/services/export';
import { detectDuplicate } from '@/utils/duplicate';
import { colors, FONT, radius, shadows, spacing, typography } from '@/theme';
import { type Order } from '@/types';

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'pending', label: 'Pending' },
  { key: 'processing', label: 'Processing' },
  { key: 'on-hold', label: 'On Hold' },
  { key: 'completed', label: 'Completed' },
  { key: 'cancelled', label: 'Cancelled' },
];

export default function OrdersScreen() {
  const router = useRouter();
  const { activeStore, online, syncing, refresh, pendingCount } = useApp();
  const { showAlert, showConfirm } = useDialog();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [limit, setLimit] = useState(25);
  const { orders, total, loading, reload } = useOrders({ status, search, limit });
  const [recent, setRecent] = useState<Order[]>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [bulkMode, setBulkMode] = useState(false);

  useEffect(() => {
    if (!activeStore) return;
    getOrdersSince(activeStore.id, Date.now() - 30 * 24 * 60 * 60 * 1000).then(setRecent).catch(() => undefined);
  }, [activeStore, reload]);

  const duplicateIds = useMemo(() => {
    const ids = new Set<number>();
    for (const order of orders) {
      if (detectDuplicate(order, recent)) ids.add(order.id);
    }
    return ids;
  }, [orders, recent]);

  const toggleSelect = (id: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const runBulk = (newStatus: string) => {
    if (!activeStore || selected.size === 0) return;
    showConfirm(
      `Update ${selected.size} order${selected.size > 1 ? 's' : ''}?`,
      `This will change their status to ${newStatus}. Changes are saved locally first and synced when possible.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm',
          style: 'destructive',
          onPress: async () => {
            await Promise.all([...selected].map((id) => changeOrderStatus(activeStore.id, id, newStatus)));
            setSelected(new Set());
            setBulkMode(false);
            await reload();
          },
        },
      ],
    );
  };

  const renderItem = ({ item, index }: { item: Order; index: number }) => (
    <View style={styles.itemRow}>
      {bulkMode && (
        <Pressable onPress={() => toggleSelect(item.id)} style={styles.checkBox}>
          {selected.has(item.id) && <Check size={14} color={colors.white} strokeWidth={3} />}
        </Pressable>
      )}
      <View style={{ flex: 1 }}>
        <OrderCard
          order={item}
          index={index}
          compact={bulkMode}
          duplicate={duplicateIds.has(item.id)}
          onPress={() => bulkMode ? toggleSelect(item.id) : router.push(`/order/${item.id}`)}
        />
      </View>
    </View>
  );

  return (
    <View style={styles.root}>
      <View style={styles.head}>
        <View style={styles.titleRow}>
          <View>
            <Text style={styles.title}>Orders</Text>
            <Text style={styles.subtitle}>{total} on this device</Text>
          </View>
          <View style={styles.headActions}>
            <Pressable style={styles.iconBtn} onPress={() => setBulkMode((v) => !v)}>
              <ListFilter size={18} color={bulkMode ? colors.white : colors.primaryDark} />
            </Pressable>
            <Pressable
              style={styles.iconBtn}
              onPress={async () => {
                const ok = await shareOrdersCsv(orders);
                showAlert(
                  ok ? 'Export ready' : 'Export failed',
                  ok ? `${orders.length} orders saved to a CSV file.` : 'Could not create the CSV file on this device.',
                );
              }}
            >
              <Download size={18} color={colors.primaryDark} />
            </Pressable>
          </View>
        </View>

        <SearchField
          value={search}
          onChangeText={setSearch}
          placeholder="Search order #, name or phone…"
          style={styles.search}
        />

        <FlatList
          horizontal
          data={FILTERS}
          keyExtractor={(item) => item.key}
          showsHorizontalScrollIndicator={false}
          style={styles.filters}
          contentContainerStyle={styles.filterContent}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => setStatus(item.key)}
              style={[styles.filterChip, status === item.key && styles.filterChipActive]}
            >
              <Text style={[styles.filterText, status === item.key && styles.filterTextActive]}>{item.label}</Text>
            </Pressable>
          )}
        />
      </View>

      {bulkMode && (
        <View style={styles.bulkBar}>
          <Text style={styles.bulkCount}>{selected.size} selected</Text>
          <Pressable style={styles.bulkAction} onPress={() => runBulk('processing')}><Text style={styles.bulkActionText}>Processing</Text></Pressable>
          <Pressable style={styles.bulkAction} onPress={() => runBulk('completed')}><Text style={styles.bulkActionText}>Complete</Text></Pressable>
          <Pressable style={styles.bulkActionDanger} onPress={() => runBulk('cancelled')}><Text style={styles.bulkActionDangerText}>Cancel</Text></Pressable>
        </View>
      )}

      <OfflineBanner visible={!online} />
      <SyncStrip lastSync={activeStore?.lastSyncOrders ?? null} offline={!online} pending={pendingCount} />

      {loading && orders.length === 0 ? <LoadingState label="Loading orders…" /> : (
        <FlatList
          data={orders}
          renderItem={renderItem}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.list}
          onEndReached={() => { if (orders.length >= limit && limit < 500) setLimit((l) => l + 25); }}
          onEndReachedThreshold={0.5}
          refreshing={syncing}
          onRefresh={() => refresh(true)}
          ListEmptyComponent={
            <EmptyState
              icon={ListFilter}
              title="No orders here yet"
              message={search ? 'Try a different search term or filter.' : 'Pull to refresh to download orders from your store.'}
              actionLabel={!search ? 'Refresh now' : undefined}
              onAction={() => refresh(true)}
            />
          }
          ListFooterComponent={orders.length > 0 && orders.length < total ? (
            <Pressable onPress={() => setLimit((l) => l + 25)} style={styles.loadMore}>
              <Text style={styles.loadMoreText}>Load more orders</Text>
            </Pressable>
          ) : undefined}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  head: { paddingHorizontal: spacing.lg, paddingTop: spacing.xl, backgroundColor: colors.background },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { ...typography.h1, fontFamily: FONT.extraBold },
  subtitle: { fontFamily: FONT.regular, fontSize: 11, color: colors.muted, marginTop: 2 },
  headActions: { flexDirection: 'row', gap: spacing.sm },
  iconBtn: { width: 38, height: 38, borderRadius: radius.sm, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', ...shadows.sm },
  search: { marginTop: spacing.md },
  filters: { marginTop: spacing.md, marginHorizontal: -spacing.lg },
  filterContent: { paddingHorizontal: spacing.lg, gap: 7 },
  filterChip: { paddingHorizontal: 13, paddingVertical: 9, borderRadius: radius.pill, backgroundColor: colors.white, ...shadows.sm },
  filterChipActive: { backgroundColor: colors.primary },
  filterText: { fontFamily: FONT.semibold, fontSize: 10.5, color: '#7C94A5' },
  filterTextActive: { color: colors.white },
  bulkBar: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, backgroundColor: colors.panel },
  bulkCount: { fontFamily: FONT.bold, fontSize: 11, color: colors.text, flex: 1 },
  bulkAction: { backgroundColor: colors.infoBg, borderRadius: radius.xs, paddingHorizontal: 9, paddingVertical: 7 },
  bulkActionText: { fontFamily: FONT.bold, fontSize: 10, color: colors.info },
  bulkActionDanger: { backgroundColor: colors.dangerBg, borderRadius: radius.xs, paddingHorizontal: 9, paddingVertical: 7 },
  bulkActionDangerText: { fontFamily: FONT.bold, fontSize: 10, color: colors.danger },
  list: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: 150 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  checkBox: { width: 22, height: 22, borderRadius: 7, borderWidth: 2, borderColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  loadMore: { alignSelf: 'center', padding: spacing.md, marginBottom: spacing.lg },
  loadMoreText: { fontFamily: FONT.semibold, fontSize: 12, color: colors.primary },
});
