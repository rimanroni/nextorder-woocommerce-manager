import React, { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import { ChevronRight, Mail, MapPin, Phone, Users } from 'lucide-react-native';
import { EmptyState, LoadingState, OfflineBanner, SearchField, SyncStrip, TopBar } from '@/components';
import { useApp } from '@/context/AppContext';
import { useSafeBack } from '@/hooks/useSafeBack';
import { queryCustomers } from '@/database/repositories';
import type { Customer } from '@/types';
import { colors, FONT, gradients, radius, shadows, spacing } from '@/theme';
import { formatMoney, initials } from '@/utils/format';

function locationOf(customer: Customer): string {
  return [customer.billing.city, customer.billing.state, customer.billing.country].filter(Boolean).join(', ');
}

function addressOf(customer: Customer): string {
  return [
    customer.billing.address1,
    customer.billing.address2,
    customer.billing.city,
    customer.billing.state,
    customer.billing.postcode,
    customer.billing.country,
  ].filter(Boolean).join(', ');
}

export default function CustomersScreen() {
  const router = useRouter();
  const safeBack = useSafeBack('/(tabs)');
  const { activeStore, online, pendingCount } = useApp();
  const [search, setSearch] = useState('');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!activeStore) { setLoading(false); return; }
    const result = await queryCustomers(activeStore.id, search, 80);
    setCustomers(result);
    setLoading(false);
  }, [activeStore, search]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  return (
    <View style={styles.root}>
      <TopBar title="Customers" onBack={safeBack} />
      <View style={styles.head}>
        <Text style={styles.subtitle}>Stored locally from your WooCommerce store</Text>
        <SearchField
          value={search}
          onChangeText={setSearch}
          placeholder="Search name, phone, email or city…"
          style={styles.search}
        />
      </View>

      <OfflineBanner visible={!online} />
      <SyncStrip lastSync={activeStore?.lastSyncCustomers ?? null} offline={!online} pending={pendingCount} />

      {loading ? <LoadingState label="Loading customers…" /> : (
        <FlatList
          data={customers}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.list}
          refreshing={false}
          onRefresh={() => void load()}
          ListEmptyComponent={
            <EmptyState
              icon={Users}
              title="No customers yet"
              message={search ? 'Try a different search.' : 'Refresh your store to download customer records.'}
            />
          }
          renderItem={({ item, index }) => (
            <Pressable
              onPress={() => router.push(`/customer/${item.id}`)}
              style={[styles.row, index === customers.length - 1 && styles.rowLast]}
            >
              <LinearGradient colors={[...gradients.primary]} style={styles.avatar}>
                <Text style={styles.avatarText}>{initials(item.name || 'C')}</Text>
              </LinearGradient>
              <View style={styles.info}>
                <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
                <View style={styles.contactLine}>
                  <Phone size={11} color={colors.primary} strokeWidth={2.3} />
                  <Text style={styles.meta} numberOfLines={1}>{item.phone || 'No phone number'}</Text>
                </View>
                <View style={styles.contactLine}>
                  <Mail size={11} color={colors.primary} strokeWidth={2.3} />
                  <Text style={styles.meta} numberOfLines={1}>{item.email || 'No email address'}</Text>
                </View>
                <View style={styles.contactLine}>
                  <MapPin size={11} color={colors.primary} strokeWidth={2.3} />
                  <Text style={styles.meta} numberOfLines={1}>{locationOf(item) || addressOf(item) || 'No location provided'}</Text>
                </View>
                <View style={styles.badges}>
                  <Text style={styles.badge}>{item.ordersCount} orders</Text>
                  <Text style={styles.badgeSpent}>{formatMoney(item.totalSpent, activeStore?.currencySymbol)}</Text>
                </View>
              </View>
              <View style={styles.chevronTile}><ChevronRight size={15} color={colors.primaryDark} strokeWidth={2.4} /></View>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  head: { paddingHorizontal: spacing.lg, backgroundColor: colors.background },
  subtitle: { fontFamily: FONT.regular, fontSize: 11, color: colors.muted },
  search: { marginTop: spacing.md },
  list: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: 40, backgroundColor: colors.background },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.white, borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.sm, ...shadows.sm },
  rowLast: { marginBottom: 0 },
  avatar: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', ...shadows.icon },
  avatarText: { fontFamily: FONT.bold, fontSize: 14, color: colors.white },
  info: { flex: 1, minWidth: 0 },
  name: { fontFamily: FONT.bold, fontSize: 12.5, color: colors.text },
  contactLine: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  meta: { flexShrink: 1, fontFamily: FONT.regular, fontSize: 10.5, color: colors.muted },
  badges: { flexDirection: 'row', gap: 8, marginTop: 5 },
  badge: { fontFamily: FONT.semibold, fontSize: 9.5, color: colors.info, backgroundColor: colors.infoBg, paddingHorizontal: 7, paddingVertical: 3, borderRadius: radius.pill },
  badgeSpent: { fontFamily: FONT.semibold, fontSize: 9.5, color: colors.success, backgroundColor: colors.successBg, paddingHorizontal: 7, paddingVertical: 3, borderRadius: radius.pill },
  chevronTile: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.panel, alignItems: 'center', justifyContent: 'center' },
});
