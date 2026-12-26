import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { AVATAR_TYPES, avatarMime } from '@/features/profile/avatarImage';

const MAX_BYTES = 15 * 1024 * 1024;
const FULL = 1280;
const THUMB = 640;

/** The long side at most `max`, never enlarged. */
export function fitWithin(width: number, height: number, max: number) {
  if (Math.max(width, height) <= max) return { width, height };
  return width >= height
    ? { width: max, height: Math.round((height * max) / width) }
    : { width: Math.round((width * max) / height), height: max };
}

async function redraw(uri: string, size: { width: number; height: number }) {
  const image = await ImageManipulator.manipulate(uri).resize(size).renderAsync();
  return (await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.82 })).uri;
}

/**
 * One photo from their library, redrawn at two sizes on the device. Redrawing drops everything
 * hidden in the file, such as where and when it was taken. Null if they change their mind.
 */
export async function pickPlacePhoto(): Promise<{ full: string; thumb: string } | null> {
  const picked = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 1,
    exif: false,
  });
  const a = picked.canceled ? null : picked.assets[0];
  if (!a) return null;
  if (!(AVATAR_TYPES as readonly (string | null)[]).includes(avatarMime(a)))
    throw new Error('Choose a JPEG, PNG or WebP photo.');
  if (a.fileSize != null && a.fileSize > MAX_BYTES)
    throw new Error('That photo is over 15 MB. Choose a smaller one.');
  if (Math.min(a.width, a.height) < 400)
    throw new Error('That photo is too small to look good. Choose a bigger one.');
  return {
    full: await redraw(a.uri, fitWithin(a.width, a.height, FULL)),
    thumb: await redraw(a.uri, fitWithin(a.width, a.height, THUMB)),
  };
}
