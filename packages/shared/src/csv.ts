/**
 * places.csv format, shared by the seed builder, `pnpm seed:geocode` and the admin CSV import.
 * RFC 4180 quoting; arrays as `{a,b}`; opening hours as JSON.
 */
import { placeRowSchema, type PlaceRow } from './schemas.ts';

export const PLACE_CSV_COLUMNS = [
  'id',
  'name',
  'slug',
  'category',
  'description',
  'address',
  'postal_code',
  'area',
  'region',
  'lat',
  'lng',
  'nearest_mrt',
  'walk_minutes',
  'price_band',
  'tags',
  'indoor',
  'opening_hours',
  'photo_path',
  'photo_credit',
  'google_place_id',
  'status',
  'last_verified_at',
] as const;

type CsvValue = string | number | boolean | null | undefined;

function cell(v: CsvValue): string {
  if (v === null || v === undefined) return '';
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

export function toCsv(rows: readonly (readonly CsvValue[])[]): string {
  return rows.map((r) => r.map(cell).join(',')).join('\n') + '\n';
}

/** Parses RFC 4180 CSV (quoted fields, escaped quotes, newlines inside quotes, CRLF). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const src = text.replace(/^﻿/, '');
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!;
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"' && field === '') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((f) => f.trim() !== ''));
}

type PlaceLike = Partial<Record<(typeof PLACE_CSV_COLUMNS)[number], unknown>>;

export function placeToCsvRow(p: PlaceLike): CsvValue[] {
  return PLACE_CSV_COLUMNS.map((col) => {
    const v = p[col];
    if (Array.isArray(v)) return `{${v.join(',')}}`;
    if (v && typeof v === 'object') return JSON.stringify(v);
    return v as CsvValue;
  });
}

export type ParsedPlaceRow = { line: number; id: string | null; row: PlaceRow };
export type CsvRowError = { line: number; message: string };

/** Header-driven: columns may be in any order and unknown columns are ignored. */
export function parsePlacesCsv(text: string): { rows: ParsedPlaceRow[]; errors: CsvRowError[] } {
  const [header, ...body] = parseCsv(text);
  const errors: CsvRowError[] = [];
  const rows: ParsedPlaceRow[] = [];
  if (!header) return { rows, errors: [{ line: 1, message: 'The file is empty' }] };
  const idx = new Map(header.map((h, i) => [h.trim().toLowerCase(), i]));
  for (const required of ['name', 'slug', 'category', 'description', 'address', 'area']) {
    if (!idx.has(required)) errors.push({ line: 1, message: `Missing column "${required}"` });
  }
  if (errors.length) return { rows, errors };

  body.forEach((cells, i) => {
    const line = i + 2;
    const get = (col: string) => {
      const j = idx.get(col);
      const v = j === undefined ? '' : (cells[j] ?? '').trim();
      return v === '' ? null : v;
    };
    const num = (col: string) => {
      const v = get(col);
      return v === null ? null : Number(v);
    };
    const list = (col: string) =>
      (get(col) ?? '')
        .replace(/^\{|\}$/g, '')
        .split(/[,;|]/)
        .map((s) => s.trim())
        .filter(Boolean);
    let hours: unknown = null;
    try {
      hours = get('opening_hours') ? JSON.parse(get('opening_hours')!) : null;
    } catch {
      errors.push({ line, message: 'opening_hours is not valid JSON' });
      return;
    }
    const result = placeRowSchema.safeParse({
      name: get('name'),
      slug: get('slug'),
      category: get('category'),
      description: get('description'),
      address: get('address'),
      postal_code: get('postal_code'),
      area: get('area'),
      region: get('region') ?? 'west',
      lat: num('lat'),
      lng: num('lng'),
      nearest_mrt: get('nearest_mrt'),
      walk_minutes: num('walk_minutes'),
      price_band: num('price_band') ?? 1,
      tags: list('tags'),
      indoor: ['true', 'yes', '1', 't'].includes((get('indoor') ?? '').toLowerCase()),
      opening_hours: hours,
      photo_path: get('photo_path'),
      photo_credit: get('photo_credit'),
      google_place_id: get('google_place_id'),
      status: get('status') ?? 'hidden',
      last_verified_at: get('last_verified_at'),
    });
    if (!result.success) {
      const issue = result.error.issues[0];
      errors.push({ line, message: `${issue?.path.join('.') || 'row'}: ${issue?.message}` });
      return;
    }
    rows.push({ line, id: get('id'), row: result.data });
  });
  return { rows, errors };
}
