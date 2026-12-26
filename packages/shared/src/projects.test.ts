import { describe, expect, it } from 'vitest';

import {
  APPLICATION_STATUSES,
  APPLICATION_STATUS_LABELS,
  applicationSchema,
  PROJECT_STAGES,
  PROJECT_STAGE_LABELS,
  projectSubmissionSchema,
} from './schemas.ts';

const base = {
  title: 'Rooftop garden',
  category: 'environment',
  description: 'We are turning an empty rooftop into a shared garden.',
  mission: null,
  organiserName: 'Amy',
  stage: 'starting' as const,
  isOnline: true,
  locationName: null,
  address: null,
  area: null,
  lat: null,
  lng: null,
  startsAt: null,
  endsAt: null,
  commitmentType: null,
  commitmentDescription: null,
  skills: [],
  minimumAge: null,
  infoUrl: null,
  howToApply: null,
  nextSteps: 'We will add you to our group chat.',
  roles: [
    { title: 'Planter', description: null, skills: ['Gardening'], commitment: null, slots: 2 },
  ],
};

describe('projectSubmissionSchema', () => {
  it('accepts a small, complete project', () => {
    expect(projectSubmissionSchema.safeParse(base).success).toBe(true);
  });

  it('needs at least one role, and at most twelve', () => {
    expect(projectSubmissionSchema.safeParse({ ...base, roles: [] }).success).toBe(false);
    const many = Array.from({ length: 13 }, (_, i) => ({ ...base.roles[0]!, title: `Role ${i}` }));
    expect(projectSubmissionSchema.safeParse({ ...base, roles: many }).success).toBe(false);
  });

  it('needs next steps for accepted people', () => {
    const r = projectSubmissionSchema.safeParse({ ...base, nextSteps: '' });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.path).toEqual(['nextSteps']);
  });

  it('checks slots, links and reserved titles', () => {
    const roles = [{ ...base.roles[0]!, slots: 0 }];
    expect(projectSubmissionSchema.safeParse({ ...base, roles }).success).toBe(false);
    expect(projectSubmissionSchema.safeParse({ ...base, infoUrl: 'http://x.org' }).success).toBe(
      false,
    );
    expect(projectSubmissionSchema.safeParse({ ...base, title: 'Sample project' }).success).toBe(
      false,
    );
  });
});

describe('applicationSchema', () => {
  it('needs a short, real message', () => {
    expect(applicationSchema.safeParse({ roleId: null, message: 'hi' }).success).toBe(false);
    expect(applicationSchema.safeParse({ roleId: null, message: 'x'.repeat(1001) }).success).toBe(
      false,
    );
    expect(
      applicationSchema.safeParse({ roleId: null, message: 'I grow chillies at home.' }).success,
    ).toBe(true);
  });
});

describe('labels', () => {
  it('cover every stage and status', () => {
    for (const s of PROJECT_STAGES) expect(PROJECT_STAGE_LABELS[s]).toBeTruthy();
    for (const s of APPLICATION_STATUSES) expect(APPLICATION_STATUS_LABELS[s]).toBeTruthy();
  });
});
