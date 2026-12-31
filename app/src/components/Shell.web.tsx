// On the web the app is already at pocnote.pages.dev/app, so this build only sends people there.
import { useEffect } from 'react';
import { Text, View } from 'react-native';

import { APP_URL } from '@/lib/config';

export function Shell() {
  useEffect(() => { window.location.replace(APP_URL); }, []);
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#5d6370', fontSize: 15 }}>Opening pocnote…</Text>
    </View>
  );
}
