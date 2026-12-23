import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import TeamCampaignsSection from './TeamCampaignsSection';
import { apiClient } from '../services/api';

vi.mock('../services/api', () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
    delete: vi.fn(),
  },
}));

// Identity-style t() so assertions can use translation keys directly.
// t is created once in the factory so its reference is stable across
// renders — a fresh t per render would retrigger effects that depend on it.
vi.mock('react-i18next', () => {
  const t = (key, opts) => (opts ? `${key}:${JSON.stringify(opts)}` : key);
  return {
    useTranslation: () => ({ t }),
    Trans: ({ children }) => children,
  };
});

const TEAM_PAYLOAD = {
  members: [
    {
      id: 'member-1',
      title: 'Team A',
      target_amount: 100,
      raised_amount: 40,
      asset_type: 'XLM',
      status: 'active',
      role: 'owner',
      progress_percent: 40,
    },
    {
      id: 'member-2',
      title: 'Team B',
      target_amount: 200,
      raised_amount: 200,
      asset_type: 'XLM',
      status: 'funded',
      role: 'member',
      progress_percent: 100,
    },
  ],
  totals: {
    target_amount: 300,
    raised_amount: 240,
    progress_percent: 80,
    member_count: 2,
  },
};

describe('TeamCampaignsSection (#952)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiClient.get.mockImplementation((url) => {
      if (url.endsWith('/team')) {
        return Promise.resolve({ data: TEAM_PAYLOAD });
      }
      if (url === '/campaigns/mine') {
        return Promise.resolve({
          data: { campaigns: [{ id: 'c9', title: 'My Other Campaign' }] },
        });
      }
      return Promise.resolve({ data: {} });
    });
  });

  it('renders the rollup and one card per member', async () => {
    render(<TeamCampaignsSection campaignId="parent-1" canManage={false} />);

    await waitFor(() => {
      expect(screen.getByTestId('team-totals')).toBeInTheDocument();
    });
    expect(screen.getAllByTestId('team-member-card')).toHaveLength(2);
    expect(screen.queryAllByTestId('team-member-remove')).toHaveLength(0);
    expect(screen.queryByTestId('team-add-picker')).toBeNull();
  });

  it('renders translated amounts in the rollup and member cards', async () => {
    render(<TeamCampaignsSection campaignId="parent-1" canManage={false} />);

    await waitFor(() => {
      expect(screen.getByTestId('team-totals')).toBeInTheDocument();
    });
    expect(screen.getByTestId('team-totals').textContent).toContain('"members":2');
    expect(screen.getAllByTestId('team-member-card')[0].textContent).toContain(
      'teamFundraising.raisedOf'
    );
  });

  it('shows the empty state when there are no members', async () => {
    apiClient.get.mockImplementation((url) =>
      url.endsWith('/team')
        ? Promise.resolve({ data: { members: [], totals: { member_count: 0 } } })
        : Promise.resolve({ data: {} })
    );

    render(<TeamCampaignsSection campaignId="parent-1" canManage={false} />);

    await waitFor(() => {
      expect(screen.getByTestId('team-section-empty')).toBeInTheDocument();
    });
    expect(screen.getByTestId('team-section-empty').textContent).toBe('teamFundraising.empty');
  });

  it('propagates load failures as an alert with the server message', async () => {
    apiClient.get.mockImplementation((url) =>
      url.endsWith('/team')
        ? Promise.reject({ response: { data: { error: 'Database down' } } })
        : Promise.resolve({ data: {} })
    );

    render(<TeamCampaignsSection campaignId="parent-1" canManage={false} />);

    await waitFor(() => {
      expect(screen.getByTestId('team-section-error')).toHaveTextContent('Database down');
    });
  });

  it('adds a member from the picker and refreshes the team', async () => {
    const user = userEvent.setup();
    apiClient.post.mockResolvedValue({ data: {} });

    render(<TeamCampaignsSection campaignId="parent-1" canManage />);

    await waitFor(() => {
      expect(screen.getByTestId('team-add-picker')).toBeInTheDocument();
    });
    await user.click(screen.getByTestId('team-add-button'));

    await waitFor(() => {
      expect(apiClient.post).toHaveBeenCalledWith('/campaigns/parent-1/team/members', {
        member_campaign_id: 'c9',
      });
    });
    // Initial team load + reload after add + the owner /mine fetch.
    expect(apiClient.get).toHaveBeenCalledTimes(3);
  });

  it('removes a member and refreshes the team', async () => {
    const user = userEvent.setup();
    apiClient.delete.mockResolvedValue({ data: {} });

    render(<TeamCampaignsSection campaignId="parent-1" canManage />);

    await waitFor(() => {
      expect(screen.getAllByTestId('team-member-remove')).toHaveLength(2);
    });
    await user.click(screen.getAllByTestId('team-member-remove')[0]);

    await waitFor(() => {
      expect(apiClient.delete).toHaveBeenCalledWith('/campaigns/parent-1/team/members/member-1');
    });
  });

  it('renders separate XLM and USDC totals for mixed-asset teams, no combined percentage (#1501)', async () => {
    apiClient.get.mockImplementation((url) =>
      url.endsWith('/team')
        ? Promise.resolve({
            data: {
              members: [
                { ...TEAM_PAYLOAD.members[0], target_amount: 100, raised_amount: 40 },
                {
                  ...TEAM_PAYLOAD.members[1],
                  target_amount: 50,
                  raised_amount: 50,
                  asset_type: 'USDC',
                },
              ],
              totals: {
                target_amount: null,
                raised_amount: null,
                progress_percent: null,
                asset_type: null,
                member_count: 2,
                by_asset: {
                  XLM: {
                    asset_type: 'XLM',
                    target_amount: 100,
                    raised_amount: 40,
                    member_count: 1,
                    progress_percent: 40,
                  },
                  USDC: {
                    asset_type: 'USDC',
                    target_amount: 50,
                    raised_amount: 50,
                    member_count: 1,
                    progress_percent: 100,
                  },
                },
              },
            },
          })
        : Promise.resolve({ data: {} })
    );

    render(<TeamCampaignsSection campaignId="parent-1" canManage={false} />);

    await waitFor(() => {
      expect(screen.getByTestId('team-totals-asset-XLM')).toBeInTheDocument();
    });
    expect(screen.getByTestId('team-totals-asset-XLM').textContent).toContain('"raised":"40 XLM"');
    expect(screen.getByTestId('team-totals-asset-XLM').textContent).toContain('"target":"100 XLM"');
    expect(screen.getByTestId('team-totals-asset-XLM').textContent).toContain('"pct":"40.0"');
    expect(screen.getByTestId('team-totals-asset-USDC').textContent).toContain(
      '"raised":"50 USDC"'
    );
    expect(screen.getByTestId('team-totals-asset-USDC').textContent).toContain(
      '"target":"50 USDC"'
    );
    expect(screen.getByTestId('team-totals-asset-USDC').textContent).toContain('"pct":"100.0"');
    // 90 / 150 would be a meaningless combined 60.0% across units.
    expect(screen.getByTestId('team-totals').textContent).not.toContain('"pct":"60.0"');
  });

  it('still renders one total line for single-asset teams (#1501)', async () => {
    apiClient.get.mockImplementation((url) =>
      url.endsWith('/team')
        ? Promise.resolve({
            data: {
              members: TEAM_PAYLOAD.members,
              totals: {
                ...TEAM_PAYLOAD.totals,
                asset_type: 'XLM',
                by_asset: {
                  XLM: {
                    asset_type: 'XLM',
                    target_amount: 300,
                    raised_amount: 240,
                    member_count: 2,
                    progress_percent: 80,
                  },
                },
              },
            },
          })
        : Promise.resolve({ data: {} })
    );

    render(<TeamCampaignsSection campaignId="parent-1" canManage={false} />);

    await waitFor(() => {
      expect(screen.getByTestId('team-totals-asset-XLM')).toBeInTheDocument();
    });
    expect(screen.queryByTestId('team-totals-asset-USDC')).toBeNull();
    expect(screen.getByTestId('team-totals-asset-XLM').textContent).toContain('"raised":"240 XLM"');
    expect(screen.getByTestId('team-totals-asset-XLM').textContent).toContain('"members":2');
    expect(screen.getByTestId('team-totals-asset-XLM').textContent).toContain('"pct":"80.0"');
  });

  it('surfaces service rejections when adding fails', async () => {
    const user = userEvent.setup();
    apiClient.post.mockRejectedValue({
      response: { data: { error: 'A campaign cannot be a member of itself' } },
    });

    render(<TeamCampaignsSection campaignId="parent-1" canManage />);

    await waitFor(() => {
      expect(screen.getByTestId('team-add-picker')).toBeInTheDocument();
    });
    await user.click(screen.getByTestId('team-add-button'));

    await waitFor(() => {
      expect(screen.getByTestId('team-action-error')).toHaveTextContent(
        'A campaign cannot be a member of itself'
      );
    });
  });
});
