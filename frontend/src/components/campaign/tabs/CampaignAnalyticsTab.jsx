import React, { useId, useRef } from 'react';
import CampaignReferralsTab from '../../CampaignReferralsTab';
import TreasuryPanel from '../../TreasuryPanel';

const BackerInsightsCard = React.lazy(() => import('../../BackerInsightsCard'));

const TABS = [
  { key: 'overview', label: 'Overview' },
  { key: 'backers', label: 'Backers' },
  { key: 'referrals', label: 'Referrals' },
  { key: 'treasury', label: 'Treasury' },
];

const IDLE = { status: 'idle', data: null };

function PanelMessage({ children }) {
  return <p style={{ color: 'var(--color-text-muted)' }}>{children}</p>;
}

function PanelError({ message, retryLabel, onRetry }) {
  return (
    <div role="alert">
      <p style={{ color: 'var(--color-text-muted)' }}>{message}</p>
      <button type="button" onClick={onRetry} style={tabButtonStyle(false)}>
        {retryLabel}
      </button>
    </div>
  );
}

function hasBackerData(data) {
  return Boolean(
    data &&
    (Number(data.total_backers) > 0 ||
      data.new_backers_by_day?.length > 0 ||
      data.top_backers?.length > 0)
  );
}

export default function CampaignAnalyticsTab({
  campaign,
  user = null,
  overview = IDLE,
  onRetryOverview,
  analyticsTab = 'overview',
  setAnalyticsTab,
  backers = IDLE,
  onRetryBackers,
}) {
  const idPrefix = useId();
  const tabRefs = useRef({});

  if (!campaign) return null;

  const tabId = (key) => `${idPrefix}-analytics-tab-${key}`;
  const panelId = (key) => `${idPrefix}-analytics-panel-${key}`;
  const activeIndex = Math.max(
    TABS.findIndex((t) => t.key === analyticsTab),
    0
  );
  const activeKey = TABS[activeIndex].key;

  const handleKeyDown = (event) => {
    const current = TABS.findIndex((t) => tabRefs.current[t.key] === event.currentTarget);
    let next;
    if (event.key === 'ArrowRight') next = (current + 1) % TABS.length;
    else if (event.key === 'ArrowLeft') next = (current - 1 + TABS.length) % TABS.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = TABS.length - 1;
    else return;
    event.preventDefault();
    tabRefs.current[TABS[next].key]?.focus();
  };

  const analytics = overview.data;

  return (
    <div style={{ marginBottom: '2rem' }}>
      <h2 style={styles.sectionTitle}>Analytics</h2>

      <div
        role="tablist"
        aria-label="Campaign analytics"
        style={{
          display: 'flex',
          gap: '0.5rem',
          marginBottom: '1rem',
          borderBottom: '1px solid var(--color-border-light)',
          paddingBottom: '0.75rem',
        }}
      >
        {TABS.map(({ key, label }) => {
          const selected = key === activeKey;
          return (
            <button
              key={key}
              ref={(el) => {
                tabRefs.current[key] = el;
              }}
              type="button"
              role="tab"
              id={tabId(key)}
              aria-selected={selected}
              aria-controls={selected ? panelId(key) : undefined}
              tabIndex={selected ? 0 : -1}
              onClick={() => setAnalyticsTab(key)}
              onKeyDown={handleKeyDown}
              style={tabButtonStyle(selected)}
            >
              {label}
            </button>
          );
        })}
      </div>

      <div role="tabpanel" id={panelId(activeKey)} aria-labelledby={tabId(activeKey)} tabIndex={0}>
        {activeKey === 'overview' &&
          (overview.status === 'error' ? (
            <PanelError
              message="Analytics couldn't be loaded."
              retryLabel="Retry overview"
              onRetry={onRetryOverview}
            />
          ) : overview.status !== 'success' ? (
            <PanelMessage>Loading analytics...</PanelMessage>
          ) : !analytics?.dailyTotals || analytics.dailyTotals.length === 0 ? (
            <PanelMessage>No analytics data available yet.</PanelMessage>
          ) : (
            <div style={{ display: 'grid', gap: '1.5rem' }}>
              <div className="campaign-card">
                <strong style={{ display: 'block', marginBottom: '1rem' }}>
                  Contributions (Last 30 Days)
                </strong>

                <svg width="100%" height={150} viewBox="0 0 600 150" preserveAspectRatio="none">
                  {analytics.dailyTotals.map((day, i) => {
                    const maxAmount = Math.max(
                      ...analytics.dailyTotals.map((d) => Number(d.total_amount) || 0),
                      1
                    );
                    const barWidth = 600 / Math.max(analytics.dailyTotals.length, 1);
                    const amount = Number(day.total_amount) || 0;
                    const barHeight = amount > 0 ? Math.max(5, (amount / maxAmount) * 150) : 0;
                    const y = 150 - barHeight;
                    const x = i * barWidth;
                    return (
                      <g key={i}>
                        <title>{`${new Date(day.day).toLocaleDateString()}: ${day.total_amount} ${day.asset}`}</title>
                        <rect
                          x={x}
                          y={y}
                          width={Math.max(barWidth - 2, 2)}
                          height={barHeight}
                          fill="var(--color-accent)"
                          rx="2"
                        />
                      </g>
                    );
                  })}
                </svg>
              </div>

              <div className="campaign-card">
                <strong style={{ display: 'block', marginBottom: '1rem' }}>Asset Breakdown</strong>
                {analytics.assetBreakdown?.map((asset) => (
                  <div
                    key={asset.paid_with}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      marginBottom: '0.5rem',
                    }}
                  >
                    <span>{asset.paid_with}</span>
                    <strong>{asset.total_sent}</strong>
                  </div>
                ))}
              </div>

              <div className="campaign-card">
                <strong style={{ display: 'block', marginBottom: '1rem' }}>Top Contributors</strong>
                {analytics.topContributors?.map((c, i) => (
                  <div
                    key={i}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      marginBottom: '0.5rem',
                      fontFamily: 'monospace',
                    }}
                  >
                    <span>
                      {c.sender_public_key?.slice(0, 4)}...
                      {c.sender_public_key?.slice(-4)}
                    </span>
                    <span>
                      {c.total} ({c.times} contributions)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}

        {activeKey === 'backers' &&
          (backers.status === 'error' ? (
            <PanelError
              message="Backer insights couldn't be loaded."
              retryLabel="Retry backer insights"
              onRetry={onRetryBackers}
            />
          ) : backers.status !== 'success' ? (
            <PanelMessage>Loading backer insights...</PanelMessage>
          ) : !hasBackerData(backers.data) ? (
            <PanelMessage>No backer insights yet.</PanelMessage>
          ) : (
            <React.Suspense fallback={<PanelMessage>Loading backer insights...</PanelMessage>}>
              <BackerInsightsCard data={backers.data} assetType={campaign.asset_type} />
            </React.Suspense>
          ))}

        {activeKey === 'referrals' && (
          <CampaignReferralsTab campaignId={campaign.id} assetType={campaign.asset_type} />
        )}

        {activeKey === 'treasury' && (
          <TreasuryPanel
            campaignId={campaign.id}
            assetType={campaign.asset_type}
            isAuditor={
              Boolean(campaign.auditor_public_key) &&
              campaign.auditor_public_key === user?.wallet_public_key
            }
          />
        )}
      </div>
    </div>
  );
}

function tabButtonStyle(active) {
  return {
    background: active ? 'var(--color-accent)' : 'transparent',
    color: active ? 'var(--color-bg)' : 'var(--color-text-primary)',
    border: '1px solid var(--color-border-light)',
    borderRadius: '6px',
    padding: '0.4rem 0.9rem',
    fontWeight: 600,
    fontSize: '0.85rem',
    cursor: 'pointer',
  };
}

const styles = {
  sectionTitle: {
    fontSize: '1.1rem',
    fontWeight: 700,
    marginBottom: '0.75rem',
  },
};
