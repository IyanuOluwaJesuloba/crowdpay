import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CampaignUpdatesTab from '../campaign/tabs/CampaignUpdatesTab';

describe('CampaignUpdatesTab', () => {
  it('renders successful empty state correctly when there are no updates', () => {
    render(<CampaignUpdatesTab updates={[]} updatesLoading={false} updatesLoadError={null} />);
    expect(screen.getByText('Updates (0)')).toBeDefined();
    expect(screen.getByText('No updates posted yet.')).toBeDefined();
  });

  it('renders failed initial load error and retry button distinctly', async () => {
    const handleReload = vi.fn();
    render(
      <CampaignUpdatesTab
        updates={[]}
        updatesLoading={false}
        updatesLoadError="Network error"
        reloadUpdates={handleReload}
      />
    );

    expect(screen.getByText('Failed to load updates')).toBeDefined();
    expect(screen.getByText('Network error')).toBeDefined();

    const retryBtn = screen.getByRole('button', { name: /retry/i });
    expect(retryBtn).toBeDefined();

    await userEvent.click(retryBtn);
    expect(handleReload).toHaveBeenCalledTimes(1);
  });

  it('renders successful list of updates when loaded successfully', () => {
    const updates = [
      {
        id: 'u1',
        title: 'First Update',
        body: 'Hello world',
        author_name: 'Creator',
        created_at: new Date().toISOString(),
      },
    ];

    render(
      <CampaignUpdatesTab
        updates={updates}
        updatesLoading={false}
        updatesLoadError={null}
      />
    );

    expect(screen.getByText('Updates (1)')).toBeDefined();
    expect(screen.getByText('First Update')).toBeDefined();
    expect(screen.getByText('Hello world')).toBeDefined();
  });
});
