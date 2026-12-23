import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import * as Sentry from '@sentry/react';
import CampaignShareBar from './CampaignShareBar';
import { api } from '../../services/api';

vi.mock('../../services/api', () => ({
  api: { trackShare: vi.fn() },
}));

vi.mock('@sentry/react', () => ({
  captureException: vi.fn(),
}));

const campaign = {
  id: 'c1',
  title: 'Clean Water',
  description: 'Wells for villages',
  raised_amount: 50,
  target_amount: 100,
  end_date: new Date(Date.now() + 86400000).toISOString(),
};

function renderBar(toast = vi.fn()) {
  render(
    <MemoryRouter>
      <CampaignShareBar campaign={campaign} referralUrl="https://example.test/r" toast={toast} />
    </MemoryRouter>
  );
  return toast;
}

async function clickNativeShare() {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Share' }));
  });
}

describe('CampaignShareBar native share tracking', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.trackShare.mockResolvedValue({});
  });

  afterEach(() => {
    delete navigator.share;
  });

  it('records one native share after the share sheet resolves', async () => {
    let resolveShare;
    navigator.share = vi.fn(
      () =>
        new Promise((resolve) => {
          resolveShare = resolve;
        })
    );
    renderBar();

    await clickNativeShare();
    expect(navigator.share).toHaveBeenCalledTimes(1);
    expect(api.trackShare).not.toHaveBeenCalled();

    await act(async () => {
      resolveShare();
    });

    expect(api.trackShare).toHaveBeenCalledTimes(1);
    expect(api.trackShare).toHaveBeenCalledWith('c1', 'native');
  });

  it('records nothing and shows no error when the user cancels', async () => {
    const abort = new Error('cancelled');
    abort.name = 'AbortError';
    navigator.share = vi.fn().mockRejectedValue(abort);
    const toast = renderBar();

    await clickNativeShare();

    expect(api.trackShare).not.toHaveBeenCalled();
    expect(toast).not.toHaveBeenCalled();
    expect(Sentry.captureException).not.toHaveBeenCalled();
  });

  it('records nothing and keeps error feedback when sharing fails', async () => {
    const failure = new Error('boom');
    navigator.share = vi.fn().mockRejectedValue(failure);
    const toast = renderBar();

    await clickNativeShare();

    expect(api.trackShare).not.toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith('Could not share this campaign. Please try again.', 'error');
    expect(Sentry.captureException).toHaveBeenCalledWith(failure);
  });
});
