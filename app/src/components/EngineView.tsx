// The engine page inside a native web view (Android, iOS).
import React, { forwardRef, useImperativeHandle, useRef } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { WebView as RNWebView } from 'react-native-webview';

import { ENGINE_URL } from '@/lib/state';

// react-native-webview's type definitions clash with React 19's; the component itself is fine.
const WebView = RNWebView as unknown as React.ComponentType<any>;

export interface EngineHandle { post(msg: object): void }
interface Props { mode: 'editor' | 'kernel'; onMessage(m: any): void; style?: StyleProp<ViewStyle> }

export const EngineView = forwardRef<EngineHandle, Props>(function EngineView({ mode, onMessage, style }, ref) {
  const wv = useRef<any>(null);
  useImperativeHandle(ref, () => ({ post: (msg) => wv.current?.postMessage(JSON.stringify(msg)) }), []);
  return (
    <WebView
      ref={wv}
      source={{ uri: `${ENGINE_URL}?mode=${mode}` }}
      style={[{ backgroundColor: 'transparent' }, style]}
      originWhitelist={['*']}
      javaScriptEnabled
      domStorageEnabled
      scrollEnabled={false}
      keyboardDisplayRequiresUserAction={false}
      hideKeyboardAccessoryView
      overScrollMode="never"
      onMessage={(e: { nativeEvent: { data: string } }) => { try { onMessage(JSON.parse(e.nativeEvent.data)); } catch { /* not ours */ } }}
    />
  );
});
