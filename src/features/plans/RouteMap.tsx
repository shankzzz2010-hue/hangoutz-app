import { aiPlanner } from '@kaki/shared';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import {
  BottomSheet,
  Bus,
  Car,
  ChevronRight,
  Footprints,
  Navigation,
  PillButton,
  Text,
  TrainFront,
} from '@/components';
import { GOOGLE_MAP_READY, GoogleRouteMap } from '@/features/map/GoogleRouteMap';
import { LeafletMap } from '@/features/map/LeafletMap';
import type { MapPin } from '@/features/map/mapHtml';
import { openTrip } from '@/features/map/openMap';
import { radius, space, useTheme } from '@/theme';

type Pt = { lat: number; lng: number };
export type RouteStop = Pt & { id: string; name: string };

/**
 * A plan's map: numbered stops, and the real path of each journey where the routing service gave
 * one (walking dotted, bus and MRT solid). Google's place data is shown only on Google's own map,
 * so without the browser map key a plan that has it shows its links instead.
 */
export function RouteMap(props: {
  stops: readonly RouteStop[];
  legs: readonly aiPlanner.Leg[];
  start?: (Pt & { label: string }) | null;
  google?: boolean;
  loading?: boolean;
  onStop?: (id: string) => void;
  /** The plan page's small map: 200 px at most, and the full one behind "View route". */
  small?: boolean;
}) {
  const { stops, legs, start, google = false } = props;
  const theme = useTheme();
  const [full, setFull] = useState(false);
  const pins = useMemo<MapPin[]>(
    () => [
      ...(start
        ? [
            {
              id: 'start',
              lat: start.lat,
              lng: start.lng,
              label: `Start: ${start.label}`,
              count: 0,
              kind: 'listing' as const,
              glyph: 'S',
              tag: 'Start',
            },
          ]
        : []),
      ...stops.map((s, i) => ({
        id: s.id,
        lat: s.lat,
        lng: s.lng,
        label: `${i + 1}. ${s.name}`,
        count: 0,
        number: i + 1,
        tag: s.name,
      })),
    ],
    [stops, start],
  );
  const { height } = useWindowDimensions();
  const lines = useMemo(() => aiPlanner.linesFor(legs), [legs]);
  if (!pins.length) return null;
  const missing = legs.filter((l) => !l.segments?.length && !/same mall/i.test(l.note)).length;
  const show = !google || GOOGLE_MAP_READY;
  const map = {
    pins,
    lines,
    selected: null,
    focus: null,
    me: null,
    onPinPress: (id: string) => props.onStop?.(id),
    // The small map is a picture that opens the full one, so its own zoom buttons go.
    ...(props.small ? { controls: false } : {}),
    fitKey: `${pins.map((p) => `${p.id}@${p.lat}`).join('|')}/${lines.length}`,
  };
  const drawn = GOOGLE_MAP_READY ? (
    <GoogleRouteMap {...map} fallback={google ? undefined : <LeafletMap {...map} />} />
  ) : (
    <LeafletMap {...map} />
  );
  if (props.small) {
    if (!show) return null;
    return (
      <View style={[styles.small, { borderColor: theme.colors.line }]}>
        {drawn}
        {/* The whole small map opens the full one, except the strip with the map's own credits. */}
        <Pressable
          style={styles.cover}
          onPress={() => setFull(true)}
          accessible={false}
          importantForAccessibility="no"
          tabIndex={-1}
          aria-hidden
        />
        <PillButton
          size="sm"
          variant="paper"
          iconRight={ChevronRight}
          label="View route"
          accessibilityLabel="View route on a full map"
          onPress={() => setFull(true)}
          style={styles.view}
        />
        <BottomSheet visible={full} onClose={() => setFull(false)} title="Your route">
          <RouteMap {...props} small={false} />
        </BottomSheet>
      </View>
    );
  }
  return (
    <View style={styles.gap}>
      {show ? (
        <View style={[styles.map, { height: Math.max(320, height * 0.55) }]}>{drawn}</View>
      ) : null}
      <Text variant="caption" tone="secondary">
        {lines.length
          ? `Dotted: walking. Solid: bus or MRT.${missing ? ' A journey with no line has no route yet, so only its stops are shown.' : ''}`
          : props.loading
            ? 'Finding the routes between your stops…'
            : stops.length > 1
              ? 'Stops only: no route came back, or the stops are in the same mall. Google Maps has directions.'
              : 'One stop.'}
      </Text>
      {pins.length ? (
        <PillButton
          size="sm"
          variant="ghost"
          iconLeft={Navigation}
          label="Directions on Google Maps"
          accessibilityLabel="Directions for the whole day on Google Maps"
          onPress={() => openTrip({ title: 'Your day', points: pins, by: 'walk' })}
          style={styles.start}
        />
      ) : null}
    </View>
  );
}

const STEP_ICON = { walk: Footprints, bus: Bus, mrt: TrainFront, drive: Car } as const;

/** One journey: each part of the same route the map draws, and a link to directions. */
export function LegSteps({
  leg,
  ends,
  source,
}: {
  leg: aiPlanner.Leg;
  ends: { from: Pt; to: Pt } | null;
  source: string;
}) {
  const theme = useTheme();
  const steps = leg.segments ?? [];
  const Icon = STEP_ICON[leg.mode === 'walk' ? 'walk' : leg.mode === 'drive' ? 'drive' : 'bus'];
  return (
    <View style={[styles.leg, { borderColor: theme.colors.line }]}>
      {steps.length > 1 ? (
        <>
          <Text variant="caption" style={styles.bold}>{`About ${leg.minutes} min`}</Text>
          {steps.map((s, i) => {
            const StepIcon = STEP_ICON[s.mode];
            return (
              <View key={i} style={styles.row}>
                <StepIcon size={14} color={aiPlanner.segmentColor(s)} />
                <Text variant="caption" tone="secondary" style={styles.flex}>
                  {aiPlanner.segmentText(s)}
                </Text>
              </View>
            );
          })}
        </>
      ) : (
        <View style={styles.row}>
          <Icon size={14} color={theme.colors.onBackgroundMuted} />
          <Text variant="caption" tone="secondary" style={styles.flex}>
            {leg.note || `About ${leg.minutes} min`}
          </Text>
        </View>
      )}
      <View style={styles.row}>
        <Text variant="caption" tone="secondary">
          {source}
        </Text>
        {ends && !/same mall/i.test(leg.note) ? (
          <Pressable
            accessibilityRole="link"
            accessibilityLabel="Directions for this journey in Google Maps"
            hitSlop={12}
            onPress={() =>
              openTrip({ title: 'Directions', points: [ends.from, ends.to], by: leg.mode })
            }
          >
            <Text variant="caption" style={styles.link}>
              Directions on Google Maps
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.sm },
  small: { height: 200, borderRadius: radius.card, overflow: 'hidden', borderWidth: 1 },
  cover: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 28, zIndex: 500 },
  view: { position: 'absolute', top: space.sm, right: space.sm, zIndex: 501 },
  map: { borderRadius: radius.card, overflow: 'hidden' },
  start: { alignSelf: 'flex-start' },
  leg: {
    gap: 2,
    marginLeft: space.lg,
    paddingLeft: space.md,
    borderLeftWidth: 2,
    paddingVertical: space.xs,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs, flexWrap: 'wrap' },
  flex: { flex: 1, minWidth: 0 },
  bold: { fontWeight: '600' },
  link: { textDecorationLine: 'underline' },
});
