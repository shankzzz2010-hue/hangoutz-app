import type { ProjectSubmission } from '@kaki/shared';

import { createDemoBackend, DEMO_CODE } from '../demo';

const FOOD = '5a000000-0000-4000-8000-000000000006'; // run by an adult demo person
const ZINE = '5a000000-0000-4000-8000-000000000015'; // run by a 15-year-old demo person
const OWN = '5a000000-0000-4000-8000-000000000099'; // the SAMPLE project "you" run

async function signedIn(age: number) {
  const b = createDemoBackend(() => null);
  await b.auth.sendCode('a@b.co');
  await b.auth.verifyCode('a@b.co', DEMO_CODE);
  // Demo state persists between tests; deleting the account starts it fresh.
  await b.auth.deleteAccount();
  await b.auth.sendCode('a@b.co');
  await b.auth.verifyCode('a@b.co', DEMO_CODE);
  await b.profiles.setBasics({
    birthYear: new Date().getFullYear() - age,
    gender: null,
    homeArea: null,
  });
  return b;
}

const project: ProjectSubmission = {
  title: 'Rooftop garden',
  category: 'environment',
  description: 'Turning an empty rooftop into a shared vegetable garden.',
  mission: null,
  organiserName: 'Our block',
  stage: 'starting',
  isOnline: true,
  locationName: null,
  address: null,
  area: null,
  lat: null,
  lng: null,
  startsAt: null,
  endsAt: null,
  commitmentType: 'recurring',
  commitmentDescription: 'Saturday mornings',
  skills: ['Gardening'],
  minimumAge: 13,
  infoUrl: null,
  howToApply: null,
  nextSteps: 'Meet us at the lift lobby on Saturday at 9.',
  roles: [
    { title: 'Planter', description: null, skills: ['Gardening'], commitment: null, slots: 2 },
  ],
};

describe('demo projects', () => {
  it('an adult applies to an adult’s project, once, and the tracker says applied', async () => {
    const b = await signedIn(25);
    const p = await b.projects.get(FOOD);
    expect(p?.applyBlock).toBeNull();
    expect(p?.nextSteps).toBeNull();
    await b.projects.apply(FOOD, { roleId: p!.roles[0]!.id, message: 'I can do Thursdays.' });
    expect((await b.projects.get(FOOD))?.applyBlock).toBe('already_applied');
    await expect(
      b.projects.apply(FOOD, { roleId: null, message: 'Applying again now' }),
    ).rejects.toThrow();
    expect((await b.listings.myActivity()).get(FOOD)?.state).toBe('applied');
    const mine = await b.projects.myApplications();
    expect(mine.find((a) => a.projectId === FOOD)?.status).toBe('submitted');
  });

  it('keeps teens and adults apart', async () => {
    const adult = await signedIn(25);
    expect((await adult.projects.get(ZINE))?.applyBlock).toBe('age_band');
    await expect(
      adult.projects.apply(ZINE, { roleId: null, message: 'I would like to help out.' }),
    ).rejects.toThrow(/same age group/);
    const teen = await signedIn(15);
    expect((await teen.projects.get(ZINE))?.applyBlock).toBeNull();
    expect((await teen.projects.get(FOOD))?.applyBlock).toBe('age_band');
  });

  it('the team sees applicants, accepts one, and the role fills', async () => {
    const b = await signedIn(25);
    const p = await b.projects.get(OWN);
    expect(p?.canManage).toBe(true);
    expect(p?.applyBlock).toBe('own_project');
    const list = await b.projects.applicants(OWN);
    expect(list.map((a) => a.displayName).sort()).toEqual(['Hwee Tsin', 'Priya']);
    // Only these fields about an applicant, nothing else.
    expect(Object.keys(list[0]!).sort()).toEqual(
      [
        'createdAt',
        'displayName',
        'id',
        'isUnder18',
        'message',
        'roleId',
        'roleTitle',
        'status',
        'username',
      ].sort(),
    );
    const builder = list.find((a) => a.roleTitle === 'Shelf builder')!;
    await b.projects.decide(builder.id, 'accepted');
    const after = await b.projects.get(OWN);
    expect(after?.roles.find((r) => r.title === 'Shelf builder')?.isOpen).toBe(false);
    expect((await b.projects.mine()).find((x) => x.id === OWN)?.pendingApplications).toBe(1);
  });

  it('a teen running nothing sees no adult applicants on the sample project', async () => {
    const b = await signedIn(15);
    expect(await b.projects.applicants(OWN)).toEqual([]);
  });

  it('a new project waits for review and cannot take applications yet', async () => {
    const b = await signedIn(25);
    const { id } = await b.projects.submit(project);
    expect((await b.listings.get(id))?.status).toBe('pending');
    const p = await b.projects.get(id);
    expect(p?.canManage).toBe(true);
    expect(p?.nextSteps).toBe(project.nextSteps);
    expect((await b.projects.mine()).some((x) => x.id === id)).toBe(true);
    await b.projects.postUpdate(id, 'Seeds ordered.');
    expect((await b.projects.get(id))?.updates[0]?.body).toBe('Seeds ordered.');
    await b.listings.withdraw(id);
  });
});
