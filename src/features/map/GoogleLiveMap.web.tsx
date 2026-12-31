import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/primitives/Text';
import { palette, space } from '@/theme';

import type { LeafletMapProps } from './LeafletMap.types';
import { loadMaps } from './loadGoogle';
import { PIN_EXTRAS, PIN_LIGHT, type MapMeet, type MapPath, type MapPin } from './mapHtml';

/** The few parts of Google's map used here. */
type LatLng = { lat: number; lng: number };
type Shape = { setMap: (m: GMap | null) => void; setOptions: (o: object) => void };
type GMap = {
  fitBounds: (b: unknown, pad?: object) => void;
  getZoom: () => number;
  addListener: (e: string, f: () => void) => void;
};
type Overlay = {
  setMap: (m: GMap | null) => void;
  getPanes: () => { overlayMouseTarget: HTMLElement } | null;
  getProjection: () => { fromLatLngToDivPixel: (p: unknown) => { x: number; y: number } } | null;
  draw: () => void;
  onAdd: () => void;
  onRemove: () => void;
};
type G = {
  Map: new (el: unknown, o: object) => GMap;
  LatLng: new (lat: number, lng: number) => unknown;
  LatLngBounds: new () => { extend: (p: LatLng) => void };
  Circle: new (o: object) => Shape;
  Polyline: new (o: object) => Shape;
  SymbolPath: { CIRCLE: number };
  OverlayView: { new (): Overlay; preventMapHitsFrom: (el: Element) => void };
};

const CSS = `
.hz{position:absolute;width:28px;height:28px;margin:-14px 0 0 -14px;padding:0;border:0;background:none;cursor:pointer}
.hz:focus-visible{outline:3px solid #fff;outline-offset:3px;border-radius:14px}
.hz .pin{box-sizing:border-box;width:28px;height:28px;border-radius:14px;background:${palette.signal};border:2px solid #fff;
 display:flex;align-items:center;justify-content:center;color:#fff;font:600 12px/1 Inter,sans-serif;transition:transform .12s}
.hz .pin.sel{transform:scale(1.35);background:#fff;color:${palette.signal};border-color:${palette.signal}}
.hz .pin.dot::after{content:'';width:8px;height:8px;border-radius:4px;background:#fff}
.hz .pin.sel.dot::after{background:${palette.signal}}
.hz .tag{position:absolute;left:14px;top:32px;transform:translateX(-50%);max-width:112px;padding:3px 8px;box-sizing:content-box;
 border-radius:9px;background:${palette.ink};color:#fff;font:600 11px/1.25 Inter,sans-serif;text-align:center;
 white-space:nowrap;overflow:hidden;text-overflow:ellipsis;box-shadow:0 1px 5px rgba(0,0,0,.25)}
.hz .tag.up{top:auto;bottom:32px}
.hz .tag.right{top:4px;left:34px;transform:none}
.hz .tag.left{top:4px;left:auto;right:34px;transform:none}
.hz .tag.off{visibility:hidden}
${PIN_EXTRAS.replace(/^\.(pin|tag)/gm, '.hz .$1')}
:root[data-scheme="light"] .hz .tag:not(.tip):not(.best){background:#fff;color:${palette.ink}}
${PIN_LIGHT.replace(/^\.(pin|tag)/gm, ':root[data-scheme="light"] .hz .$1')}
`;

function pinEl(pin: MapPin, sel: boolean): HTMLElement {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'hz';
  el.setAttribute('aria-label', pin.label);
  const dot = document.createElement('div');
  dot.className = ['pin', sel && 'sel', pin.person ? 'person' : pin.liked ? 'liked' : pin.number != null ? '' : 'dot', pin.color && !pin.person && 'own', pin.small && 'small'].filter(Boolean).join(' '); // prettier-ignore
  dot.textContent = pin.liked
    ? '\u2665'
    : pin.person
      ? (pin.glyph ?? '')
      : pin.number != null
        ? String(pin.number)
        : '';
  if (pin.color && pin.person) dot.style.color = dot.style.borderColor = pin.color;
  else if (pin.color && !sel && !pin.liked) dot.style.background = pin.color;
  el.append(dot);
  const name = pin.tag && (sel || !pin.tip) ? pin.tag : '';
  if (name || pin.tip) {
    const tag = document.createElement('div');
    const kind = pin.person ? ' person' : sel ? ' sel' : pin.tip ? ' tip' : '';
    tag.className = tag.dataset.c = `tag${kind}`;
    if (pin.tip) {
      const b = document.createElement('b');
      b.textContent = pin.tip;
      tag.append(b);
    }
    tag.append(name);
    if (pin.color && pin.person) tag.style.color = tag.style.borderColor = pin.color;
    el.append(tag);
  }
  el.style.zIndex = String(sel ? 1000 : pin.person ? 800 : pin.tip ? 600 : pin.small ? 1 : 100);
  return el;
}

/** Names go under their pin, above it or beside it, or are left out: never over another. */
function tidy(box: HTMLElement) {
  const b = box.getBoundingClientRect();
  type Box = { left: number; right: number; top: number; bottom: number };
  const taken: Box[] = [...box.querySelectorAll('.hz .pin')].map((p) => p.getBoundingClientRect());
  const hits = (r: Box) =>
    r.left < b.left + 2 || r.right > b.right - 2 || r.top < b.top + 2 || r.bottom > b.bottom - 16 ||
    taken.some((t) => r.left < t.right && r.right > t.left && r.top < t.bottom && r.bottom > t.top); // prettier-ignore
  // What matters most gets its name first: the place looked at, then the middle.
  const first = ['tag sel', 'tag midname', 'tag person', 'tag tip'];
  const rank = (t: HTMLElement) => first.indexOf(t.dataset.c ?? '') + 1 || 9;
  const tags = [...box.querySelectorAll<HTMLElement>('.hz .tag')];
  for (const t of tags.sort((a, b) => rank(a) - rank(b))) {
    const own = t.dataset.c ?? 'tag';
    const fits = ['', ' up', ' right', ' left'].some((c) => {
      t.className = own + c;
      return !hits(t.getBoundingClientRect());
    });
    if (fits) taken.push(t.getBoundingClientRect());
    // The one they are looking at is always named.
    else t.className = own === 'tag sel' ? own : `${own} off`;
  }
}

/** Everything drawn on one Google map. It is made once and changed, never made again: Google counts maps. */
class Scene {
  private readonly pins: { el: HTMLElement; at: unknown }[] = [];
  private middle: { el: HTMLElement; at: unknown } | null = null;
  private readonly layer: Overlay;
  private ways: Shape[] = [];
  private rings: Shape[] = [];
  /** Everyone's line to the middle, while it plays. */
  private reach: Shape[] = [];
  private run = 0;
  private growing = false;
  private next: (() => void) | null = null;
  readonly map: GMap;

  constructor(
    private readonly g: G,
    private readonly box: HTMLElement,
    night: boolean,
  ) {
    this.map = new g.Map(box, {
      center: { lat: 1.3521, lng: 103.8198 },
      zoom: 11,
      minZoom: 10,
      streetViewControl: false,
      mapTypeControl: false,
      fullscreenControl: false,
      clickableIcons: false,
      gestureHandling: 'greedy',
      colorScheme: night ? 'DARK' : 'LIGHT',
    });
    const layer = (this.layer = new g.OverlayView());
    layer.onAdd = () => this.attach();
    layer.onRemove = () => undefined;
    layer.draw = () => this.place();
    layer.setMap(this.map);
    this.map.addListener('idle', () => tidy(box));
  }
  private all = () => (this.middle ? [this.middle, ...this.pins] : this.pins);
  private attach() {
    const pane = this.layer.getPanes()?.overlayMouseTarget;
    if (!pane) return;
    for (const p of this.all()) if (!p.el.isConnected) pane.append(p.el);
    this.place();
    tidy(this.box);
  }
  private place() {
    const pr = this.layer.getProjection();
    if (!pr) return;
    for (const p of this.all()) {
      const { x, y } = pr.fromLatLngToDivPixel(p.at);
      p.el.style.left = `${x}px`;
      p.el.style.top = `${y}px`;
    }
  }
  setPins(pins: readonly MapPin[], selected: string | null, press: (id: string) => void) {
    for (const p of this.pins.splice(0)) p.el.remove();
    for (const p of pins) {
      const el = pinEl(p, p.id === selected);
      this.g.OverlayView.preventMapHitsFrom(el);
      el.addEventListener('click', () => press(p.id));
      this.pins.push({ el, at: new this.g.LatLng(p.lat, p.lng) });
    }
    this.attach();
  }
  private during(ms: number, step: (k: number) => void, end?: () => void) {
    const mine = ++this.run;
    const t0 = performance.now();
    const tick = () => {
      if (mine !== this.run) return;
      const k = Math.min(1, (performance.now() - t0) / ms);
      step(k);
      if (k < 1) requestAnimationFrame(tick);
      else end?.();
    };
    tick();
  }
  private mark(m: MapMeet) {
    const el = document.createElement('div');
    el.className = 'hz';
    el.style.pointerEvents = 'none';
    el.style.zIndex = '900';
    const dot = document.createElement('div');
    dot.className = 'pin mid';
    const tag = document.createElement('div');
    tag.className = tag.dataset.c = 'tag midname';
    tag.textContent = m.label;
    el.append(dot, tag);
    this.middle = { el, at: new this.g.LatLng(m.at.lat, m.at.lng) };
    this.attach();
  }
  private played = '';
  meet(m: MapMeet | null, still: boolean, done: () => void) {
    this.run++;
    this.growing = false;
    this.middle?.el.remove();
    this.middle = null;
    for (const r of [...this.rings.splice(0), ...this.reach.splice(0)]) r.setMap(null);
    if (!m) return;
    const who = JSON.stringify(m.points);
    if (still || who === this.played) {
      this.mark(m);
      return done();
    }
    this.played = who;
    this.growing = true;
    this.rings = m.points.map(
      (p) =>
        new this.g.Circle({ map: this.map, center: { lat: p.lat, lng: p.lng }, radius: 1, clickable: false, strokeColor: p.color, strokeWeight: 3, fillColor: p.color, fillOpacity: 0.22 }), // prettier-ignore
    );
    const all = (o: object) => this.rings.forEach((r) => r.setOptions(o));
    const lines = m.points.flatMap((p) => {
      const at = p.path.map(([lat, lng]) => ({ lat, lng }));
      return (
        [
          [p.color, 12, 0.35],
          [p.color, 5, 1],
          ['#fff', 2, 0.9],
        ] as const
      ).map(([strokeColor, strokeWeight, strokeOpacity], i) => {
        const l = new this.g.Polyline({
          map: this.map,
          clickable: false,
          path: [],
          strokeColor,
          strokeWeight,
          strokeOpacity,
          zIndex: 4 + i,
        });
        this.reach.push(l);
        return { l, at, strokeOpacity };
      });
    });
    this.during(
      1900,
      (k) => {
        all({ radius: Math.max(1, m.km * 1000 * k) });
        const e = 1 - (1 - k) ** 2;
        for (const { l, at } of lines)
          l.setOptions({ path: at.slice(0, Math.max(2, Math.ceil(at.length * e))) });
      },
      () => {
        this.mark(m);
        this.during(
          // A moment to see it, then it all goes and the ordinary map comes back.
          1200,
          (t) => {
            const k = Math.max(0, t * 2 - 1);
            all({ strokeOpacity: 1 - k, fillOpacity: 0.22 * (1 - k) });
            for (const x of lines) x.l.setOptions({ strokeOpacity: x.strokeOpacity * (1 - k) });
          },
          () => {
            for (const r of [...this.rings.splice(0), ...this.reach.splice(0)]) r.setMap(null);
            this.growing = false;
            done();
            this.next?.();
            this.next = null;
          },
        );
      },
    );
  }
  paths(ps: readonly MapPath[], still: boolean) {
    // A path that comes while the circles grow waits its turn.
    if (this.growing) {
      this.next = () => this.paths(ps, still);
      return;
    }
    for (const w of this.ways.splice(0)) w.setMap(null);
    const { g, map } = this;
    const lines = ps.map((p) => {
      const line = (o: object) => {
        const l = new g.Polyline({ map, clickable: false, path: [], ...o });
        this.ways.push(l);
        return l;
      };
      const dots = { icon: { path: g.SymbolPath.CIRCLE, scale: 2.2, fillColor: p.color, fillOpacity: 1, strokeOpacity: 0 }, offset: '0', repeat: '11px' }; // prettier-ignore
      return {
        at: p.points.map(([lat, lng]) => ({ lat, lng })),
        on: p.guess
          ? [line({ strokeOpacity: 0, icons: [dots] })]
          : [
              line({ strokeColor: p.color, strokeWeight: 13, strokeOpacity: 0.35, zIndex: 1 }),
              line({ strokeColor: p.color, strokeWeight: 6, zIndex: 2 }),
              line({ strokeColor: '#fff', strokeWeight: 2, strokeOpacity: 0.9, zIndex: 3 }),
            ],
      };
    });
    const to = (k: number) =>
      lines.forEach(({ at, on }) => {
        const path = at.slice(0, k >= 1 ? at.length : Math.max(2, Math.ceil(at.length * k)));
        on.forEach((l) => l.setOptions({ path }));
      });
    if (still) to(1);
    else this.during(900, to);
  }
  clear() {
    this.run++;
    this.layer.setMap(null);
    for (const s of [...this.ways, ...this.rings, ...this.reach]) s.setMap(null);
    for (const p of this.all()) p.el.remove();
  }
}

/** Google's own map with people, places and one way there each: the only map its places may be on. */
export function GoogleLiveMap(props: LeafletMapProps) {
  const { pins, selected, fitKey, fitTo, pad, paths, meet, still = false, night = false } = props;
  const box = useRef<HTMLDivElement | null>(null);
  const [scene, setScene] = useState<Scene | null>(null);
  const [failed, setFailed] = useState(false);
  const calls = useRef({
    press: props.onPinPress,
    zoom: props.onZoom,
    blank: props.onBlank,
    met: props.onMet,
  });
  useEffect(() => {
    calls.current = {
      press: props.onPinPress,
      zoom: props.onZoom,
      blank: props.onBlank,
      met: props.onMet,
    };
  });
  useEffect(() => {
    let live = true;
    let made: Scene | null = null;
    // Google calls this when it refuses the key or the site.
    (window as Window & { gm_authFailure?: () => void }).gm_authFailure = () =>
      live && setFailed(true);
    loadMaps().then(
      (g) => {
        if (!live || !box.current) return;
        made = new Scene(g as unknown as G, box.current, night);
        const { map } = made;
        map.addListener('zoom_changed', () => calls.current.zoom?.(Math.round(map.getZoom())));
        map.addListener('click', () => calls.current.blank?.());
        setScene(made);
      },
      () => live && setFailed(true),
    );
    return () => {
      live = false;
      made?.clear();
    };
  }, [night]);
  useEffect(() => scene?.setPins(pins, selected, (id) => calls.current.press(id)), [scene, pins, selected]); // prettier-ignore
  useEffect(() => {
    if (!scene || !fitTo?.length) return;
    loadMaps().then((g) => {
      const b = new g.LatLngBounds();
      for (const p of fitTo) b.extend({ lat: p.lat, lng: p.lng });
      scene.map.fitBounds(b, pad);
    }, () => undefined); // prettier-ignore
    // Only when asked: what is drawn may change without the map jumping.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, fitKey]);
  useEffect(() => {
    if (meet !== undefined) scene?.meet(meet, still, () => calls.current.met?.());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, meet]);
  useEffect(() => {
    if (paths) scene?.paths(paths, still);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, paths]);
  if (failed)
    return (
      props.fallback ?? (
        <Text variant="caption" style={styles.failed}>
          The map could not load. The list still works.
        </Text>
      )
    );
  return (
    <View style={[styles.map, props.style]}>
      <style>{CSS}</style>
      <div ref={box} aria-label="Map of the places" style={{ width: '100%', height: '100%' }} />
    </View>
  );
}

const styles = StyleSheet.create({
  map: { flex: 1, backgroundColor: palette.blush },
  failed: { padding: space.lg },
});
