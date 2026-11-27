import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  Bell, ChevronRight, Database, Globe, KeyRound, LogOut, Package, ShieldCheck,
  ShoppingBag, Store, Users, Webhook, Wifi, WifiOff,
} from 'lucide-react-native';
import { Card, IconBadge, OfflineBanner, SyncStrip, useDialog } from '@/components';
import { useApp } from '@/context/AppContext';
import { colors, FONT, radius, shadows, spacing, typography } from '@/theme';
import { formatDate, initials, relativeTime } from '@/utils/format';
import { maskSecret } from '@/utils/url';

export default function ProfileScreen() {
  const router = useRouter();
  const { activeStore, stores, online, pendingCount, disconnectStore } = useApp();
  const { showConfirm } = useDialog();

  const confirmDisconnect = () => {
    if (!activeStore) return;
    showConfirm(
      'Disconnect store?',
      'Your saved credentials for this store will be removed from this device. You can reconnect any time. Cached data is kept until you choose to delete it in Storage.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Disconnect',
          style: 'destructive',
          onPress: async () => {
            await disconnectStore(activeStore.id, false);
            if (stores.length <= 1) router.replace('/connect');
          },
        },
      ],
    );
  };

  if (!activeStore) {
    return (
      <View style={styles.centered}>
        <Text style={styles.centeredText}>No store connected.</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.hero}>
        <View style={styles.avatar}><Text style={styles.avatarText}>{initials(activeStore.name)}</Text></View>
        <View style={styles.heroText}>
          <Text style={styles.heroName} numberOfLines={1}>{activeStore.name}</Text>
          <Text style={styles.heroUrl} numberOfLines={1}>{activeStore.siteUrl.replace(/^https?:\/\//, '')}</Text>
          <View style={styles.heroBadges}>
            <View style={[styles.heroBadge, { backgroundColor: online ? colors.successBg : colors.warningBg }]}>
              {online ? <Wifi size={11} color={colors.success} /> : <WifiOff size={11} color={colors.warning} />}
              <Text style={[styles.heroBadgeText, { color: online ? colors.success : colors.warning }]}>
                {online ? 'Online' : 'Offline'}
              </Text>
            </View>
            <View style={styles.heroBadge}>
              <Text style={styles.heroBadgeText}>{stores.length} store{stores.length > 1 ? 's' : ''}</Text>
            </View>
          </View>
        </View>
      </View>

      <OfflineBanner visible={!online} />
      <SyncStrip lastSync={activeStore.lastSyncOrders} offline={!online} pending={pendingCount} />

      <Card style={styles.infoCard}>
        <InfoRow icon={Globe} label="Store URL" value={activeStore.siteUrl.replace(/^https?:\/\//, '')} />
        <InfoRow icon={KeyRound} label="Login" value={activeStore.username || 'Not set'} />
        <InfoRow icon={ShieldCheck} label="Webhook secret" value={maskSecret(activeStore.bridgeSecret)} />
        <InfoRow icon={Database} label="Connected" value={formatDate(activeStore.createdAt)} />
        <InfoRow icon={Package} label="Last data refresh" value={relativeTime(activeStore.lastSyncOrders)} last />
      </Card>

      <Text style={styles.sectionTitle}>Manage</Text>
      <Card padded={false} style={styles.menuCard}>
        <MenuRow icon={Store} tone="blue" label="Switch store" value={`${stores.length} connected`} onPress={() => router.push('/store-selector')} />
        <MenuRow icon={ShoppingBag} tone="green" label="All orders" onPress={() => router.push('/(tabs)/orders')} />
        <MenuRow icon={Package} tone="amber" label="Inventory" onPress={() => router.push('/inventory')} />
        <MenuRow icon={Users} tone="violet" label="Customers" onPress={() => router.push('/customers')} />
        <MenuRow icon={Webhook} tone="cyan" label="Real-time notifications" value="Cloudflare bridge" onPress={() => router.push('/settings/webhook')} />
      </Card>

      <Text style={styles.sectionTitle}>Preferences</Text>
      <Card padded={false} style={styles.menuCard}>
        <MenuRow icon={Bell} tone="pink" label="Notifications" onPress={() => router.push('/settings/notifications')} />
        <MenuRow icon={ShieldCheck} tone="blue" label="Security & credentials" onPress={() => router.push('/settings/security')} />
        <MenuRow icon={Database} tone="green" label="Storage & data" onPress={() => router.push('/settings/storage')} />
        <MenuRow icon={Globe} tone="violet" label="All settings" last onPress={() => router.push('/settings')} />
      </Card>

      <Pressable onPress={confirmDisconnect} style={styles.disconnect}>
        <LogOut size={17} color={colors.danger} />
        <Text style={styles.disconnectText}>Disconnect this store</Text>
      </Pressable>

      <View style={styles.footer}>
        <Text style={styles.footerTitle}>NextOrder · local-first</Text>
        <Text style={styles.footerText}>
          Orders, products and customer details live in this phone&apos;s encrypted local database. Nothing is stored on a NextOrder server.
        </Text>
      </View>
    </ScrollView>
  );
}

function InfoRow({ icon: Icon, label, value, last }: { icon: any; label: string; value: string; last?: boolean }) {
  return (
    <View style={[styles.infoRow, last && styles.infoRowLast]}>
      <Icon size={15} color={colors.primary} />
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue} numberOfLines={1}>{value}</Text>
    </View>
  );
}

function MenuRow({ icon: Icon, tone, label, value, onPress, last }: {
  icon: any; tone: any; label: string; value?: string; onPress: () => void; last?: boolean;
}) {
  return (
    <Pressable onPress={onPress} style={[styles.menuRow, last && styles.menuRowLast]}>
      <IconBadge icon={Icon} tone={tone} size={17} box={36} />
      <View style={styles.menuText}>
        <Text style={styles.menuLabel}>{label}</Text>
        {!!value && <Text style={styles.menuValue}>{value}</Text>}
      </View>
      <ChevronRight size={17} color={colors.mutedLight} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: spacing.lg, paddingTop: spacing.xl, paddingBottom: 140 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  centeredText: { fontFamily: FONT.medium, fontSize: 13, color: colors.muted },

  hero: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.md },
  avatar: { width: 62, height: 62, borderRadius: 20, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.white, ...shadows.md },
  avatarText: { fontFamily: FONT.extraBold, fontSize: 20, color: colors.white },
  heroText: { flex: 1, minWidth: 0 },
  heroName: { ...typography.h2, fontFamily: FONT.extraBold, color: colors.textStrong },
  heroUrl: { fontFamily: FONT.regular, fontSize: 11, color: colors.muted, marginTop: 2 },
  heroBadges: { flexDirection: 'row', gap: 6, marginTop: 7 },
  heroBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.white, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 4, ...shadows.sm },
  heroBadgeText: { fontFamily: FONT.bold, fontSize: 9.5, color: colors.muted },

  infoCard: { paddingVertical: spacing.sm, paddingHorizontal: spacing.md, marginBottom: spacing.sm },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.divider },
  infoRowLast: { borderBottomWidth: 0 },
  infoLabel: { fontFamily: FONT.medium, fontSize: 11, color: colors.muted, width: 110 },
  infoValue: { flex: 1, fontFamily: FONT.semibold, fontSize: 11, color: colors.text, textAlign: 'right' },

  sectionTitle: { fontFamily: FONT.bold, fontSize: 13, color: colors.text, marginTop: spacing.lg, marginBottom: spacing.sm, marginLeft: 3 },
  menuCard: { overflow: 'hidden' },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: colors.divider },
  menuRowLast: { borderBottomWidth: 0 },
  menuText: { flex: 1 },
  menuLabel: { fontFamily: FONT.bold, fontSize: 12.5, color: colors.text },
  menuValue: { fontFamily: FONT.regular, fontSize: 10, color: colors.muted, marginTop: 2 },

  disconnect: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, backgroundColor: colors.dangerBg, borderRadius: radius.md, padding: spacing.md, marginTop: spacing.lg },
  disconnectText: { fontFamily: FONT.bold, fontSize: 12.5, color: colors.danger },
  footer: { alignItems: 'center', marginTop: spacing.xl, paddingHorizontal: spacing.md },
  footerTitle: { fontFamily: FONT.bold, fontSize: 11.5, color: colors.text },
  footerText: { fontFamily: FONT.regular, fontSize: 10, color: colors.muted, textAlign: 'center', lineHeight: 15, marginTop: 5 },
});
