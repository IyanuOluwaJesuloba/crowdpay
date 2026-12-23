import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import CampaignRewardsTab from '../../components/campaign/tabs/CampaignRewardsTab';

describe('CampaignRewardsTab', () => {
  it('uses the tier asset rate and keeps the original asset amount visible', () => {
    const formatNairaForAsset = vi.fn((amount, asset) =>
      asset === 'XLM' ? '1,600' : null
    );

    render(
      <CampaignRewardsTab
        tiers={[{ id: 'tier-1', title: 'Supporter', min_amount: 10, asset_type: 'XLM' }]}
        formatNairaForAsset={formatNairaForAsset}
      />
    );

    expect(screen.getByText(/10\+ XLM/)).toBeInTheDocument();
    expect(screen.getByText(/≈ ₦1,600 approx./)).toBeInTheDocument();
    expect(formatNairaForAsset).toHaveBeenCalledWith(10, 'XLM');
  });

  it('omits the estimate when the tier asset has no rate', () => {
    const formatNairaForAsset = vi.fn(() => null);

    render(
      <CampaignRewardsTab
        tiers={[{ id: 'tier-1', title: 'Supporter', min_amount: 10, asset_type: 'NEW' }]}
        formatNairaForAsset={formatNairaForAsset}
      />
    );

    expect(screen.getByText(/10\+ NEW/)).toBeInTheDocument();
    expect(screen.queryByTitle('Approximate NGN value')).not.toBeInTheDocument();
  });
});
