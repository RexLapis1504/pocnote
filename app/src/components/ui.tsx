// Small building blocks shared by every screen. One accent, two surfaces, two radii.
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MONO, SANS, store, usePalette, useStore, type Palette } from '@/lib/state';

export const WIDE = 820;
export function useWide() { return useWindowDimensions().width >= WIDE; }

export function TopBar({ title, back, right, brand }: { title: string; back?: string; right?: ReactNode; brand?: boolean }) {
  const c = usePalette(); const ins = useSafeAreaInsets(); const wide = useWide();
  return (
    <View style={[{ paddingTop: ins.top, backgroundColor: c.bg, borderBottomColor: c.line, borderBottomWidth: StyleSheet.hairlineWidth }]}>
      <View style={[styles.bar, wide && styles.column]}>
        {back !== undefined && (
          <Pressable accessibilityRole="button" accessibilityLabel={`Back to ${back}`} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={styles.back} hitSlop={8}>
            <Text style={{ color: c.ink, fontSize: 26, lineHeight: 28, marginTop: -2 }}>‹</Text>
            {wide && <Text style={{ color: c.ink, fontSize: 15, fontFamily: SANS }} numberOfLines={1}>{back}</Text>}
          </Pressable>
        )}
        <Text accessibilityRole="header" numberOfLines={1} style={[{ flex: 1, color: c.ink, fontFamily: brand ? MONO : SANS, fontSize: brand ? 19 : 17, fontWeight: '600', marginHorizontal: 8, letterSpacing: brand ? -0.5 : 0 }]}>
          {title}{brand ? <Text style={{ color: c.accent }}>_</Text> : null}
        </Text>
        {right}
      </View>
    </View>
  );
}

export function IconBtn({ label, glyph, onPress, color }: { label: string; glyph: string; onPress(): void; color?: string }) {
  const c = usePalette();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.icon, pressed && { backgroundColor: c.raise }]} hitSlop={4}>
      <Text style={{ color: color || c.ink, fontSize: 20 }}>{glyph}</Text>
    </Pressable>
  );
}

export function Btn({ label, onPress, primary, small, style, disabled }: { label: string; onPress(): void; primary?: boolean; small?: boolean; style?: ViewStyle; disabled?: boolean }) {
  const c = usePalette();
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.btn, small && styles.btnSmall, { backgroundColor: primary ? c.accent : c.raise, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 }, style]}>
      <Text style={{ color: primary ? '#fff' : c.ink, fontWeight: '600', fontSize: small ? 14 : 16, fontFamily: SANS }}>{label}</Text>
    </Pressable>
  );
}

export function Chip({ label, dot, onPress, accessibilityLabel }: { label: string; dot?: string; onPress?(): void; accessibilityLabel?: string }) {
  const c = usePalette();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel || label} onPress={onPress} style={[styles.chip, { backgroundColor: c.raise }]}>
      {dot && <View style={[styles.dot, { backgroundColor: dot }]} />}
      <Text style={{ color: c.ink, fontSize: 14, fontWeight: '500', fontFamily: SANS }}>{label}</Text>
      {onPress && <Text style={{ color: c.soft, fontSize: 11, marginLeft: 2 }}>▾</Text>}
    </Pressable>
  );
}

export function Seg<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange(v: T): void }) {
  const c = usePalette();
  return (
    <View style={[styles.seg, { backgroundColor: c.raise2 }]} accessibilityRole="radiogroup">
      {options.map(([v, l]) => (
        <Pressable key={v} accessibilityRole="radio" accessibilityState={{ checked: v === value }} onPress={() => onChange(v)}
          style={[styles.segBtn, v === value && { backgroundColor: c.bg }]}>
          <Text style={{ color: v === value ? c.ink : c.soft, fontWeight: v === value ? '600' : '400', fontSize: 13, fontFamily: SANS }}>{l}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Toggle({ value, onChange, label }: { value: boolean; onChange(v: boolean): void; label: string }) {
  const c = usePalette();
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: value }} onPress={() => onChange(!value)}
      style={[styles.sw, { backgroundColor: value ? c.accent : c.raise2 }]}>
      <View style={[styles.knob, { left: value ? 21 : 3 }]} />
    </Pressable>
  );
}

export function Row({ label, children, last }: { label: string; children?: ReactNode; last?: boolean }) {
  const c = usePalette();
  return (
    <View style={[styles.row, !last && { borderBottomColor: c.line, borderBottomWidth: StyleSheet.hairlineWidth }]}>
      <Text style={{ flex: 1, color: c.ink, fontSize: 16, fontFamily: SANS }}>{label}</Text>{children}
    </View>
  );
}

export function Field({ value, onChangeText, placeholder, secure, mono, onSubmit, label }: { value: string; onChangeText(v: string): void; placeholder?: string; secure?: boolean; mono?: boolean; onSubmit?(): void; label: string }) {
  const c = usePalette();
  return (
    <TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={c.soft} secureTextEntry={secure}
      autoCapitalize="none" autoCorrect={false} spellCheck={false} onSubmitEditing={onSubmit}
      style={[styles.field, { backgroundColor: c.raise, color: c.ink, borderColor: c.line, fontFamily: mono ? MONO : SANS }, mono && { letterSpacing: 1 }]} />
  );
}

/** A bottom sheet on phones; a right-side panel on wide screens. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose(): void; title: string; children: ReactNode }) {
  const c = usePalette(); const wide = useWide(); const ins = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType={wide ? 'fade' : 'slide'} onRequestClose={onClose}>
      <View style={[styles.scrim, wide && { alignItems: 'flex-end', justifyContent: 'flex-start' }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
        <View style={[styles.sheet, { backgroundColor: c.bg, borderColor: c.line, paddingBottom: 20 + ins.bottom }, wide ? styles.side : { maxHeight: '90%' }]}>
          {!wide && <View style={[styles.grab, { backgroundColor: c.line }]} />}
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
            <Text accessibilityRole="header" style={{ flex: 1, color: c.ink, fontSize: 20, fontWeight: '600', fontFamily: SANS }}>{title}</Text>
            <IconBtn label="Close" glyph="✕" onPress={onClose} color={c.soft} />
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 12 }}>{children}</ScrollView>
        </View>
      </View>
    </Modal>
  );
}

/** A short list of choices (menus), shown as a small sheet. */
export function Menu({ open, onClose, items }: { open: boolean; onClose(): void; items: { label: string; onPress(): void; danger?: boolean; on?: boolean }[] }) {
  const c = usePalette();
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={[styles.scrim, { justifyContent: 'center', alignItems: 'center' }]} onPress={onClose}>
        <View style={[styles.menu, { backgroundColor: c.bg, borderColor: c.line }]}>
          {items.map((it) => (
            <Pressable key={it.label} accessibilityRole="menuitem" onPress={() => { onClose(); it.onPress(); }} style={({ pressed }) => [styles.menuItem, pressed && { backgroundColor: c.raise }]}>
              <Text style={{ flex: 1, color: it.danger ? c.danger : c.ink, fontSize: 16, fontFamily: SANS }}>{it.label}</Text>
              {it.on && <Text style={{ color: c.accent }}>✓</Text>}
            </Pressable>
          ))}
        </View>
      </Pressable>
    </Modal>
  );
}

export function P({ children, style }: { children: ReactNode; style?: TextStyle }) { const c = usePalette(); return <Text style={[{ color: c.soft, fontSize: 14, lineHeight: 20, fontFamily: SANS }, style]}>{children}</Text>; }

/** Cycle the theme: same as device, light, black. */
export function ThemeButton() {
  const s = useStore();
  const glyph = s.prefs.ui === 'system' ? '◐' : s.prefs.ui === 'light' ? '☀' : '☾';
  const name = s.prefs.ui === 'system' ? 'same as device' : s.prefs.ui;
  return <IconBtn label={`Theme: ${name}. Change theme`} glyph={glyph} onPress={() => { const o = ['system', 'light', 'black'] as const; store.setPrefs({ ui: o[(o.indexOf(s.prefs.ui) + 1) % 3] }); }} />;
}

export const shadow = (c: Palette): ViewStyle => (Platform.OS === 'web' ? ({ boxShadow: c.dark ? 'none' : '0 1px 2px rgba(0,0,0,.04)' } as any) : {});

const styles = StyleSheet.create({
  bar: { height: 52, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6 },
  column: { width: '100%', maxWidth: 800, alignSelf: 'center' },
  back: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 44, paddingHorizontal: 8, borderRadius: 10 },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  btn: { height: 48, paddingHorizontal: 20, borderRadius: 14, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 },
  btnSmall: { height: 38, paddingHorizontal: 14, borderRadius: 11 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 32, paddingHorizontal: 12, borderRadius: 999 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  seg: { flexDirection: 'row', borderRadius: 8, padding: 2 },
  segBtn: { height: 28, paddingHorizontal: 10, borderRadius: 6, justifyContent: 'center' },
  sw: { width: 46, height: 28, borderRadius: 14 },
  knob: { position: 'absolute', top: 3, width: 22, height: 22, borderRadius: 11, backgroundColor: '#fff' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 },
  field: { flex: 1, height: 46, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, fontSize: 16 },
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 16, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth },
  side: { width: 440, height: '100%', borderRadius: 0, borderTopWidth: 0, borderLeftWidth: StyleSheet.hairlineWidth, paddingTop: 20, paddingHorizontal: 22 },
  grab: { width: 36, height: 4, borderRadius: 2, alignSelf: 'center', marginVertical: 6 },
  menu: { minWidth: 260, maxWidth: 340, borderRadius: 14, padding: 6, borderWidth: StyleSheet.hairlineWidth },
  menuItem: { flexDirection: 'row', alignItems: 'center', minHeight: 46, paddingHorizontal: 14, borderRadius: 10 },
});
