// A project: its notebooks as cards.
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { plural } from '@core/store';
import type { Notebook } from '@core/types';
import { NameSheet } from '@/components/NameSheet';
import { Btn, IconBtn, Menu, ThemeButton, TopBar, useWide } from '@/components/ui';
import { store, usePalette, useStore } from '@/lib/state';
import { NotebookCard, styles } from '@/components/cards';

export default function ProjectScreen() {
  const { pid } = useLocalSearchParams<{ pid: string }>();
  const c = usePalette(); const s = useStore(); const ins = useSafeAreaInsets(); const wide = useWide();
  const [naming, setNaming] = useState<'' | 'new' | 'rename'>(''); const [menu, setMenu] = useState<Notebook | null>(null); const [pmenu, setPmenu] = useState(false);
  const p = s.project(pid!);
  if (!p) return <View style={{ flex: 1, backgroundColor: c.bg }}><TopBar title="Not found" back="pocnote" /></View>;
  const nbs = [...p.notebooks].sort((a, b) => b.updated - a.updated);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <TopBar title={p.name} back="pocnote" right={<><ThemeButton /><IconBtn label="Project options" glyph="⋯" onPress={() => setPmenu(true)} /></>} />
      <ScrollView contentContainerStyle={[styles.body, wide && styles.column, { paddingBottom: 110 + ins.bottom }]}>
        <Text style={[styles.sec, { color: c.soft }]}>{plural(nbs.length, 'notebook')}</Text>
        <View style={styles.grid}>{nbs.map((n) => <View key={n.id} style={wide ? { width: '48.8%' } : { width: '100%' }}><NotebookCard p={p} n={n} showProject={false} c={c} onMenu={() => setMenu(n)} /></View>)}</View>
        {!nbs.length && <Text style={{ color: c.soft, padding: 24, textAlign: 'center' }}>No notebooks yet. Create one to start.</Text>}
      </ScrollView>
      <View style={[styles.actions, wide && styles.column, { paddingBottom: 14 + ins.bottom }]} pointerEvents="box-none"><Btn primary label="+  New notebook" onPress={() => setNaming('new')} /></View>
      <NameSheet open={!!naming} title={naming === 'rename' ? 'Rename project' : 'New notebook'} initial={naming === 'rename' ? p.name : ''} ok={naming === 'rename' ? 'Save' : 'Create'}
        onDone={(name) => { const mode = naming; setNaming(''); if (!name) return; if (mode === 'rename') { p.name = name; store.touch(p); } else router.push(`/n/${p.id}/${store.newNotebook(p, name).id}`); }} />
      <Menu open={!!menu} onClose={() => setMenu(null)} items={menu ? [{ label: 'Open', onPress: () => router.push(`/n/${p.id}/${menu.id}`) }, { label: 'Delete notebook', danger: true, onPress: () => store.deleteNotebook(p, menu) }] : []} />
      <Menu open={pmenu} onClose={() => setPmenu(false)} items={[{ label: 'New notebook', onPress: () => setNaming('new') }, { label: 'Rename project', onPress: () => setNaming('rename') }, { label: 'Delete project', danger: true, onPress: () => { store.deleteProject(p); router.replace('/'); } }]} />
    </View>
  );
}
