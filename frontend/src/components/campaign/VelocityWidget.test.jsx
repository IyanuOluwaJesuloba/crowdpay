import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import VelocityWidget from './VelocityWidget';
import { api } from '../../services/api';

vi.mock('../../services/api', () => ({
  api: {
    getCampaignVelocity: vi.fn(),
    updateVelocityThreshold: vi.fn(),
  },
}));

vi.mock('recharts', () => {
  const Stub = ({ children }) => <div>{children}</div>;
  return {
    ResponsiveContainer: Stub,
    LineChart: Stub,
    Line: () => null,
    XAxis: () => null,
    YAxis: () => null,
    Tooltip: () => null,
    CartesianGrid: () => null,
  };
});

const FIVE_MINUTES = 5 * 60 * 1000;

function velocityResponse(threshold) {
  return {
    velocity: { amount_per_hour: 10, amount_per_day: 240 },
    alerts: { threshold, is_below_threshold: false },
    trends: { view_7d: [], view_30d: [] },
    category_comparison: {},
  };
}

async function flush() {
  await act(async () => {});
}

async function advancePoll() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
  });
}

describe('VelocityWidget threshold refresh', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('updates a clean threshold field from refreshed server data', async () => {
    api.getCampaignVelocity
      .mockResolvedValueOnce(velocityResponse(5))
      .mockResolvedValueOnce(velocityResponse(8));

    render(<VelocityWidget campaignId="c1" />);
    await flush();

    const input = screen.getByLabelText(/Alert when hourly velocity drops below/);
    expect(input).toHaveValue(5);

    await advancePoll();

    expect(api.getCampaignVelocity).toHaveBeenCalledTimes(2);
    expect(input).toHaveValue(8);
  });

  it('keeps an unsaved threshold edit through automatic refresh', async () => {
    api.getCampaignVelocity
      .mockResolvedValueOnce(velocityResponse(5))
      .mockResolvedValueOnce(velocityResponse(8));

    render(<VelocityWidget campaignId="c1" />);
    await flush();

    const input = screen.getByLabelText(/Alert when hourly velocity drops below/);
    fireEvent.change(input, { target: { value: '12' } });

    await advancePoll();

    expect(api.getCampaignVelocity).toHaveBeenCalledTimes(2);
    expect(input).toHaveValue(12);
  });

  it('reconciles with the saved value and resumes refresh after a successful save', async () => {
    api.getCampaignVelocity
      .mockResolvedValueOnce(velocityResponse(5))
      .mockResolvedValueOnce(velocityResponse(20));
    api.updateVelocityThreshold.mockResolvedValueOnce({ threshold: 12.5 });

    render(<VelocityWidget campaignId="c1" />);
    await flush();

    const input = screen.getByLabelText(/Alert when hourly velocity drops below/);
    fireEvent.change(input, { target: { value: '12.50' } });
    fireEvent.click(screen.getByRole('button', { name: 'Set Alert' }));
    await flush();

    expect(api.updateVelocityThreshold).toHaveBeenCalledWith('c1', 12.5);
    expect(input).toHaveValue(12.5);

    await advancePoll();

    expect(input).toHaveValue(20);
  });

  it('keeps the edit dirty when saving fails', async () => {
    api.getCampaignVelocity
      .mockResolvedValueOnce(velocityResponse(5))
      .mockResolvedValueOnce(velocityResponse(8));
    api.updateVelocityThreshold.mockRejectedValueOnce(new Error('nope'));

    render(<VelocityWidget campaignId="c1" />);
    await flush();

    const input = screen.getByLabelText(/Alert when hourly velocity drops below/);
    fireEvent.change(input, { target: { value: '12' } });
    fireEvent.click(screen.getByRole('button', { name: 'Set Alert' }));
    await flush();
    await advancePoll();

    expect(input).toHaveValue(12);
  });
});
