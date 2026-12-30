// Notebook cards and list styles shared by Home and the Project screen.
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ago, plural, preview } from '@core/store';
import type { Notebook, Project } from '@core/types';
import { MONO, SANS, TARGET_NAME, type Palette } from '@/lib/state';
import { IconBtn } from './ui';

export function NotebookCard({ p, n, showProject, c, onMenu }: { p: Project; n: Notebook; showProject: boolean; c: Palette; onMenu(): void }) {
  const code = preview(n);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Open ${n.name}`} onPress={() => router.push(`/n/${p.id}/${n.id}`)} onLongPress={onMenu}
      style={({ pressed }) => [styles.card, { backgroundColor: c.raise, borderColor: pressed ? c.accent : c.line }]}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={{ color: c.ink, fontWeight: '700', fontSize: 16, fontFamily: SANS }}>{n.name}</Text>
          <Text style={{ color: c.soft, fontSize: 12.5, fontFamily: SANS }}>{showProject ? `${p.name} · ` : ''}{plural(n.cells.length, 'cell')} · {ago(n.updated)}</Text>
        </View>
        <IconBtn label="Notebook options" glyph="⋯" onPress={onMenu} color={c.soft} />
      </View>
      <View style={[styles.prev, { backgroundColor: c.bg }]}><Text numberOfLines={3} style={{ color: c.soft, fontFamily: MONO, fontSize: 12, lineHeight: 18 }}>{code || 'No code yet'}</Text></View>
      <Text style={{ color: c.soft, fontSize: 12, fontFamily: SANS }}>● {TARGET_NAME[n.runtime]}</Text>
    </Pressable>
  );
}

export const styles = StyleSheet.create({
  body: { padding: 12 },
  column: { width: '100%', maxWidth: 800, alignSelf: 'center' },
  sec: { fontSize: 13, fontWeight: '600', marginTop: 18, marginBottom: 10, marginLeft: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  card: { borderRadius: 14, borderWidth: 1, padding: 14, gap: 4 },
  prev: { borderRadius: 10, padding: 10, marginVertical: 8, minHeight: 72 },
  list: { borderWidth: 1, borderRadius: 14, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 12, paddingVertical: 10 },
  pico: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  actions: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', justifyContent: 'flex-end', gap: 10, paddingHorizontal: 16, paddingTop: 12 },
});
