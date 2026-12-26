export type PhotoVerdict = 'fine' | 'unsure' | 'no';

/** On a phone app the picture checker does not run yet, so a person looks before anyone else does. */
export async function checkPhoto(_uri: string): Promise<PhotoVerdict> {
  return 'unsure';
}
