import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import Home from '../../pages/Home';
import { renderWithProviders } from '../renderWithProviders';
import { api } from '../../services/api';

const apiMocks = vi.hoisted(() => ({
  getCampaignCategories: vi.fn().mockResolvedValue([]),
  getFeaturedCampaigns: vi.fn().mockResolvedValue([]),
  getCampaignFacets: vi.fn().mockResolvedValue({
    categories: [],
    assets: [],
    countries: [],
    funding: { min: 0, max: 0 },
    verified_creators: 0,
  }),
  getCampaigns: vi.fn().mockResolvedValue({
    campaigns: [
      {
        id: '1',
        title: 'Test campaign',
        status: 'active',
        target_amount: '100',
        asset_type: 'USDC',
      },
    ],
    total: 1,
  }),
  getCampaign: vi.fn().mockResolvedValue({}),
  getRecommendedCampaigns: vi.fn().mockResolvedValue([]),
}));

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: null, ready: true }),
}));

vi.mock('../../services/api', () => ({ api: apiMocks }));

describe('Home page', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('renders the hero heading and call to action', async () => {
    renderWithProviders(<Home />);

    expect(await screen.findByRole('heading', { name: /Explore campaigns/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Create account/i })).toBeInTheDocument();
  });

  it('shows a skeleton while campaigns are loading', async () => {
    apiMocks.getCampaigns.mockImplementation(() => new Promise(() => {}));

    const { container } = renderWithProviders(<Home />);

    await waitFor(() => {
      expect(container.querySelector('.skeleton--card')).toBeInTheDocument();
    });
  });

  it('renders an error message when campaigns fail to load', async () => {
    apiMocks.getCampaigns.mockRejectedValue(new Error('Unable to load campaigns'));

    renderWithProviders(<Home />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Campaigns are temporarily unavailable'
    );
    expect(screen.getByRole('button', { name: /Try again/i })).toBeInTheDocument();
  });

  it('ignores out-of-order older filter responses and errors when a newer search succeeds', async () => {
    function createDeferred() {
      let resolve;
      let reject;
      const promise = new Promise((res, rej) => {
        resolve = res;
        reject = rej;
      });
      return { promise, resolve, reject };
    }

    const firstRequest = createDeferred();
    const secondRequest = createDeferred();

    apiMocks.getCampaigns.mockImplementation((params) => {
      if (params.status === 'active') return firstRequest.promise;
      if (params.status === 'funded') return secondRequest.promise;
      return Promise.resolve({ campaigns: [], total: 0 });
    });

    renderWithProviders(<Home />);

    await waitFor(() => {
      expect(apiMocks.getCampaigns).toHaveBeenCalledTimes(1);
    });

    const statusSelect = screen.getByLabelText(/Status/i);

    fireEvent.change(statusSelect, { target: { value: 'active' } });
    await waitFor(() => {
      expect(apiMocks.getCampaigns).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'active' })
      );
    });

    fireEvent.change(statusSelect, { target: { value: 'funded' } });
    await waitFor(() => {
      expect(apiMocks.getCampaigns).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'funded' })
      );
    });

    await act(async () => {
      secondRequest.resolve({
        campaigns: [
          {
            id: 'new-1',
            title: 'Newest Funded Campaign',
            status: 'funded',
            target_amount: '500',
            asset_type: 'USDC',
          },
        ],
        total: 1,
      });
    });

    expect(await screen.findByText('Newest Funded Campaign')).toBeInTheDocument();

    await act(async () => {
      firstRequest.resolve({
        campaigns: [
          {
            id: 'old-1',
            title: 'Stale Active Campaign',
            status: 'active',
            target_amount: '100',
            asset_type: 'USDC',
          },
        ],
        total: 1,
      });
    });

    expect(screen.getByText('Newest Funded Campaign')).toBeInTheDocument();
    expect(screen.queryByText('Stale Active Campaign')).not.toBeInTheDocument();
  });

  it('ignores stale filter rejections so older errors cannot overwrite newer results', async () => {
    function createDeferred() {
      let resolve;
      let reject;
      const promise = new Promise((res, rej) => {
        resolve = res;
        reject = rej;
      });
      return { promise, resolve, reject };
    }

    const firstRequest = createDeferred();
    const secondRequest = createDeferred();

    apiMocks.getCampaigns.mockImplementation((params) => {
      if (params.status === 'active') return firstRequest.promise;
      if (params.status === 'funded') return secondRequest.promise;
      return Promise.resolve({ campaigns: [], total: 0 });
    });

    renderWithProviders(<Home />);
    await waitFor(() => expect(apiMocks.getCampaigns).toHaveBeenCalledTimes(1));

    const statusSelect = screen.getByLabelText(/Status/i);
    fireEvent.change(statusSelect, { target: { value: 'active' } });
    await waitFor(() =>
      expect(apiMocks.getCampaigns).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'active' })
      )
    );

    fireEvent.change(statusSelect, { target: { value: 'funded' } });
    await waitFor(() =>
      expect(apiMocks.getCampaigns).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'funded' })
      )
    );

    await act(async () => {
      secondRequest.resolve({
        campaigns: [
          {
            id: 'new-2',
            title: 'Fresh Funded Campaign',
            status: 'funded',
            target_amount: '250',
            asset_type: 'USDC',
          },
        ],
        total: 1,
      });
    });

    expect(await screen.findByText('Fresh Funded Campaign')).toBeInTheDocument();

    await act(async () => {
      firstRequest.reject(new Error('Stale network failure'));
    });

    expect(screen.getByText('Fresh Funded Campaign')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('deduplicates overlapping discovery pages by campaign ID while permitting the next page', async () => {
    apiMocks.getCampaigns
      .mockResolvedValueOnce({
        campaigns: [
          {
            id: 'c-1',
            title: 'Alpha Campaign',
            status: 'active',
            target_amount: '100',
            asset_type: 'USDC',
          },
          {
            id: 'c-2',
            title: 'Beta Campaign',
            status: 'active',
            target_amount: '100',
            asset_type: 'USDC',
          },
        ],
        total: 4,
      })
      .mockResolvedValueOnce({
        campaigns: [
          {
            id: 'c-2',
            title: 'Beta Campaign',
            status: 'active',
            target_amount: '100',
            asset_type: 'USDC',
          },
          {
            id: 'c-3',
            title: 'Gamma Campaign',
            status: 'active',
            target_amount: '100',
            asset_type: 'USDC',
          },
        ],
        total: 4,
      })
      .mockResolvedValueOnce({
        campaigns: [
          {
            id: 'c-3',
            title: 'Gamma Campaign',
            status: 'active',
            target_amount: '100',
            asset_type: 'USDC',
          },
          {
            id: 'c-4',
            title: 'Delta Campaign',
            status: 'active',
            target_amount: '100',
            asset_type: 'USDC',
          },
        ],
        total: 4,
      });

    renderWithProviders(<Home />);

    expect(await screen.findByText('Alpha Campaign')).toBeInTheDocument();
    expect(screen.getByText('Beta Campaign')).toBeInTheDocument();

    const loadMoreBtn = screen.getByRole('button', { name: /Load more/i });
    fireEvent.click(loadMoreBtn);

    expect(await screen.findByText('Gamma Campaign')).toBeInTheDocument();
    expect(screen.getAllByText('Beta Campaign')).toHaveLength(1);
    expect(screen.getByRole('button', { name: /Load more/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Load more/i }));

    expect(await screen.findByText('Delta Campaign')).toBeInTheDocument();
    expect(screen.getAllByText('Gamma Campaign')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /Load more/i })).not.toBeInTheDocument();
    expect(apiMocks.getCampaigns).toHaveBeenLastCalledWith(expect.objectContaining({ offset: 40 }));
  });
});

describe('api exports for Home page', () => {
  it('exports all required campaign methods', () => {
    expect(typeof api.getFeaturedCampaigns).toBe('function');
    expect(typeof api.getCampaigns).toBe('function');
    expect(typeof api.getCampaignCategories).toBe('function');
    expect(typeof api.getCampaignFacets).toBe('function');
    expect(typeof api.getRecommendedCampaigns).toBe('function');
  });
});
