import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import TeamCampaignsSection from '../TeamCampaignsSection';
import { apiClient } from '../../services/api';
import en from '../../locales/en.json';

vi.mock('react-i18next', () => {
  const t = (key) => en.teamFundraising[key.split('.').at(-1)] ?? key;
  return { useTranslation: () => ({ t }) };
});

vi.mock('../../services/api', () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('TeamCampaignsSection candidates retry', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders retryable error when candidate load fails and succeeds on retry', async () => {
    const team = {
      totals: { raised_amount: 0, target_amount: 100, member_count: 1, progress_percent: 0 },
      members: [
        {
          id: 'parent-1',
          title: 'Parent',
          role: 'owner',
          raised_amount: 0,
          target_amount: 100,
          progress_percent: 0,
          asset_type: 'SOL',
        },
      ],
    };
    const loadCandidates = vi
      .fn()
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce({
        data: { campaigns: [{ id: 'child-1', title: 'My Other Campaign' }] },
      });
    apiClient.get.mockImplementation((url, options) => {
      if (url === '/campaigns/parent-1/team') return Promise.resolve({ data: team });
      if (url === '/campaigns/mine') return loadCandidates(options);
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });

    render(<TeamCampaignsSection campaignId="parent-1" canManage />);

    const retry = await screen.findByRole('button', { name: 'Retry' });
    expect(screen.getByTestId('team-candidates-error')).toBeInTheDocument();
    expect(loadCandidates).toHaveBeenCalledTimes(1);
    fireEvent.click(retry);

    expect(await screen.findByText('My Other Campaign')).toBeInTheDocument();
    expect(screen.queryByTestId('team-candidates-error')).not.toBeInTheDocument();
    expect(loadCandidates).toHaveBeenCalledTimes(2);
  });
});
