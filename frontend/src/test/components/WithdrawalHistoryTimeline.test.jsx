import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../renderWithProviders';
import WithdrawalHistoryTimeline from '../../components/WithdrawalHistoryTimeline';

vi.mock('../../services/api', () => ({
  api: {
    getContributorWithdrawalHistory: vi.fn(),
  },
}));

import { api } from '../../services/api';

describe('WithdrawalHistoryTimeline', () => {
  it('renders zero-release campaign correctly', async () => {
    api.getContributorWithdrawalHistory.mockResolvedValue({ data: [] });

    renderWithProviders(
      <WithdrawalHistoryTimeline campaignId="campaign-1" token="test-token" />
    );

    await screen.findByText(/No withdrawals have been recorded/i);
    expect(screen.getByText('Released (All)')).toBeDefined();
    expect(screen.getByText('0')).toBeDefined();
  });

  it('sums submitted rows correctly under All statuses vs Failed filter', async () => {
    const mockRows = [
      { id: 'w1', status: 'submitted', amount: '500', asset_type: 'USDC', created_at: new Date().toISOString() },
      { id: 'w2', status: 'failed', amount: '200', asset_type: 'USDC', created_at: new Date().toISOString() },
    ];

    api.getContributorWithdrawalHistory.mockImplementation(async (campaignId, params) => {
      if (params?.status === 'failed') {
        return { data: mockRows.filter(r => r.status === 'failed') };
      }
      return { data: mockRows };
    });

    renderWithProviders(
      <WithdrawalHistoryTimeline campaignId="campaign-1" token="test-token" />
    );

    await screen.findByText('500 USDC');
    expect(screen.getByText('Released (All)')).toBeDefined();
    expect(screen.getByText('500')).toBeDefined();

    const statusSelect = screen.getByRole('combobox', { name: /Status/i });
    await userEvent.selectOptions(statusSelect, 'failed');

    await waitFor(() => {
      expect(screen.getByText('Released (failed)')).toBeDefined();
      expect(screen.getByText('0')).toBeDefined();
    });
  });
});
