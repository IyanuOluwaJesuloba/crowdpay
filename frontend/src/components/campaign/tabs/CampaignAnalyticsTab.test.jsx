import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';
import React from 'react';
import CampaignAnalyticsTab from './CampaignAnalyticsTab';

vi.mock('../../CampaignReferralsTab', () => ({ default: () => null }));
vi.mock('../../TreasuryPanel', () => ({ default: () => null }));
vi.mock('../../BackerInsightsCard', () => ({ default: () => null }));

const campaign = { id: 'c1', title: 'Clean Water' };

function renderTab(dailyTotals) {
  return render(
    <CampaignAnalyticsTab
      campaign={campaign}
      overview={{ status: 'success', data: { dailyTotals, assetBreakdown: [] } }}
      analyticsTab="overview"
      setAnalyticsTab={() => {}}
    />
  );
}

function bars(container) {
  return Array.from(container.querySelectorAll('svg g')).map((g) => ({
    title: g.querySelector('title').textContent,
    height: Number(g.querySelector('rect').getAttribute('height')),
  }));
}

describe('CampaignAnalyticsTab contribution bars', () => {
  it('draws zero-height bars for zero days and keeps their dates', () => {
    const series = [
      { day: '2026-12-01', total_amount: '0', asset: 'XLM' },
      { day: '2026-12-02', total_amount: '100', asset: 'XLM' },
      { day: '2026-12-03', total_amount: 0, asset: 'XLM' },
      { day: '2026-12-04', total_amount: '50', asset: 'XLM' },
    ];
    const { container } = renderTab(series);
    const result = bars(container);

    expect(result).toHaveLength(4);
    expect(result[0].height).toBe(0);
    expect(result[1].height).toBe(150);
    expect(result[2].height).toBe(0);
    expect(result[3].height).toBe(75);
    series.forEach((day, i) => {
      expect(result[i].title).toContain(new Date(day.day).toLocaleDateString());
    });
  });

  it('draws no visible bars for a completely zero series', () => {
    const series = [
      { day: '2026-12-01', total_amount: '0', asset: 'XLM' },
      { day: '2026-12-02', total_amount: '0', asset: 'XLM' },
      { day: '2026-12-03', total_amount: '0', asset: 'XLM' },
    ];
    const { container } = renderTab(series);
    const result = bars(container);

    expect(result).toHaveLength(3);
    result.forEach((bar, i) => {
      expect(bar.height).toBe(0);
      expect(bar.title).toContain(new Date(series[i].day).toLocaleDateString());
    });
  });
});
