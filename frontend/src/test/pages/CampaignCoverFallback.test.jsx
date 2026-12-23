import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Route, Routes } from 'react-router-dom';
import Campaign from '../../pages/Campaign';
import { renderWithProviders } from '../renderWithProviders';

const { campaign } = vi.hoisted(() => ({
  campaign: {
    id: 'camp-123',
    title: 'Clean Water Project',
    description: 'Providing boreholes for communities in Enugu.',
    target_amount: 5000,
    raised_amount: 1200,
    asset_type: 'USDC',
    status: 'active',
    creator_id: 'user-creator',
    cover_image_url: 'https://example.com/broken-cover.jpg',
  },
}));

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: null, token: null }),
}));

vi.mock('../../services/api', () => ({
  api: {
    getCampaign: vi.fn().mockResolvedValue(campaign),
    getCampaignRequirements: vi.fn().mockResolvedValue(null),
    getCampaignBudgets: vi.fn().mockResolvedValue([]),
    getOutcomeSurvey: vi.fn().mockResolvedValue(null),
    getCampaignComments: vi.fn().mockResolvedValue([]),
    getMilestones: vi.fn().mockResolvedValue([]),
    getContributions: vi.fn().mockResolvedValue({ contributions: [], total: 0 }),
    getStretchGoals: vi.fn().mockResolvedValue([]),
    getContractStatus: vi.fn().mockResolvedValue(null),
    getCampaignTiers: vi.fn().mockResolvedValue([]),
    getCampaignUpdates: vi.fn().mockResolvedValue([]),
    getActiveDispute: vi.fn().mockResolvedValue(null),
    getCampaignTranslations: vi.fn().mockResolvedValue([]),
    getExchangeRates: vi.fn().mockResolvedValue({ rates: {} }),
  },
  apiClient: { get: vi.fn().mockResolvedValue({ data: {} }) },
}));

describe('Campaign Cover Fallback', () => {
  it('replaces a failed cover with a placeholder without hiding the campaign', async () => {
    renderWithProviders(
      <Routes>
        <Route path="/campaigns/:id" element={<Campaign />} />
      </Routes>,
      { route: '/campaigns/camp-123' }
    );

    const cover = await screen.findByRole('img', { name: campaign.title });
    expect(cover).toHaveAttribute('src', campaign.cover_image_url);
    fireEvent.error(cover);

    expect(screen.queryByRole('img', { name: campaign.title })).not.toBeInTheDocument();
    expect(screen.getByText('No campaign image yet')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: campaign.title })).toBeInTheDocument();
  });
});
