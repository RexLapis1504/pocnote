// Root: one screen. The whole app is the pocnote web app, so the phone and desktop apps get every
// feature (Auto placement, machines, the pool, Git, the debugger, the CPU AI) the day it ships.
import { Slot } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useColorScheme, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function Root() {
  const dark = useColorScheme() === 'dark';
  return (
    <SafeAreaProvider>
      <View style={{ flex: 1, backgroundColor: dark ? '#15171c' : '#eef0f3' }}>
        <StatusBar style={dark ? 'light' : 'dark'} />
        <Slot />
      </View>
    </SafeAreaProvider>
  );
}
