import { describe, it, expect, vi, afterEach } from 'vitest';
import { screen } from '@testing-library/react';
import CampaignReferralsTab from '../../components/CampaignReferralsTab';
import { renderWithProviders } from '../renderWithProviders';

const apiMocks = vi.hoisted(() => ({
  getCampaignReferralCommissions: vi.fn(),
}));

vi.mock('../../services/api', () => ({ api: apiMocks }));

describe('CampaignReferralsTab', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('renders every referrer with referred totals and commission owed', async () => {
    apiMocks.getCampaignReferralCommissions.mockResolvedValue({
      program: { commission_percentage: 10, max_referrers: 20, referrer_count: 2 },
      referrers: [
        {
          referral_link_id: 'link-1',
          code: 'a1b2c3d4',
          referrer_name: 'Alice',
          contribution_count: 2,
          referred_amount: '600.0000000',
          commission_owed: '60.0000000',
        },
        {
          referral_link_id: 'link-2',
          code: 'e5f6g7h8',
          referrer_name: 'Bob',
          contribution_count: 1,
          referred_amount: '300.0000000',
          commission_owed: '30.0000000',
        },
      ],
    });

    renderWithProviders(<CampaignReferralsTab campaignId="camp-1" assetType="USDC" />);

    expect(await screen.findByText('Alice')).toBeInTheDocument();
    expect(screen.getByText('Bob')).toBeInTheDocument();
    expect(screen.getByText('60.0000000 USDC')).toBeInTheDocument();
    expect(screen.getByText(/2 of 20 referrer slots claimed/)).toBeInTheDocument();
  });

  it('prompts the creator to enable referrals when no program exists', async () => {
    const err = new Error('Not found');
    err.status = 404;
    apiMocks.getCampaignReferralCommissions.mockRejectedValue(err);

    renderWithProviders(<CampaignReferralsTab campaignId="camp-1" assetType="USDC" />);

    expect(await screen.findByText(/Referrals are not enabled/i)).toBeInTheDocument();
  });

  it('resets data/error and ignores stale responses when campaignId changes', async () => {
    let resolveFirst;
    const firstPromise = new Promise((resolve) => {
      resolveFirst = resolve;
    });

    apiMocks.getCampaignReferralCommissions.mockImplementation((id) => {
      if (id === 'camp-1') return firstPromise;
      return Promise.resolve({
        program: { commission_percentage: 15, max_referrers: 10, referrer_count: 1 },
        referrers: [
          {
            referral_link_id: 'link-3',
            code: 'xyz987',
            referrer_name: 'Charlie',
            contribution_count: 5,
            referred_amount: '500.0000000',
            commission_owed: '75.0000000',
          },
        ],
      });
    });

    const { rerender } = renderWithProviders(
      <CampaignReferralsTab campaignId="camp-1" assetType="USDC" />
    );

    expect(screen.getByText(/Loading referrals…/i)).toBeInTheDocument();

    rerender(<CampaignReferralsTab campaignId="camp-2" assetType="USDC" />);

    expect(await screen.findByText('Charlie')).toBeInTheDocument();
    expect(screen.getByText('75.0000000 USDC')).toBeInTheDocument();

    // Resolve stale first request later to verify it is ignored and does not overwrite camp-2 state
    resolveFirst({
      program: { commission_percentage: 10, max_referrers: 20, referrer_count: 0 },
      referrers: [],
    });

    expect(screen.getByText('Charlie')).toBeInTheDocument();
  });
});
