import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import ReadingList from './ReadingList';

const mockToast = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    Link: ({ children, to, ...props }) => (
      <a href={to} {...props}>
        {children}
      </a>
    ),
  };
});

vi.mock('../context/ToastContext', () => ({
  useToast: () => ({ toast: mockToast }),
}));

vi.mock('../services/api', () => ({
  api: {
    getFavorites: vi.fn(),
    removeFavorite: vi.fn(),
  },
}));

import { api } from '../services/api';

describe('ReadingList', () => {
  let mockCampaigns;

  const createMockCampaigns = () => [
    {
      id: '1',
      title: 'Solar Energy Project',
      category: 'renewable energy',
      status: 'active',
      raised_amount: 5000,
      target_amount: 10000,
    },
    {
      id: '2',
      title: 'Community Garden',
      category: 'community',
      status: 'funded',
      raised_amount: 15000,
      target_amount: 10000,
    },
    {
      id: '3',
      title: 'Education Program',
      category: 'education',
      status: 'completed',
      raised_amount: 20000,
      target_amount: 20000,
    },
  ];

  beforeEach(() => {
    mockToast.mockClear();
    api.getFavorites.mockReset();
    api.removeFavorite.mockReset();
    mockCampaigns = createMockCampaigns();
  });

  it('renders loading state initially', () => {
    api.getFavorites.mockReturnValue(new Promise(() => {}));
    render(
      <MemoryRouter>
        <ReadingList />
      </MemoryRouter>
    );
    expect(screen.getByText(/loading/i)).toBeInTheDocument();
  });

  it('loads and displays saved campaigns', async () => {
    api.getFavorites.mockResolvedValue({ data: mockCampaigns });
    render(
      <MemoryRouter>
        <ReadingList />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Solar Energy Project')).toBeInTheDocument();
    });

    expect(screen.getByText('Community Garden')).toBeInTheDocument();
    expect(screen.getByText('Education Program')).toBeInTheDocument();
    expect(api.getFavorites).toHaveBeenCalledTimes(1);
  });

  it('displays empty state when no campaigns saved', async () => {
    api.getFavorites.mockResolvedValue({ data: [] });
    render(
      <MemoryRouter>
        <ReadingList />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.queryByText(/loading/i)).not.toBeInTheDocument();
    });

    // Should show empty state message, not tax receipts message
    expect(screen.getByText(/browse campaigns/i)).toBeInTheDocument();
  });

  it('shows error toast and inline retry state when loading fails instead of empty list', async () => {
    api.getFavorites
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce({ data: mockCampaigns });
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ReadingList />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith('Failed to load reading list', 'error');
    });

    expect(screen.getByRole('alert')).toHaveTextContent(/failed to load reading list/i);
    expect(screen.queryByText(/reading list is empty/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/browse campaigns/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /try again/i }));

    await waitFor(() => {
      expect(screen.getByText('Solar Energy Project')).toBeInTheDocument();
    });
    expect(api.getFavorites).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('filters campaigns by search query', async () => {
    api.getFavorites.mockResolvedValue({ data: mockCampaigns });
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ReadingList />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Solar Energy Project')).toBeInTheDocument();
    });

    const searchInput = screen.getByPlaceholderText(/search/i);
    await user.type(searchInput, 'garden');

    expect(screen.queryByText('Solar Energy Project')).not.toBeInTheDocument();
    expect(screen.getByText('Community Garden')).toBeInTheDocument();
    expect(screen.queryByText('Education Program')).not.toBeInTheDocument();
  });

  it('filters campaigns by category search', async () => {
    api.getFavorites.mockResolvedValue({ data: mockCampaigns });
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ReadingList />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Solar Energy Project')).toBeInTheDocument();
    });

    const searchInput = screen.getByPlaceholderText(/search/i);
    await user.type(searchInput, 'education');

    expect(screen.getByText('Education Program')).toBeInTheDocument();
    expect(screen.queryByText('Solar Energy Project')).not.toBeInTheDocument();
  });

  it('filters campaigns by status', async () => {
    api.getFavorites.mockResolvedValue({ data: mockCampaigns });
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ReadingList />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Solar Energy Project')).toBeInTheDocument();
    });

    const filterSelect = screen.getByRole('combobox');
    await user.selectOptions(filterSelect, 'active');

    expect(screen.getByText('Solar Energy Project')).toBeInTheDocument();
    expect(screen.queryByText('Community Garden')).not.toBeInTheDocument();
    expect(screen.queryByText('Education Program')).not.toBeInTheDocument();
  });

  it('shows no matches message when search yields no results', async () => {
    api.getFavorites.mockResolvedValue({ data: mockCampaigns });
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ReadingList />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Solar Energy Project')).toBeInTheDocument();
    });

    const searchInput = screen.getByPlaceholderText(/search/i);
    await user.type(searchInput, 'nonexistent');

    expect(screen.getByText(/no campaigns match|no matches/i)).toBeInTheDocument();
  });

  it('removes campaign from list when remove button clicked', async () => {
    api.getFavorites.mockResolvedValue({ data: mockCampaigns });
    api.removeFavorite.mockResolvedValue({});
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ReadingList />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Solar Energy Project')).toBeInTheDocument();
    });

    const removeButtons = screen.getAllByRole('button', { name: /✕/ });
    await user.click(removeButtons[0]);

    await waitFor(() => {
      expect(api.removeFavorite).toHaveBeenCalledWith('1');
    });

    expect(screen.queryByText('Solar Energy Project')).not.toBeInTheDocument();
    expect(mockToast).toHaveBeenCalledWith('Removed from reading list', 'info');
  });

  it('shows error toast when remove fails', async () => {
    api.getFavorites.mockResolvedValue({ data: mockCampaigns });
    api.removeFavorite.mockRejectedValue(new Error('Failed'));
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ReadingList />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Solar Energy Project')).toBeInTheDocument();
    });

    const removeButtons = screen.getAllByRole('button', { name: /✕/ });
    await user.click(removeButtons[0]);

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith('Failed to remove', 'error');
    });

    expect(screen.getByText('Solar Energy Project')).toBeInTheDocument();
  });

  const removeButtonFor = (title) =>
    screen.getByText(title).closest('.bg-white').querySelector('button');

  const deferred = () => {
    let resolve;
    let reject;
    const promise = new Promise((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  };

  it('shows pending state only on the campaign being removed', async () => {
    api.getFavorites.mockResolvedValue({ data: mockCampaigns });
    const removal = deferred();
    api.removeFavorite.mockReturnValue(removal.promise);
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ReadingList />
      </MemoryRouter>
    );

    await screen.findByText('Solar Energy Project');

    await user.click(removeButtonFor('Solar Energy Project'));

    const pendingButton = removeButtonFor('Solar Energy Project');
    expect(pendingButton).toBeDisabled();
    expect(pendingButton).toHaveAttribute('aria-busy', 'true');
    expect(pendingButton).toHaveTextContent('…');

    const otherButton = removeButtonFor('Community Garden');
    expect(otherButton).toBeEnabled();
    expect(otherButton).toHaveAttribute('aria-busy', 'false');

    removal.resolve({});

    await waitFor(() => {
      expect(screen.queryByText('Solar Energy Project')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Community Garden')).toBeInTheDocument();
  });

  it('sends one request when the same remove button is activated twice while in flight', async () => {
    api.getFavorites.mockResolvedValue({ data: mockCampaigns });
    const removal = deferred();
    api.removeFavorite.mockReturnValue(removal.promise);
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ReadingList />
      </MemoryRouter>
    );

    await screen.findByText('Solar Energy Project');

    const button = removeButtonFor('Solar Energy Project');
    button.focus();
    await user.keyboard('{Enter}{Enter}');
    await user.click(button);

    expect(api.removeFavorite).toHaveBeenCalledTimes(1);
    expect(api.removeFavorite).toHaveBeenCalledWith('1');

    removal.resolve({});

    await waitFor(() => {
      expect(screen.queryByText('Solar Energy Project')).not.toBeInTheDocument();
    });
    expect(api.removeFavorite).toHaveBeenCalledTimes(1);
  });

  it('keeps the card and restores the remove action when removal fails', async () => {
    api.getFavorites.mockResolvedValue({ data: mockCampaigns });
    const removal = deferred();
    api.removeFavorite.mockReturnValueOnce(removal.promise).mockResolvedValueOnce({});
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ReadingList />
      </MemoryRouter>
    );

    await screen.findByText('Solar Energy Project');

    await user.click(removeButtonFor('Solar Energy Project'));
    expect(removeButtonFor('Solar Energy Project')).toBeDisabled();

    removal.reject(new Error('Failed'));

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith('Failed to remove', 'error');
    });
    expect(screen.getByText('Solar Energy Project')).toBeInTheDocument();

    const restoredButton = removeButtonFor('Solar Energy Project');
    expect(restoredButton).toBeEnabled();
    expect(restoredButton).toHaveTextContent('✕');

    await user.click(restoredButton);

    await waitFor(() => {
      expect(screen.queryByText('Solar Energy Project')).not.toBeInTheDocument();
    });
    expect(api.removeFavorite).toHaveBeenCalledTimes(2);
  });

  it('displays campaign progress percentage correctly', async () => {
    api.getFavorites.mockResolvedValue({ data: mockCampaigns });
    render(
      <MemoryRouter>
        <ReadingList />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('50.0%')).toBeInTheDocument(); // Solar Energy: 5000/10000
    });

    expect(screen.getAllByText('100.0%').length).toBeGreaterThan(0); // Education: 20000/20000
  });

  it('displays campaign raised amounts', async () => {
    api.getFavorites.mockResolvedValue({ data: mockCampaigns });
    render(
      <MemoryRouter>
        <ReadingList />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/^5,000/)).toBeInTheDocument();
    });

    expect(screen.getByText(/^15,000/)).toBeInTheDocument();
    expect(screen.getByText(/^20,000/)).toBeInTheDocument();
  });

  it('displays campaign count correctly', async () => {
    api.getFavorites.mockResolvedValue({ data: mockCampaigns });
    render(
      <MemoryRouter>
        <ReadingList />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/3\s*campaigns/i)).toBeInTheDocument();
    });
  });

  it('renders links to campaign detail pages', async () => {
    api.getFavorites.mockResolvedValue({ data: mockCampaigns });
    render(
      <MemoryRouter>
        <ReadingList />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Solar Energy Project')).toBeInTheDocument();
    });

    const links = screen.getAllByRole('link', { name: /view/i });
    expect(links[0]).toHaveAttribute('href', '/campaigns/1');
    expect(links[1]).toHaveAttribute('href', '/campaigns/2');
  });

  it('displays campaign status badges with correct styling', async () => {
    api.getFavorites.mockResolvedValue({ data: mockCampaigns });
    render(
      <MemoryRouter>
        <ReadingList />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('active')).toBeInTheDocument();
    });

    const activeStatus = screen.getByText('active');
    expect(activeStatus).toHaveClass('bg-green-100', 'text-green-700');

    const fundedStatus = screen.getByText('funded');
    expect(fundedStatus).toHaveClass('bg-blue-100', 'text-blue-700');

    const completedStatus = screen.getByText('completed');
    expect(completedStatus).toHaveClass('bg-gray-100', 'text-gray-600');
  });

  it('renders discover campaigns link in header', async () => {
    api.getFavorites.mockResolvedValue({ data: [] });
    render(
      <MemoryRouter>
        <ReadingList />
      </MemoryRouter>
    );

    await waitFor(() => {
      const discoverLink = screen.getByRole('link', { name: /discover campaigns/i });
      expect(discoverLink).toHaveAttribute('href', '/discover');
    });
  });

  it('applies combined search and status filters correctly', async () => {
    api.getFavorites.mockResolvedValue({ data: mockCampaigns });
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ReadingList />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Solar Energy Project')).toBeInTheDocument();
    });

    const searchInput = screen.getByPlaceholderText(/search/i);
    await user.type(searchInput, 'energy');

    const filterSelect = screen.getByRole('combobox');
    await user.selectOptions(filterSelect, 'active');

    expect(screen.getByText('Solar Energy Project')).toBeInTheDocument();
    expect(screen.queryByText('Community Garden')).not.toBeInTheDocument();
    expect(screen.queryByText('Education Program')).not.toBeInTheDocument();
  });

  it('shows the filtered match count against the total saved count', async () => {
    api.getFavorites.mockResolvedValue({ data: mockCampaigns });
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ReadingList />
      </MemoryRouter>
    );

    await screen.findByText('Solar Energy Project');
    expect(screen.queryByText(/Showing \d+ of \d+ saved campaigns/)).not.toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(/campaign status/i), 'active');

    expect(screen.getByText('Showing 1 of 3 saved campaigns')).toBeInTheDocument();
    expect(screen.getByText(/3\s*campaigns/i)).toBeInTheDocument();
  });

  it('offers a clear-filters action when no saved campaigns match', async () => {
    api.getFavorites.mockResolvedValue({ data: mockCampaigns });
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ReadingList />
      </MemoryRouter>
    );

    await screen.findByText('Solar Energy Project');
    await user.selectOptions(screen.getByLabelText(/campaign status/i), 'in_progress');

    expect(screen.getByText('Showing 0 of 3 saved campaigns')).toBeInTheDocument();
    expect(screen.getByText('No campaigns match your filters.')).toBeInTheDocument();
    expect(screen.queryByText(/reading list is empty/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear filters' }));

    expect(screen.getByLabelText(/campaign status/i)).toHaveValue('all');
    expect(screen.getByPlaceholderText(/search/i)).toHaveValue('');
    expect(screen.getByText('Solar Energy Project')).toBeInTheDocument();
    expect(screen.getByText('Education Program')).toBeInTheDocument();
    expect(screen.queryByText(/Showing \d+ of \d+ saved campaigns/)).not.toBeInTheDocument();
  });
});
