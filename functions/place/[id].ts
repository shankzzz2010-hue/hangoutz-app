import { isId, page, rows, type Ctx } from '../_lib/preview';

type Row = {
  name: string;
  description: string;
  area: string | null;
  photo_path: string | null;
  photo_representative: boolean;
};

export const onRequestGet = (ctx: Ctx) =>
  page(ctx, async (db) => {
    const { id } = ctx.params;
    if (!isId(id)) return null;
    const [p] = await rows<Row>(
      db,
      `places?id=eq.${id}&select=name,description,area,photo_path,photo_representative`,
    );
    if (!p) return null;
    return {
      title: p.name,
      line: [p.area, p.description].filter(Boolean).join('. '),
      // A photo of a similar place would pass for this one here, where nothing can label it.
      image:
        p.photo_path && !p.photo_representative
          ? `${db.url}/storage/v1/object/public/place-photos/${p.photo_path}`
          : null,
    };
  });
