/** Google's map in the page (frame-src in scripts/web-headers.mjs allows only Google's). */
export function MapFrame({ url, title }: { url: string; title: string }) {
  return (
    <iframe
      src={url}
      title={title}
      loading="lazy"
      referrerPolicy="no-referrer-when-downgrade"
      allowFullScreen
      style={{ border: 0, width: '100%', height: '100%', display: 'block' }}
    />
  );
}
