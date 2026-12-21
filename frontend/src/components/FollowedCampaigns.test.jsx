import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import React from 'react';
import FollowedCampaigns from './FollowedCampaigns';
import { api } from '../services/api';

vi.mock('../services/api', () => ({
  api: {
    getFollowedCampaigns: vi.fn(),
    updateCampaignFollow: vi.fn(),
    unfollowCampaign: vi.fn(),
  },
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key) => key,
    i18n: { changeLanguage: () => Promise.resolve() },
  }),
}));

describe('FollowedCampaigns Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders loading state initially', () => {
    api.getFollowedCampaigns.mockImplementation(() => new Promise(() => {}));
    render(
      <MemoryRouter>
        <FollowedCampaigns />
      </MemoryRouter>
    );
    expect(screen.getByText(/Loading followed campaigns/i)).toBeInTheDocument();
  });

  it('renders empty state when user follows no campaigns', async () => {
    api.getFollowedCampaigns.mockResolvedValue([]);
    render(
      <MemoryRouter>
        <FollowedCampaigns />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/You are not following any campaigns yet/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Browse campaigns/i)).toBeInTheDocument();
  });

  it('renders API error message when loading followed campaigns fails', async () => {
    api.getFollowedCampaigns.mockRejectedValue(new Error('Failed to load campaigns'));
    render(
      <MemoryRouter>
        <FollowedCampaigns />
      </MemoryRouter>
    );

    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to load campaigns');
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    expect(screen.queryByText(/You are not following any campaigns yet/i)).not.toBeInTheDocument();
  });

  it('retries a failed load and recovers the list', async () => {
    api.getFollowedCampaigns
      .mockRejectedValueOnce(new Error('Failed to load campaigns'))
      .mockResolvedValueOnce([
        {
          id: 'c1',
          title: 'Clean water',
          status: 'active',
          raised_amount: '50',
          target_amount: '100',
          asset_type: 'USDC',
        },
      ]);
    render(
      <MemoryRouter>
        <FollowedCampaigns />
      </MemoryRouter>
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('link', { name: 'Clean water' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(api.getFollowedCampaigns).toHaveBeenCalledTimes(2);
  });

  it('renders followed campaigns list', async () => {
    const mockCampaigns = [
      {
        id: 'c1',
        title: 'Solar Power for Schools',
        status: 'active',
        raised_amount: 1000,
        target_amount: 5000,
        asset_type: 'USDC',
        notify_updates: true,
        notify_milestones: false,
        notify_funding: true,
      },
    ];
    api.getFollowedCampaigns.mockResolvedValue(mockCampaigns);

    render(
      <MemoryRouter>
        <FollowedCampaigns />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Solar Power for Schools')).toBeInTheDocument();
    });
  });

  it('handles unfollow action successfully', async () => {
    const mockCampaigns = [
      {
        id: 'c1',
        title: 'Solar Power for Schools',
        status: 'active',
        raised_amount: 1000,
        target_amount: 5000,
        asset_type: 'USDC',
      },
    ];
    api.getFollowedCampaigns.mockResolvedValue(mockCampaigns);
    api.unfollowCampaign.mockResolvedValue({ success: true });

    render(
      <MemoryRouter>
        <FollowedCampaigns />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Solar Power for Schools')).toBeInTheDocument();
    });

    const unfollowButton = screen.getByRole('button', { name: /unfollow/i });
    fireEvent.click(unfollowButton);

    expect(api.unfollowCampaign).toHaveBeenCalledWith('c1');

    await waitFor(() => {
      expect(screen.queryByText('Solar Power for Schools')).not.toBeInTheDocument();
    });
    expect(screen.getByText(/You are not following any campaigns yet/i)).toBeInTheDocument();
  });

  it('handles unfollow API error and restores campaign item', async () => {
    const mockCampaigns = [
      {
        id: 'c1',
        title: 'Solar Power for Schools',
        status: 'active',
        raised_amount: 1000,
        target_amount: 5000,
        asset_type: 'USDC',
      },
    ];
    api.getFollowedCampaigns.mockResolvedValue(mockCampaigns);
    api.unfollowCampaign.mockRejectedValue(new Error('Network error on unfollow'));

    render(
      <MemoryRouter>
        <FollowedCampaigns />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Solar Power for Schools')).toBeInTheDocument();
    });

    const unfollowButton = screen.getByRole('button', { name: /unfollow/i });
    fireEvent.click(unfollowButton);

    await waitFor(() => {
      expect(screen.getByText('Network error on unfollow')).toBeInTheDocument();
    });
    expect(screen.getByText('Solar Power for Schools')).toBeInTheDocument();
  });

  it('restores only the failed unfollow row and keeps a concurrent successful removal', async () => {
    const mockCampaigns = [
      {
        id: 'c1',
        title: 'Solar Power for Schools',
        status: 'active',
        raised_amount: 1000,
        target_amount: 5000,
        asset_type: 'USDC',
        notify_updates: true,
      },
      {
        id: 'c2',
        title: 'Clean Water Wells',
        status: 'active',
        raised_amount: 2000,
        target_amount: 4000,
        asset_type: 'USDC',
        notify_updates: false,
      },
      {
        id: 'c3',
        title: 'Library Rebuild',
        status: 'active',
        raised_amount: 500,
        target_amount: 1500,
        asset_type: 'USDC',
        notify_updates: true,
      },
    ];
    api.getFollowedCampaigns.mockResolvedValue(mockCampaigns);

    let rejectFirst;
    api.unfollowCampaign.mockImplementation((id) => {
      if (id === 'c1') {
        return new Promise((_, reject) => {
          rejectFirst = reject;
        });
      }
      return Promise.resolve({ success: true });
    });
    api.updateCampaignFollow.mockResolvedValue({ success: true });

    render(
      <MemoryRouter>
        <FollowedCampaigns />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Solar Power for Schools')).toBeInTheDocument();
    });

    const unfollowButtons = screen.getAllByRole('button', { name: /unfollow/i });
    fireEvent.click(unfollowButtons[0]);
    fireEvent.click(screen.getAllByRole('button', { name: /unfollow/i })[0]);

    await waitFor(() => {
      expect(screen.queryByText('Clean Water Wells')).not.toBeInTheDocument();
    });

    const remainingCard = screen.getByText('Library Rebuild').closest('article');
    fireEvent.click(remainingCard.querySelector('input[type="checkbox"]'));

    rejectFirst(new Error('Network error on unfollow'));

    await waitFor(() => {
      expect(screen.getByText('Network error on unfollow')).toBeInTheDocument();
    });
    expect(screen.getByText('Solar Power for Schools')).toBeInTheDocument();
    expect(screen.queryByText('Clean Water Wells')).not.toBeInTheDocument();
    expect(screen.getByText('Library Rebuild')).toBeInTheDocument();

    const titles = screen.getAllByRole('link').map((link) => link.textContent);
    expect(titles.indexOf('Solar Power for Schools')).toBeLessThan(
      titles.indexOf('Library Rebuild')
    );
  });

  it('handles preference toggle action and error', async () => {
    const mockCampaigns = [
      {
        id: 'c1',
        title: 'Solar Power for Schools',
        status: 'active',
        raised_amount: 1000,
        target_amount: 5000,
        asset_type: 'USDC',
        notify_updates: true,
      },
    ];
    api.getFollowedCampaigns.mockResolvedValue(mockCampaigns);
    api.updateCampaignFollow.mockRejectedValue(new Error('Could not save preference'));

    render(
      <MemoryRouter>
        <FollowedCampaigns />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Solar Power for Schools')).toBeInTheDocument();
    });

    const checkbox = screen.getAllByRole('checkbox')[0];
    fireEvent.click(checkbox);

    await waitFor(() => {
      expect(screen.getByText('Could not save preference')).toBeInTheDocument();
    });
  });
});
