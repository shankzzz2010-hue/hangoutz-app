import { useState } from 'react';

import { errorMessage, useToast } from '@/components';

import { checkPhoto } from './photoCheck';
import { pickPlacePhoto } from './placePhoto';

export type ReadyPhoto = { full: string; thumb: string; doubt: boolean };

/**
 * Picks one photo, redraws it and looks at it on their own device (nothing is uploaded yet). Null
 * when they change their mind, or it can't go up.
 */
export function useAddPhoto() {
  const toast = useToast();
  /** What is happening, for the button. */
  const [stage, setStage] = useState<string | null>(null);
  const pick = async (): Promise<ReadyPhoto | null> => {
    setStage('Getting it ready…');
    try {
      const picked = await pickPlacePhoto();
      if (!picked) return null;
      setStage('Checking it…');
      const verdict = await checkPhoto(picked.thumb);
      if (verdict === 'no') {
        toast('That photo cannot go up. Photos here must be fine for everyone, including kids.');
        return null;
      }
      return { ...picked, doubt: verdict === 'unsure' };
    } catch (e) {
      toast(errorMessage(e));
      return null;
    } finally {
      setStage(null);
    }
  };
  const add = async (put: (photo: ReadyPhoto) => Promise<unknown>) => {
    const photo = await pick();
    if (!photo) return;
    setStage('Adding it…');
    try {
      await put(photo);
      toast(
        photo.doubt
          ? 'Thank you. Someone will look at it before it shows.'
          : 'Your photo is up. Thank you!',
      );
    } catch (e) {
      toast(errorMessage(e));
    } finally {
      setStage(null);
    }
  };
  return { stage, pick, add };
}
