import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ActionCenter } from './Dashboard';
import { api } from '../services/api';

vi.mock('../services/api', () => ({
  api: {
    getMilestones: vi.fn(),
    getCampaignUpdates: vi.fn(),
  },
}));

const oldCampaign = (id, title) => ({
  id,
  title,
  status: 'active',
  created_at: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
  deadline: null,
  target_amount: 100,
  raised_amount: 50,
  is_hidden: false,
});

describe('ActionCenter missed-update reminders (#1497)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getMilestones.mockResolvedValue([]);
  });

  it('suppresses the reminder for a failed updates read but keeps successful-empty reminders', async () => {
    api.getCampaignUpdates.mockImplementation((id) => {
      if (id === 'failed') return Promise.reject(new Error('network down'));
      return Promise.resolve({ updates: [] });
    });

    render(
      <MemoryRouter>
        <ActionCenter
          campaigns={[
            oldCampaign('failed', 'Failed Read Campaign'),
            oldCampaign('empty', 'Empty Result Campaign'),
            oldCampaign('other', 'Other Campaign'),
          ]}
        />
      </MemoryRouter>
    );

    // Successful empty results still remind, including other campaigns.
    expect(await screen.findByText('"Empty Result Campaign" needs an update')).toBeInTheDocument();
    expect(screen.getByText('"Other Campaign" needs an update')).toBeInTheDocument();
    // The failed read must not be treated as "no updates posted".
    expect(screen.queryByText('"Failed Read Campaign" needs an update')).not.toBeInTheDocument();
  });

  it('does not remind when the successful read returns a recent update', async () => {
    api.getCampaignUpdates.mockResolvedValue({
      updates: [{ created_at: new Date().toISOString() }],
    });

    render(
      <MemoryRouter>
        <ActionCenter campaigns={[oldCampaign('fresh', 'Fresh Campaign')]} />
      </MemoryRouter>
    );

    // Give the effect a chance to settle, then confirm no reminder rendered.
    await act(async () => {});
    expect(screen.queryByText('"Fresh Campaign" needs an update')).not.toBeInTheDocument();
  });
});
