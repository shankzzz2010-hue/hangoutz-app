import { useMemo, useRef, type ComponentType, type Ref } from 'react';
import { StyleSheet } from 'react-native';
import { WebView as RNWebView } from 'react-native-webview';
import type {
  AndroidWebViewProps,
  IOSWebViewProps,
  ShouldStartLoadRequest,
  WebViewMessageEvent,
} from 'react-native-webview/lib/WebViewTypes';

import { palette, useTheme } from '@/theme';

import type { LeafletMapProps } from './LeafletMap.types';
import { mapHtml, type ToMap } from './mapHtml';
import { useMapBridge } from './useMapBridge';

type Handle = { injectJavaScript: (script: string) => void };
// The package types its props as iOS & Android & Windows, which collapses to `never` under
// TS 6; we only ship iOS and Android, so narrow it to those.
const WebView = RNWebView as unknown as ComponentType<
  IOSWebViewProps & AndroidWebViewProps & { ref?: Ref<Handle> }
>;

/** iOS / Android: the Leaflet page inside a WebView (works in Expo Go, no API key). */
export function LeafletMap(props: LeafletMapProps) {
  const ref = useRef<Handle>(null);
  const theme = useTheme();
  const dark = props.night || theme.dark;
  // Out of the frame when the buttons are not wanted.
  const top = props.controls === false ? 2000 : (props.controlsTop ?? 0);
  const html = useMemo(
    () => mapHtml({ dark, controlsTop: top, corner: props.controls === false, foot: props.foot }),
    [dark, top, props.controls, props.foot],
  );
  const onMessage = useMapBridge((m: ToMap) => {
    ref.current?.injectJavaScript(`window.__kaki && window.__kaki(${JSON.stringify(m)}); true;`);
  }, props);

  return (
    <WebView
      ref={ref}
      originWhitelist={['*']}
      source={{ html, baseUrl: 'https://kaki.local/' }}
      onMessage={(e: WebViewMessageEvent) => onMessage(e.nativeEvent.data)}
      style={[styles.map, props.style]}
      containerStyle={styles.map}
      setSupportMultipleWindows={false}
      // Attribution links open in the system browser rather than inside the map.
      onShouldStartLoadWithRequest={(r: ShouldStartLoadRequest) =>
        r.url.startsWith('https://kaki.local') || r.url === 'about:blank'
      }
      accessibilityLabel="Map of places"
    />
  );
}

const styles = StyleSheet.create({ map: { flex: 1, backgroundColor: palette.blush } });
