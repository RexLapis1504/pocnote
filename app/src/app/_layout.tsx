// Root: loads notebooks and settings, applies the theme, keeps Python running for the whole app.
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Kernel } from '@/components/Kernel';
import { link, store, usePalette, useStore } from '@/lib/state';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function Root() {
  const s = useStore(); const c = usePalette();
  useEffect(() => { store.load().then(() => { SplashScreen.hideAsync().catch(() => {}); if (store.prefs.pcCode) link.open(store.prefs.pcCode); }); }, []);
  return (
    <SafeAreaProvider>
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <StatusBar style={c.dark ? 'light' : 'dark'} />
        {s.ready && <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, animation: 'slide_from_right' }} />}
        <Kernel />
      </View>
    </SafeAreaProvider>
  );
}
