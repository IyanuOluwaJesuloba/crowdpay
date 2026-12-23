import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Link, Route, Routes } from 'react-router-dom';
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CreatorCampaignAnalytics from '../../pages/CreatorCampaignAnalytics';
import { renderWithProviders } from '../renderWithProviders';

const authState = vi.hoisted(() => ({
  current: { user: { id: 'creator-1', role: 'creator' }, ready: true },
}));

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => authState.current,
}));

const apiMocks = vi.hoisted(() => ({
  getCreatorCampaignAnalytics: vi.fn(),
  exportCreatorCampaignData: vi.fn(),
  exportCampaignReport: vi.fn(),
  getCampaignVelocity: vi.fn(),
  updateVelocityThreshold: vi.fn(),
}));

vi.mock('../../services/api', () => ({ api: apiMocks }));

vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }) => <div data-testid="chart">{children}</div>,
  LineChart: ({ data = [] }) => (
    <ul data-testid="line-chart">
      {data.map((point) => (
        <li key={point.date}>
          {point.date}:{point.amount}
        </li>
      ))}
    </ul>
  ),
  Line: () => null,
  XAxis: () => null,
  YAxis: () => null,
  Tooltip: () => null,
  CartesianGrid: () => null,
  PieChart: ({ children }) => <div data-testid="pie-chart">{children}</div>,
  Pie: ({ data = [] }) => (
    <ul>
      {data.map((point) => (
        <li key={point.name}>
          {point.name}:{point.value}
        </li>
      ))}
    </ul>
  ),
  Cell: () => null,
  BarChart: ({ data = [] }) => (
    <ul data-testid="bar-chart">
      {data.map((point) => (
        <li key={point.name}>
          {point.name}:{point.progress}
        </li>
      ))}
    </ul>
  ),
  Bar: () => null,
}));

const velocity = {
  velocity: { amount_per_hour: 2, amount_per_day: 20 },
  projected_completion_date: null,
  category_comparison: { category_avg_weekly: 40 },
  alerts: { threshold: 1, is_below_threshold: false },
  trends: {
    view_7d: [{ date: '2026-11-20', amount: 10 }],
    view_30d: [
      { date: '2026-10-25', amount: 4 },
      { date: '2026-11-20', amount: 10 },
    ],
  },
};

const analytics = {
  campaign: {
    title: 'Solar Garden',
    raised_amount: 800,
    target_amount: 1000,
    asset_type: 'USDC',
  },
  contributor_retention: { new: 3, returning: 6, total: 9, retention_rate: 66 },
  asset_mix: [
    { asset: 'USDC', total: '700', count: 7 },
    { asset: 'XLM', total: '100', count: 2 },
  ],
  milestones: [
    { title: 'Prototype', progress_pct: 100, percentage: 40, status: 'released' },
    { title: 'Launch', progress_pct: 25, percentage: 60, status: 'pending' },
  ],
};

function renderPage(campaignId = 'camp-1') {
  return renderWithProviders(
    <Routes>
      <Route path="/login" element={<h1>Login</h1>} />
      <Route path="/dashboard" element={<h1>Dashboard home</h1>} />
      <Route path="/dashboard/analytics/:campaignId" element={<CreatorCampaignAnalytics />} />
    </Routes>,
    { route: `/dashboard/analytics/${campaignId}` }
  );
}

describe('CreatorCampaignAnalytics page', () => {
  beforeEach(() => {
    authState.current = { user: { id: 'creator-1', role: 'creator' }, ready: true };
    vi.clearAllMocks();
    apiMocks.getCreatorCampaignAnalytics.mockResolvedValue(analytics);
    apiMocks.getCampaignVelocity.mockResolvedValue(velocity);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders chart data for the campaign in the route', async () => {
    renderPage('camp-solar');

    expect(await screen.findByRole('heading', { name: 'Solar Garden' })).toBeInTheDocument();
    expect(apiMocks.getCreatorCampaignAnalytics).toHaveBeenCalledWith('camp-solar');
    expect(apiMocks.getCampaignVelocity).toHaveBeenCalledWith('camp-solar');
    expect(screen.getByText('Raised')).toBeInTheDocument();
    expect(screen.getByText('66%')).toBeInTheDocument();

    const pie = screen.getByTestId('pie-chart');
    expect(within(pie).getByText('USDC:700')).toBeInTheDocument();
    expect(within(pie).getByText('XLM:100')).toBeInTheDocument();

    const bars = screen.getByTestId('bar-chart');
    expect(within(bars).getByText('Prototype:100')).toBeInTheDocument();
    expect(within(bars).getByText('Launch:25')).toBeInTheDocument();
    expect(screen.getByText('2026-11-20:10')).toBeInTheDocument();
  });

  it('filters the velocity chart between the 7 day and 30 day ranges', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'Solar Garden' });

    expect(screen.getByText('2026-11-20:10')).toBeInTheDocument();
    expect(screen.queryByText('2026-10-25:4')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: '30 Days' }));
    expect(screen.getByText('2026-10-25:4')).toBeInTheDocument();
    expect(screen.getByText('2026-11-20:10')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: '7 Days' }));
    expect(screen.queryByText('2026-10-25:4')).not.toBeInTheDocument();
  });

  it('shows empty chart states when the campaign has no contributions or milestones', async () => {
    apiMocks.getCreatorCampaignAnalytics.mockResolvedValue({
      campaign: { title: 'Empty Drive', raised_amount: 0, target_amount: 0, asset_type: 'XLM' },
      contributor_retention: { new: 0, returning: 0, total: 0, retention_rate: 0 },
      asset_mix: [],
      milestones: [],
    });
    apiMocks.getCampaignVelocity.mockResolvedValue({
      ...velocity,
      trends: { view_7d: [], view_30d: [] },
    });

    renderPage('camp-empty');

    expect(await screen.findByRole('heading', { name: 'Empty Drive' })).toBeInTheDocument();
    expect(screen.getByText('No contribution data')).toBeInTheDocument();
    expect(screen.getByText('No milestones defined')).toBeInTheDocument();
    expect(screen.getAllByText('0%').length).toBeGreaterThan(0);
    expect(screen.getByTestId('line-chart')).toBeEmptyDOMElement();
  });

  it('loads a different campaign when the route campaign id changes', async () => {
    const view = renderPage('camp-a');
    await screen.findByRole('heading', { name: 'Solar Garden' });
    view.unmount();

    apiMocks.getCreatorCampaignAnalytics.mockResolvedValue({
      ...analytics,
      campaign: { ...analytics.campaign, title: 'Library Fund' },
    });
    renderPage('camp-b');

    expect(await screen.findByRole('heading', { name: 'Library Fund' })).toBeInTheDocument();
    expect(apiMocks.getCreatorCampaignAnalytics).toHaveBeenCalledWith('camp-b');
    expect(apiMocks.getCampaignVelocity).toHaveBeenCalledWith('camp-b');
  });

  it('shows the analytics error returned by the API', async () => {
    apiMocks.getCreatorCampaignAnalytics.mockRejectedValue(new Error('Campaign analytics failed'));

    renderPage();

    expect(await screen.findByText('Campaign analytics failed')).toBeInTheDocument();
    expect(screen.queryByText('Asset Mix')).not.toBeInTheDocument();
  });

  it('redirects visitors who are not signed in as a creator', async () => {
    authState.current = { user: null, ready: true };
    const signedOut = renderPage();
    expect(await screen.findByRole('heading', { name: 'Login' })).toBeInTheDocument();
    signedOut.unmount();

    authState.current = { user: { id: 'backer-1', role: 'contributor' }, ready: true };
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Dashboard home' })).toBeInTheDocument();
  });

  it('clears stale metrics and ignores late responses when switching campaign IDs', async () => {
    function createDeferred() {
      let resolve;
      let reject;
      const promise = new Promise((res, rej) => {
        resolve = res;
        reject = rej;
      });
      return { promise, resolve, reject };
    }

    const reqA = createDeferred();
    const reqB = createDeferred();

    apiMocks.getCreatorCampaignAnalytics.mockImplementation((id) => {
      if (id === 'camp-a') return reqA.promise;
      if (id === 'camp-b') return reqB.promise;
      return Promise.resolve(analytics);
    });

    renderWithProviders(
      <>
        <nav>
          <Link to="/dashboard/analytics/camp-a">Go A</Link>
          <Link to="/dashboard/analytics/camp-b">Go B</Link>
        </nav>
        <Routes>
          <Route path="/dashboard/analytics/:campaignId" element={<CreatorCampaignAnalytics />} />
        </Routes>
      </>,
      { route: '/dashboard/analytics/camp-a' }
    );

    await act(async () => {
      reqA.resolve({
        ...analytics,
        campaign: { ...analytics.campaign, title: 'Campaign A Metrics' },
      });
    });
    expect(await screen.findByRole('heading', { name: 'Campaign A Metrics' })).toBeInTheDocument();

    // Switch to B while B is still pending — A's metrics must not remain rendered as B's.
    await userEvent.click(screen.getByRole('link', { name: 'Go B' }));
    expect(screen.queryByRole('heading', { name: 'Campaign A Metrics' })).not.toBeInTheDocument();

    // Resolve B first, then verify a second late response from A cannot overwrite B.
    const lateA = createDeferred();
    apiMocks.getCreatorCampaignAnalytics.mockImplementation((id) => {
      if (id === 'camp-a') return lateA.promise;
      return Promise.resolve({
        ...analytics,
        campaign: { ...analytics.campaign, title: 'Campaign B Metrics' },
      });
    });

    await act(async () => {
      reqB.resolve({
        ...analytics,
        campaign: { ...analytics.campaign, title: 'Campaign B Metrics' },
      });
    });
    expect(await screen.findByRole('heading', { name: 'Campaign B Metrics' })).toBeInTheDocument();

    // Switch to A (slow), then immediately back to B (fast), then resolve slow A.
    await userEvent.click(screen.getByRole('link', { name: 'Go A' }));
    await userEvent.click(screen.getByRole('link', { name: 'Go B' }));
    expect(await screen.findByRole('heading', { name: 'Campaign B Metrics' })).toBeInTheDocument();

    await act(async () => {
      lateA.resolve({
        ...analytics,
        campaign: { ...analytics.campaign, title: 'Stale Campaign A Override' },
      });
    });

    expect(screen.getByRole('heading', { name: 'Campaign B Metrics' })).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Stale Campaign A Override' })
    ).not.toBeInTheDocument();
  });

  it('displays persistent retry guidance on CSV export 429 while keeping charts interactive', async () => {
    apiMocks.exportCreatorCampaignData.mockRejectedValue({
      status: 429,
      message: 'Request failed with status code 429',
    });

    renderPage();
    await screen.findByRole('heading', { name: 'Solar Garden' });

    await userEvent.click(screen.getByRole('button', { name: 'Export CSV' }));

    const notice = await screen.findByRole('status');
    expect(notice).toHaveClass('alert--warning');
    expect(notice).toHaveTextContent(/Export limit reached\./i);
    expect(notice).toHaveTextContent(/Wait a while before trying again/i);
    expect(notice.textContent).not.toMatch(/tomorrow|midnight|5\/day|\d+\s*(sec|min|hour)/i);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    // Charts remain rendered and interactive while the rate-limit notice persists.
    expect(within(screen.getByTestId('pie-chart')).getByText('USDC:700')).toBeInTheDocument();
    expect(within(screen.getByTestId('bar-chart')).getByText('Prototype:100')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: '30 Days' }));
    expect(screen.getByText('2026-10-25:4')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/Export limit reached\./i);

    // Manual dismissal clears the persistent notice.
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('displays persistent retry guidance on PDF report 429 responses', async () => {
    apiMocks.exportCampaignReport.mockRejectedValue({ response: { status: 429 } });

    renderPage();
    await screen.findByRole('heading', { name: 'Solar Garden' });

    await userEvent.click(screen.getByRole('button', { name: 'Download Report' }));

    const notice = await screen.findByRole('status');
    expect(notice).toHaveClass('alert--warning');
    expect(notice).toHaveTextContent(/Export limit reached\./i);
    expect(notice).toHaveTextContent(/Wait a while before trying again/i);
    expect(screen.getByTestId('pie-chart')).toBeInTheDocument();
    expect(screen.getByTestId('bar-chart')).toBeInTheDocument();
  });

  it('shows generic failure alerts for unrelated CSV and report download errors', async () => {
    apiMocks.exportCreatorCampaignData.mockRejectedValue({
      status: 500,
      message: 'Request failed with status code 500',
    });
    apiMocks.exportCampaignReport.mockRejectedValue(new Error('Network error'));

    renderPage();
    await screen.findByRole('heading', { name: 'Solar Garden' });

    await userEvent.click(screen.getByRole('button', { name: 'Export CSV' }));

    const csvAlert = await screen.findByRole('alert');
    expect(csvAlert).toHaveClass('alert--error');
    expect(csvAlert).toHaveTextContent('Export failed. Please try again.');
    expect(csvAlert).not.toHaveTextContent(/limit|500/i);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByTestId('pie-chart')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Download Report' }));

    const reportAlert = await screen.findByRole('alert');
    expect(reportAlert).toHaveClass('alert--error');
    expect(reportAlert).toHaveTextContent('Report download failed. Please try again.');
    expect(reportAlert).not.toHaveTextContent(/limit|Network error/i);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByTestId('bar-chart')).toBeInTheDocument();
  });

  it('clears the rate-limit notice after a subsequent successful download', async () => {
    const originalCreateObjectURL = URL.createObjectURL;
    const originalRevokeObjectURL = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => 'blob:export');
    URL.revokeObjectURL = vi.fn();
    const anchorClick = vi
      .spyOn(window.HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});

    try {
      apiMocks.exportCreatorCampaignData
        .mockRejectedValueOnce({ status: 429 })
        .mockResolvedValueOnce({
          blob: new Blob(['id,amount\n1,100'], { type: 'text/csv' }),
          filename: 'solar-garden.csv',
        });

      renderPage();
      await screen.findByRole('heading', { name: 'Solar Garden' });

      await userEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
      expect(await screen.findByRole('status')).toHaveTextContent(/Export limit reached\./i);

      await userEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
      expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
      expect(anchorClick).toHaveBeenCalledTimes(1);
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:export');
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    } finally {
      URL.createObjectURL = originalCreateObjectURL;
      URL.revokeObjectURL = originalRevokeObjectURL;
      anchorClick.mockRestore();
    }
  });

  it('clears an active export rate-limit notice when switching campaigns', async () => {
    apiMocks.exportCreatorCampaignData.mockRejectedValue({ status: 429 });

    renderWithProviders(
      <>
        <nav>
          <Link to="/dashboard/analytics/camp-a">Go A</Link>
          <Link to="/dashboard/analytics/camp-b">Go B</Link>
        </nav>
        <Routes>
          <Route path="/dashboard/analytics/:campaignId" element={<CreatorCampaignAnalytics />} />
        </Routes>
      </>,
      { route: '/dashboard/analytics/camp-a' }
    );

    await screen.findByRole('heading', { name: 'Solar Garden' });
    await userEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    expect(await screen.findByRole('status')).toHaveTextContent(/Export limit reached\./i);

    await userEvent.click(screen.getByRole('link', { name: 'Go B' }));
    await screen.findByRole('heading', { name: 'Solar Garden' });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
