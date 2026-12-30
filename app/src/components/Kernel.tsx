// Python on this device: one hidden engine page for the whole app, so variables last across screens.
import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { onKernelMessage, phone } from '@/lib/run';
import { EngineView, type EngineHandle } from './EngineView';

export function Kernel() {
  const ref = useRef<EngineHandle>(null);
  useEffect(() => { phone.post = (m) => ref.current?.post(m); }, []);
  return (
    <View pointerEvents="none" style={styles.hidden} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <EngineView ref={ref} mode="kernel" onMessage={(m) => { if (m.src === 'kernel') onKernelMessage(m); }} style={{ width: 1, height: 1, opacity: 0 }} />
    </View>
  );
}
const styles = StyleSheet.create({ hidden: { position: 'absolute', width: 1, height: 1, left: -10, top: -10, opacity: 0, overflow: 'hidden' } });
