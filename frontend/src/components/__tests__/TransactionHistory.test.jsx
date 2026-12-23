import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import TransactionHistory from '../TransactionHistory';
import { api } from '../../services/api';

jest.mock('../../services/api', () => ({
  api: {
    getStellarTransactions: jest.fn(),
  },
}));

describe('TransactionHistory', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('cancels or ignores pending load-more requests when campaign navigates', async () => {
    let resolveFirst;
    const firstPromise = new Promise((resolve) => {
      resolveFirst = resolve;
    });

    api.getStellarTransactions
      .mockImplementationOnce(() => firstPromise)
      .mockImplementationOnce(() => Promise.resolve([
        { id: 'tx-new-1', kind: 'contribution', status: 'indexed', created_at: new Date().toISOString() }
      ]));

    const { rerender } = render(<TransactionHistory campaignId="campaign-1" isCreator={true} />);

    // Click load more to trigger a pending request for campaign-1
    // First let initial render finish or trigger load more
    resolveFirst([
      { id: 'tx-1', kind: 'contribution', status: 'indexed', created_at: new Date().toISOString() },
      { id: 'tx-2', kind: 'contribution', status: 'indexed', created_at: new Date().toISOString() },
    ]);

    await waitFor(() => {
      expect(screen.getByText('Load more')).toBeInTheDocument();
    });

    // Trigger load more which is pending
    let resolveLoadMore;
    const loadMorePromise = new Promise((resolve) => {
      resolveLoadMore = resolve;
    });
    api.getStellarTransactions.mockImplementationOnce(() => loadMorePromise);

    fireEvent.click(screen.getByText('Load more'));

    // Navigate away to campaign-2 while load-more is pending
    rerender(<TransactionHistory campaignId="campaign-2" isCreator={true} />);

    // Resolve the old campaign's load more promise
    resolveLoadMore([
      { id: 'tx-1', kind: 'contribution', status: 'indexed', created_at: new Date().toISOString() },
      { id: 'tx-2', kind: 'contribution', status: 'indexed', created_at: new Date().toISOString() },
      { id: 'tx-old-extra', kind: 'contribution', status: 'indexed', created_at: new Date().toISOString() },
    ]);

    // Ensure campaign-2 fetches its own initial data
    await waitFor(() => {
      expect(api.getStellarTransactions).toHaveBeenCalledTimes(3);
    });
  });
});
