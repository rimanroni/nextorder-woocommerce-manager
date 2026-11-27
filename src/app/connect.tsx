import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { ArrowRight, Globe, KeyRound, LockKeyhole, ShieldCheck } from 'lucide-react-native';
import { Button, Field, InstallAppButton, Screen } from '@/components';
import { Logo } from '@/components/Logo';
import { useApp } from '@/context/AppContext';
import { colors, FONT, radius, shadows, spacing, typography } from '@/theme';

export default function ConnectScreen() {
  const router = useRouter();
  const { connectStore, refresh } = useApp();
  const [url, setUrl] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showHelp, setShowHelp] = useState(false);

  const submit = async () => {
    setError(null);
    if (!url.trim() || !username.trim() || !password.trim()) {
      setError('Please fill in all three fields.');
      return;
    }
    setBusy(true);
    try {
      await connectStore(url, username, password);
      await refresh(false);
      router.replace('/(tabs)');
    } catch (e: any) {
      setError(e?.message || 'Could not connect. Check your details and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen scroll={false} bottomPad={false}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.installRow}>
          <InstallAppButton />
        </View>

        <View style={styles.brand}>
          <Logo size={62} />
          <Text style={styles.title}>Connect your store</Text>
          <Text style={styles.subtitle}>Add your WooCommerce website and start managing orders in seconds. Your data stays on this device.</Text>
        </View>

        <View style={styles.form}>
          <Field label="Website URL" value={url} onChangeText={setUrl} icon={Globe} placeholder="https://yourstore.com" keyboardType="url" autoCapitalize="none" />
          <Field label="Username" value={username} onChangeText={setUsername} icon={KeyRound} placeholder="your_username" autoCapitalize="none" />
          <Field label="Application Password" value={password} onChangeText={setPassword} icon={LockKeyhole} placeholder="xxxx xxxx xxxx xxxx" secure autoCapitalize="none" />

          {!!error && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          <Button title={busy ? 'Connecting…' : 'Connect Store'} onPress={submit} loading={busy} icon={ArrowRight} style={styles.cta} />

          <Pressable onPress={() => setShowHelp((v) => !v)} style={styles.helpToggle}>
            <Text style={styles.helpToggleText}>How do I get an Application Password?</Text>
          </Pressable>

          {showHelp && (
            <View style={styles.helpBox}>
              <Text style={styles.helpText}>
                1. In WordPress, go to Users → Profile.{'\n'}
                2. Scroll to Application Passwords.{'\n'}
                3. Name it “NextOrder” and click Add New.{'\n'}
                4. Copy the generated password and paste it above. Your normal login password will not work with the REST API.
              </Text>
              <Pressable
                onPress={() => WebBrowser.openBrowserAsync('https://wordpress.org/documentation/article/application-passwords/')}
                style={styles.helpLink}
              >
                <Text style={styles.helpLinkText}>Open the WordPress guide ↗</Text>
              </Pressable>
            </View>
          )}

          <View style={styles.secureNote}>
            <ShieldCheck size={16} color={colors.primary} />
            <Text style={styles.secureText}>
              Credentials are encrypted in your device secure storage. NextOrder never sends your store data to a central server.
            </Text>
          </View>
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingTop: spacing.xxl, paddingBottom: spacing.xxxl },
  installRow: { alignSelf: 'flex-end', paddingHorizontal: spacing.lg, marginBottom: spacing.md },
  brand: { alignItems: 'center', marginBottom: spacing.xxl },
  title: { ...typography.h1, fontFamily: FONT.extraBold, fontSize: 24, marginTop: spacing.lg, textAlign: 'center' },
  subtitle: { fontFamily: FONT.regular, fontSize: 12.5, color: colors.muted, textAlign: 'center', lineHeight: 19, marginTop: spacing.sm, paddingHorizontal: spacing.md },
  form: { backgroundColor: colors.white, borderRadius: radius.xl, padding: spacing.lg, ...shadows.md },
  cta: { marginTop: spacing.sm },
  errorBox: { backgroundColor: colors.dangerBg, borderRadius: radius.sm, padding: spacing.md, marginBottom: spacing.md },
  errorText: { fontFamily: FONT.medium, fontSize: 11.5, color: '#B93E3E', lineHeight: 17 },
  helpToggle: { alignSelf: 'center', paddingVertical: spacing.md },
  helpToggleText: { fontFamily: FONT.semibold, fontSize: 12, color: colors.primaryDark },
  helpBox: { backgroundColor: colors.panel, borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.md },
  helpText: { fontFamily: FONT.regular, fontSize: 11.5, color: colors.text, lineHeight: 18 },
  helpLink: { marginTop: spacing.sm },
  helpLinkText: { fontFamily: FONT.semibold, fontSize: 11.5, color: colors.primary },
  secureNote: { flexDirection: 'row', gap: spacing.sm, backgroundColor: colors.sky, borderRadius: radius.md, padding: spacing.md, marginTop: spacing.md },
  secureText: { flex: 1, fontFamily: FONT.regular, fontSize: 10.5, color: '#4B7691', lineHeight: 16 },
});
