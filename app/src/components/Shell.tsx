// Android and iOS: the pocnote web app in a full-screen web view.
// Links to other sites open in the system browser, files the app saves go to the share sheet,
// and the Android back button moves back inside the app.
import * as Linking from 'expo-linking';
import * as SplashScreen from 'expo-splash-screen';
import { type ComponentType, useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Platform, Pressable, Share, Text, useColorScheme, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView as RNWebView, type WebViewMessageEvent, type WebViewNavigation } from 'react-native-webview';

import { APP_HOST, APP_URL } from '@/lib/config';

// react-native-webview's class types do not match React 19's yet; the props are checked by the library at run time.
const WebView = RNWebView as unknown as ComponentType<any>;

const ours = (url: string) => {
  if (/^(about:|blob:|data:)/.test(url)) return true;
  try { const h = new URL(url).hostname; return h === APP_HOST || h.endsWith(`.${APP_HOST}`); } catch { return false; }
};

export function Shell() {
  const web = useRef<{ goBack: () => void } | null>(null);
  const back = useRef(false);
  const [failed, setFailed] = useState('');
  const ins = useSafeAreaInsets();
  const dark = useColorScheme() === 'dark';

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!back.current) return false;
      web.current?.goBack(); return true;
    });
    return () => sub.remove();
  }, []);

  const onNav = useCallback((n: WebViewNavigation) => { back.current = n.canGoBack; }, []);
  const onStart = useCallback((r: { url: string }) => {
    if (ours(r.url)) return true;
    Linking.openURL(r.url).catch(() => {});
    return false;
  }, []);
  const onMessage = useCallback((e: WebViewMessageEvent) => {
    let m: { type?: string; url?: string; name?: string; text?: string };
    try { m = JSON.parse(e.nativeEvent.data); } catch { return; }
    if (m.type === 'open' && m.url && /^https?:/.test(m.url)) Linking.openURL(m.url).catch(() => {});
    else if (m.type === 'save' && m.text != null) Share.share({ title: m.name, message: m.text }).catch(() => {});
  }, []);

  if (failed) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 16, backgroundColor: dark ? '#15171c' : '#eef0f3' }}>
        <Text style={{ fontSize: 18, fontWeight: '600', color: dark ? '#e8eaee' : '#1d2027', textAlign: 'center' }}>pocnote could not open</Text>
        <Text style={{ fontSize: 15, color: dark ? '#a3a9b5' : '#5d6370', textAlign: 'center' }}>The first start needs an internet connection. After that it opens offline. ({failed})</Text>
        <Pressable onPress={() => setFailed('')} style={{ backgroundColor: '#4d8dff', paddingHorizontal: 22, paddingVertical: 12, borderRadius: 22 }}>
          <Text style={{ color: '#fff', fontSize: 15, fontWeight: '600' }}>Try again</Text>
        </Pressable>
      </View>
    );
  }
  return (
    <View style={{ flex: 1, paddingTop: ins.top, paddingBottom: ins.bottom }}>
      <WebView
        ref={web}
        source={{ uri: APP_URL }}
        originWhitelist={['*']}
        javaScriptEnabled
        domStorageEnabled
        cacheEnabled
        setSupportMultipleWindows={false}
        allowsBackForwardNavigationGestures
        keyboardDisplayRequiresUserAction={false}
        hideKeyboardAccessoryView
        pullToRefreshEnabled={false}
        textZoom={100}
        overScrollMode="never"
        applicationNameForUserAgent="pocnote-app"
        style={{ backgroundColor: 'transparent' }}
        onLoadEnd={() => { SplashScreen.hideAsync().catch(() => {}); }}
        onNavigationStateChange={onNav}
        onShouldStartLoadWithRequest={onStart}
        onMessage={onMessage}
        onError={(e: { nativeEvent: { description?: string } }) => { SplashScreen.hideAsync().catch(() => {}); setFailed(e.nativeEvent.description || 'no connection'); }}
      />
    </View>
  );
}
