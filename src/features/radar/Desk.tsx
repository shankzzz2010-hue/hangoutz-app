import type { RadarHow, RadarOverview, RadarSource } from '@kaki/shared';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card, ChipGroup, PillButton, Text, TextField, errorMessage, useToast } from '@/components';
import type { useRadar } from '@/lib/queries';
import { openExternalUrl } from '@/lib/share';
import { space } from '@/theme';

type Radar = ReturnType<typeof useRadar>;
const HOW: { value: RadarHow; label: string }[] = [
  { value: 'manual', label: 'A person opens it' },
  { value: 'ics', label: 'Calendar file' },
  { value: 'rss', label: 'RSS feed' },
  { value: 'jsonld', label: 'Page with event data' },
];

/** What people looked for, who our scouts are, and which sites the weekly check may read. */
export function Desk({ overview: o, radar }: { overview: RadarOverview; radar: Radar }) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const scout = (u: string, on: boolean) =>
    radar.setScout(u, on).then(
      () => {
        setName('');
        toast(on ? `${u}'s finds now come first` : 'Done');
      },
      (e) => toast(errorMessage(e)),
    );
  return (
    <>
      <Card variant="paper" contentStyle={styles.stack}>
        <Text variant="h3" accessibilityRole="header">
          People looked for these
        </Text>
        {o.missing.length ? (
          o.missing.map((m) => (
            <Text key={`${m.words}|${m.area}`}>
              {`${m.words}${m.area ? ` in ${m.area}` : ''}, ${m.times} times`}
            </Text>
          ))
        ) : (
          <Text tone="secondary">
            Nothing yet. A search shows here once it has come up empty three times. We never store
            who searched.
          </Text>
        )}
      </Card>
      <Card variant="paper" contentStyle={styles.stack}>
        <Text variant="h3" accessibilityRole="header">
          Scouts
        </Text>
        <Text tone="secondary">
          People you trust. Their finds come first, and you still check each one.
        </Text>
        {o.scouts.map((u) => (
          <View key={u} style={styles.row}>
            <Text style={styles.flex}>@{u}</Text>
            <PillButton
              label="Remove"
              accessibilityLabel={`Remove ${u} as a scout`}
              size="sm"
              variant="ghost"
              onPress={() => void scout(u, false)}
            />
          </View>
        ))}
        <TextField
          label="Their username"
          value={name}
          onChangeText={setName}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={30}
        />
        <PillButton
          label="Make them a scout"
          size="sm"
          style={styles.start}
          disabled={name.trim().length < 3}
          onPress={() => void scout(name.trim(), true)}
        />
      </Card>
      <Card variant="paper" contentStyle={styles.stack}>
        <Text variant="h3" accessibilityRole="header">
          Official pages
        </Text>
        <Text tone="secondary">
          {`${o.sources.filter((s) => s.active).length} of ${o.sources.length} are read by the weekly check. Read a site's terms before you switch it on.`}
        </Text>
        {(all ? o.sources : o.sources.slice(0, 5)).map((s) => (
          <View key={s.id} style={styles.gap}>
            <View style={styles.row}>
              <View style={styles.flex}>
                <Text variant="bodyStrong">{s.name}</Text>
                <Text variant="caption" tone="secondary">
                  {s.active
                    ? `On. ${s.last_status ?? 'Not read yet'}`
                    : (s.terms_note ?? 'Off. A person opens it.')}
                </Text>
              </View>
              <PillButton
                label={open === s.id ? 'Close' : 'Change'}
                accessibilityLabel={`${open === s.id ? 'Close' : 'Change'} ${s.name}`}
                size="sm"
                variant="ghost"
                onPress={() => setOpen(open === s.id ? null : s.id)}
              />
            </View>
            {open === s.id ? (
              <EditSource source={s} radar={radar} onDone={() => setOpen(null)} />
            ) : null}
          </View>
        ))}
        {o.sources.length > 5 ? (
          <PillButton
            label={all ? 'Show fewer' : `Show all ${o.sources.length}`}
            size="sm"
            variant="ghost"
            style={styles.start}
            onPress={() => setAll(!all)}
          />
        ) : null}
        {open === 'new' ? (
          <EditSource source={null} radar={radar} onDone={() => setOpen(null)} />
        ) : (
          <PillButton
            label="Add a page"
            size="sm"
            style={styles.start}
            onPress={() => setOpen('new')}
          />
        )}
      </Card>
    </>
  );
}

function EditSource({
  source: s,
  radar,
  onDone,
}: {
  source: RadarSource | null;
  radar: Radar;
  onDone: () => void;
}) {
  const toast = useToast();
  const [name, setName] = useState(s?.name ?? '');
  const [url, setUrl] = useState(s?.url ?? '');
  const [how, setHow] = useState<RadarHow>(s?.how ?? 'manual');
  const [note, setNote] = useState(s?.terms_note ?? '');
  const [day, setDay] = useState(s?.terms_checked_on ?? '');
  const [busy, setBusy] = useState(false);
  const readable = how !== 'manual' && /^\d{4}-\d\d-\d\d$/.test(day);
  async function save(active: boolean) {
    setBusy(true);
    try {
      await radar.saveSource({
        name: name.trim(),
        kind: s?.kind ?? 'other',
        url: url.trim(),
        how,
        active,
        terms_checked_on: day.trim() || null,
        terms_note: note.trim() || null,
      });
      toast('Saved');
      onDone();
    } catch (e) {
      toast(errorMessage(e));
      setBusy(false);
    }
  }
  return (
    <View style={styles.stack}>
      <TextField label="Name" value={name} onChangeText={setName} maxLength={120} />
      {s ? (
        <PillButton
          label="Open the page"
          size="sm"
          variant="ghost"
          style={styles.start}
          onPress={() => openExternalUrl(s.url)}
        />
      ) : (
        <TextField
          label="Address"
          value={url}
          onChangeText={setUrl}
          autoCapitalize="none"
          maxLength={500}
          hint="Starts with https://"
        />
      )}
      <ChipGroup
        options={HOW}
        selected={[how]}
        multiple={false}
        wrap
        onChange={(v) => v[0] && setHow(v[0])}
        accessibilityLabel="How it is read"
      />
      <TextField
        label="Day you read their terms"
        value={day}
        onChangeText={setDay}
        maxLength={10}
        hint="2027-01-31"
      />
      <TextField
        label="What the terms and robots.txt say"
        value={note}
        onChangeText={setNote}
        maxLength={300}
      />
      <View style={styles.row}>
        <PillButton label="Save, off" size="sm" loading={busy} onPress={() => void save(false)} />
        <PillButton
          label="Save, read weekly"
          size="sm"
          variant="signal"
          disabled={!readable || busy}
          onPress={() => void save(true)}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.sm },
  gap: { gap: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  flex: { flex: 1 },
  start: { alignSelf: 'flex-start' },
});
