// The engine page inside an iframe (web and the desktop app).
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { ENGINE_URL } from '@/lib/state';

export interface EngineHandle { post(msg: object): void }
interface Props { mode: 'editor' | 'kernel'; onMessage(m: any): void; style?: StyleProp<ViewStyle> }

export const EngineView = forwardRef<EngineHandle, Props>(function EngineView({ mode, onMessage, style }, ref) {
  const frame = useRef<HTMLIFrameElement>(null);
  const cb = useRef(onMessage); cb.current = onMessage;
  useImperativeHandle(ref, () => ({ post: (msg) => frame.current?.contentWindow?.postMessage(JSON.stringify(msg), '*') }), []);
  useEffect(() => {
    const h = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow) return;
      try { cb.current(typeof e.data === 'string' ? JSON.parse(e.data) : e.data); } catch { /* not ours */ }
    };
    window.addEventListener('message', h);
    return () => window.removeEventListener('message', h);
  }, []);
  const s = StyleSheet.flatten(style) as any || {};
  return <iframe ref={frame} src={`${ENGINE_URL}?mode=${mode}`} title={mode === 'kernel' ? 'Python' : 'Code editor'}
    style={{ border: 0, background: 'transparent', width: s.width ?? '100%', height: s.height ?? 0, display: 'block', position: s.position, opacity: s.opacity, pointerEvents: s.pointerEvents }} />;
});
