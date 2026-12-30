// App-wide state: notebooks and settings (shared core), the computer link, Kaggle, and run results.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { Platform, useColorScheme } from 'react-native';

import { ComputerLink, Kaggle, RELAY_DEFAULT } from '@core/remote';
import { Store } from '@core/store';
import type { Out, RunState, Target } from '@core/types';

export const store = new Store({ get: (k) => AsyncStorage.getItem(k), set: (k, v) => AsyncStorage.setItem(k, v) });
export const link = new ComputerLink(RELAY_DEFAULT);
export const kaggle = new Kaggle(RELAY_DEFAULT, () => store.prefs.kaggleToken, () => store.prefs.kaggleUser);

/** Re-render when notebooks or settings change. */
export function useStore() { useSyncExternalStore(store.subscribe, store.getVersion, store.getVersion); return store; }

// ---- run results (in memory, like a notebook kernel's outputs) ----
const runs = new Map<string, RunState>();
let runVersion = 0; const runListeners = new Set<() => void>();
const bump = () => { runVersion++; runListeners.forEach((f) => f()); };
export const runOf = (id: string) => runs.get(id);
export function useRuns() { useSyncExternalStore((f) => { runListeners.add(f); return () => runListeners.delete(f); }, () => runVersion, () => runVersion); return runs; }
let execSeq = 0;
export function startRun(id: string) { const r: RunState = { items: [], meta: '', n: ++execSeq, running: true }; runs.set(id, r); bump(); return r; }
export function pushOut(id: string, o: Out) { const r = runs.get(id); if (!r) return; const last = r.items[r.items.length - 1];
  if (o.kind === 'stream' && last && last.kind === 'stream' && last.name === o.name) r.items[r.items.length - 1] = { ...last, text: last.text + o.text }; else r.items.push(o); bump(); }
export function setMeta(id: string, meta: string) { const r = runs.get(id); if (r) { r.meta = meta; bump(); } }
export function endRun(id: string, ok: boolean, meta: string) { const r = runs.get(id); if (r) { r.running = false; r.ok = ok; r.meta = meta; bump(); } }
export function clearRuns(ids: string[]) { ids.forEach((i) => runs.delete(i)); bump(); }

/** Re-render when the computer link changes state. */
export function useLink() { useSyncExternalStore((f) => link.onChange(f), () => `${link.state}|${link.note}|${link.info?.host ?? ''}`, () => link.state); return link; }

// ---- device and theme ----
export const DEVICE_WORD = Platform.OS === 'web' ? 'browser' : Platform.OS === 'ios' || Platform.OS === 'android' ? 'phone' : 'computer';
export const TARGET_NAME: Record<Target, string> = { phone: Platform.OS === 'web' ? 'Browser' : 'Phone', pc: 'Computer', kaggle: 'Kaggle', colab: 'Colab' };
export const onTarget = (t: Target) => (t === 'phone' ? (Platform.OS === 'web' ? 'in this browser' : 'on this phone') : t === 'pc' ? 'on your computer' : `on ${TARGET_NAME[t]}`);

export interface Palette { dark: boolean; bg: string; raise: string; raise2: string; ink: string; soft: string; line: string; accent: string; danger: string; ok: string; warn: string }
const LIGHT = { dark: false, bg: '#ffffff', raise: '#f4f4f5', raise2: '#e9e9ec', ink: '#0a0a0a', soft: '#6e6e73', line: '#e6e6e8', danger: '#c8261b', ok: '#18864b', warn: '#b07600' };
const BLACK = { dark: true, bg: '#000000', raise: '#111113', raise2: '#1c1c1f', ink: '#ededed', soft: '#8b8b90', line: '#1f1f23', danger: '#ff6b5e', ok: '#3ccf7d', warn: '#f5b400' };
export function usePalette(): Palette {
  const s = useStore(); const sys = useColorScheme();
  const dark = s.prefs.ui === 'black' || (s.prefs.ui === 'system' && sys === 'dark');
  return { ...(dark ? BLACK : LIGHT), accent: s.prefs.accent };
}
export const MONO = Platform.select({ ios: 'Menlo', android: 'monospace', default: '"Geist Mono", ui-monospace, Menlo, monospace' })!;
export const SANS = Platform.select({ ios: 'System', android: 'sans-serif', default: 'Geist, system-ui, sans-serif' })!;

/** The engine page (editor and Python). Web and desktop use their own copy; phones load it from the site. */
export const ENGINE_URL = Platform.OS === 'web' ? '/engine.html' : (process.env.EXPO_PUBLIC_ENGINE_URL || 'https://pocnote.pages.dev/engine.html');
export const SITE = 'https://pocnote.pages.dev';
