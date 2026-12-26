-- Fix: contains_profanity() runs as the caller and calls profanity_words(), which
-- 20261219000003 had revoked from API roles, so every filtered write by a signed-in user failed
-- with "permission denied for function profanity_words" (new profiles included). It is a pure
-- text function with nothing to protect, so the API roles may run it.
grant execute on function public.profanity_words(text) to anon, authenticated;
