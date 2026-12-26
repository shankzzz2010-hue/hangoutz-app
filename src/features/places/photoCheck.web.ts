import type { PhotoVerdict } from './photoCheck';

export type { PhotoVerdict };

/** Above these the picture is refused, or kept back until someone at Hangoutz has looked. */
const REFUSE = 0.8;
const DOUBT = 0.3;
const SEXY_DOUBT = 0.6;

export function verdictOf(p: readonly { className: string; probability: number }[]): PhotoVerdict {
  const of = (name: string) => p.find((x) => x.className === name)?.probability ?? 0;
  const explicit = of('Porn') + of('Hentai');
  if (explicit >= REFUSE) return 'no';
  return explicit >= DOUBT || of('Sexy') >= SEXY_DOUBT ? 'unsure' : 'fine';
}

/**
 * Looks at the picture on this device, before anything is sent (ADR-077). The model (nsfwjs, MIT)
 * is a few megabytes and is fetched from our own site the first time somebody adds a photo. If it
 * cannot run here, the photo waits for a person instead.
 */
export async function checkPhoto(uri: string): Promise<PhotoVerdict> {
  try {
    const [{ load }, { MobileNetV2Model }] = await Promise.all([
      import('nsfwjs/core'),
      import('nsfwjs/models/mobilenet_v2'),
    ]);
    const model = await load('MobileNetV2', { modelDefinitions: [MobileNetV2Model] });
    const img = new window.Image();
    img.src = uri;
    await img.decode();
    return verdictOf(await model.classify(img));
  } catch {
    return 'unsure';
  }
}
