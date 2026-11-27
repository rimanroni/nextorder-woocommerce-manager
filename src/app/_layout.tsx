import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Stack, useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import {
  Poppins_400Regular, Poppins_500Medium, Poppins_600SemiBold, Poppins_700Bold, Poppins_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/poppins';
import { AppProvider, useApp } from '@/context/AppContext';
import { getLastNotificationResponse, onNotificationResponse } from '@/services/notifications';
import { registerBackgroundSync, unregisterBackgroundSync } from '@/services/backgroundSync';
import { RefreshCw, TriangleAlert } from 'lucide-react-native';
import { Button, DialogProvider, IconBadge, LoadingState, OrderToast } from '@/components';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, FONT, gradients, radius, shadows, spacing } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

function NotificationLink() {
  const router = useRouter();
  useEffect(() => {
    const open = (data: Record<string, any>) => {
      if (data?.orderId) router.push(`/order/${data.orderId}`);
      else if (data?.kind === 'nextorder') router.push('/(tabs)');
    };

    // Cold start: the user tapped a notification that launched the app.
    getLastNotificationResponse()
      .then((response) => {
        if (response) open(response.notification.request.content.data as Record<string, any>);
      })
      .catch(() => undefined);

    // Warm start: the app was already running in the background.
    const sub = onNotificationResponse((response) => {
      open(response.notification.request.content.data as Record<string, any>);
    });
    return () => sub.remove();
  }, [router]);
  return null;
}

function RootNavigator() {
  const router = useRouter();
  const {
    ready, fatalError, settings, reload, newOrderAlert, dismissNewOrderAlert,
  } = useApp();
  useEffect(() => {
    if (ready || fatalError) SplashScreen.hideAsync().catch(() => undefined);
  }, [ready, fatalError]);

  useEffect(() => {
    if (!ready) return;
    if (settings.backgroundSync) registerBackgroundSync().catch(() => undefined);
    else unregisterBackgroundSync().catch(() => undefined);
  }, [ready, settings.backgroundSync]);

  if (fatalError) {
    return (
      <LinearGradient colors={[...gradients.screen]} style={styles.screen}>
        <View style={styles.errorCenter}>
          <View style={styles.errorCard}>
            <IconBadge icon={TriangleAlert} tone="red" size={28} box={68} />
            <Text style={styles.errorTitle}>One tab at a time</Text>
            <Text style={styles.errorMessage}>{fatalError}</Text>
            <Text style={styles.errorHint}>
              NextOrder keeps its data in this browser. Keep it open in one tab only.
            </Text>
            <Button
              title="Try again"
              icon={RefreshCw}
              onPress={() => { void reload(); }}
              style={styles.retryButton}
            />
          </View>
        </View>
      </LinearGradient>
    );
  }

  if (!ready) {
    return (
      <LinearGradient colors={[...gradients.screen]} style={{ flex: 1 }}>
        <LoadingState label="Preparing NextOrder…" />
      </LinearGradient>
    );
  }

  return (
    <>
      <StatusBar style="dark" />
      <NotificationLink />
      <OrderToast
        order={newOrderAlert}
        onPress={(order) => router.push(`/order/${order.id}`)}
        onDismiss={dismissNewOrderAlert}
      />
      <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="connect" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="order/[id]" />
        <Stack.Screen name="product/[id]" />
        <Stack.Screen name="customer/[id]" />
        <Stack.Screen name="customers" />
        <Stack.Screen name="inventory" />
        <Stack.Screen name="analytics" />
        <Stack.Screen name="notifications" />
        <Stack.Screen name="store-selector" />
        <Stack.Screen name="settings" />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Poppins_400Regular, Poppins_500Medium, Poppins_600SemiBold, Poppins_700Bold, Poppins_800ExtraBold,
  });

  if (!fontsLoaded) return null;

  return (
    <DialogProvider>
      <AppProvider>
        <RootNavigator />
      </AppProvider>
    </DialogProvider>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  errorCenter: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  errorCard: {
    width: '100%',
    maxWidth: 420,
    alignItems: 'center',
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    padding: spacing.xl,
    gap: spacing.sm,
    ...shadows.lg,
  },
  errorTitle: { fontFamily: FONT.extraBold, fontSize: 20, color: colors.textStrong, textAlign: 'center' },
  errorMessage: { fontFamily: FONT.medium, fontSize: 13.5, color: colors.text, textAlign: 'center', lineHeight: 20 },
  errorHint: { fontFamily: FONT.regular, fontSize: 11.5, color: colors.muted, textAlign: 'center', lineHeight: 17 },
  retryButton: { marginTop: spacing.sm, minWidth: 160 },
});
