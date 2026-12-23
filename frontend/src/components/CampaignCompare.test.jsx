import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import CampaignCompare from './CampaignCompare';
import { api } from '../services/api';

vi.mock('../services/api', () => ({
  api: {
    getCampaigns: vi.fn(),
  },
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, fallback) => (typeof fallback === 'string' ? fallback : key),
  }),
}));

const mockCampaignsList = [
  {
    id: '1',
    title: 'Tech Innovation',
    category: 'technology',
    raised_amount: 5000,
    target_amount: 10000,
    asset_type: 'USDC',
  },
  {
    id: '2',
    title: 'Community Garden',
    category: 'community',
    raised_amount: 2000,
    target_amount: 4000,
    asset_type: 'USDC',
  },
  {
    id: '3',
    title: 'Arts Festival',
    category: 'arts',
    raised_amount: 1000,
    target_amount: 5000,
    asset_type: 'USDC',
  },
  {
    id: '4',
    title: 'Clean Energy',
    category: 'environment',
    raised_amount: 8000,
    target_amount: 8000,
    asset_type: 'USDC',
  },
  {
    id: '5',
    title: 'Medical Aid',
    category: 'health',
    raised_amount: 3000,
    target_amount: 6000,
    asset_type: 'USDC',
  },
];

describe('CampaignCompare component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fetches campaigns on mount and renders header', async () => {
    api.getCampaigns.mockResolvedValue({ data: mockCampaignsList });

    render(
      <MemoryRouter>
        <CampaignCompare />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: 'Compare Campaigns' })).toBeInTheDocument();
    expect(api.getCampaigns).toHaveBeenCalledWith({ limit: 50 });
    await act(async () => {
      await Promise.resolve();
    });
  });

  it('opens campaign selector and adds multiple campaigns for comparison', async () => {
    api.getCampaigns.mockResolvedValue({ data: mockCampaignsList });

    render(
      <MemoryRouter>
        <CampaignCompare />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(api.getCampaigns).toHaveBeenCalled();
    });

    // Click Add Campaign
    fireEvent.click(screen.getByRole('button', { name: 'Add Campaign' }));
    expect(screen.getByPlaceholderText('Search campaigns...')).toBeInTheDocument();

    // Select first campaign
    fireEvent.click(screen.getByText('Tech Innovation'));
    expect(screen.getAllByText('Tech Innovation').length).toBeGreaterThan(0);

    // Add second campaign
    fireEvent.click(screen.getByRole('button', { name: 'Add Campaign' }));
    fireEvent.click(screen.getByText('Community Garden'));
    expect(screen.getAllByText('Community Garden').length).toBeGreaterThan(0);
  });

  it('filters campaign choices by search input in selector dropdown', async () => {
    api.getCampaigns.mockResolvedValue({ data: mockCampaignsList });

    render(
      <MemoryRouter>
        <CampaignCompare />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(api.getCampaigns).toHaveBeenCalled();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Add Campaign' }));

    const searchInput = screen.getByPlaceholderText('Search campaigns...');
    fireEvent.change(searchInput, { target: { value: 'Arts' } });

    expect(screen.getByText('Arts Festival')).toBeInTheDocument();
    expect(screen.queryByText('Tech Innovation')).not.toBeInTheDocument();
  });

  it('shows no matching campaigns message when search query yields no results', async () => {
    api.getCampaigns.mockResolvedValue({ data: mockCampaignsList });

    render(
      <MemoryRouter>
        <CampaignCompare />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(api.getCampaigns).toHaveBeenCalled();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Add Campaign' }));
    fireEvent.change(screen.getByPlaceholderText('Search campaigns...'), {
      target: { value: 'Nonexistent' },
    });

    expect(screen.getByText('No matching campaigns')).toBeInTheDocument();
  });

  it('enforces maximum comparison limit of 4 campaigns', async () => {
    api.getCampaigns.mockResolvedValue({ data: mockCampaignsList });

    render(
      <MemoryRouter>
        <CampaignCompare />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(api.getCampaigns).toHaveBeenCalled();
    });

    // Add 4 campaigns
    for (let i = 0; i < 4; i++) {
      fireEvent.click(screen.getByRole('button', { name: /Add Campaign/ }));
      fireEvent.click(screen.getByText(mockCampaignsList[i].title));
    }

    const maxButton = screen.getByRole('button', { name: 'Max 4 campaigns' });
    expect(maxButton).toBeDisabled();
  });

  it('allows removing a campaign from comparison view', async () => {
    api.getCampaigns.mockResolvedValue({ data: mockCampaignsList });

    render(
      <MemoryRouter>
        <CampaignCompare />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(api.getCampaigns).toHaveBeenCalled();
    });

    // Add campaign
    fireEvent.click(screen.getByRole('button', { name: 'Add Campaign' }));
    fireEvent.click(screen.getByText('Tech Innovation'));

    expect(screen.getAllByText('Tech Innovation').length).toBeGreaterThan(0);

    // Click remove button for Tech Innovation
    const removeButton = screen.getByRole('button', { name: 'Remove' });
    expect(removeButton).toBeDefined();
    fireEvent.click(removeButton);

    expect(screen.queryByText('Tech Innovation')).not.toBeInTheDocument();
  });

  it('distinguishes ended, ending today, distant, invalid, and missing deadlines at a fixed time', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 6, 14, 12, 0, 0));
    api.getCampaigns.mockResolvedValue({
      data: [
        { ...mockCampaignsList[0], deadline: new Date(2026, 6, 14, 11).toISOString() },
        { ...mockCampaignsList[1], deadline: new Date(2026, 6, 14, 23, 59).toISOString() },
        { ...mockCampaignsList[2], deadline: new Date(2026, 6, 17, 12).toISOString() },
        { ...mockCampaignsList[3], deadline: 'not-a-date' },
      ],
    });

    try {
      render(
        <MemoryRouter>
          <CampaignCompare />
        </MemoryRouter>
      );

      for (const title of [
        'Tech Innovation',
        'Community Garden',
        'Arts Festival',
        'Clean Energy',
      ]) {
        fireEvent.click(await screen.findByRole('button', { name: 'Add Campaign' }));
        fireEvent.click(screen.getByText(title));
      }

      expect(screen.getByText('Ended')).toBeInTheDocument();
      expect(screen.getByText('Ending today')).toBeInTheDocument();
      expect(screen.getByText('3 days left')).toBeInTheDocument();
      expect(screen.getByText('Unknown deadline')).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows missing deadlines as unknown', async () => {
    api.getCampaigns.mockResolvedValue({
      data: [{ ...mockCampaignsList[0], deadline: null }],
    });

    render(
      <MemoryRouter>
        <CampaignCompare />
      </MemoryRouter>
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Add Campaign' }));
    fireEvent.click(screen.getByText('Tech Innovation'));

    expect(screen.getByText('Unknown deadline')).toBeInTheDocument();
  });

  it('shows currency units and disables nominal amount sorts for mixed assets', async () => {
    api.getCampaigns.mockResolvedValue({
      data: [mockCampaignsList[0], { ...mockCampaignsList[1], asset_type: 'XLM' }],
    });

    render(
      <MemoryRouter>
        <CampaignCompare />
      </MemoryRouter>
    );

    for (const title of ['Tech Innovation', 'Community Garden']) {
      fireEvent.click(await screen.findByRole('button', { name: 'Add Campaign' }));
      fireEvent.click(screen.getByText(title));
    }

    expect(screen.getByText('10,000 USDC')).toBeInTheDocument();
    expect(screen.getByText('4,000 XLM')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Raised' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Target' })).toBeDisabled();
  });

  it('allows amount sorting when all selected campaigns use the same asset', async () => {
    api.getCampaigns.mockResolvedValue({ data: mockCampaignsList });

    render(
      <MemoryRouter>
        <CampaignCompare />
      </MemoryRouter>
    );

    for (const title of ['Tech Innovation', 'Arts Festival']) {
      fireEvent.click(await screen.findByRole('button', { name: 'Add Campaign' }));
      fireEvent.click(screen.getByText(title));
    }

    expect(screen.getByRole('button', { name: 'Raised' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Target' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Raised' }));

    const campaignLinks = screen
      .getAllByRole('link')
      .filter((link) => ['Tech Innovation', 'Arts Festival'].includes(link.textContent));
    expect(campaignLinks.map((link) => link.textContent)).toEqual([
      'Tech Innovation',
      'Arts Festival',
    ]);
  });

  it('finds a campaign outside the first response through server-backed search', async () => {
    api.getCampaigns.mockImplementation(async (params = {}) => {
      if (params.search === 'Outside') {
        return {
          data: [
            {
              id: '99',
              title: 'Outside Page Campaign',
              category: 'community',
              raised_amount: 10,
              target_amount: 100,
              asset_type: 'USDC',
            },
          ],
        };
      }
      return { data: mockCampaignsList };
    });

    render(
      <MemoryRouter>
        <CampaignCompare />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(api.getCampaigns).toHaveBeenCalled();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Add Campaign' }));
    fireEvent.change(screen.getByPlaceholderText('Search campaigns...'), {
      target: { value: 'Outside' },
    });

    expect(await screen.findByText('Outside Page Campaign')).toBeInTheDocument();
    expect(api.getCampaigns).toHaveBeenCalledWith(expect.objectContaining({ search: 'Outside' }));

    fireEvent.change(screen.getByPlaceholderText('Search campaigns...'), {
      target: { value: '' },
    });
    expect(await screen.findByText('Tech Innovation')).toBeInTheDocument();
  });
});
