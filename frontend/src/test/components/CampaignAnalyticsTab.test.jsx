import React, { useState } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CampaignAnalyticsTab from '../../components/campaign/tabs/CampaignAnalyticsTab';
import useCampaignAnalyticsPanels from '../../hooks/useCampaignAnalyticsPanels';

const apiMocks = vi.hoisted(() => ({
  getCampaignAnalytics: vi.fn(),
  getCampaignBackerInsights: vi.fn(),
}));

vi.mock('../../services/api', () => ({ api: apiMocks }));

vi.mock('../../components/CampaignReferralsTab', () => ({
  default: () => <div>Referrals panel</div>,
}));

vi.mock('../../components/TreasuryPanel', () => ({
  default: () => <div>Treasury panel</div>,
}));

vi.mock('../../components/BackerInsightsCard', () => ({
  default: ({ data }) => <div>Backer card: {data.total_backers} backers</div>,
}));

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const populatedOverview = {
  dailyTotals: [{ day: '2026-12-01', total_amount: '10', asset: 'USDC' }],
  assetBreakdown: [{ paid_with: 'USDC', total_sent: '10' }],
  topContributors: [],
};

function Harness({ campaign, enabled = true, initialTab = 'overview' }) {
  const [analyticsTab, setAnalyticsTab] = useState(initialTab);
  const { overview, backers, retryOverview, retryBackers } = useCampaignAnalyticsPanels({
    campaignId: campaign.id,
    enabled,
    analyticsTab,
    refreshKey: campaign,
  });
  return (
    <>
      <CampaignAnalyticsTab
        campaign={campaign}
        overview={overview}
        onRetryOverview={retryOverview}
        analyticsTab={analyticsTab}
        setAnalyticsTab={setAnalyticsTab}
        backers={backers}
        onRetryBackers={retryBackers}
      />
      <button type="button">After analytics</button>
    </>
  );
}

const campaignA = { id: 'camp-a', asset_type: 'USDC' };
const campaignB = { id: 'camp-b', asset_type: 'USDC' };

describe('CampaignAnalyticsTab keyboard tabs', () => {
  beforeEach(() => {
    apiMocks.getCampaignAnalytics.mockReset().mockResolvedValue(populatedOverview);
    apiMocks.getCampaignBackerInsights.mockReset().mockResolvedValue({ total_backers: 3 });
  });

  it('exposes one tab stop with related tab and panel ids', async () => {
    render(<Harness campaign={campaignA} />);
    await screen.findByText('Contributions (Last 30 Days)');

    const tablist = screen.getByRole('tablist', { name: 'Campaign analytics' });
    const tabs = screen.getAllByRole('tab');
    expect(tablist).toContainElement(tabs[0]);
    expect(tabs.map((t) => t.textContent)).toEqual([
      'Overview',
      'Backers',
      'Referrals',
      'Treasury',
    ]);
    expect(tabs.map((t) => t.tabIndex)).toEqual([0, -1, -1, -1]);

    const overviewTab = screen.getByRole('tab', { name: 'Overview' });
    const panel = screen.getByRole('tabpanel', { name: 'Overview' });
    expect(overviewTab).toHaveAttribute('aria-selected', 'true');
    expect(overviewTab).toHaveAttribute('aria-controls', panel.id);
    expect(panel).toHaveAttribute('aria-labelledby', overviewTab.id);
    expect(screen.getAllByRole('tabpanel')).toHaveLength(1);
  });

  it('moves focus with arrows, Home and End without activating', async () => {
    const user = userEvent.setup();
    render(<Harness campaign={campaignA} />);
    await screen.findByText('Contributions (Last 30 Days)');

    await user.tab();
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveFocus();

    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Backers' })).toHaveFocus();
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true');

    await user.keyboard('{End}');
    expect(screen.getByRole('tab', { name: 'Treasury' })).toHaveFocus();

    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveFocus();

    await user.keyboard('{ArrowLeft}');
    expect(screen.getByRole('tab', { name: 'Treasury' })).toHaveFocus();

    await user.keyboard('{Home}');
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveFocus();
    expect(apiMocks.getCampaignBackerInsights).not.toHaveBeenCalled();
  });

  it('activates with Enter and Space, keeps focus while backers load, and tabs into the panel', async () => {
    const user = userEvent.setup();
    const pending = deferred();
    apiMocks.getCampaignBackerInsights.mockReturnValueOnce(pending.promise);
    render(<Harness campaign={campaignA} />);
    await screen.findByText('Contributions (Last 30 Days)');

    await user.tab();
    await user.keyboard('{ArrowRight}{Enter}');

    const backersTab = screen.getByRole('tab', { name: 'Backers' });
    expect(backersTab).toHaveAttribute('aria-selected', 'true');
    expect(backersTab).toHaveFocus();
    expect(backersTab.tabIndex).toBe(0);
    expect(screen.getByText('Loading backer insights...')).toBeInTheDocument();

    await act(async () => pending.resolve({ total_backers: 2 }));
    expect(await screen.findByText('Backer card: 2 backers')).toBeInTheDocument();
    expect(backersTab).toHaveFocus();

    await user.tab();
    expect(screen.getByRole('tabpanel', { name: 'Backers' })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'After analytics' })).toHaveFocus();

    await user.click(document.body);
    backersTab.focus();
    await user.keyboard('{ArrowRight} ');
    expect(screen.getByRole('tab', { name: 'Referrals' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel', { name: 'Referrals' })).toHaveTextContent(
      'Referrals panel'
    );
  });
});

describe('CampaignAnalyticsTab panel states', () => {
  beforeEach(() => {
    apiMocks.getCampaignAnalytics.mockReset();
    apiMocks.getCampaignBackerInsights.mockReset();
  });

  it('distinguishes overview failure from successful empty and retries only overview', async () => {
    const user = userEvent.setup();
    apiMocks.getCampaignAnalytics
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce({ dailyTotals: [] });

    render(<Harness campaign={campaignA} />);

    expect(screen.getByText('Loading analytics...')).toBeInTheDocument();
    expect(await screen.findByRole('alert')).toHaveTextContent("Analytics couldn't be loaded.");
    expect(screen.queryByText('No analytics data available yet.')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Retry overview' }));

    expect(await screen.findByText('No analytics data available yet.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(apiMocks.getCampaignAnalytics).toHaveBeenCalledTimes(2);
    expect(apiMocks.getCampaignBackerInsights).not.toHaveBeenCalled();
  });

  it('distinguishes backer failure from successful empty and retries only backers', async () => {
    const user = userEvent.setup();
    apiMocks.getCampaignAnalytics.mockResolvedValue(populatedOverview);
    apiMocks.getCampaignBackerInsights
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce({ total_backers: 0, new_backers_by_day: [], top_backers: [] })
      .mockResolvedValueOnce({ total_backers: 4 });

    render(<Harness campaign={campaignA} initialTab="backers" />);

    expect(screen.getByText('Loading backer insights...')).toBeInTheDocument();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Backer insights couldn't be loaded."
    );

    await user.click(screen.getByRole('button', { name: 'Retry backer insights' }));
    expect(await screen.findByText('No backer insights yet.')).toBeInTheDocument();
    expect(apiMocks.getCampaignAnalytics).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('tab', { name: 'Overview' }));
    await user.click(screen.getByRole('tab', { name: 'Backers' }));
    expect(await screen.findByText('Backer card: 4 backers')).toBeInTheDocument();
  });

  it('shows populated overview after a successful retry', async () => {
    const user = userEvent.setup();
    apiMocks.getCampaignAnalytics
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce(populatedOverview);

    render(<Harness campaign={campaignA} />);
    await user.click(await screen.findByRole('button', { name: 'Retry overview' }));
    expect(await screen.findByText('Contributions (Last 30 Days)')).toBeInTheDocument();
  });

  it('ignores a backer response that settles after switching tabs', async () => {
    const user = userEvent.setup();
    const late = deferred();
    apiMocks.getCampaignAnalytics.mockResolvedValue(populatedOverview);
    apiMocks.getCampaignBackerInsights
      .mockReturnValueOnce(late.promise)
      .mockResolvedValueOnce({ total_backers: 9 });

    render(<Harness campaign={campaignA} initialTab="backers" />);
    await user.click(screen.getByRole('tab', { name: 'Overview' }));
    await user.click(screen.getByRole('tab', { name: 'Backers' }));
    expect(await screen.findByText('Backer card: 9 backers')).toBeInTheDocument();

    await act(async () => late.resolve({ total_backers: 1 }));
    expect(screen.getByText('Backer card: 9 backers')).toBeInTheDocument();
    expect(screen.queryByText('Backer card: 1 backers')).not.toBeInTheDocument();
  });

  it('ignores late overview and backer responses after switching campaigns', async () => {
    const lateOverview = deferred();
    const lateBackers = deferred();
    apiMocks.getCampaignAnalytics.mockImplementation((id) =>
      id === 'camp-a' ? lateOverview.promise : Promise.resolve({ dailyTotals: [] })
    );
    apiMocks.getCampaignBackerInsights.mockImplementation((id) =>
      id === 'camp-a' ? lateBackers.promise : Promise.resolve({ total_backers: 5 })
    );

    const { rerender } = render(<Harness campaign={campaignA} initialTab="backers" />);
    rerender(<Harness campaign={campaignB} initialTab="backers" />);
    expect(await screen.findByText('Backer card: 5 backers')).toBeInTheDocument();

    await act(async () => {
      lateBackers.reject(new Error('late failure'));
      lateOverview.resolve(populatedOverview);
    });
    expect(screen.getByText('Backer card: 5 backers')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Overview' }));
    expect(screen.getByText('No analytics data available yet.')).toBeInTheDocument();
    expect(screen.queryByText('Contributions (Last 30 Days)')).not.toBeInTheDocument();
  });

  it('does not request overview without analytics access', () => {
    render(<Harness campaign={campaignA} enabled={false} />);
    expect(apiMocks.getCampaignAnalytics).not.toHaveBeenCalled();
  });
});
