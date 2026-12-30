import { useEffect, useRef } from 'react';

import type { LeafletMapProps } from './LeafletMap.types';
import type { FromMap, ToMap } from './mapHtml';

/**
 * Keeps the page in sync with props. Messages wait until the page says it is ready, then
 * the latest pins / focus / position are replayed.
 */
export function useMapBridge(post: (m: ToMap) => void, props: LeafletMapProps) {
  const ready = useRef(false);
  const { pins, selected, focus, me, onPinPress, fitKey, lines, onDrop } = props;
  const { fitTo, pad, onZoom, paths, meet, still = false } = props;
  const canDrop = !!onDrop;
  const latest = useRef({
    pins,
    selected,
    focus,
    me,
    fitKey,
    lines,
    canDrop,
    fitTo,
    pad,
    paths,
    meet,
    still,
  });
  const fitted = useRef<string | undefined>(undefined);
  useEffect(() => {
    latest.current = {
      pins,
      selected,
      focus,
      me,
      fitKey,
      lines,
      canDrop,
      fitTo,
      pad,
      paths,
      meet,
      still,
    };
  });

  /** Zoom to show every pin, once per fitKey (a new mode or filter), after pins arrive. */
  const fit = () => {
    const l = latest.current;
    if (l.fitKey !== undefined && l.fitKey !== fitted.current && l.pins.length > 0) {
      fitted.current = l.fitKey;
      post(
        l.fitTo
          ? { type: 'fit', points: [...l.fitTo], ...(l.pad ? { pad: l.pad } : {}) }
          : { type: 'fit' },
      );
    }
  };
  const flush = () => {
    const l = latest.current;
    post({ type: 'pins', pins: l.pins, selected: l.selected, lines: l.lines });
    fit();
    // A focus sent before the map was ready was dropped; replay it, after any fit.
    if (l.focus) post({ type: 'focus', ...l.focus, pad: l.pad });
    if (l.me) post({ type: 'me', ...l.me });
    if (l.canDrop) post({ type: 'drop', on: true });
    if (l.meet) post({ type: 'meet', meet: l.meet, still: l.still });
    if (l.paths) post({ type: 'paths', paths: l.paths, still: l.still });
  };

  useEffect(() => {
    if (!ready.current) return;
    post({ type: 'pins', pins, selected, lines });
    fit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pins, selected, fitKey, lines]);
  useEffect(() => {
    if (ready.current && focus) post({ type: 'focus', ...focus, pad: latest.current.pad });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus]);
  useEffect(() => {
    if (ready.current && me) post({ type: 'me', ...me });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me]);

  useEffect(() => {
    if (ready.current && meet !== undefined) post({ type: 'meet', meet, still });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meet]);
  useEffect(() => {
    if (ready.current && paths) post({ type: 'paths', paths, still });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paths]);

  useEffect(() => {
    if (ready.current) post({ type: 'drop', on: canDrop });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canDrop]);

  return (raw: string) => {
    let m: FromMap;
    try {
      m = JSON.parse(raw) as FromMap;
    } catch {
      return;
    }
    if (m.type === 'ready') {
      ready.current = true;
      flush();
    } else if (m.type === 'pin') {
      onPinPress(m.id);
    } else if (m.type === 'blank') {
      props.onBlank?.();
    } else if (m.type === 'met') {
      props.onMet?.();
    } else if (m.type === 'view') {
      onZoom?.(m.zoom, m.box);
    } else if (m.type === 'drop') {
      onDrop?.({ lat: m.lat, lng: m.lng });
    }
  };
}
