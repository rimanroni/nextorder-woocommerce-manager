import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import {
  AlertTriangle, Database, Download, FileSpreadsheet, HardDrive, Trash2,
} from 'lucide-react-native';
import { Button, Card, IconBadge, TopBar, useDialog } from '@/components';
import { useApp } from '@/context/AppContext';
import { useSafeBack } from '@/hooks/useSafeBack';
import {
  clearCachedBusinessData, clearNotifications, clearSearchHistory, countPendingOps,
  getOrdersForExport, getStorageStats,
} from '@/database/repositories';
import { shareOrdersCsv } from '@/services/export';
import { colors, FONT, radius, spacing, typography } from '@/theme';
import { formatDateTime } from '@/utils/format';
import { Paths } from 'expo-file-system';

type Stats = { orders: number; products: number; customers: number; notes: number; notifications: number; pending: number };

export default function StorageScreen() {
  const safeBack = useSafeBack('/settings');
  const { activeStore, reload, refreshPendingCount } = useApp();
  const { showAlert, showConfirm } = useDialog();
  const [stats, setStats] = useState<Stats>({ orders: 0, products: 0, customers: 0, notes: 0, notifications: 0, pending: 0 });
  const [freeSpace, setFreeSpace] = useState<string>('—');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!activeStore) return;
    const [result, pending] = await Promise.all([
      getStorageStats(activeStore.id),
      countPendingOps(activeStore.id),
    ]);
    setStats({ ...result, pending });
    try {
      const bytes = Paths.availableDiskSpace;
      setFreeSpace(`${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`);
    } catch {
      setFreeSpace('—');
    }
  }, [activeStore]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const exportOrders = async () => {
    if (!activeStore) return;
    setBusy(true);
    const orders = await getOrdersForExport(activeStore.id);
    if (!orders.length) {
      setBusy(false);
      showAlert('No orders to export', 'Sync this store first, then try again.');
      return;
    }
    const ok = await shareOrdersCsv(orders, `nextorder-orders-${activeStore.name.replace(/\s+/g, '-').toLowerCase()}.csv`);
    setBusy(false);
    if (ok) showAlert('Export ready', `${orders.length} orders saved to a CSV file.`);
    else showAlert('Export failed', 'Could not create the CSV file on this device.');
  };

  const clearCached = () => {
    if (!activeStore) return;
    showConfirm(
      'Clear cached data?',
      'This removes locally saved orders, products and customers for this store. They will be downloaded again on the next sync. Pending offline changes are kept.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear cache',
          style: 'destructive',
          onPress: async () => {
            setBusy(true);
            await clearCachedBusinessData(activeStore.id);
            await clearNotifications(activeStore.id);
            await clearSearchHistory(activeStore.id);
            await reload();
            await load();
            await refreshPendingCount();
            setBusy(false);
            showAlert('Cache cleared', 'Orders, products, customers and sync times were removed. Sync again to download them.');
          },
        },
      ],
    );
  };

  return (
    <View style={styles.root}>
      <TopBar title="Storage & data" onBack={safeBack} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Card style={styles.hero}>
          <IconBadge icon={HardDrive} tone="cyan" size={24} />
          <Text style={styles.heroTitle}>On this device</Text>
          <Text style={styles.heroSub}>
            {activeStore ? `Data for ${activeStore.name}` : 'No store connected'} · {freeSpace} free
          </Text>
        </Card>

        <View style={styles.grid}>
          <StatBox label="Orders" value={stats.orders} tone="blue" />
          <StatBox label="Products" value={stats.products} tone="green" />
          <StatBox label="Customers" value={stats.customers} tone="violet" />
          <StatBox label="Notes" value={stats.notes} tone="amber" />
          <StatBox label="Notifications" value={stats.notifications} tone="pink" />
          <StatBox label="Pending" value={stats.pending} tone={stats.pending ? 'amber' : 'blue'} />
        </View>

        <Text style={styles.section}>Export</Text>
        <Card>
          <Text style={styles.cardTitle}>Export orders to CSV</Text>
          <Text style={styles.cardText}>
            Creates a spreadsheet of every order saved for this store. Share it to another app or save it to your files.
          </Text>
          <Button title={busy ? 'Preparing…' : 'Export all orders'} icon={FileSpreadsheet} onPress={exportOrders} loading={busy} style={styles.actionBtn} />
        </Card>

        <Text style={styles.section}>Local data</Text>
        <Card>
          <Text style={styles.cardTitle}>Clear notification history</Text>
          <Text style={styles.cardText}>Removes the saved alert history for this store only.</Text>
          <Pressable
            onPress={() => {
              if (!activeStore) return;
              showConfirm(
                'Clear notifications?',
                'This removes the saved alert history for this store only.',
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Clear',
                    style: 'destructive',
                    onPress: async () => {
                      await clearNotifications(activeStore.id);
                      await load();
                      showAlert('Notifications cleared', 'The saved alert history is now empty.');
                    },
                  },
                ],
              );
            }}
            style={styles.secondaryBtn}
          >
            <Trash2 size={15} color={colors.warning} />
            <Text style={styles.secondaryBtnText}>Clear notifications</Text>
          </Pressable>
        </Card>

        <Card style={styles.dangerCard}>
          <View style={styles.dangerHead}>
            <AlertTriangle size={18} color={colors.danger} />
            <Text style={styles.dangerTitle}>Clear cached business data</Text>
          </View>
          <Text style={styles.cardText}>
            Deletes orders, products and customers stored on this device for the active store. This cannot be undone without a fresh sync.
          </Text>
          <Pressable onPress={clearCached} disabled={busy} style={styles.dangerBtn}>
            <Database size={15} color={colors.danger} />
            <Text style={styles.dangerBtnText}>Clear cache</Text>
          </Pressable>
        </Card>

        <View style={styles.note}>
          <Download size={14} color={colors.muted} />
          <Text style={styles.noteText}>
            NextOrder has no central database. Your business data exists only in this phone&apos;s SQLite file and on your WooCommerce store.
          </Text>
        </View>
        {activeStore && (
          <Text style={styles.footer}>Store: {activeStore.name} · Added {formatDateTime(activeStore.createdAt)}</Text>
        )}
      </ScrollView>
    </View>
  );
}

function StatBox({ label, value, tone }: { label: string; value: number; tone: 'blue' | 'green' | 'violet' | 'amber' | 'pink' }) {
  const bg: Record<string, string> = {
    blue: colors.infoBg, green: colors.successBg, violet: colors.violetBg,
    amber: colors.warningBg, pink: colors.pink,
  };
  const fg: Record<string, string> = {
    blue: colors.info, green: colors.success, violet: colors.violet,
    amber: colors.warning, pink: colors.danger,
  };
  return (
    <View style={styles.statBox}>
      <View style={[styles.statDot, { backgroundColor: bg[tone] }]}>
        <Text style={[styles.statValue, { color: fg[tone] }]}>{value}</Text>
      </View>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: spacing.lg, paddingBottom: 40 },
  hero: { alignItems: 'center', marginTop: spacing.sm, marginBottom: spacing.md },
  heroTitle: { ...typography.h3, fontFamily: FONT.extraBold, color: colors.textStrong, marginTop: spacing.sm },
  heroSub: { fontFamily: FONT.regular, fontSize: 10.5, color: colors.muted, marginTop: 3 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  statBox: { width: '31%', alignItems: 'center', backgroundColor: colors.white, borderRadius: radius.md, padding: spacing.md },
  statDot: { width: '100%', alignItems: 'center', paddingVertical: 2 },
  statValue: { fontFamily: FONT.extraBold, fontSize: 21 },
  statLabel: { fontFamily: FONT.regular, fontSize: 9.5, color: colors.muted, marginTop: 4, textAlign: 'center' },

  section: { fontFamily: FONT.bold, fontSize: 12.5, color: colors.text, marginTop: spacing.lg, marginBottom: spacing.sm, marginLeft: 3 },
  cardTitle: { fontFamily: FONT.bold, fontSize: 13, color: colors.text },
  cardText: { fontFamily: FONT.regular, fontSize: 10.5, color: colors.muted, lineHeight: 16, marginTop: 6 },
  actionBtn: { height: 44, marginTop: spacing.md },
  secondaryBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, backgroundColor: colors.warningBg, borderRadius: radius.sm, paddingVertical: 11, marginTop: spacing.md },
  secondaryBtnText: { fontFamily: FONT.bold, fontSize: 11.5, color: colors.warning },
  dangerCard: { marginTop: spacing.sm, borderColor: colors.dangerBg, borderWidth: 1 },
  dangerHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dangerTitle: { fontFamily: FONT.bold, fontSize: 13, color: colors.danger },
  dangerBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, backgroundColor: colors.dangerBg, borderRadius: radius.sm, paddingVertical: 11, marginTop: spacing.md },
  dangerBtnText: { fontFamily: FONT.bold, fontSize: 11.5, color: colors.danger },
  note: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start', marginTop: spacing.xl, paddingHorizontal: spacing.xs },
  noteText: { flex: 1, fontFamily: FONT.regular, fontSize: 10, color: colors.muted, lineHeight: 15 },
  footer: { fontFamily: FONT.regular, fontSize: 9.5, color: colors.mutedLight, textAlign: 'center', marginTop: spacing.lg },
});
