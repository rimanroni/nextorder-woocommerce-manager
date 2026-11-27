import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import Constants from 'expo-constants';
import {
  Bell, ChevronRight, Database, Globe, Info, Languages, RefreshCw, ShieldCheck,
  Vibrate, Webhook,
} from 'lucide-react-native';
import { Card, IconBadge, OfflineBanner, SyncStrip, TopBar } from '@/components';
import { useApp, type AppSettings } from '@/context/AppContext';
import { useSafeBack } from '@/hooks/useSafeBack';
import { backgroundSyncStatus } from '@/services/backgroundSync';
import { colors, FONT, radius, shadows, spacing } from '@/theme';
import { relativeTime } from '@/utils/format';

const APP_VERSION = Constants.expoConfig?.version ?? '2.2.0';

export default function SettingsScreen() {
  const router = useRouter();
  const safeBack = useSafeBack('/(tabs)/profile');
  const {
    activeStore, online, pendingCount, settings, updateSetting, refresh,
  } = useApp();
  const [bgStatus, setBgStatus] = useState<{ available: boolean; registered: boolean }>({ available: false, registered: false });

  useEffect(() => {
    backgroundSyncStatus().then(setBgStatus).catch(() => undefined);
  }, []);

  const toggle = (key: keyof AppSettings, value: boolean) => {
    void updateSetting(key, value as never);
  };

  return (
    <View style={styles.root}>
      <TopBar title="Settings" onBack={safeBack} />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <OfflineBanner visible={!online} />
        {activeStore && (
          <SyncStrip lastSync={activeStore.lastSyncOrders} offline={!online} pending={pendingCount} />
        )}

        <Card style={styles.storeCard}>
          <View style={styles.storeRow}>
            <IconBadge icon={ShieldCheck} tone="blue" size={18} box={40} />
            <View style={styles.storeInfo}>
              <Text style={styles.storeName} numberOfLines={1}>{activeStore?.name || 'No store connected'}</Text>
              <Text style={styles.storeMeta} numberOfLines={1}>{activeStore?.siteUrl.replace(/^https?:\/\//, '') || '—'}</Text>
            </View>
          </View>
          <Pressable onPress={() => router.push('/store-selector')} style={styles.storeLink}>
            <Text style={styles.storeLinkText}>Manage connected stores</Text>
            <ChevronRight size={15} color={colors.primary} />
          </Pressable>
        </Card>

        <Text style={styles.section}>Sync & data</Text>
        <Card padded={false}>
          <SettingToggle
            icon={RefreshCw}
            label="Background sync"
            description={bgStatus.available ? (bgStatus.registered ? 'Registered · every 30 minutes' : 'Available but not registered') : 'Not available on this device'}
            value={settings.backgroundSync}
            onValueChange={(v) => toggle('backgroundSync', v)}
          />
          <SettingToggle
            icon={Database}
            label="Storage & export"
            description="Inspect local data, export CSV, clear cache"
            value={undefined}
            onPress={() => router.push('/settings/storage')}
            last
          />
        </Card>

        <Text style={styles.section}>Notifications</Text>
        <Card padded={false}>
          <SettingToggle
            icon={Bell}
            label="Instant push"
            description="Deliver new-order alerts immediately"
            value={settings.instantPush}
            onValueChange={(v) => toggle('instantPush', v)}
          />
          <SettingLink icon={Webhook} label="Real-time bridge" description="Cloudflare Worker setup and webhooks" onPress={() => router.push('/settings/webhook')} />
          <SettingLink icon={Bell} label="Notification settings" description="Permission and test alerts" onPress={() => router.push('/settings/notifications')} last />
        </Card>

        <Text style={styles.section}>Preferences</Text>
        <Card padded={false}>
          <SettingLink
            icon={Languages}
            label="Language"
            description={settings.language === 'bn' ? 'বাংলা (Bangla)' : 'English'}
            onPress={() => void updateSetting('language', settings.language === 'en' ? 'bn' : 'en')}
          />
          <SettingToggle
            icon={Vibrate}
            label="Haptic feedback"
            description="Subtle taps on actions"
            value={settings.haptics}
            onValueChange={(v) => toggle('haptics', v)}
            last
          />
        </Card>

        <Text style={styles.section}>Security</Text>
        <Card padded={false}>
          <SettingLink
            icon={ShieldCheck}
            label="Credentials & privacy"
            description="App passwords, keychain, permissions"
            onPress={() => router.push('/settings/security')}
          />
          <SettingLink
            icon={Globe}
            label="Connection status"
            description={online ? 'Online' : 'Offline · using cached data'}
            onPress={() => void refresh(true)}
            last
          />
        </Card>

        <Pressable onPress={() => router.push('/settings/webhook')} style={styles.bridgeBanner}>
          <IconBadge icon={Webhook} tone="violet" size={18} box={38} />
          <View style={styles.bridgeText}>
            <Text style={styles.bridgeTitle}>Want instant order alerts?</Text>
            <Text style={styles.bridgeSub}>Connect a free Cloudflare Worker bridge — no server or database needed.</Text>
          </View>
          <ChevronRight size={16} color={colors.primary} />
        </Pressable>

        <View style={styles.about}>
          <Info size={14} color={colors.muted} />
          <Text style={styles.aboutText}>
            NextOrder v{APP_VERSION} · local-first store manager{'\n'}
            Business data stays on this device. Orders sync directly with your WooCommerce store.
            {activeStore ? `\nLast order sync ${relativeTime(activeStore.lastSyncOrders).toLowerCase()}.` : ''}
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

function SettingLink({ icon: Icon, label, description, onPress, last }: {
  icon: any; label: string; description?: string; onPress: () => void; last?: boolean;
}) {
  return (
    <Pressable onPress={onPress} style={[styles.settingRow, last && styles.settingRowLast]}>
      <Icon size={17} color={colors.primary} />
      <View style={styles.settingText}>
        <Text style={styles.settingLabel}>{label}</Text>
        {!!description && <Text style={styles.settingDesc} numberOfLines={1}>{description}</Text>}
      </View>
      <ChevronRight size={16} color={colors.mutedLight} />
    </Pressable>
  );
}

function SettingToggle({ icon: Icon, label, description, value, onValueChange, onPress, last }: {
  icon: any; label: string; description?: string; value?: boolean;
  onValueChange?: (v: boolean) => void; onPress?: () => void; last?: boolean;
}) {
  const content = (
    <>
      <Icon size={17} color={colors.primary} />
      <View style={styles.settingText}>
        <Text style={styles.settingLabel}>{label}</Text>
        {!!description && <Text style={styles.settingDesc} numberOfLines={1}>{description}</Text>}
      </View>
      {value !== undefined && onValueChange ? (
        <Switch
          value={value}
          onValueChange={onValueChange}
          trackColor={{ false: colors.divider, true: colors.primary }}
          thumbColor={colors.white}
          ios_backgroundColor={colors.divider}
        />
      ) : <ChevronRight size={16} color={colors.mutedLight} />}
    </>
  );
  return onPress ? (
    <Pressable onPress={onPress} style={[styles.settingRow, last && styles.settingRowLast]}>{content}</Pressable>
  ) : (
    <View style={[styles.settingRow, last && styles.settingRowLast]}>{content}</View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: spacing.lg, paddingBottom: 40 },
  storeCard: { marginTop: spacing.sm, marginBottom: spacing.md },
  storeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  storeInfo: { flex: 1, minWidth: 0 },
  storeName: { fontFamily: FONT.bold, fontSize: 13, color: colors.text },
  storeMeta: { fontFamily: FONT.regular, fontSize: 10, color: colors.muted, marginTop: 2 },
  storeLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.md, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.divider },
  storeLinkText: { fontFamily: FONT.bold, fontSize: 11, color: colors.primaryDark },

  section: { fontFamily: FONT.bold, fontSize: 12.5, color: colors.text, marginTop: spacing.lg, marginBottom: spacing.sm, marginLeft: 3 },
  settingRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.divider },
  settingRowLast: { borderBottomWidth: 0 },
  settingText: { flex: 1, minWidth: 0 },
  settingLabel: { fontFamily: FONT.semibold, fontSize: 12, color: colors.text },
  settingDesc: { fontFamily: FONT.regular, fontSize: 10, color: colors.muted, marginTop: 2 },

  bridgeBanner: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.white, borderRadius: radius.lg, padding: spacing.md, marginTop: spacing.lg, ...shadows.sm },
  bridgeText: { flex: 1 },
  bridgeTitle: { fontFamily: FONT.bold, fontSize: 12, color: colors.text },
  bridgeSub: { fontFamily: FONT.regular, fontSize: 10, color: colors.muted, marginTop: 3, lineHeight: 14 },

  about: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start', marginTop: spacing.xl, paddingHorizontal: spacing.xs },
  aboutText: { flex: 1, fontFamily: FONT.regular, fontSize: 10, color: colors.muted, lineHeight: 16 },
});
