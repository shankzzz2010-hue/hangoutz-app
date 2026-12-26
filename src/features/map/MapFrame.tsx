import { WebView } from 'react-native-webview';

/** Google's map on a phone. Links inside it stay inside it. */
export function MapFrame({ url, title }: { url: string; title: string }) {
  return (
    <WebView
      source={{
        html: `<meta name="viewport" content="width=device-width"><style>*{margin:0}iframe{border:0;width:100vw;height:100vh}</style><iframe src="${url.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}" allowfullscreen></iframe>`,
      }}
      accessibilityLabel={title}
      style={{ flex: 1 }}
    />
  );
}
