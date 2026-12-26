import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

export const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const AVATAR_MAX_BYTES = 5 * 1024 * 1024;
export const AVATAR_SIZE = 512;

/** The type from the picker, or from the file name or data URI when the picker gives none. */
export function avatarMime(asset: { mimeType?: string | null; uri: string }): string | null {
  if (asset.mimeType) return asset.mimeType.toLowerCase();
  const data = /^data:(image\/[a-z+]+);/i.exec(asset.uri);
  if (data?.[1]) return data[1].toLowerCase();
  const ext = /\.([a-z]+)(?:\?|#|$)/i.exec(asset.uri)?.[1]?.toLowerCase();
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  return null;
}

/** Why a picked file cannot be a profile picture, or null when it can. */
export function avatarProblem(asset: {
  mimeType?: string | null;
  uri: string;
  fileSize?: number | null;
}): string | null {
  const mime = avatarMime(asset);
  if (!mime || !(AVATAR_TYPES as readonly string[]).includes(mime))
    return 'Choose a JPEG, PNG or WebP photo.';
  if (asset.fileSize != null && asset.fileSize > AVATAR_MAX_BYTES)
    return 'That photo is over 5 MB. Choose a smaller one.';
  return null;
}

/** The largest centred square in a width × height image. */
export function squareCrop(width: number, height: number) {
  const side = Math.min(width, height);
  return {
    originX: Math.round((width - side) / 2),
    originY: Math.round((height - side) / 2),
    width: side,
    height: side,
  };
}

/**
 * Lets the person pick one photo, then crops it square and re-encodes it as a 512px JPEG on the
 * device, so the upload is small and carries no location or camera metadata.
 * Returns null if they cancel; throws a readable Error for a file that cannot be used.
 */
export async function pickAvatar(): Promise<string | null> {
  const picked = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 1,
    exif: false,
  });
  const asset = picked.canceled ? null : picked.assets[0];
  if (!asset) return null;
  const problem = avatarProblem(asset);
  if (problem) throw new Error(problem);
  let ctx = ImageManipulator.manipulate(asset.uri);
  if (asset.width && asset.height && asset.width !== asset.height)
    ctx = ctx.crop(squareCrop(asset.width, asset.height));
  const image = await ctx.resize({ width: AVATAR_SIZE }).renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 });
  return saved.uri;
}
