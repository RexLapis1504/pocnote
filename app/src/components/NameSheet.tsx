// Ask for a name (new project, new notebook, rename). Works the same on every platform.
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Btn, Field, Sheet } from './ui';

export function NameSheet({ open, title, initial = '', ok = 'Save', onDone }: { open: boolean; title: string; initial?: string; ok?: string; onDone(name: string | null): void }) {
  const [v, setV] = useState(initial);
  useEffect(() => { if (open) setV(initial); }, [open, initial]);
  const done = () => onDone(v.trim() || null);
  return (
    <Sheet open={open} onClose={() => onDone(null)} title={title}>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}><Field label="Name" value={v} onChangeText={setV} onSubmit={done} placeholder="Name" /></View>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}><Btn primary label={ok} onPress={done} /><Btn label="Cancel" onPress={() => onDone(null)} /></View>
    </Sheet>
  );
}
