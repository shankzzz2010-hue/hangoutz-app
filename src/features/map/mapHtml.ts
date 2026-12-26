import { palette } from '@/theme';

import { LEAFLET_CSS, LEAFLET_JS } from './leafletSource';
import { MAP_JS } from './mapScript';
import { PLANNING_AREA_ATTRIBUTION, PLANNING_AREAS } from './planningAreas';

export type MapPin = {
  id: string;
  lat: number;
  lng: number;
  /** Friends who hearted it: drawn as a small count on the pin. */
  count: number;
  label: string;
  /** Listings draw as a labelled tag (`glyph`), places as a round dot. */
  kind?: 'place' | 'listing';
  glyph?: string;
  /** A stop number on a plan's route map (drawn inside the pin). */
  number?: number;
  /** A short name written under the pin, left out where it would cover another pin or name. */
  tag?: string;
};

/** A part of a real route, already decoded from the routing service's own path. */
export type MapLine = { points: [number, number][]; dotted: boolean; color: string; label: string };

export type MapHtmlOptions = {
  dark?: boolean;
  /**
   * Load OneMap tiles over the planning-area basemap. Off in the shareable preview, which may not
   * fetch remote images (EXPO_PUBLIC_MAP_TILES=off): the bundled Singapore outline is shown alone.
   */
  tiles?: boolean;
  /** Push the zoom buttons down to clear the screen's own controls drawn over the map. */
  controlsTop?: number;
  /** A button is drawn over the top right corner: keep pin names out from under it. */
  corner?: boolean;
};

/** Tiles are on unless the build turns them off. */
export const MAP_TILES = process.env.EXPO_PUBLIC_MAP_TILES !== 'off';

/** Messages the page understands (sent from React Native / the parent window). */
export type ToMap =
  | { type: 'pins'; pins: MapPin[]; selected: string | null; lines?: MapLine[] }
  | { type: 'focus'; lat: number; lng: number; zoom?: number }
  | { type: 'fit' }
  | { type: 'me'; lat: number; lng: number }
  | { type: 'drop'; on: boolean };

/** Messages the page sends back. */
export type FromMap =
  { type: 'pin'; id: string } | { type: 'drop'; lat: number; lng: number } | { type: 'ready' };

/** Singapore, centred on the West (the launch region). */
const CENTER = { lat: 1.3405, lng: 103.745 };

/**
 * A self-contained Leaflet page. Under everything: Singapore's 55 planning areas (URA Master Plan
 * 2019, bundled), so there is always a real map even offline. Over that: OneMap "Default" (light)
 * or "Night" (dark) tiles from the Singapore Land Authority (free, no key; attribution shown).
 * Leaflet itself is inlined, so the only network requests are map tiles.
 */
export function mapHtml({
  dark = false,
  tiles = MAP_TILES,
  controlsTop = 0,
  corner = false,
}: MapHtmlOptions = {}): string {
  const p = palette;
  const sea = dark ? '#0B1016' : '#CFE0EA';
  const land = dark ? p.ink2 : p.paper;
  const edge = dark ? p.ink3 : '#D3CDC0';
  const labelInk = dark ? p.muted : p.mutedInk;
  const style = dark ? 'Night' : 'Default';
  const cfg = JSON.stringify({
    center: [CENTER.lat, CENTER.lng],
    areas: PLANNING_AREAS.map((a) => [a.name, a.rings]),
    attribution: PLANNING_AREA_ATTRIBUTION,
    tiles,
    style,
    edge,
    land,
    corner,
  }).replace(/</g, '\\u003c');
  return `<!doctype html><html><head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<style>${LEAFLET_CSS}
html,body,#map{margin:0;height:100%;background:${sea};}
.leaflet-container{font-family:-apple-system,Inter,Roboto,sans-serif;background:${sea};}
.area{font:600 10px/1.1 -apple-system,Inter,sans-serif;color:${labelInk};text-align:center;
 letter-spacing:.02em;white-space:nowrap;pointer-events:none;display:none;transform:translate(-50%,-50%)}
.z12 .area{display:block}
.pin.listing{border-radius:8px;background:${p.ink};border-color:${p.signal};box-shadow:0 2px 8px rgba(0,0,0,.35);
 font-size:11px;letter-spacing:.02em}
.pin.listing.sel{background:${p.signal};color:#fff;border-color:#fff}
.leaflet-control-attribution{background:rgba(17,18,20,.75)!important;color:${p.muted};font-size:10px}
.leaflet-control-attribution a{color:#fff}
.leaflet-control-attribution img{vertical-align:middle}
.leaflet-top.leaflet-right{top:${controlsTop}px}
.leaflet-control-zoom a{background:${p.ink2};color:#fff;border-color:${p.ink3}}
.pin{width:28px;height:28px;border-radius:14px;background:${p.signal};border:2px solid #fff;
 box-shadow:0 0 14px ${p.signalGlow};display:flex;align-items:center;justify-content:center;
 color:#fff;font:600 12px/1 -apple-system,Inter,sans-serif;transition:transform .12s}
.pin.sel{transform:scale(1.35);background:#fff;color:${p.signal};border-color:${p.signal}}
.pin.dot::after{content:'';width:8px;height:8px;border-radius:4px;background:#fff}
.pin.sel.dot::after{background:${p.signal}}
.tag{position:absolute;left:14px;top:32px;transform:translateX(-50%);max-width:112px;padding:3px 8px;
 border-radius:9px;background:${dark ? p.ink : '#fff'};color:${dark ? '#fff' : p.ink};font:600 11px/1.25 -apple-system,Inter,sans-serif;
 text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;box-shadow:0 1px 5px rgba(0,0,0,.25)}
.tag.up{top:auto;bottom:32px}
.tag.right{top:4px;left:34px;transform:none}
.tag.left{top:4px;left:auto;right:34px;transform:none}
.tag.off{visibility:hidden}
.me{width:16px;height:16px;border-radius:8px;background:#fff;border:3px solid ${p.ink};
 box-shadow:0 0 0 2px #fff}
</style></head><body><div id="map" role="application" aria-label="Map of places"></div>
<script>${LEAFLET_JS}</script>
<script type="application/json" id="cfg">${cfg}</script>
<script>${MAP_JS}</script></body></html>`;
}
