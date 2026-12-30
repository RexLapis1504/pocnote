// One notebook cell: code (a block with a run button, editor when open) or text (Markdown).
import { useEffect, useRef, useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import type { Cell, Notebook } from '@core/types';
import { completeFor, runCell, targetOf } from '@/lib/run';
import { MONO, SANS, store, TARGET_NAME, usePalette, useRuns, useStore } from '@/lib/state';
import { EngineView, type EngineHandle } from './EngineView';
import { Code, Markdown } from './text';

export interface EditorBridge { insert(text: string): void; cmd(c: string): void; pick(i: number): void; blur(): void }
const touchDevice = Platform.OS !== 'web';

export function CellView({ nb, cell, open, onOpen, onClose, onMenu, onChips, onFocus, bridge, onRunNext }: {
  nb: Notebook; cell: Cell; open: boolean; onOpen(): void; onClose(): void; onMenu(): void; onChips(items: string[]): void; onFocus(f: boolean): void;
  bridge: React.MutableRefObject<EditorBridge | null>; onRunNext(): void;
}) {
  const c = usePalette(); const s = useStore(); const runs = useRuns(); const r = runs.get(cell.id);
  const where = targetOf(nb, cell); const other = cell.target && cell.target !== nb.runtime;
  const ed = useRef<EngineHandle>(null); const [h, setH] = useState(Math.max(1, cell.src.split('\n').length) * s.prefs.code * 1.55 + 4);

  const settings = (focus: boolean) => ({ type: 'set', src: cell.src, dark: c.dark, accent: c.accent, size: s.prefs.code, touch: touchDevice, closeBrackets: s.prefs.closeBrackets, lineNumbers: s.prefs.lineNumbers, focus });
  useEffect(() => { if (open && cell.type === 'code') ed.current?.post({ ...settings(false), src: undefined }); }, [c.dark, c.accent, s.prefs.code, s.prefs.lineNumbers]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!open) return;
    bridge.current = cell.type === 'code' ? {
      insert: (text) => ed.current?.post({ type: 'insert', text }), cmd: (cmd) => ed.current?.post({ type: 'cmd', cmd }),
      pick: (i) => ed.current?.post({ type: 'pick', i }), blur: () => ed.current?.post({ type: 'blur' }),
    } : null;
    return () => { if (bridge.current) bridge.current = null; };
  }, [open, cell.type]); // eslint-disable-line react-hooks/exhaustive-deps

  const onEngine = async (m: any) => {
    if (m.type === 'ready') ed.current?.post(settings(true));
    else if (m.type === 'height') setH(Math.max(24, m.h));
    else if (m.type === 'change') { cell.src = m.src; store.touch(undefined, nb); }
    else if (m.type === 'needComp') { if (!s.prefs.complete) return; const items = await completeFor(nb, cell, m.tok, m.line); ed.current?.post({ type: 'comp', seq: m.seq, word: m.word, items }); }
    else if (m.type === 'chips') onChips(m.items || []);
    else if (m.type === 'run') { if (m.next) onRunNext(); else runCell(nb, cell); }
    else if (m.type === 'escape') onClose();
    else if (m.type === 'focus') onFocus(true); else if (m.type === 'blur') onFocus(false);
  };

  const status = r?.running ? '·' : r ? String(r.n) : '';
  return (
    <Pressable onPress={() => { if (!open) onOpen(); }} onLongPress={onMenu} delayLongPress={450} accessibilityLabel={cell.type === 'code' ? 'Code cell' : 'Text cell'}
      style={[styles.cell, cell.type === 'code' && { backgroundColor: c.raise }, open && { borderColor: c.accent, borderWidth: 1.5 }, r?.running && { borderColor: c.accent }]}>
      {cell.type === 'code' && (
        <Pressable accessibilityRole="button" accessibilityLabel="Run this cell" onPress={() => runCell(nb, cell)} style={styles.gut} hitSlop={6}>
          <Text style={{ color: r?.ok === false ? c.danger : open || r?.running ? c.accent : c.soft, fontSize: open || !status ? 13 : 12, fontFamily: MONO }}>{open || !status ? '▶' : status}</Text>
        </Pressable>
      )}
      {cell.type === 'text' && <View style={styles.gut} />}
      <View style={{ flex: 1, minWidth: 0 }}>
        {open && (
          <View style={styles.tools}>
            <Text style={{ flex: 1, color: c.soft, fontSize: 13, fontFamily: SANS }} numberOfLines={1}>{cell.type === 'code' ? `Runs ${where === nb.runtime ? 'here' : 'on ' + TARGET_NAME[where]}` : 'Text, formatted with Markdown'}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Cell options" onPress={onMenu} hitSlop={8} style={{ paddingHorizontal: 8 }}><Text style={{ color: c.soft, fontSize: 18 }}>⋯</Text></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Close cell" onPress={onClose} hitSlop={8} style={{ paddingHorizontal: 6 }}><Text style={{ color: c.soft, fontSize: 15 }}>✓</Text></Pressable>
          </View>
        )}
        {other && !open && <View style={[styles.tag, { borderColor: c.line, backgroundColor: c.bg }]}><Text style={{ color: c.soft, fontSize: 12 }}>{TARGET_NAME[cell.target!]}</Text></View>}
        {cell.type === 'code'
          ? (open ? <EngineView ref={ed} mode="editor" onMessage={onEngine} style={{ height: h, width: '100%' }} /> : <Code src={cell.src || ' '} c={c} size={s.prefs.code} />)
          : (open ? <TextInput multiline autoFocus value={cell.src} onChangeText={(v) => { cell.src = v; store.touch(undefined, nb); }} placeholder="# Heading, **bold**, - list"
              placeholderTextColor={c.soft} style={{ color: c.ink, fontSize: 16, lineHeight: 24, fontFamily: SANS, minHeight: 60, textAlignVertical: 'top' }} onFocus={() => onFocus(true)} onBlur={() => onFocus(false)} />
            : <Markdown src={cell.src} c={c} />)}
        {r && (r.items.length > 0 || r.meta) && cell.type === 'code' && (
          <View style={[styles.out, { borderTopColor: c.line }]}>
            {r.items.map((o, i) => o.kind === 'image'
              ? <Image key={i} accessibilityLabel="Chart" source={{ uri: `data:image/png;base64,${o.png}` }} style={styles.img} resizeMode="contain" />
              : <Text key={i} selectable style={{ fontFamily: MONO, fontSize: 13, lineHeight: 19, color: o.kind === 'error' || (o.kind === 'stream' && o.name === 'stderr') ? c.danger : o.kind === 'note' ? c.soft : c.ink }}>{(o.text ?? '').replace(/\n$/, '')}</Text>)}
            {!!r.meta && <Text style={{ color: c.soft, fontSize: 12, marginTop: 4, fontFamily: SANS }}>{r.meta}</Text>}
          </View>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  cell: { flexDirection: 'row', borderRadius: 14, paddingVertical: 12, paddingRight: 14, paddingLeft: 4, borderWidth: 1.5, borderColor: 'transparent' },
  gut: { width: 36, alignItems: 'center', paddingTop: 1 },
  tools: { flexDirection: 'row', alignItems: 'center', marginBottom: 8, marginTop: -2 },
  tag: { position: 'absolute', right: 0, top: 0, borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, zIndex: 1 },
  out: { marginTop: 10, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
  img: { width: '100%', height: 240, marginVertical: 6, borderRadius: 8, backgroundColor: '#fff' },
});
