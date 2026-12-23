import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import { renderWithProviders } from '../renderWithProviders';
import ContributorBadges from '../../components/ContributorBadges';

vi.mock('../../services/api', () => ({
  api: { getMyBadges: vi.fn() },
}));

import { api } from '../../services/api';

const BADGES = [
  {
    id: 'first_contribution',
    label: 'First contribution',
    description: 'Backed your first campaign.',
    earned: true,
    earned_at: '2026-07-01T00:00:00.000Z',
  },
  {
    id: 'early_backer',
    label: 'Early backer',
    description: 'Among the first 10 backers of a campaign.',
    earned: true,
    earned_at: '2026-07-02T00:00:00.000Z',
  },
  {
    id: 'milestone_witness',
    label: 'Milestone witness',
    description: 'Backed a campaign that has released a milestone.',
    earned: false,
    earned_at: null,
  },
];

describe('ContributorBadges', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows how many badges have been earned and links to the leaderboard', async () => {
    api.getMyBadges.mockResolvedValue(BADGES);

    renderWithProviders(<ContributorBadges />);

    expect(await screen.findByText('Badges (2/3)')).toBeInTheDocument();
    expect(screen.getByText('Early backer')).toBeInTheDocument();
    expect(screen.getByText('Milestone witness')).toBeInTheDocument();
    expect(screen.getAllByText('Earned')).toHaveLength(2);
    expect(screen.getByText('Not earned')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /View leaderboard/i })).toHaveAttribute(
      'href',
      '/leaderboard'
    );
  });

  it('reveals badge meaning and earned date through a touch-accessible disclosure', async () => {
    api.getMyBadges.mockResolvedValue(BADGES);

    renderWithProviders(<ContributorBadges />);

    const earnedBadge = await screen.findByText('First contribution');
    fireEvent.click(earnedBadge);
    expect(screen.getByText('Backed your first campaign.')).toBeVisible();
    expect(screen.getAllByText(/^Earned on /)[0]).toBeVisible();

    fireEvent.click(screen.getByText('Milestone witness'));
    expect(screen.getByText('Backed a campaign that has released a milestone.')).toBeVisible();
    expect(screen.getByText('Not earned yet')).toBeVisible();
  });

  it('shows an earned badge status even when the earned date is unavailable', async () => {
    api.getMyBadges.mockResolvedValue([{ ...BADGES[0], earned: true, earned_at: null }]);

    renderWithProviders(<ContributorBadges />);

    fireEvent.click(await screen.findByText('First contribution'));
    expect(screen.getByText('Earned')).toBeInTheDocument();
    expect(screen.getByText('Earned date unavailable')).toBeVisible();
  });

  it('surfaces a load failure', async () => {
    api.getMyBadges.mockRejectedValue(new Error('Server unavailable'));

    renderWithProviders(<ContributorBadges />);

    expect(await screen.findByText('Server unavailable')).toBeInTheDocument();
  });
});
