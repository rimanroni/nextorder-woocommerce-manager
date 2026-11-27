import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Home, MessageCircle, Package, ShoppingBag, User, type LucideIcon } from 'lucide-react-native';
import { colors, FONT, gradients, layout, radius, shadows, spacing } from '@/theme';

interface Tab {
  label: string;
  route: string;
  icon: LucideIcon;
}

const TABS: Tab[] = [
  { label: 'Home', route: '/(tabs)', icon: Home },
  { label: 'Chat', route: '/(tabs)/chat', icon: MessageCircle },
  { label: 'Products', route: '/(tabs)/products', icon: Package },
  { label: 'Orders', route: '/(tabs)/orders', icon: ShoppingBag },
  { label: 'Profile', route: '/(tabs)/profile', icon: User },
];

export function BottomNav() {
  const pathname = usePathname();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const isActive = (route: string) => {
    const key = route.replace('/(tabs)', '');
    if (!key) return pathname === '/(tabs)' || pathname === '/';
    return pathname.includes(key);
  };

  return (
    <View style={[styles.nav, { bottom: Math.max(insets.bottom, 10) + 6 }]}>
      {TABS.map((tab) => {
        const active = isActive(tab.route);
        const Icon = tab.icon;
        return (
          <Pressable
            key={tab.label}
            onPress={() => router.push(tab.route as any)}
            style={[styles.tab, active && styles.tabActive]}
            hitSlop={6}
          >
            {active ? (
              <LinearGradient
                colors={[...gradients.primary]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[styles.iconActive, shadows.primary]}
              >
                <Icon size={22} color={colors.white} strokeWidth={2.4} />
              </LinearGradient>
            ) : (
              <View style={styles.iconIdle}>
                <Icon size={20} color="#7890A0" strokeWidth={1.9} />
              </View>
            )}
            <Text style={[styles.label, active && styles.labelActive]}>{tab.label}</Text>
            <View style={[styles.activeDot, active && styles.activeDotVisible]} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  nav: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 20,
    height: layout.navHeight,
    borderRadius: layout.tabBarRadius,
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.9)',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.xs,
    zIndex: 10,
    ...shadows.nav,
  },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, height: '100%' },
  tabActive: { transform: [{ translateY: -2 }] },
  iconIdle: {
    width: 42,
    height: 38,
    borderRadius: radius.md,
    backgroundColor: colors.panel,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconActive: {
    width: 46,
    height: 38,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontFamily: FONT.medium, fontSize: 10.5, color: '#6E8391' },
  labelActive: { color: colors.primaryDark, fontFamily: FONT.bold },
  activeDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: colors.primary, opacity: 0 },
  activeDotVisible: { opacity: 1 },
});
