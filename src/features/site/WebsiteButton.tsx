import { useState } from 'react';

import { ExternalLink, PillButton, useToast } from '@/components';
import { openMap } from '@/features/map/openMap';
import { backend } from '@/lib/backend';

import { openSite } from './openSite';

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
 * the one Google knows, asked live and never kept. With none of them, its card on Google Maps.
 */
export function WebsiteButton({ place, label = 'Website' }: { place: HasSite; label?: string }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    const url =
      place.website ??
      (await backend.places.siteOf(place).catch(() => null)) ??
      (await backend.places.googleSite(place.id).catch(() => null));
    setBusy(false);
    if (url) return openSite(url, place.name);
    toast('I don’t know of a website for this one, so here it is on Google Maps.');
    openMap(place);
  };
  return (
    <PillButton
      size="sm"
      variant="ghost"
      iconLeft={ExternalLink}
      label={busy ? 'Finding it…' : label}
      accessibilityLabel={`Website of ${place.name}`}
      disabled={busy}
      onPress={() => void go()}
    />
  );
}
