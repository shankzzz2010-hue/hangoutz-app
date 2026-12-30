import { Platform } from 'react-native';

/**
 * What React Native styles cannot say, for the website only (ADR-077): one focus ring everywhere,
 * crisp text, balanced headings, codes with a slashed zero, pages that hold still when a phone's
 * address bar hides, and nothing that can push the page sideways.
 */
const CSS = `
html, body, #root { height: 100%; }
@supports (height: 100svh) { html, body, #root { height: 100svh; } }
body { overflow-x: clip; overscroll-behavior-x: none; }
body, input, textarea, button { -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale; }
[role="heading"], h1, h2, h3 { text-wrap: balance; overflow-wrap: anywhere; }
[data-codes="1"], [data-codes="1"] * { font-feature-settings: "zero" 1, "tnum" 1; font-variant-numeric: slashed-zero tabular-nums; }
:focus-visible { outline: 2px solid #9E0A1E !important; outline-offset: 2px; box-shadow: 0 0 0 5px rgba(255,255,255,.92); }
[data-scheme="dark"] :focus-visible { outline-color: #FFFFFF !important; box-shadow: 0 0 0 5px rgba(13,12,11,.92); }
input:focus-visible, textarea:focus-visible, [role="main"]:focus-visible { outline: none !important; box-shadow: none !important; }
@media (hover: hover) and (pointer: fine) {
  [role="button"], [role="link"], [role="tab"], a[href], [role="radio"], [role="checkbox"] { transition-property: opacity, background-color, border-color, filter; transition-duration: 150ms; }
  [data-lift="1"] { transition: translate 220ms cubic-bezier(.2,.8,.2,1), box-shadow 220ms, border-color 220ms; }
  @media (prefers-reduced-motion: no-preference) { [data-lift="1"]:hover { translate: 0 -4px; } }
  [role="button"]:hover, a[href]:hover, [role="link"]:hover, [role="tab"]:hover { filter: brightness(1.06); }
}
`;

export function installWebStyles(dark: boolean) {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  document.documentElement.dataset.scheme = dark ? 'dark' : 'light';
  if (document.getElementById('hangoutz-css')) return;
  const el = document.createElement('style');
  el.id = 'hangoutz-css';
  el.textContent = CSS;
  document.head.append(el);
}
