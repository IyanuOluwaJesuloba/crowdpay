/* global Event */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import Widget from './Widget';

function setVisibility(state) {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => state,
  });
  document.dispatchEvent(new Event('visibilitychange'));
}

function renderWidget() {
  return render(
    <MemoryRouter initialEntries={['/embed/campaigns/test-id']}>
      <Routes>
        <Route path="/embed/campaigns/:id" element={<Widget />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('Widget polling interval lifecycle', () => {
  let setIntervalSpy;
  let clearIntervalSpy;

  beforeEach(() => {
    setVisibility('visible');
    // Keep load()'s fetch pending so the effect performs no state updates.
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => {}))
    );
    setIntervalSpy = vi.spyOn(window, 'setInterval');
    clearIntervalSpy = vi.spyOn(window, 'clearInterval');
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    setVisibility('visible');
  });

  it('clears the polling interval when the tab becomes hidden', () => {
    renderWidget();

    // On mount (visible) start() schedules the 30s poll exactly once.
    expect(setIntervalSpy).toHaveBeenCalledTimes(1);
    const intervalId = setIntervalSpy.mock.results[0].value;

    // Hiding the tab must actually clear the interval. The bug inverted the
    // guard so stop() returned early and never reached clearInterval.
    setVisibility('hidden');
    expect(clearIntervalSpy).toHaveBeenCalledWith(intervalId);
  });

  it('does not accumulate intervals across hide/show cycles', () => {
    renderWidget();
    expect(setIntervalSpy).toHaveBeenCalledTimes(1);

    setVisibility('hidden');
    setVisibility('visible');
    setVisibility('hidden');
    setVisibility('visible');

    // Each hide clears the live interval before the next show starts a new one,
    // so exactly one interval is ever outstanding (started = cleared + 1).
    expect(clearIntervalSpy.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(setIntervalSpy.mock.calls.length).toBe(clearIntervalSpy.mock.calls.length + 1);
  });
});

describe('Widget campaign identity', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('does not keep campaign A data after navigating to campaign B', async () => {
    let resolveB;
    vi.stubGlobal(
      'fetch',
      vi.fn((url) => {
        if (String(url).includes('/campaigns/campaign-a/')) {
          return Promise.resolve({
            ok: true,
            json: async () => ({
              title: 'Campaign A',
              raised_amount: 10,
              target_amount: 100,
              asset_type: 'USDC',
              contributor_count: 1,
              contribution_url: 'https://example.test/a',
            }),
          });
        }
        return new Promise((resolve) => {
          resolveB = resolve;
        });
      })
    );

    render(
      <MemoryRouter initialEntries={['/embed/campaigns/campaign-a']}>
        <Link to="/embed/campaigns/campaign-b">Open next widget</Link>
        <Routes>
          <Route path="/embed/campaigns/:id" element={<Widget />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText('Campaign A')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: 'Open next widget' }));
    await waitFor(() => {
      expect(screen.queryByText('Campaign A')).not.toBeInTheDocument();
    });
    expect(screen.queryByText('Back this project')).not.toBeInTheDocument();

    resolveB({
      ok: false,
      status: 404,
      json: async () => ({}),
    });
    expect(await screen.findByText('Campaign not found')).toBeInTheDocument();
    expect(screen.queryByText('Campaign A')).not.toBeInTheDocument();
  });
});
