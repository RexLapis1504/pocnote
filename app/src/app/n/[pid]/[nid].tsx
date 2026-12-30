// A notebook: cells, one open at a time, run anywhere. Above the phone keyboard: names or keys, and Run.
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { cellOf } from '@core/store';
import type { Cell, Target } from '@core/types';
import { CellView, type EditorBridge } from '@/components/CellView';
import { NameSheet } from '@/components/NameSheet';
import { ComputeSheet, CustomiseSheet } from '@/components/Sheets';
import { Btn, Chip, IconBtn, Menu, TopBar, useWide } from '@/components/ui';
import { runCell, usePhone } from '@/lib/run';
import { clearRuns, link, MONO, SANS, store, TARGET_NAME, useLink, usePalette, useStore } from '@/lib/state';

export default function NotebookScreen() {
  const { pid, nid } = useLocalSearchParams<{ pid: string; nid: string }>();
  const c = usePalette(); const s = useStore(); const l = useLink(); const ph = usePhone(); const ins = useSafeAreaInsets(); const wide = useWide();
  const p = s.project(pid!); const nb = s.notebook(pid!, nid!);
  const [openId, setOpenId] = useState<string | null>(null);
  const [chips, setChips] = useState<string[]>([]); const [focused, setFocused] = useState(false);
  const [sheet, setSheet] = useState<'' | 'compute' | 'custom' | 'rename'>(''); const [menu, setMenu] = useState(false); const [cellMenu, setCellMenu] = useState<Cell | null>(null);
  const bridge = useRef<EditorBridge | null>(null);
  useEffect(() => { if (nb?.runtime === 'pc' && s.prefs.pcCode) link.open(s.prefs.pcCode); }, [nb?.runtime]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!p || !nb) return <View style={{ flex: 1, backgroundColor: c.bg }}><TopBar title="Not found" back="pocnote" /></View>;

  const rtState = nb.runtime === 'pc' ? l.state : nb.runtime === 'phone' ? (ph.state === 'busy' ? 'busy' : ph.state) : nb.runtime === 'kaggle' ? (s.prefs.kaggleUser ? 'ready' : 'off') : 'off';
  const dot = rtState === 'ready' ? c.ok : rtState === 'busy' ? c.warn : rtState === 'error' ? c.danger : c.soft;
  const open = (id: string | null) => { setChips([]); setOpenId(id); };
  const add = (at: number, type: 'code' | 'text') => { const k = cellOf(type, ''); nb.cells.splice(at, 0, k); store.touch(p, nb); open(k.id); };
  const runAll = async () => { for (const k of nb.cells) if (k.type === 'code' && k.src.trim()) { if (!(await runCell(nb, k))) break; } };
  const openCell = nb.cells.find((k) => k.id === openId);
  const runNext = (k: Cell) => { runCell(nb, k); const i = nb.cells.indexOf(k); const n = nb.cells[i + 1]; if (n) open(n.id); else add(i + 1, 'code'); };
  const editing = focused && openCell?.type === 'code' && Platform.OS !== 'web';
  const keys = s.prefs.keys;
  const keyPress = (k: string) => { const b = bridge.current; if (!b) return; if (k === '⇥') b.cmd('indent'); else b.insert(k); };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <TopBar title={nb.name} back={p.name} right={<>
        <Chip label={TARGET_NAME[nb.runtime]} dot={dot} accessibilityLabel={`Where code runs: ${TARGET_NAME[nb.runtime]}. Change`} onPress={() => setSheet('compute')} />
        <IconBtn label="Notebook options" glyph="⋯" onPress={() => setMenu(true)} /></>} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.cells, wide && styles.column, { paddingBottom: editing ? 24 : 110 + ins.bottom }]}>
          {nb.cells.map((k, i) => (
            <View key={k.id}>
              <CellView nb={nb} cell={k} open={k.id === openId} onOpen={() => open(k.id)} onClose={() => { bridge.current?.blur(); open(null); }} onMenu={() => setCellMenu(k)}
                onChips={setChips} onFocus={setFocused} bridge={bridge} onRunNext={() => runNext(k)} />
              {(k.id === openId || i === nb.cells.length - 1) && (
                <View style={styles.ins}>
                  <Pressable accessibilityRole="button" onPress={() => add(i + 1, 'code')} style={[styles.insBtn, { borderColor: c.line }]}><Text style={{ color: c.soft, fontSize: 13 }}>+ Code</Text></Pressable>
                  <Pressable accessibilityRole="button" onPress={() => add(i + 1, 'text')} style={[styles.insBtn, { borderColor: c.line }]}><Text style={{ color: c.soft, fontSize: 13 }}>+ Text</Text></Pressable>
                </View>
              )}
            </View>
          ))}
          {!nb.cells.length && <Btn label="+ Add a code cell" onPress={() => add(0, 'code')} />}
        </ScrollView>
        {editing ? (
          <View style={[styles.dock, { backgroundColor: c.bg, borderTopColor: c.line }]}>
            <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, alignItems: 'center' }} style={{ flex: 1 }}>
              {chips.length ? chips.map((w, i) => (
                <Pressable key={w + i} accessibilityRole="button" accessibilityLabel={`Insert ${w}`} onPress={() => bridge.current?.pick(i)} style={[styles.key, { backgroundColor: c.raise2 }]}><Text style={{ color: c.ink, fontFamily: MONO, fontSize: 14 }}>{w}</Text></Pressable>
              )) : keys.map((k) => (
                <Pressable key={k} accessibilityRole="button" accessibilityLabel={k === '⇥' ? 'Indent' : `Type ${k}`} onPress={() => keyPress(k)} style={[styles.key, { backgroundColor: c.raise }]}><Text style={{ color: c.ink, fontFamily: MONO, fontSize: 16 }}>{k}</Text></Pressable>
              ))}
            </ScrollView>
            <Pressable accessibilityRole="button" accessibilityLabel="Run cell" onPress={() => openCell && runCell(nb, openCell)} style={[styles.run, { backgroundColor: c.accent }]}><Text style={{ color: '#fff', fontWeight: '700', fontFamily: SANS }}>▶ Run</Text></Pressable>
          </View>
        ) : (
          <View style={[styles.actions, wide && styles.column, { paddingBottom: 14 + ins.bottom }]} pointerEvents="box-none">
            <Btn label="+" onPress={() => add(openCell ? nb.cells.indexOf(openCell) + 1 : nb.cells.length, 'code')} style={{ width: 48, paddingHorizontal: 0 }} />
            <Btn primary label={openCell?.type === 'code' ? '▶  Run' : '▶  Run all'} onPress={() => (openCell?.type === 'code' ? runCell(nb, openCell) : runAll())} />
          </View>
        )}
      </KeyboardAvoidingView>

      <ComputeSheet open={sheet === 'compute'} onClose={() => setSheet('')} nb={nb} onChange={() => store.touch(p, nb)} />
      <CustomiseSheet open={sheet === 'custom'} onClose={() => setSheet('')} />
      <NameSheet open={sheet === 'rename'} title="Rename notebook" initial={nb.name} onDone={(n) => { setSheet(''); if (n) { nb.name = n; store.touch(p, nb); } }} />
      <Menu open={menu} onClose={() => setMenu(false)} items={[
        { label: 'Run all', onPress: runAll },
        { label: 'Clear outputs', onPress: () => clearRuns(nb.cells.map((k) => k.id)) },
        { label: 'Where code runs', onPress: () => setSheet('compute') },
        { label: 'Rename notebook', onPress: () => setSheet('rename') },
        { label: 'Customise', onPress: () => setSheet('custom') },
      ]} />
      <Menu open={!!cellMenu} onClose={() => setCellMenu(null)} items={cellMenu ? [
        { label: cellMenu.type === 'code' ? 'Make it a text cell' : 'Make it a code cell', onPress: () => { cellMenu.type = cellMenu.type === 'code' ? 'text' : 'code'; cellMenu.target = null; clearRuns([cellMenu.id]); store.touch(p, nb); } },
        ...(cellMenu.type === 'code' ? (['phone', 'pc', 'kaggle', 'colab'] as Target[]).map((t) => ({ label: `Run this cell on ${TARGET_NAME[t]}${t === nb.runtime ? ' (notebook default)' : ''}`, on: (cellMenu.target || nb.runtime) === t,
          onPress: () => { cellMenu.target = t === nb.runtime ? null : t; store.touch(p, nb); } })) : []),
        { label: 'Add a code cell below', onPress: () => add(nb.cells.indexOf(cellMenu) + 1, 'code') },
        { label: 'Move up', onPress: () => { const i = nb.cells.indexOf(cellMenu); if (i > 0) { nb.cells.splice(i, 1); nb.cells.splice(i - 1, 0, cellMenu); store.touch(p, nb); } } },
        { label: 'Move down', onPress: () => { const i = nb.cells.indexOf(cellMenu); if (i < nb.cells.length - 1) { nb.cells.splice(i, 1); nb.cells.splice(i + 1, 0, cellMenu); store.touch(p, nb); } } },
        { label: 'Delete cell', danger: true, onPress: () => { nb.cells.splice(nb.cells.indexOf(cellMenu), 1); if (openId === cellMenu.id) open(null); store.touch(p, nb); } },
      ] : []} />
    </View>
  );
}

const styles = StyleSheet.create({
  cells: { padding: 10, gap: 6 },
  column: { width: '100%', maxWidth: 800, alignSelf: 'center' },
  ins: { flexDirection: 'row', justifyContent: 'center', gap: 8, paddingVertical: 8 },
  insBtn: { height: 30, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, justifyContent: 'center' },
  actions: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', justifyContent: 'flex-end', gap: 10, paddingHorizontal: 16, paddingTop: 12 },
  dock: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, paddingVertical: 6, borderTopWidth: StyleSheet.hairlineWidth },
  key: { minWidth: 42, height: 40, paddingHorizontal: 10, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  run: { height: 40, paddingHorizontal: 14, borderRadius: 12, justifyContent: 'center' },
});
