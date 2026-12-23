import { describe, it, expect, vi, afterEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Dashboard from '../../pages/Dashboard';
import { renderWithProviders } from '../renderWithProviders';

const mockUser = { id: 'user1', role: 'creator' };
const mockUpdateUser = vi.fn();

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    user: mockUser,
    ready: true,
    updateUser: mockUpdateUser,
  }),
}));

const apiMocks = vi.hoisted(() => ({
  getMyBalance: vi.fn().mockResolvedValue({ balance: { USDC: '100' } }),
  getMe: vi.fn().mockResolvedValue({ id: 'user1', role: 'creator' }),
  getMyStats: vi.fn().mockResolvedValue({ total_campaigns: 1 }),
  getUserDashboardAnalytics: vi.fn().mockResolvedValue([]),
  getMyCampaigns: vi.fn().mockResolvedValue({ data: [], pagination: { totalPages: 1, total: 0 } }),
  getContributorDashboard: vi.fn().mockResolvedValue({ campaigns: [] }),
  getFavorites: vi.fn().mockResolvedValue([]),
}));

vi.mock('../../services/api', () => ({ api: apiMocks }));

describe('Dashboard page', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('renders the dashboard heading and balance section', async () => {
    renderWithProviders(<Dashboard />);

    expect(await screen.findByRole('heading', { name: /Dashboard/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Add Funds/i })).toBeInTheDocument();
  });

  it('shows an error message when the dashboard APIs fail', async () => {
    apiMocks.getMyStats.mockRejectedValueOnce(new Error('Dashboard failed'));

    renderWithProviders(<Dashboard />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not load the dashboard overview: Dashboard failed'
    );
    expect(screen.getByRole('button', { name: 'Retry dashboard overview' })).toBeInTheDocument();
  });

  it('retries the overview without changing the active tab', async () => {
    apiMocks.getMyStats.mockRejectedValueOnce(new Error('Dashboard failed'));

    renderWithProviders(<Dashboard />, { route: '/dashboard?tab=contributions' });

    await screen.findByRole('alert');
    await userEvent.click(screen.getByRole('button', { name: 'Retry dashboard overview' }));

    await waitFor(() => {
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });
    expect(screen.getByRole('tab', { name: 'My Contributions' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
  });

  it('retries the campaign load without changing the active tab', async () => {
    apiMocks.getMyCampaigns.mockRejectedValueOnce(new Error('Campaigns failed'));

    renderWithProviders(<Dashboard />, { route: '/dashboard?tab=contributions' });

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not load your campaigns: Campaigns failed'
    );
    await userEvent.click(screen.getByRole('button', { name: 'Retry campaigns' }));

    await waitFor(() => {
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });
    expect(screen.getByRole('tab', { name: 'My Contributions' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
  });
});
