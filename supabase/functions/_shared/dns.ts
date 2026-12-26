/** Every address behind a name, from the platform's own lookup. An error means "do not fetch". */
export const resolve = async (host: string): Promise<string[]> => {
  const [a, aaaa] = await Promise.all([
    Deno.resolveDns(host, 'A').catch(() => [] as string[]),
    Deno.resolveDns(host, 'AAAA').catch(() => [] as string[]),
  ]);
  return [...a, ...aaaa];
};
