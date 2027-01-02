import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { ExternalLink, PillButton } from '@/components';
import { backend } from '@/lib/backend';

import { canShow, openSite } from './openSite';

export type HasSite = {
  id: string;
  name: string;
  website?: string | null;
  address?: string | null;
  area?: string | null;
  lat?: number | null;
  lng?: number | null;
};

/**
 * The website of any place, inside Hangoutz (ADR-111): its own; else the one its business has; else
 * the one Google knows, asked live and never kept. With none of them it says so.
 */
export function WebsiteButton({ place, label = 'Website' }: { place: HasSite; label?: string }) {
  const [busy, setBusy] = useState(false);
  const [none, setNone] = useState(false);
  // Asked ahead, so a site that refuses opens its window on the tap itself and is not blocked.
  const own = place.website;
  useEffect(() => {
    if (own && Platform.OS === 'web') void canShow(own);
  }, [own]);
  const go = async () => {
    setBusy(true);
    const url =
      place.website ??
      (await backend.places.siteOf(place).catch(() => null)) ??
      (await backend.places.googleSite(place.id).catch(() => null));
    setBusy(false);
    if (url) return openSite(url, place.name);
    setNone(true);
  };
  return (
    <PillButton
      size="sm"
      variant="ghost"
      iconLeft={ExternalLink}
      label={busy ? 'Finding it…' : none ? 'Website not found' : label}
      accessibilityLabel={none ? `Website of ${place.name} not found` : `Website of ${place.name}`}
      disabled={busy || none}
      onPress={() => void go()}
    />
  );
}
