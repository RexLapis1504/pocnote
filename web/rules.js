// AI rules: read and update the .rules and .nxlogs files that nxHuman (by Prajjwal Datir) creates,
// so open decisions ("UNKNOWNS") can be settled in pocnote and logged for every AI tool to follow.
// This file only reads and edits those two files; nxHuman itself writes the full rules.

const UNKNOWN_RE = /^-\s+([^:\n]+):\s+UNKNOWN\s*->\s*\(([^)\n]*)\)\s*$/;
const DECIDED_RE = /^-\s+([^:\n]+):\s+(.+?)\s+\(decided (\d{4}-\d{2}-\d{2})[^)]*\)\s*$/;

// The decisions listed under "## UNKNOWNS": open ones with their choices, and decided ones.
export function parseRules(text) {
  const lines = String(text || '').split('\n');
  const start = lines.findIndex((l) => /^##\s+UNKNOWNS/i.test(l));
  const open = []; const decided = [];
  if (start < 0) return { open, decided, hasSection: false };
  for (let i = start + 1; i < lines.length && !/^##\s/.test(lines[i]); i++) {
    let m = UNKNOWN_RE.exec(lines[i]);
    if (m) { open.push({ label: m[1].trim(), options: m[2].split('|').map((s) => s.trim()).filter(Boolean), line: i }); continue; }
    m = DECIDED_RE.exec(lines[i]);
    if (m) decided.push({ label: m[1].trim(), value: m[2].trim(), on: m[3], line: i });
  }
  return { open, decided, hasSection: true };
}
// Settle one open decision: "- Testing Framework: pytest (decided 2026-12-31 in pocnote)".
export function resolveUnknown(text, label, choice, when = new Date()) {
  const lines = String(text).split('\n'); const { open } = parseRules(text);
  const u = open.find((x) => x.label.toLowerCase() === String(label).toLowerCase());
  if (!u) throw new Error(`"${label}" is not an open decision in .rules.`);
  const value = String(choice).replace(/[\n()]/g, ' ').trim(); if (!value) throw new Error('Pick or type a choice.');
  lines[u.line] = `- ${u.label}: ${value} (decided ${when.toISOString().slice(0, 10)} in pocnote)`;
  return lines.join('\n');
}
// Put a decided item back to open, with its original choices.
export function reopen(text, label, options) {
  const lines = String(text).split('\n'); const { decided } = parseRules(text);
  const d = decided.find((x) => x.label.toLowerCase() === String(label).toLowerCase()); if (!d) return text;
  lines[d.line] = `- ${d.label}: UNKNOWN -> (${(options && options.length ? options : [d.value]).join('|')})`;
  return lines.join('\n');
}
// .nxlogs lines look like: [TIMESTAMP] [CATEGORY] DECISION CONTEXT
export const category = (label) => String(label).toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '') || 'NOTE';
export function logLine(cat, decision, context = '', when = new Date()) {
  const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  return `[${when.toISOString().replace(/\.\d{3}Z$/, 'Z')}] [${category(cat)}] ${clean(decision)}${clean(context) ? ` ${clean(context)}` : ''}`;
}
export function appendLog(logs, line) {
  const base = String(logs || '').replace(/\s*$/, '');
  return `${base ? `${base}\n` : '# nxHuman Decision Log\n# Format: [TIMESTAMP] [CATEGORY] [DECISION] [CONTEXT]\n\n---\n# Append new decisions below this line\n'}${line}\n`;
}
export function parseLogs(logs) {
  return String(logs || '').split('\n').map((l) => /^\[([^\]]+)\]\s+\[([^\]]+)\]\s+(.*)$/.exec(l.trim())).filter(Boolean).map((m) => ({ at: m[1], cat: m[2], text: m[3] }));
}
// What pocnote's AI is told: the rules, then the latest decisions.
export function promptRules(rules, logs, max = 1200) {
  const recent = parseLogs(logs).filter((e) => !['INIT', 'CONTEXT'].includes(e.cat)).slice(-12).map((e) => `- [${e.cat}] ${e.text}`).join('\n');
  const head = String(rules || '').slice(0, max);
  return recent ? `${head}\n\nRecent decisions (.nxlogs):\n${recent}` : head;
}
// pocnote's own short starter rules, in nxHuman's format, for when no machine can run nxHuman.
export function starterRules(project, stack = 'python', when = new Date()) {
  const open = stack === 'python'
    ? [['Package Manager', 'pip|uv|poetry|conda'], ['Python Version', '3.10|3.11|3.12|3.13'], ['Testing Framework', 'pytest|unittest'], ['Formatting', 'ruff|black|none'], ['Notebooks', 'jupyter|pocnote|colab|none'], ['Dataframes', 'pandas|polars|none'], ['Machine Learning', 'scikit-learn|pytorch|tensorflow|none']]
    : stack === 'web'
      ? [['Package Manager', 'npm|pnpm|yarn|bun'], ['Framework', 'none|react|vue|svelte|next'], ['Styling System', 'css|tailwind|css-modules'], ['Testing Framework', 'vitest|jest|playwright|none'], ['Deployment', 'pages|vercel|netlify|self-hosted']]
      : [['Language', 'python|javascript|typescript|cpp|java|go|rust'], ['Build Tool', 'none|make|cmake|gradle|cargo'], ['Testing Framework', 'pytest|junit|gtest|cargo-test|none'], ['Formatting', 'none|prettier|ruff|clang-format']];
  return `# Project rules for AI helpers
# Started in pocnote. Same format as nxHuman (npx nxhuman), which writes fuller rules.

## How to work here
- Look at the existing code before changing it. Follow its patterns.
- Make small changes that are easy to review and undo.
- Run the tests after a change. Add a test for each bug you fix.
- Explain choices in plain words. Log big decisions in .nxlogs.

## Project Context
- Project: ${project}
- Stack: ${stack}
- Created: ${when.toISOString()}

## UNKNOWNS (Resolved through usage)
When a decision below is made, replace UNKNOWN with the choice and log it in .nxlogs:
${open.map(([l, o]) => `- ${l}: UNKNOWN -> (${o})`).join('\n')}

## Decision Logging
All major decisions are logged to .nxlogs for tracking and learning.
`;
}
