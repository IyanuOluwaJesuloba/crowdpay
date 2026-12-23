import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Discover from '../../pages/Discover';
import { renderWithProviders } from '../renderWithProviders';

const mocks = vi.hoisted(() => ({
  authState: { user: null },
  api: {
    getTrendingCampaigns: vi.fn(),
    getRecommendedCampaigns: vi.fn(),
    getCampaigns: vi.fn(),
  },
}));

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => mocks.authState,
}));

vi.mock('../../services/api', () => ({ api: mocks.api }));

vi.mock('../../components/CampaignCard', () => ({
  default: ({ campaign }) => <div data-testid="campaign-card">{campaign.title}</div>,
}));

const campaign = (id, title) => ({
  id,
  title,
  status: 'active',
  asset_type: 'USDC',
  raised_amount: '50',
  target_amount: '100',
});

describe('Discover page', () => {
  beforeEach(() => {
    mocks.authState.user = null;
    mocks.api.getTrendingCampaigns.mockReset().mockResolvedValue({
      campaigns: [campaign('trending', 'Trending campaign')],
    });
    mocks.api.getRecommendedCampaigns.mockReset().mockResolvedValue({
      campaigns: [campaign('recommended', 'Recommended campaign')],
    });
    mocks.api.getCampaigns.mockReset().mockResolvedValue({
      campaigns: [campaign('all', 'All campaign')],
    });
  });

  it('shows loading states and then the trending and all campaign results', async () => {
    renderWithProviders(<Discover />);

    expect(screen.getByText(/Loading trending campaigns/)).toBeInTheDocument();
    expect(screen.getByText(/Loading campaigns/)).toBeInTheDocument();

    expect(await screen.findByText('Trending campaign')).toBeInTheDocument();
    expect(await screen.findByText('All campaign')).toBeInTheDocument();
    expect(screen.getAllByTestId('campaign-card')).toHaveLength(2);
    expect(mocks.api.getTrendingCampaigns).toHaveBeenCalledWith({ limit: 10 });
    expect(mocks.api.getCampaigns).toHaveBeenCalledWith({ limit: 24, sort: 'newest' });
  });

  it('switches between the campaign feed filters for authenticated users', async () => {
    mocks.authState.user = { id: 'user-1' };
    renderWithProviders(<Discover />);

    await screen.findByText('All campaign');
    await userEvent.click(screen.getByRole('button', { name: 'For You' }));

    expect(await screen.findByText('Recommended campaign')).toBeInTheDocument();
    expect(screen.queryByText('All campaign')).not.toBeInTheDocument();
    expect(mocks.api.getRecommendedCampaigns).toHaveBeenCalledWith({ limit: 12 });

    await userEvent.click(screen.getByRole('button', { name: 'All campaigns' }));

    expect(await screen.findByText('All campaign')).toBeInTheDocument();
    expect(screen.queryByText('Recommended campaign')).not.toBeInTheDocument();
  });

  it('does not offer the personalised feed to anonymous users', async () => {
    renderWithProviders(<Discover />);

    await screen.findByText('All campaign');
    expect(screen.queryByRole('button', { name: 'For You' })).not.toBeInTheDocument();
  });

  it('shows the personalised empty state when recommendations fail', async () => {
    mocks.authState.user = { id: 'user-1' };
    mocks.api.getRecommendedCampaigns.mockRejectedValueOnce(new Error('Recommendations failed'));

    renderWithProviders(<Discover />);
    await screen.findByText('All campaign');
    await userEvent.click(screen.getByRole('button', { name: 'For You' }));

    expect(await screen.findByText(/Fund a few campaigns/)).toBeInTheDocument();
  });

  it('hides the trending section when trending campaigns fail to load', async () => {
    mocks.api.getTrendingCampaigns.mockRejectedValueOnce(new Error('Trending failed'));

    renderWithProviders(<Discover />);

    expect(await screen.findByText('All campaign')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByText(/Trending now/)).not.toBeInTheDocument();
    });
  });

  it('announces successful embed snippet copy', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    try {
      renderWithProviders(<Discover />);
      await screen.findByText('All campaign');

      await userEvent.click(screen.getByRole('button', { name: 'Copy snippet' }));

      expect(writeText).toHaveBeenCalledWith(expect.stringContaining('discover.js'));
      expect(await screen.findByRole('status')).toHaveTextContent(/Snippet copied to clipboard/i);
      expect(screen.getByRole('button', { name: 'Copied!' })).toBeInTheDocument();
    } finally {
      if (originalClipboard) Object.defineProperty(navigator, 'clipboard', originalClipboard);
      else Reflect.deleteProperty(navigator, 'clipboard');
    }
  });

  it('shows fallback feedback and keeps the snippet selectable when clipboard is missing or fails', async () => {
    const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');

    try {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: undefined,
      });

      const { unmount } = renderWithProviders(<Discover />);
      await screen.findByText('All campaign');

      await userEvent.click(screen.getByRole('button', { name: 'Copy snippet' }));

      expect(await screen.findByRole('alert')).toHaveTextContent(/Clipboard unavailable/i);
      const snippetCode = screen.getByText(/cdn\.crowdpay\.com\/discover\.js/);
      expect(snippetCode).toBeInTheDocument();
      expect(snippetCode).toHaveStyle({ userSelect: 'all' });
      unmount();

      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: vi.fn().mockRejectedValue(new Error('Permission denied')) },
      });

      renderWithProviders(<Discover />);
      await screen.findByText('All campaign');

      await userEvent.click(screen.getByRole('button', { name: 'Copy snippet' }));

      expect(await screen.findByRole('alert')).toHaveTextContent(/Could not copy automatically/i);
      expect(screen.getByText(/cdn\.crowdpay\.com\/discover\.js/)).toHaveStyle({
        userSelect: 'all',
      });
    } finally {
      if (originalClipboard) Object.defineProperty(navigator, 'clipboard', originalClipboard);
      else Reflect.deleteProperty(navigator, 'clipboard');
    }
  });
});
