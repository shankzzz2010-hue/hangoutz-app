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
  /** How many places this one pin stands for, itself included. */
  stack?: number;
  label: string;
  /** Listings draw as a labelled tag (`glyph`), places as a round dot. */
  kind?: 'place' | 'listing';
  glyph?: string;
  /** A stop number on a plan's route map (drawn inside the pin). */
  number?: number;
  /** A short name written under the pin, left out where it would cover another pin or name. */
  tag?: string;
  /** Its own colour: a category, or a person. */
  color?: string;
  /** Where somebody sets off from: their initial in a ring of their colour. */
  person?: boolean;
  /** A tiny suggestion ("Closest to all of you"), in gold. */
  tip?: string;
  /** One they liked. */
  liked?: boolean;
  /** No room for it at this zoom: a small dot. */
  small?: boolean;
};

/** A part of a real route, already decoded from the routing service's own path. */
export type MapLine = { points: [number, number][]; dotted: boolean; color: string; label: string };

/** One person's way to the place they are looking at. `guess` is a straight line, and is dotted. */
export type MapPath = { points: [number, number][]; color: string; guess: boolean };

/**
 * Everyone's reach growing at the same speed until all of it meets, in the exact middle, while a line
 * from each runs in to it. It plays once for the same people; `path` is a curve, not a way there.
 */
export type MapMeet = {
  points: { lat: number; lng: number; color: string; path: [number, number][] }[];
  at: { lat: number; lng: number };
  km: number;
  label: string;
};

export type MapHtmlOptions = {
  dark?: boolean;
  /**
   * Load OneMap tiles over the planning-area basemap. Off in the shareable preview, which may not
   * fetch remote images (EXPO_PUBLIC_MAP_TILES=off): the bundled Singapore outline is shown alone.
   */
  tiles?: boolean;
  /** Push the zoom buttons down to clear the screen's own controls drawn over the map. */
  controlsTop?: number;
  /** Lift the map's credits clear of what is drawn over its foot. */
  foot?: number;
  /** A button is drawn over the top right corner: keep pin names out from under it. */
  corner?: boolean;
};

/** Tiles are on unless the build turns them off. */
export const MAP_TILES = process.env.EXPO_PUBLIC_MAP_TILES !== 'off';

/** What part of Singapore is on screen. */
export type MapBox = { south: number; west: number; north: number; east: number };

/** Room to leave clear for what is drawn over the map, in pixels. */
export type MapPad = { top: number; right: number; bottom: number; left: number };

/** Messages the page understands (sent from React Native / the parent window). */
export type ToMap =
  | { type: 'pins'; pins: MapPin[]; selected: string | null; lines?: MapLine[] }
  | { type: 'focus'; lat: number; lng: number; zoom?: number; pad?: MapPad }
  | { type: 'fit'; points?: { lat: number; lng: number }[]; pad?: MapPad }
  | { type: 'paths'; paths: MapPath[]; still: boolean }
  | { type: 'meet'; meet: MapMeet | null; still: boolean }
  | { type: 'me'; lat: number; lng: number }
  | { type: 'drop'; on: boolean };

/** Messages the page sends back. */
export type FromMap =
  | { type: 'pin'; id: string }
  | { type: 'drop'; lat: number; lng: number }
  | { type: 'blank' }
  | { type: 'met' }
  | { type: 'view'; zoom: number; box: MapBox }
  | { type: 'ready' };

/** People, suggestions, liked places and small dots. The Google map wears the same clothes. */
export const PIN_EXTRAS = `
.pin.small{width:12px;height:12px;margin:8px;border-width:1.5px;box-shadow:none;font-size:0}
.pin.small::after{display:none}
.pin{box-sizing:border-box;box-shadow:0 0 0 1px rgba(0,0,0,.25),0 0 14px rgba(220,10,43,.6)}
.pin.sel{transform:none!important;box-shadow:0 0 0 4px rgba(220,10,43,.45),0 0 18px rgba(220,10,43,.9)!important}
.pin.own{box-shadow:0 1px 6px rgba(0,0,0,.4)}
.pin.person{width:34px;height:34px;margin:-3px;border-radius:17px;background:${palette.ink}!important;
 border:3px solid;font-size:14px;box-shadow:0 0 14px currentColor}
.pin.liked{background:${palette.signal}!important;border-color:#fff}
.pin.liked::after{display:none}
.pin.mid{width:50px;height:50px;margin:-11px;border-radius:25px;background:transparent;pointer-events:none;
 border:3px solid #fff;box-shadow:0 0 14px #fff,inset 0 0 10px rgba(255,255,255,.5)}
.pin.mid::after{content:'';width:6px;height:6px;border-radius:3px;background:#fff}
.tag.person{background:${palette.ink};border:1.5px solid}
.tag b{display:block;font-weight:700;font-size:10.5px}
.tag.tip{background:${palette.goldSoft};color:${palette.goldText};max-width:150px;z-index:2}
.tag.best{background:linear-gradient(100deg,${palette.goldSoft},#fff);box-shadow:0 0 0 1.5px ${palette.gold},0 2px 10px rgba(0,0,0,.35)}
.tag.sel{background:${palette.white};color:${palette.ink};max-width:170px;z-index:3}
.tag.sel b{color:${palette.goldText}}
.tag.midname.up{bottom:44px}
.tag.midname{margin-top:12px;background:#fff;color:${palette.ink};max-width:190px}
`;

/** On the light map people are white pins in their own colour, and the middle is a red ring (ADR-099). */
export const PIN_LIGHT = `
.pin.person{background:#fff!important;color:${palette.ink}!important;box-shadow:0 1px 6px rgba(0,0,0,.3)}
.tag.person{background:#fff;color:${palette.ink}!important}
.pin.mid{border-color:${palette.signalDeep};box-shadow:0 0 0 2px #fff,inset 0 0 0 2px #fff,0 0 12px rgba(158,10,30,.5)}
.pin.mid::after{background:${palette.signalDeep}}
`;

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
  foot = 0,
}: MapHtmlOptions = {}): string {
  const p = palette;
  const sea = dark ? '#0B1016' : '#D3E3EC';
  const land = dark ? p.ink2 : p.paper;
  const edge = dark ? p.ink3 : '#EBC3C7';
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
.pin.listing{border-radius:8px;background:${dark ? p.ink : p.signalDeep};border-color:${dark ? p.signal : '#fff'};box-shadow:0 2px 8px rgba(0,0,0,.35);
 font-size:11px;letter-spacing:.02em}
.pin.listing.sel{background:${p.signal};color:#fff;border-color:#fff}
.leaflet-control-attribution{background:${dark ? 'rgba(17,18,20,.75)' : 'rgba(255,248,248,.9)'}!important;color:${dark ? p.muted : p.mutedInk};font-size:10px}
.leaflet-control-attribution a{color:${dark ? '#fff' : p.ink}}
.leaflet-control-attribution img{vertical-align:middle}
.leaflet-top.leaflet-right{top:${controlsTop}px}
.leaflet-bottom{bottom:${foot}px}
.leaflet-control-zoom a{background:${dark ? p.ink2 : p.petal};color:${dark ? '#fff' : p.signalText};border-color:${dark ? p.ink3 : p.blushDeep}}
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
${PIN_EXTRAS}${dark ? '' : PIN_LIGHT}
.me{width:16px;height:16px;border-radius:8px;background:#fff;border:3px solid ${p.ink};
 box-shadow:0 0 0 2px #fff}
</style></head><body><div id="map" role="application" aria-label="Map of places"></div>
<script>${LEAFLET_JS}</script>
<script type="application/json" id="cfg">${cfg}</script>
<script>${MAP_JS}</script></body></html>`;
}
