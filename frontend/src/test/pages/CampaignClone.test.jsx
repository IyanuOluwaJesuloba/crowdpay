import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent } from '@testing-library/react';
import Campaign from '../../pages/Campaign';
import { renderWithProviders } from '../renderWithProviders';

const mockNavigate = vi.hoisted(() => vi.fn());
const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});

const mockUser = { id: 'user-1', role: 'donor', email: 'donor@example.com' };

const baseCampaign = {
  id: 'camp-123',
  title: 'Clean Water Project',
  description: 'Providing boreholes for communities in Enugu.',
  target_amount: 5000,
  raised_amount: 1200,
  asset_type: 'USDC',
  status: 'active',
  creator_id: 'user-creator',
};

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
    useParams: () => ({ id: 'camp-123' }),
    useLocation: () => ({ pathname: '/campaigns/camp-123', search: '', hash: '', state: null }),
  };
});

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    user: mockUser,
    token: 'fake-token',
    ready: true,
  }),
}));

const apiProxy = vi.hoisted(
  () =>
    new Proxy(
      {},
      {
        get: (target, prop) => {
          if (!target[prop]) {
            if (
              [
                'getCampaignUpdates',
                'getCampaignMembers',
                'getCampaignTiers',
                'getStretchGoals',
                'listWithdrawals',
                'getComments',
                'getCampaignTranslations',
                'getMilestones',
                'getWithdrawals',
                'getCampaignFulfillments',
              ].includes(prop)
            ) {
              target[prop] = vi.fn().mockResolvedValue([]);
            } else if (prop === 'getContributions') {
              target[prop] = vi.fn().mockResolvedValue({ contributions: [], total: 0 });
            } else if (prop === 'getCampaign') {
              target[prop] = vi.fn().mockResolvedValue(baseCampaign);
            } else if (prop === 'getExchangeRates') {
              target[prop] = vi.fn().mockResolvedValue({
                target: 'NGN',
                rates: { USDC: 1600, XLM: 160 },
                approximate: true,
              });
            } else {
              target[prop] = vi.fn().mockResolvedValue({});
            }
          }
          return target[prop];
        },
      }
    )
);

vi.mock('../../services/api', () => ({
  api: apiProxy,
  apiClient: {
    get: vi.fn().mockResolvedValue({ data: {} }),
  },
}));

describe('Campaign clone failure feedback', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiProxy.getCloneData = vi.fn();
  });

  it('keeps a readable error on the page and the campaign visible when cloning fails', async () => {
    apiProxy.getCloneData.mockRejectedValue(new Error('Clone service unavailable'));
    renderWithProviders(<Campaign />);

    await screen.findByText('Clean Water Project');
    fireEvent.click(screen.getByRole('button', { name: 'Clone campaign' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Could not clone this campaign.');
    expect(alert).toHaveTextContent('Clone service unavailable');
    expect(alertSpy).not.toHaveBeenCalled();
    expect(mockNavigate).not.toHaveBeenCalledWith('/campaigns/new', expect.anything());
    expect(screen.getByText('Clean Water Project')).toBeInTheDocument();
  });

  it('retries the clone from the error and navigates on success', async () => {
    const prefill = { title: 'Clean Water Project (copy)' };
    apiProxy.getCloneData
      .mockRejectedValueOnce(new Error('Clone service unavailable'))
      .mockResolvedValueOnce(prefill);
    renderWithProviders(<Campaign />);

    await screen.findByText('Clean Water Project');
    fireEvent.click(screen.getByRole('button', { name: 'Clone campaign' }));
    await screen.findByRole('alert');

    fireEvent.click(screen.getByRole('button', { name: 'Try cloning again' }));

    await vi.waitFor(() =>
      expect(mockNavigate).toHaveBeenCalledWith('/campaigns/new', { state: { prefill } })
    );
    expect(apiProxy.getCloneData).toHaveBeenCalledTimes(2);
    expect(apiProxy.getCloneData).toHaveBeenCalledWith('camp-123');
  });

  it('dismisses the clone error', async () => {
    apiProxy.getCloneData.mockRejectedValue(new Error('Clone service unavailable'));
    renderWithProviders(<Campaign />);

    await screen.findByText('Clean Water Project');
    fireEvent.click(screen.getByRole('button', { name: 'Clone campaign' }));
    await screen.findByText('Could not clone this campaign.');

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));

    expect(screen.queryByText('Could not clone this campaign.')).not.toBeInTheDocument();
  });
});
