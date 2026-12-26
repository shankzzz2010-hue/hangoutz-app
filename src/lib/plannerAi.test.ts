import { onRequestPost } from '../../functions/api/planner-ai';

const ask = (body: unknown, secret = 's3cret', env: object = {}) => {
  const run = jest.fn(() => Promise.resolve({ response: { stops: [] }, usage: { prompt_tokens: 5, completion_tokens: 2 } })); // prettier-ignore
  const request = { headers: { get: () => `Bearer ${secret}` }, json: () => Promise.resolve(body) };
  return {
    run,
    res: onRequestPost({ request: request as unknown as Request, env: { AI: { run }, PLANNER_AI_SECRET: 's3cret', ...env } }), // prettier-ignore
  };
};
const good = { model: '@cf/zai-org/glm-4.7-flash', system: 's', user: 'u', schema: {}, maxTokens: 9999 }; // prettier-ignore

describe('the door to the AI reader', () => {
  it('answers only the holder of the secret, and nobody when there is none', async () => {
    for (const [secret, env] of [
      ['wrong', {}],
      ['', {}],
      ['', { PLANNER_AI_SECRET: '' }],
      ['undefined', { PLANNER_AI_SECRET: undefined }],
      ['s3cret', { AI: undefined }],
    ] as const) {
      const a = ask(good, secret, env);
      expect((await a.res).status).toBe(404);
      expect(a.run).not.toHaveBeenCalled();
    }
  });
  it('runs only the compared models, with a limit on length', async () => {
    const a = ask(good);
    expect(await (await a.res).json()).toEqual({ text: '{"stops":[]}', tokensIn: 5, tokensOut: 2 });
    expect(a.run).toHaveBeenCalledWith(good.model, expect.objectContaining({ max_tokens: 1200 }));
    expect((await ask({ ...good, model: '@cf/other' }).res).status).toBe(400);
    expect((await ask({ ...good, user: 'x'.repeat(9000) }).res).status).toBe(413);
  });
});
