import { render, screen } from '@testing-library/react-native';

import { sampleListings } from '@/features/design/sampleData';

import { OpportunityCard } from '../OpportunityCard';
import { RegistrationStatus } from '../RegistrationStatus';

const NOW = Date.parse('2026-12-08T02:00:00Z');
const l = sampleListings(NOW);

describe('OpportunityCard', () => {
  it('shows the verified mark only for a verified organiser', async () => {
    await render(<OpportunityCard item={l.event} now={NOW} />);
    // The card is one button for screen readers, so its label must carry the verification.
    expect(screen.getByLabelText(/by Sample Studio, verified organiser/)).toBeTruthy();
  });

  it('never implies verification for other sources', async () => {
    await render(<OpportunityCard item={l.volunteering} now={NOW} />);
    expect(screen.queryByLabelText(/verified organiser/)).toBeNull();
    expect(screen.getByLabelText(/shared by the community/)).toBeTruthy();
    expect(screen.getByText('· Shared by the community')).toBeTruthy();
  });

  it('an unverified organiser listing is not shown as verified', async () => {
    await render(<OpportunityCard item={{ ...l.event, organiserVerified: false }} now={NOW} />);
    expect(screen.queryByLabelText(/verified organiser/)).toBeNull();
  });

  it('leads with the deadline for programmes and the commitment for volunteering', async () => {
    await render(<OpportunityCard item={l.volunteering} now={NOW} />);
    expect(screen.getByText('2 hours a week, at least 3 months')).toBeTruthy();
    await render(<OpportunityCard item={l.programme} now={NOW} />);
    expect(screen.getByText('Needs checking')).toBeTruthy();
  });

  it('drops "closes soon" once you have registered, but keeps it while deciding', async () => {
    const closing = {
      ...l.event,
      status: 'published' as const,
      registrationOpensAt: null,
      registrationDeadline: new Date(NOW + 30 * 3_600_000).toISOString(),
      startsAt: new Date(NOW + 72 * 3_600_000).toISOString(),
    };
    await render(<OpportunityCard item={closing} now={NOW} participation="saved" />);
    expect(screen.getAllByText(/^Closes/).length).toBeGreaterThan(0);
    await render(<OpportunityCard item={closing} now={NOW} participation="registered" />);
    expect(screen.queryByText(/^Closes/)).toBeNull();
    expect(screen.getByText('Registration confirmed by you')).toBeTruthy();
  });
});

describe('RegistrationStatus', () => {
  it('opening a link is not registering', async () => {
    await render(<RegistrationStatus state="link_opened" />);
    expect(screen.getByText('Registration link opened')).toBeTruthy();
    expect(screen.queryByText(/^Registered/)).toBeNull();
  });
});
