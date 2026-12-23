import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import React from 'react';
import CampaignShare from './CampaignShare';

let currentRouteId = '123';

vi.mock('react-router-dom', () => ({
  useParams: () => ({ id: currentRouteId }),
  Link: ({ children, to, ...props }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'user-1' },
    ready: true,
  }),
}));

vi.mock('../components/CampaignQRCode', () => ({
  default: () => <div data-testid="campaign-qr-code" />,
}));

const mockGetCampaign = vi.fn();
const mockGetReferralProgram = vi.fn();
const mockCreateReferralLink = vi.fn();

vi.mock('../services/api', () => ({
  api: {
    getCampaign: (...args) => mockGetCampaign(...args),
    getReferralProgram: (...args) => mockGetReferralProgram(...args),
    createReferralLink: (...args) => mockCreateReferralLink(...args),
  },
}));

describe('CampaignShare navigation and link resets', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    currentRouteId = '123';
    mockGetCampaign.mockResolvedValue({
      id: '123',
      title: 'Solar Energy Project',
      asset_type: 'USDC',
      target_amount: '10000',
      raised_amount: '5000',
    });
    mockGetReferralProgram.mockResolvedValue({
      id: 'prog-1',
      commission_percentage: '10',
      max_referrers: 5,
  });
  });

  it('resets claimed referral link and state when navigating to another campaign without unmounting', async () => {
    let resolveFirstClaim;
    mockCreateReferralLink.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveFirstClaim = resolve;
        })
    );

    const { rerender } = render(<CampaignShare />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /get my referral link/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /get my referral link/i }));

    expect(mockCreateReferralLink).toHaveBeenCalledWith('123');

    // Navigate to campaign '456' before the first claim resolves
    currentRouteId = '456';
    mockGetCampaign.mockResolvedValueOnce({
      id: '456',
      title: 'Clean Water Initiative',
      asset_type: 'USDC',
      target_amount: '20000',
      raised_amount: '1000',
    });
    mockGetReferralProgram.mockResolvedValueOnce({
      id: 'prog-2',
      commission_percentage: '5',
      max_referrers: 10,
    });

    rerender(<CampaignShare />);

    await waitFor(() => {
      expect(screen.getByText(/Clean Water Initiative/)).toBeInTheDocument();
    });

    // Now resolve the stale request from campaign 123 late
    resolveFirstClaim({
      shareUrl: 'http://localhost:5173/campaigns/123?ref=stale123',
      code: 'stale123',
    });

    // Campaign B should not have acquired campaign A's link or state
    expect(screen.queryByDisplayValue(/stale123/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /get my referral link/i })).toBeInTheDocument();
  });
});
