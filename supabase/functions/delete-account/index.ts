// delete-account: removes the person's uploaded files, then the auth user; every table
// cascades from profiles, and votes on other people's plans become "Former member" (trigger).
// Apple guideline 5.1.1(v).
import { handler, HttpError, requireUser, serviceClient } from '../_shared/http.ts';

Deno.serve(
  handler(async (req) => {
    const userId = await requireUser(req);
    const sb = serviceClient();
    // Profile pictures live in avatars/<user id>/ (migration 20261224000001). Storage does not
    // cascade from the auth user, so they are removed first.
    const { data: files, error: listError } = await sb.storage.from('avatars').list(userId, {
      limit: 100,
    });
    if (listError && !/not found/i.test(listError.message)) {
      console.error('delete-account list', listError.message);
      throw new HttpError(500, 'Could not delete your account. Please try again.');
    }
    if (files?.length) {
      const { error: removeError } = await sb.storage
        .from('avatars')
        .remove(files.map((f) => `${userId}/${f.name}`));
      if (removeError) {
        console.error('delete-account remove', removeError.message);
        throw new HttpError(500, 'Could not delete your account. Please try again.');
      }
    }
    const { error } = await sb.auth.admin.deleteUser(userId);
    if (error) {
      console.error('delete-account', error.message);
      throw new HttpError(500, 'Could not delete your account. Please try again.');
    }
    return { deleted: true };
  }),
);
