/**
 * How people reach whoever runs Hangoutz, in one place. The contact page always works. Once there is
 * a public email address (never a private one), put it here and every legal page shows it too.
 */
export const CONTACT_EMAIL: string | null = null;
export const CONTACT_PATH = '/legal/contact' as const;
export const contactWords = CONTACT_EMAIL
  ? `the Contact us page or ${CONTACT_EMAIL}`
  : 'the Contact us page';
