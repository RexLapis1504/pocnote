// Home: recent notebooks and projects.
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ago, plural, recent } from '@core/store';
import type { Notebook, Project } from '@core/types';
import { NotebookCard, styles } from '@/components/cards';
import { NameSheet } from '@/components/NameSheet';
import { CustomiseSheet } from '@/components/Sheets';
import { Btn, IconBtn, Menu, ThemeButton, TopBar, useWide } from '@/components/ui';
import { SANS, store, usePalette, useStore } from '@/lib/state';

export default function Home() {
  const c = usePalette(); const s = useStore(); const ins = useSafeAreaInsets(); const wide = useWide();
  const [naming, setNaming] = useState(false); const [cust, setCust] = useState(false); const [menu, setMenu] = useState<null | { p: Project; n?: Notebook }>(null);
  const ps = [...s.data.projects].sort((a, b) => b.updated - a.updated);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <TopBar title="pocnote" brand right={<><ThemeButton /><IconBtn label="Customise" glyph="⚙" onPress={() => setCust(true)} /></>} />
      <ScrollView contentContainerStyle={[styles.body, wide && styles.column, { paddingBottom: 110 + ins.bottom }]}>
        {recent(s.data).length > 0 && <Text style={[styles.sec, { color: c.soft }]}>Recent notebooks</Text>}
        <View style={styles.grid}>{recent(s.data).map(({ p, n }) => <View key={n.id} style={wide ? { width: '48.8%' } : { width: '100%' }}><NotebookCard p={p} n={n} showProject c={c} onMenu={() => setMenu({ p, n })} /></View>)}</View>
        <Text style={[styles.sec, { color: c.soft }]}>Projects</Text>
        <View style={[styles.list, { borderColor: c.line }]}>
          {ps.map((p, i) => (
            <Pressable key={p.id} accessibilityRole="button" onPress={() => router.push(`/p/${p.id}`)} onLongPress={() => setMenu({ p })}
              style={({ pressed }) => [styles.row, i < ps.length - 1 && { borderBottomColor: c.line, borderBottomWidth: StyleSheet.hairlineWidth }, pressed && { backgroundColor: c.raise }]}>
              <View style={[styles.pico, { backgroundColor: c.raise2 }]}><Text style={{ color: c.accent, fontWeight: '700' }}>{p.name.trim().charAt(0).toUpperCase() || '·'}</Text></View>
              <View style={{ flex: 1 }}><Text style={{ color: c.ink, fontWeight: '600', fontSize: 16, fontFamily: SANS }}>{p.name}</Text><Text style={{ color: c.soft, fontSize: 13 }}>{plural(p.notebooks.length, 'notebook')} · edited {ago(p.updated)}</Text></View>
              <IconBtn label="Project options" glyph="⋯" onPress={() => setMenu({ p })} color={c.soft} />
            </Pressable>
          ))}
          {!ps.length && <Text style={{ color: c.soft, padding: 20, textAlign: 'center' }}>No projects yet. A project keeps related notebooks together.</Text>}
        </View>
      </ScrollView>
      <View style={[styles.actions, wide && styles.column, { paddingBottom: 14 + ins.bottom }]} pointerEvents="box-none"><Btn primary label="+  New project" onPress={() => setNaming(true)} /></View>
      <NameSheet open={naming} title="New project" ok="Create" onDone={(name) => { setNaming(false); if (name) router.push(`/p/${store.newProject(name).id}`); }} />
      <CustomiseSheet open={cust} onClose={() => setCust(false)} />
      <Menu open={!!menu} onClose={() => setMenu(null)} items={menu ? (menu.n
        ? [{ label: 'Open', onPress: () => router.push(`/n/${menu.p.id}/${menu.n!.id}`) }, { label: 'Delete notebook', danger: true, onPress: () => store.deleteNotebook(menu.p, menu.n!) }]
        : [{ label: 'Open', onPress: () => router.push(`/p/${menu.p.id}`) }, { label: 'Delete project', danger: true, onPress: () => store.deleteProject(menu.p) }]) : []} />
    </View>
  );
}

