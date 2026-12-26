'use client';
import type { DuplicateCandidate, ListingStatus, OpportunityType } from '@kaki/shared';

import { sb } from './supabase';

/** One listing as admin_listings() returns it: the table row minus created_by, plus counts. */
export type AdminListing = {
  id: string;
  slug: string;
  title: string;
  type: OpportunityType;
  category: string;
  description: string;
  organisation_id: string | null;
  organisation_name: string | null;
  organisation_verified: boolean | null;
  organiser_name: string;
  location_name: string | null;
  address: string | null;
  area: string | null;
  postal_code: string | null;
  lat: number | null;
  lng: number | null;
  nearest_mrt: string | null;
  is_online: boolean;
  starts_at: string | null;
  ends_at: string | null;
  registration_opens_at: string | null;
  registration_deadline: string | null;
  price_type: string | null;
  price_min: number | null;
  price_max: number | null;
  external_registration_url: string | null;
  external_information_url: string | null;
  eligibility_description: string | null;
  minimum_age: number | null;
  maximum_age: number | null;
  commitment_type: string | null;
  commitment_description: string | null;
  required_skills: string[];
  tags: string[];
  image_path: string | null;
  image_credit: string | null;
  status: ListingStatus;
  rejection_reason: string | null;
  source_type: 'organiser' | 'admin' | 'community' | 'external';
  source_url: string | null;
  is_sample: boolean;
  verified_at: string | null;
  created_at: string;
  updated_at: string;
  published_at: string | null;
  open_reports: number;
};

export const LISTING_IMAGE_BUCKET = 'listing-images';

export function listingImageUrl(path: string | null): string | null {
  return path ? sb.storage.from(LISTING_IMAGE_BUCKET).getPublicUrl(path).data.publicUrl : null;
}

export async function loadListings(status?: ListingStatus | null): Promise<AdminListing[]> {
  const { data, error } = await sb.rpc('admin_listings', { p_status: status ?? null });
  if (error) throw new Error(error.message);
  return (data ?? []) as AdminListing[];
}

export async function loadListing(id: string): Promise<AdminListing | null> {
  const { data, error } = await sb.rpc('admin_listing', { p_id: id });
  if (error) throw new Error(error.message);
  return (data ?? null) as AdminListing | null;
}

export type ModerationAction = 'publish' | 'reject' | 'cancel' | 'archive' | 'restore' | 'checked';

export async function moderate(id: string, action: ModerationAction, reason?: string) {
  const { error } = await sb.rpc('moderate_listing', {
    p_id: id,
    p_action: action,
    p_reason: reason ?? null,
  });
  if (error) throw new Error(error.message);
}

export const toCandidate = (l: AdminListing): DuplicateCandidate & { id: string } => ({
  id: l.id,
  title: l.title,
  startsAt: l.starts_at,
  registrationUrl: l.external_registration_url,
  infoUrl: l.external_information_url,
  sourceUrl: l.source_url,
});

/** ISO timestamp <-> the value of an <input type="datetime-local">, both in Singapore time. */
export function isoToLocal(iso: string | null): string {
  if (!iso) return '';
  return new Date(Date.parse(iso) + 8 * 3_600_000).toISOString().slice(0, 16);
}
export function localToIso(local: string): string | null {
  return local ? `${local}:00+08:00` : null;
}

export function sgDateTime(iso: string | null): string {
  if (!iso) return '';
  return isoToLocal(iso).replace('T', ' ');
}
