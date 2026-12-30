import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/primitives/Text';
import { palette, space, useTheme } from '@/theme';

import type { LeafletMapProps } from './LeafletMap.types';
import type { ToMap } from './mapHtml';
import { useMapBridge } from './useMapBridge';

type MapHtml = typeof import('./mapHtml').mapHtml;

/**
 * Web: the same Leaflet page in an iframe; messages go through postMessage. The map library and
 * outline (about 170 KB) are fetched when the first map is shown, not with the app.
 */
export function LeafletMap(props: LeafletMapProps) {
  const frame = useRef<HTMLIFrameElement | null>(null);
  const theme = useTheme();
  const dark = props.night || theme.dark;
  // Out of the frame when the buttons are not wanted.
  const top = props.controls === false ? 2000 : (props.controlsTop ?? 0);
  const [page, setPage] = useState<{ mapHtml: MapHtml } | 'failed' | null>(null);
  useEffect(() => {
    let live = true;
    import('./mapHtml').then(
      (m) => live && setPage({ mapHtml: m.mapHtml }),
      () => live && setPage('failed'),
    );
    return () => {
      live = false;
    };
  }, []);
  const html = useMemo(
    () =>
      page && page !== 'failed'
        ? page.mapHtml({
            dark,
            controlsTop: top,
            corner: props.controls === false,
            foot: props.foot,
          })
        : null,
    [page, dark, top, props.controls, props.foot],
  );
  const onMessage = useMapBridge((m: ToMap) => {
    frame.current?.contentWindow?.postMessage(
      { source: 'kaki-host', data: JSON.stringify(m) },
      '*',
    );
  }, props);

  useEffect(() => {
    const listener = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow) return;
      const d = e.data as { source?: string; data?: string } | null;
      if (d?.source === 'kaki-map' && typeof d.data === 'string') onMessage(d.data);
    };
    window.addEventListener('message', listener);
    return () => window.removeEventListener('message', listener);
  }, [onMessage]);

  return (
    <View style={[styles.map, props.style]}>
      {html ? (
        <iframe
          ref={frame}
          title="Map of Singapore"
          srcDoc={html}
          style={{ border: 0, width: '100%', height: '100%', display: 'block' }}
        />
      ) : page === 'failed' ? (
        <Text variant="caption" tone="white" style={styles.failed}>
          The map could not load. Check your connection and reload the page.
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  map: { flex: 1, backgroundColor: palette.blush },
  failed: { padding: space.lg },
});
