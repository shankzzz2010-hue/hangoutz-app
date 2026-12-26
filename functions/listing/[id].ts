import { isId, page, rows, type Ctx } from '../_lib/preview';

type Row = {
  title: string;
  description: string;
  starts_at: string | null;
  ends_at: string | null;
  location_name: string | null;
  image_path: string | null;
  image_representative: boolean;
};

export const onRequestGet = (ctx: Ctx) =>
  page(ctx, async (db) => {
    const { id } = ctx.params;
    if (!isId(id)) return null;
    const [l] = await rows<Row>(
      db,
      `opportunities?id=eq.${id}&select=title,description,starts_at,ends_at,location_name,image_path,image_representative`,
    );
    if (!l) return null;
    const date = (iso: string) =>
      new Date(iso).toLocaleDateString('en-GB', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        timeZone: 'Asia/Singapore',
      });
    const started = !!l.starts_at && Date.parse(l.starts_at) < Date.now();
    const day = l.starts_at && (started && l.ends_at ? `Until ${date(l.ends_at)}` : date(l.starts_at)); // prettier-ignore
    return {
      title: l.title,
      line: [[day, l.location_name].filter(Boolean).join(', '), l.description]
        .filter(Boolean)
        .join('. '),
      image:
        l.image_path && !l.image_representative
          ? `${db.url}/storage/v1/object/public/listing-images/${l.image_path}`
          : null,
    };
  });
