import React, { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Box, Package, SlidersHorizontal } from 'lucide-react-native';
import { EmptyState, LoadingState, OfflineBanner, SearchField, SyncStrip } from '@/components';
import { ProductCard } from '@/components/cards';
import { useApp } from '@/context/AppContext';
import { useProducts } from '@/hooks/useData';
import { colors, FONT, radius, shadows, spacing, typography } from '@/theme';

const STOCK_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'instock', label: 'In stock' },
  { key: 'low', label: 'Low stock' },
  { key: 'outofstock', label: 'Out of stock' },
] as const;

type StockFilter = typeof STOCK_FILTERS[number]['key'];

export default function ProductsScreen() {
  const router = useRouter();
  const { activeStore, online, syncing, refresh, pendingCount } = useApp();
  const [search, setSearch] = useState('');
  const [stock, setStock] = useState<StockFilter>('all');
  const { products, total, loading, reload } = useProducts({ search, stock, limit: 60 });

  return (
    <View style={styles.root}>
      <View style={styles.head}>
        <View style={styles.titleRow}>
          <View>
            <Text style={styles.title}>Products</Text>
            <Text style={styles.subtitle}>{total} in local catalog</Text>
          </View>
          <Pressable style={styles.iconBtn} onPress={() => router.push('/inventory')}>
            <SlidersHorizontal size={18} color={colors.primaryDark} />
          </Pressable>
        </View>

        <SearchField
          value={search}
          onChangeText={setSearch}
          placeholder="Search name or SKU…"
          style={styles.search}
        />

        <FlatList
          horizontal
          data={STOCK_FILTERS}
          keyExtractor={(item) => item.key}
          showsHorizontalScrollIndicator={false}
          style={styles.filters}
          contentContainerStyle={styles.filterContent}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => setStock(item.key)}
              style={[styles.filterChip, stock === item.key && styles.filterChipActive]}
            >
              <Text style={[styles.filterText, stock === item.key && styles.filterTextActive]}>{item.label}</Text>
            </Pressable>
          )}
        />
      </View>

      <OfflineBanner visible={!online} />
      <SyncStrip lastSync={activeStore?.lastSyncProducts ?? null} offline={!online} pending={pendingCount} />

      {loading && products.length === 0 ? <LoadingState label="Loading products…" /> : (
        <FlatList
          data={products}
          keyExtractor={(item) => String(item.id)}
          numColumns={2}
          columnWrapperStyle={styles.row}
          contentContainerStyle={styles.list}
          refreshing={syncing}
          onRefresh={async () => { await refresh(true); await reload(); }}
          ListEmptyComponent={
            <EmptyState
              icon={Package}
              title="No products found"
              message={search ? 'Try a different search or stock filter.' : 'Pull to refresh to download your WooCommerce catalog.'}
              actionLabel={!search ? 'Refresh now' : undefined}
              onAction={() => refresh(true)}
            />
          }
          renderItem={({ item, index }) => (
            <ProductCard
              product={item}
              index={index}
              symbol={activeStore?.currencySymbol}
              onPress={() => router.push(`/product/${item.id}`)}
            />
          )}
        />
      )}
      <View style={styles.legend}>
        <Box size={13} color={colors.muted} />
        <Text style={styles.legendText}>Tap a product to view stock, price and variations.</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  head: { paddingHorizontal: spacing.lg, paddingTop: spacing.xl, backgroundColor: colors.background },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { ...typography.h1, fontFamily: FONT.extraBold },
  subtitle: { fontFamily: FONT.regular, fontSize: 11, color: colors.muted, marginTop: 2 },
  iconBtn: { width: 38, height: 38, borderRadius: radius.sm, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', ...shadows.sm },
  search: { marginTop: spacing.md },
  filters: { marginTop: spacing.md, marginHorizontal: -spacing.lg },
  filterContent: { paddingHorizontal: spacing.lg, gap: 7 },
  filterChip: { paddingHorizontal: 13, paddingVertical: 9, borderRadius: radius.pill, backgroundColor: colors.white, ...shadows.sm },
  filterChipActive: { backgroundColor: colors.primary },
  filterText: { fontFamily: FONT.semibold, fontSize: 10.5, color: '#7C94A5' },
  filterTextActive: { color: colors.white },
  list: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: 150 },
  row: { gap: spacing.md },
  legend: { position: 'absolute', bottom: 101, left: spacing.lg, right: spacing.lg, flexDirection: 'row', alignItems: 'center', gap: 6, opacity: 0.8 },
  legendText: { fontFamily: FONT.regular, fontSize: 10, color: colors.muted },
});
