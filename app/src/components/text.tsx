// Python syntax colours and a small Markdown renderer for text cells, in native text.
import { Fragment, type ReactNode } from 'react';
import { Linking, Text, View } from 'react-native';

import { MONO, SANS, type Palette } from '@/lib/state';

const KW = new Set(['False', 'None', 'True', 'and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue', 'def', 'del', 'elif', 'else', 'except', 'finally', 'for', 'from', 'global', 'if', 'import', 'in', 'is', 'lambda', 'nonlocal', 'not', 'or', 'pass', 'raise', 'return', 'try', 'while', 'with', 'yield']);
const BI = new Set(['print', 'len', 'range', 'sum', 'min', 'max', 'abs', 'int', 'float', 'str', 'list', 'dict', 'set', 'tuple', 'sorted', 'enumerate', 'zip', 'map', 'filter', 'open', 'round', 'type', 'isinstance', 'input', 'any', 'all', 'reversed', 'bool']);
const TOKEN_SRC = /(#[^\n]*)|("""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(\b\d[\d_]*(?:\.\d+)?\b)|([A-Za-z_]\w*)/g.source;

export function Code({ src, c, size }: { src: string; c: Palette; size: number }) {
  const col = c.dark ? { kw: '#c3a6ff', bi: '#7cc4ff', str: '#ffcf7a', num: '#ff9cc8', def: '#6fe0a8' } : { kw: '#7a3ee0', bi: '#0f6fb8', str: '#9a5b00', num: '#b0306a', def: '#0a7a4b' };
  const parts: ReactNode[] = []; let last = 0; let m: RegExpExecArray | null; let k = 0; let prevWord = '';
  const TOKEN = new RegExp(TOKEN_SRC, 'g');
  while ((m = TOKEN.exec(src))) {
    if (m.index > last) parts.push(src.slice(last, m.index));
    const [t, com, str, num, word] = m;
    const color = com ? c.soft : str ? col.str : num ? col.num : word && KW.has(word) ? col.kw : word && (prevWord === 'def' || prevWord === 'class') ? col.def : word && BI.has(word) ? col.bi : undefined;
    parts.push(color ? <Text key={k++} style={{ color, fontStyle: com ? 'italic' : 'normal' }}>{t}</Text> : t);
    if (word) prevWord = word;
    last = m.index + t.length;
  }
  if (last < src.length) parts.push(src.slice(last));
  return <Text selectable style={{ color: c.ink, fontFamily: MONO, fontSize: size, lineHeight: size * 1.55 }}>{parts.length ? parts : ' '}</Text>;
}

function inline(s: string, c: Palette, key = 0): ReactNode[] {
  const out: ReactNode[] = []; const re = /(\*\*[^*]+\*\*)|(\*[^*]+\*)|(`[^`]+`)|(\[[^\]]+\]\([^)]+\))/g; let last = 0; let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    if (m.index > last) out.push(s.slice(last, m.index));
    const t = m[0];
    if (m[1]) out.push(<Text key={key++} style={{ fontWeight: '700', color: c.ink }}>{t.slice(2, -2)}</Text>);
    else if (m[2]) out.push(<Text key={key++} style={{ fontStyle: 'italic' }}>{t.slice(1, -1)}</Text>);
    else if (m[3]) out.push(<Text key={key++} style={{ fontFamily: MONO, backgroundColor: c.raise2, fontSize: 14 }}>{t.slice(1, -1)}</Text>);
    else { const [, label, url] = t.match(/\[([^\]]+)\]\(([^)]+)\)/)!; out.push(<Text key={key++} style={{ color: c.accent }} onPress={() => Linking.openURL(url)}>{label}</Text>); }
    last = m.index + t.length;
  }
  if (last < s.length) out.push(s.slice(last));
  return out;
}

/** Headings, lists, paragraphs, code blocks, bold, italic, inline code and links. */
export function Markdown({ src, c }: { src: string; c: Palette }) {
  const lines = src.split('\n'); const blocks: ReactNode[] = []; let i = 0; let k = 0;
  const body = { color: c.ink, fontSize: 16, lineHeight: 25, fontFamily: SANS };
  while (i < lines.length) {
    const l = lines[i];
    if (/^```/.test(l)) { const code: string[] = []; i++; while (i < lines.length && !/^```/.test(lines[i])) code.push(lines[i++]); i++;
      blocks.push(<View key={k++} style={{ backgroundColor: c.raise2, borderRadius: 8, padding: 10, marginVertical: 4 }}><Text style={{ fontFamily: MONO, color: c.ink, fontSize: 13 }}>{code.join('\n')}</Text></View>); continue; }
    const h = l.match(/^(#{1,3})\s+(.*)/);
    if (h) { const size = [24, 19, 16][h[1].length - 1]; blocks.push(<Text key={k++} accessibilityRole="header" style={[body, { fontSize: size, lineHeight: size * 1.3, fontWeight: '700', marginTop: k ? 8 : 0, marginBottom: 4 }]}>{inline(h[2], c)}</Text>); i++; continue; }
    const li = l.match(/^\s*(?:[-*]|(\d+)\.)\s+(.*)/);
    if (li) { blocks.push(<View key={k++} style={{ flexDirection: 'row', paddingLeft: 4, marginVertical: 1 }}><Text style={[body, { width: 20, color: c.soft }]}>{li[1] ? `${li[1]}.` : '•'}</Text><Text style={[body, { flex: 1 }]}>{inline(li[2], c)}</Text></View>); i++; continue; }
    if (!l.trim()) { i++; continue; }
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,3}\s|\s*[-*]\s|\s*\d+\.\s|```)/.test(lines[i])) para.push(lines[i++]);
    blocks.push(<Text key={k++} style={[body, { marginVertical: 3 }]}>{inline(para.join(' '), c)}</Text>);
  }
  return <Fragment>{blocks.length ? blocks : <Text style={[body, { color: c.soft }]}>Empty text cell</Text>}</Fragment>;
}
