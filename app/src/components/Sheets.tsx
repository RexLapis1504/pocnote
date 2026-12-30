// "Where code runs" and "Customise": the same choices and steps as the web app.
import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { agentCommand, CODE_OK, niceCode, normCode } from '@core/remote';
import type { Notebook, Target } from '@core/types';
import { restartPhone, usePhone } from '@/lib/run';
import { kaggle, MONO, SANS, SITE, store, TARGET_NAME, useLink, usePalette, useStore } from '@/lib/state';
import { Btn, Field, P, Row, Seg, Sheet, Toggle } from './ui';

const STATE_WORD = { ready: 'Ready', busy: 'Connecting', error: 'Offline', off: 'Not set up' } as const;

export function ComputeSheet({ open, onClose, nb, onChange }: { open: boolean; onClose(): void; nb?: Notebook; onChange(): void }) {
  const c = usePalette(); const s = useStore(); const l = useLink(); const ph = usePhone();
  const sel: Target = nb?.runtime || 'phone';
  const [code, setCode] = useState(s.prefs.pcCode ? niceCode(s.prefs.pcCode) : '');
  const [tok, setTok] = useState(''); const [kgBusy, setKgBusy] = useState(false); const [kgErr, setKgErr] = useState('');
  const [msg, setMsg] = useState('');
  const kgState = kgBusy ? 'busy' : s.prefs.kaggleUser ? 'ready' : kgErr ? 'error' : 'off';
  const states: Record<Target, keyof typeof STATE_WORD> = { phone: ph.state === 'ready' ? 'ready' : ph.state === 'error' ? 'error' : 'busy', pc: l.state, kaggle: kgState, colab: 'off' };
  const dotColor = (st: string) => (st === 'ready' ? c.ok : st === 'busy' ? c.warn : st === 'error' ? c.danger : c.soft);
  const choose = (t: Target) => { if (!nb) return; nb.runtime = t; store.touch(undefined, nb); onChange(); if (t === 'pc' && s.prefs.pcCode) l.open(s.prefs.pcCode); };
  const pair = () => { const v = normCode(code); if (!CODE_OK.test(v)) { setMsg('A pairing code has 10 letters and numbers, like ABCDE-FGHJK.'); return; } setMsg(''); store.setPrefs({ pcCode: v }); l.open(v); };
  const connectKaggle = async () => {
    if (!tok.trim()) { setKgErr('Paste your Kaggle token first.'); return; }
    setKgBusy(true); setKgErr('');
    try { const user = await kaggle.whoami(tok); store.setPrefs({ kaggleToken: tok.trim(), kaggleUser: user }); setTok(''); }
    catch (e: any) { setKgErr(e.message || String(e)); }
    setKgBusy(false);
  };
  const cmd = agentCommand(SITE);
  const opt = (t: Target, title: string, line: string) => (
    <Pressable key={t} accessibilityRole="radio" accessibilityState={{ checked: sel === t }} onPress={() => choose(t)}
      style={[st.opt, { borderColor: sel === t ? c.accent : c.line }, sel === t && { borderWidth: 2 }]}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: c.ink, fontSize: 16, fontWeight: '600', fontFamily: SANS }}>{title}</Text>
        <Text style={{ color: c.soft, fontSize: 13, fontFamily: SANS, marginTop: 2 }}>{line}</Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><View style={[st.dot, { backgroundColor: dotColor(states[t]) }]} /><Text style={{ color: c.soft, fontSize: 12 }}>{STATE_WORD[states[t]]}</Text></View>
    </Pressable>
  );
  const step = (n: number, title: string, body: React.ReactNode) => (
    <View style={{ flexDirection: 'row', gap: 12, marginTop: 14 }}>
      <View style={[st.num, { backgroundColor: c.raise2 }]}><Text style={{ color: c.ink, fontWeight: '700', fontSize: 12 }}>{n}</Text></View>
      <View style={{ flex: 1, gap: 6 }}><Text style={{ color: c.ink, fontWeight: '600', fontFamily: SANS }}>{title}</Text>{body}</View>
    </View>
  );
  return (
    <Sheet open={open} onClose={onClose} title="Where code runs">
      <P>For this notebook. A cell can pick its own from its menu.</P>
      {opt('phone', TARGET_NAME.phone === 'Browser' ? 'This browser' : 'This device', 'Python on this device. Works offline once loaded.')}
      {opt('pc', 'Your computer', 'Your own Python, files and packages, from anywhere.')}
      {sel === 'pc' && (
        <View style={[st.panel, { borderColor: c.line }]}>
          {l.state === 'ready' && l.info ? (<>
            <Text style={{ color: c.ink, fontWeight: '600', marginTop: 10 }}>● Connected to {l.info.host}</Text>
            <P>Python {l.info.python} · your code runs in {l.info.dir}</P>
            <View style={st.prow}><Btn small label="Restart Python" onPress={() => l.restart()} /><Btn small label="Disconnect" onPress={() => { l.close(); store.setPrefs({ pcCode: '' }); setCode(''); }} /></View>
          </>) : (<>
            {step(1, 'On your computer, run this', <>
              <View style={[st.cmd, { backgroundColor: c.raise, borderColor: c.line }]}><Text selectable style={{ color: c.ink, fontFamily: MONO, fontSize: 12, flex: 1 }}>{cmd}</Text></View>
              <View style={st.prow}><Btn small label="Copy" onPress={async () => { await Clipboard.setStringAsync(cmd); setMsg('Copied. Paste it into a terminal on your computer.'); }} /></View>
              <P style={{ fontSize: 13 }}>Needs Python 3.8 or newer, nothing else. On Windows, use py if python is not found.</P>
            </>)}
            {step(2, 'Type the pairing code it shows', <View style={{ flexDirection: 'row', gap: 8 }}>
              <Field label="Pairing code" value={code} onChangeText={setCode} placeholder="ABCDE-FGHJK" mono onSubmit={pair} /><Btn primary label="Connect" onPress={pair} />
            </View>)}
            {!!s.prefs.pcCode && <P style={{ marginTop: 10, color: l.state === 'error' ? c.danger : c.soft }}>{l.note}</P>}
          </>)}
          {!!msg && <P style={{ marginTop: 8 }}>{msg}</P>}
        </View>
      )}
      {opt('kaggle', 'Kaggle', 'Free GPUs for long jobs, run as batch jobs.')}
      {sel === 'kaggle' && (
        <View style={[st.panel, { borderColor: c.line }]}>
          {s.prefs.kaggleUser ? (<>
            <Text style={{ color: c.ink, fontWeight: '600', marginTop: 10 }}>● Connected as {s.prefs.kaggleUser}</Text>
            <P>Each run is a fresh Kaggle job and takes a minute or two to start. The code cells above are sent with it.</P>
            <Row label="Use a GPU" last><Toggle label="Use a GPU" value={!!nb?.gpu} onChange={(v) => { if (nb) { nb.gpu = v; store.touch(undefined, nb); onChange(); } }} /></Row>
            <P style={{ fontSize: 13 }}>GPUs and internet need a phone-verified Kaggle account. Kaggle gives about 30 GPU hours a week.</P>
            <View style={st.prow}><Btn small label="Disconnect Kaggle" onPress={() => store.setPrefs({ kaggleToken: '', kaggleUser: '' })} /></View>
          </>) : (<>
            {step(1, 'Create a token on Kaggle', <><View style={st.prow}><Btn small label="Open Kaggle settings" onPress={() => Linking.openURL('https://www.kaggle.com/settings')} /></View><P style={{ fontSize: 13 }}>Under API, choose Generate New Token and copy it.</P></>)}
            {step(2, 'Paste it here', <><View style={{ flexDirection: 'row', gap: 8 }}><Field label="Kaggle token" value={tok} onChangeText={setTok} placeholder="KGAT_…" secure onSubmit={connectKaggle} /><Btn primary label={kgBusy ? 'Checking…' : 'Connect'} onPress={connectKaggle} /></View>
              <P style={{ fontSize: 13 }}>The token stays on this device. pocnote uses it only to run your cells on Kaggle.</P></>)}
            {!!kgErr && <P style={{ marginTop: 8, color: c.danger }}>{kgErr}</P>}
          </>)}
        </View>
      )}
      {opt('colab', 'Google Colab', 'Google’s machines; variables carry between cells.')}
      {sel === 'colab' && <View style={[st.panel, { borderColor: c.line }]}><P style={{ marginTop: 10 }}>Colab needs Google sign-in, which is not switched on in this version of pocnote yet. Use your computer or Kaggle for now.</P></View>}
      <View style={{ marginTop: 18 }}>
        <Row label={`Restart Python on this ${Platform.OS === 'web' ? 'browser' : 'device'}`} last><Btn small label="Restart" onPress={restartPhone} /></Row>
        <P>{ph.info}</P>
      </View>
    </Sheet>
  );
}

export function CustomiseSheet({ open, onClose }: { open: boolean; onClose(): void }) {
  const c = usePalette(); const s = useStore(); const p = s.prefs; const [more, setMore] = useState(false);
  const accents: [string, string][] = [['Blue', '#4d8dff'], ['Violet', '#8b6cff'], ['Green', '#1fae6b'], ['Amber', '#d99a00'], ['Rose', '#ff4f7b']];
  return (
    <Sheet open={open} onClose={onClose} title="Customise">
      <Row label="Theme"><Seg value={p.ui} options={[['system', 'System'], ['light', 'Light'], ['black', 'Black']]} onChange={(ui) => store.setPrefs({ ui })} /></Row>
      <Row label="Code size">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Btn small label="A−" onPress={() => store.setPrefs({ code: Math.max(12, p.code - 1) })} />
          <Text style={{ color: c.ink, minWidth: 26, textAlign: 'center', fontWeight: '600' }}>{p.code}</Text>
          <Btn small label="A+" onPress={() => store.setPrefs({ code: Math.min(22, p.code + 1) })} />
        </View>
      </Row>
      <Row label="Suggest names as I type"><Toggle label="Suggest names as I type" value={p.complete} onChange={(complete) => store.setPrefs({ complete })} /></Row>
      <Row label="AI service address"><View style={{ flex: 1.4 }}><Field label="AI service address" value={p.aiUrl} onChangeText={(aiUrl) => store.setPrefs({ aiUrl })} placeholder="https://…/v1" /></View></Row>
      <Pressable onPress={() => setMore(!more)} accessibilityRole="button" style={{ paddingVertical: 14 }}><Text style={{ color: c.accent, fontWeight: '600' }}>{more ? 'Less' : 'More'}</Text></Pressable>
      {more && (<>
        <Row label="Accent"><View style={{ flexDirection: 'row', gap: 10 }}>{accents.map(([n, col]) => (
          <Pressable key={col} accessibilityRole="radio" accessibilityLabel={n} accessibilityState={{ checked: p.accent === col }} onPress={() => store.setPrefs({ accent: col })}
            style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: col, borderWidth: p.accent === col ? 3 : 0, borderColor: c.ink }} />))}</View></Row>
        <Row label="Line numbers"><Toggle label="Line numbers" value={p.lineNumbers} onChange={(lineNumbers) => store.setPrefs({ lineNumbers })} /></Row>
        <Row label="Close brackets and quotes"><Toggle label="Close brackets and quotes" value={p.closeBrackets} onChange={(closeBrackets) => store.setPrefs({ closeBrackets })} /></Row>
        <Row label="AI model"><View style={{ flex: 1.4 }}><Field label="AI model" value={p.aiModel} onChangeText={(aiModel) => store.setPrefs({ aiModel })} placeholder="model name" /></View></Row>
        <Row label="AI key" last><View style={{ flex: 1.4 }}><Field label="AI key" value={p.aiKey} onChangeText={(aiKey) => store.setPrefs({ aiKey })} placeholder="kept on this device" secure /></View></Row>
      </>)}
    </Sheet>
  );
}

const st = StyleSheet.create({
  opt: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14, borderWidth: 1, marginTop: 10 },
  panel: { borderWidth: 1, borderTopWidth: 0, borderBottomLeftRadius: 14, borderBottomRightRadius: 14, paddingHorizontal: 14, paddingBottom: 14, marginTop: -6, paddingTop: 6 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  num: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  cmd: { borderWidth: 1, borderRadius: 10, padding: 10 },
  prow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
});
