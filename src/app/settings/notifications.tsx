import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import Constants from 'expo-constants';
import {
  Bell, BellRing, CheckCircle2, ChevronRight, CircleHelp, Clock3, Info, Send, Webhook,
} from 'lucide-react-native';
import { Button, Card, IconBadge, TopBar } from '@/components';
import { useApp } from '@/context/AppContext';
import { useSafeBack } from '@/hooks/useSafeBack';
import { backgroundSyncStatus, registerBackgroundSync } from '@/services/backgroundSync';
import { getExpoPushToken } from '@/services/credentials';
import {
  getNotificationPermission, presentLocalNotification, registerPushToken, requestNotificationPermission,
} from '@/services/notifications';
import { colors, FONT, radius, spacing } from '@/theme';
import { maskSecret } from '@/utils/url';

export default function NotificationSettingsScreen() {
  const router = useRouter();
  const safeBack = useSafeBack('/settings');
  const { activeStore, settings, updateSetting, setPushEnabled } = useApp();
  const [granted, setGranted] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [bg, setBg] = useState<{ available: boolean; registered: boolean }>({ available: false, registered: false });
  const [busy, setBusy] = useState(false);

  const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
  const easReady = !!projectId && !projectId.startsWith('00000000');

  const load = useCallback(async () => {
    const permission = await getNotificationPermission();
    setGranted(permission.granted);
    setToken(await getExpoPushToken());
    setBg(await backgroundSyncStatus());
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const enable = async () => {
    setBusy(true);
    const ok = await requestNotificationPermission();
    if (ok) await registerPushToken();
    await load();
    setBusy(false);
  };

  const testNotification = async () => {
    if (!activeStore) return;
    await presentLocalNotification({
      title: 'NextOrder test alert',
      body: 'Real-time notifications are working on this device.',
      storeId: activeStore.id,
      type: 'reminder',
    });
  };

  return (
    <View style={styles.root}>
      <TopBar title="Notifications" onBack={safeBack} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Card style={styles.hero}>
          <IconBadge icon={BellRing} tone="cyan" size={24} />
          <Text style={styles.heroTitle}>Order alerts</Text>
          <Text style={styles.heroSub}>
            Get notified when a new order arrives or its status changes — even when the app is closed.
          </Text>
        </Card>

        <Text style={styles.section}>Permission</Text>
        <Card>
          <StatusRow
            icon={granted ? CheckCircle2 : Bell}
            label={granted ? 'Notifications allowed' : 'Permission needed'}
            description={granted ? 'This device can show order alerts.' : 'Allow notifications to receive order alerts.'}
            tone={granted ? 'success' : 'warning'}
          />
          {!granted && (
            <Button title={busy ? 'Requesting…' : 'Enable notifications'} onPress={enable} loading={busy} style={styles.actionBtn} />
          )}
          <View style={styles.infoRow}>
            <Info size={14} color={colors.primary} />
            <Text style={styles.infoText}>
              iOS push notifications require a development build or EAS build. Expo Go can show local test alerts but cannot receive remote push tokens.
            </Text>
          </View>
        </Card>

        <Text style={styles.section}>Delivery</Text>
        <Card padded={false}>
          <ToggleRow
            icon={Bell}
            label="Instant push"
            description="Deliver through the Cloudflare bridge as orders happen"
            value={settings.instantPush}
            onValueChange={(v) => void updateSetting('instantPush', v)}
          />
          <ToggleRow
            icon={Clock3}
            label="Background sync"
            description={bg.available ? (bg.registered ? 'Registered · runs every 30 minutes' : 'Available · not registered') : 'Not available on this device'}
            value={settings.backgroundSync}
            onValueChange={async (v) => {
              await updateSetting('backgroundSync', v);
              if (v) await registerBackgroundSync();
            }}
          />
          {activeStore && (
            <ToggleRow
              icon={BellRing}
              label="Push for this store"
              description={activeStore.name}
              value={activeStore.pushEnabled}
              onValueChange={(v) => void setPushEnabled(v)}
              last
            />
          )}
        </Card>

        <Text style={styles.section}>Device token</Text>
        <Card>
          <StatusRow
            icon={token ? CheckCircle2 : CircleHelp}
            label={token ? 'Push token ready' : 'No push token yet'}
            description={token ? maskSecret(token) : easReady ? 'Enable notifications to register this device.' : 'Configure EAS projectId before remote push can work.'}
            tone={token ? 'success' : 'muted'}
          />
          <Pressable onPress={async () => { await load(); }} style={styles.refreshLink}>
            <Text style={styles.refreshLinkText}>Refresh status</Text>
          </Pressable>
        </Card>

        <Text style={styles.section}>Test</Text>
        <Card>
          <Text style={styles.cardText}>
            Send a local test alert to confirm that notifications appear on this device. This does not require the bridge.
          </Text>
          <Button title="Send test notification" icon={Send} variant="secondary" onPress={testNotification} style={styles.actionBtn} />
        </Card>

        <Pressable onPress={() => router.push('/settings/webhook')} style={styles.bridgeLink}>
          <IconBadge icon={Webhook} tone="violet" size={18} box={38} />
          <View style={styles.bridgeText}>
            <Text style={styles.bridgeTitle}>Real-time bridge setup</Text>
            <Text style={styles.bridgeSub}>Webhook → Cloudflare Worker → Expo Push</Text>
          </View>
          <ChevronRight size={17} color={colors.primary} />
        </Pressable>

        <Pressable onPress={() => router.push('/notifications')} style={styles.historyLink}>
          <Text style={styles.historyText}>View notification history</Text>
          <ChevronRight size={16} color={colors.primary} />
        </Pressable>
      </ScrollView>
    </View>
  );
}

function StatusRow({ icon: Icon, label, description, tone }: {
  icon: any; label: string; description: string; tone: 'success' | 'warning' | 'muted';
}) {
  const color = tone === 'success' ? colors.success : tone === 'warning' ? colors.warning : colors.muted;
  return (
    <View style={styles.statusRow}>
      <Icon size={17} color={color} />
      <View style={styles.statusText}>
        <Text style={styles.statusLabel}>{label}</Text>
        <Text style={styles.statusDesc} numberOfLines={2}>{description}</Text>
      </View>
    </View>
  );
}

function ToggleRow({ icon: Icon, label, description, value, onValueChange, last }: {
  icon: any; label: string; description: string; value: boolean;
  onValueChange: (v: boolean) => void; last?: boolean;
}) {
  return (
    <View style={[styles.toggleRow, last && styles.toggleRowLast]}>
      <Icon size={17} color={colors.primary} />
      <View style={styles.statusText}>
        <Text style={styles.statusLabel}>{label}</Text>
        <Text style={styles.statusDesc} numberOfLines={2}>{description}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: colors.divider, true: colors.primary }}
        thumbColor={colors.white}
        ios_backgroundColor={colors.divider}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: spacing.lg, paddingBottom: 40 },
  hero: { alignItems: 'center', marginTop: spacing.sm, marginBottom: spacing.sm },
  heroTitle: { fontFamily: FONT.extraBold, fontSize: 19, color: colors.textStrong, marginTop: spacing.sm },
  heroSub: { fontFamily: FONT.regular, fontSize: 10.5, color: colors.muted, textAlign: 'center', marginTop: 5, lineHeight: 15 },

  section: { fontFamily: FONT.bold, fontSize: 12.5, color: colors.text, marginTop: spacing.lg, marginBottom: spacing.sm, marginLeft: 3 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  statusText: { flex: 1, minWidth: 0 },
  statusLabel: { fontFamily: FONT.semibold, fontSize: 12, color: colors.text },
  statusDesc: { fontFamily: FONT.regular, fontSize: 10, color: colors.muted, marginTop: 2, lineHeight: 14 },
  actionBtn: { height: 44, marginTop: spacing.md },
  infoRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start', marginTop: spacing.md, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.divider },
  infoText: { flex: 1, fontFamily: FONT.regular, fontSize: 10, color: '#4B6B80', lineHeight: 15 },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.divider },
  toggleRowLast: { borderBottomWidth: 0 },
  refreshLink: { marginTop: spacing.md, alignItems: 'center' },
  refreshLinkText: { fontFamily: FONT.bold, fontSize: 11, color: colors.primaryDark },
  cardText: { fontFamily: FONT.regular, fontSize: 10.5, color: colors.muted, lineHeight: 16 },

  bridgeLink: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.white, borderRadius: radius.lg, padding: spacing.md, marginTop: spacing.lg },
  bridgeText: { flex: 1 },
  bridgeTitle: { fontFamily: FONT.bold, fontSize: 12, color: colors.text },
  bridgeSub: { fontFamily: FONT.regular, fontSize: 10, color: colors.muted, marginTop: 2 },
  historyLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: spacing.md, marginTop: spacing.sm },
  historyText: { fontFamily: FONT.bold, fontSize: 12, color: colors.primaryDark },
});
