import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import CreateCampaign from '../../pages/CreateCampaign';
import { renderWithProviders } from '../renderWithProviders';

vi.mock('react-simplemde-editor', () => ({
  default: ({ id, value, onChange }) => (
    <textarea id={id} value={value} onChange={(e) => onChange(e.target.value)} />
  ),
}));

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'user1', role: 'creator', kyc_status: 'verified' },
    ready: true,
    updateUser: vi.fn(),
  }),
}));

const apiMocks = vi.hoisted(() => ({
  getMe: vi.fn().mockResolvedValue({ id: 'user1', role: 'creator' }),
  checkDuplicateCampaign: vi.fn().mockResolvedValue({ isDuplicate: false }),
  createCampaign: vi.fn().mockResolvedValue({ id: 'new-campaign' }),
  uploadCampaignCoverImage: vi.fn().mockResolvedValue({}),
  getCampaignTemplates: vi.fn().mockResolvedValue([]),
  getMyCampaignDraft: vi.fn().mockResolvedValue(null),
  saveCampaignDraft: vi
    .fn()
    .mockResolvedValue({ id: 'draft-1', saved_at: new Date().toISOString() }),
  deleteCampaignDraft: vi.fn().mockResolvedValue({}),
  saveCampaignTranslation: vi.fn().mockResolvedValue({ id: 'trans-1' }),
}));

vi.mock('../../services/api', () => ({ api: apiMocks }));

function deferredFileReaders() {
  const pending = [];
  class FakeFileReader {
    constructor() {
      this.result = '';
      this.onload = null;
    }

    readAsDataURL(file) {
      this.file = file;
      pending.push(this);
    }

    complete(value) {
      this.result = value;
      this.onload?.();
    }
  }
  vi.stubGlobal('FileReader', FakeFileReader);
  return pending;
}

async function openCoverStep() {
  renderWithProviders(<CreateCampaign />);
  fireEvent.change(await screen.findByLabelText(/Campaign title/i), {
    target: { value: 'Cover campaign' },
  });
  fireEvent.change(screen.getByLabelText(/Fundraising goal/i), {
    target: { value: '100' },
  });
  fireEvent.click(screen.getByRole('button', { name: /Continue to details/i }));
  return screen.findByLabelText(/Cover image/i);
}

describe('CreateCampaign page', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllGlobals();
    window.history.replaceState({}, '');
  });

  it('submits the campaign creation form with correct values', async () => {
    renderWithProviders(<CreateCampaign />);

    const title = await screen.findByLabelText(/Campaign title/i);
    fireEvent.change(title, { target: { value: 'New campaign' } });

    const target = screen.getByLabelText(/Fundraising goal/i);
    fireEvent.change(target, { target: { value: '500' } });

    fireEvent.click(screen.getByRole('button', { name: /Continue to details/i }));

    const description = await screen.findByLabelText(/Description/i);
    fireEvent.change(description, { target: { value: 'This is a test campaign.' } });

    fireEvent.click(screen.getByRole('button', { name: /Continue to milestones/i }));

    fireEvent.click(await screen.findByRole('button', { name: /Launch campaign/i }));

    await waitFor(() => {
      expect(apiMocks.createCampaign).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'New campaign',
          description: 'This is a test campaign.',
          target_amount: '500',
        })
      );
    });
  });

  it('allows adding translations and saves them when campaign is launched', async () => {
    renderWithProviders(<CreateCampaign />);

    const title = await screen.findByLabelText(/Campaign title/i);
    fireEvent.change(title, { target: { value: 'Global Campaign' } });

    const target = screen.getByLabelText(/Fundraising goal/i);
    fireEvent.change(target, { target: { value: '1000' } });

    fireEvent.click(screen.getByRole('button', { name: /Continue to details/i }));

    const frBtn = await screen.findByRole('button', {
      name: /\+ Add Translation \(French \(Français\)\)/i,
    });
    fireEvent.click(frBtn);

    const translatedTitleInput = screen.getByPlaceholderText(/Title in French \(Français\)/i);
    fireEvent.change(translatedTitleInput, { target: { value: 'Campagne Mondiale' } });

    const translatedDescInput = screen.getByPlaceholderText(/Description in French \(Français\)/i);
    fireEvent.change(translatedDescInput, { target: { value: 'Description en français' } });

    fireEvent.click(screen.getByRole('button', { name: /Done/i }));

    fireEvent.click(screen.getByRole('button', { name: /Continue to milestones/i }));

    fireEvent.click(await screen.findByRole('button', { name: /Launch campaign/i }));

    await waitFor(() => {
      expect(apiMocks.createCampaign).toHaveBeenCalled();
      expect(apiMocks.saveCampaignTranslation).toHaveBeenCalledWith(
        'new-campaign',
        expect.objectContaining({
          locale: 'fr',
          title: 'Campagne Mondiale',
          description: 'Description en français',
        })
      );
    });
  });

  it('shows the latest cover preview when an earlier file read finishes last', async () => {
    const pending = deferredFileReaders();
    const input = await openCoverStep();
    const first = new File(['one'], 'first.png', { type: 'image/png' });
    const second = new File(['two'], 'second.png', { type: 'image/png' });

    fireEvent.change(input, { target: { files: [first] } });
    fireEvent.change(input, { target: { files: [second] } });
    act(() => {
      pending[1].complete('data:second');
      pending[0].complete('data:first');
    });

    expect(screen.getByAltText('Cover preview')).toHaveAttribute('src', 'data:second');
  });

  it('drops the cover preview when the selection is cleared before a read finishes', async () => {
    const pending = deferredFileReaders();
    const input = await openCoverStep();
    const file = new File(['one'], 'first.png', { type: 'image/png' });

    fireEvent.change(input, { target: { files: [file] } });
    fireEvent.change(input, { target: { files: [] } });
    act(() => {
      pending[0].complete('data:stale');
    });

    expect(screen.queryByAltText('Cover preview')).not.toBeInTheDocument();
  });

  it('ignores a cover read that finishes after the page unmounts', async () => {
    const pending = deferredFileReaders();
    const view = renderWithProviders(<CreateCampaign />);
    fireEvent.change(await screen.findByLabelText(/Campaign title/i), {
      target: { value: 'Cover campaign' },
    });
    fireEvent.change(screen.getByLabelText(/Fundraising goal/i), {
      target: { value: '100' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Continue to details/i }));
    const input = await screen.findByLabelText(/Cover image/i);
    fireEvent.change(input, {
      target: { files: [new File(['one'], 'first.png', { type: 'image/png' })] },
    });

    view.unmount();

    expect(() => {
      act(() => {
        pending[0].complete('data:gone');
      });
    }).not.toThrow();
  });

  it('shows a cover validation error and ignores the superseded preview read', async () => {
    const pending = deferredFileReaders();
    const input = await openCoverStep();
    expect(input).toHaveAttribute('aria-describedby', 'cc-cover-help');
    fireEvent.change(input, {
      target: { files: [new File(['first'], 'first.png', { type: 'image/png' })] },
    });
    fireEvent.change(input, {
      target: { files: [new File(['notes'], 'notes.txt', { type: 'text/plain' })] },
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Cover image must be JPG, PNG, or WEBP.');
    expect(input).toHaveAttribute('aria-describedby', 'cc-cover-help cc-cover-error');
    act(() => pending[0].complete('data:stale'));
    expect(screen.queryByAltText('Cover preview')).not.toBeInTheDocument();

    fireEvent.change(input, {
      target: { files: [new File(['next'], 'next.png', { type: 'image/png' })] },
    });
    expect(screen.queryByText('Cover image must be JPG, PNG, or WEBP.')).not.toBeInTheDocument();
  });

  it('shows an inline error for an oversized cover image', async () => {
    const input = await openCoverStep();
    const image = new File(['image'], 'large.png', { type: 'image/png' });
    Object.defineProperty(image, 'size', { value: 5 * 1024 * 1024 + 1 });
    fireEvent.change(input, { target: { files: [image] } });
    expect(screen.getByRole('alert')).toHaveTextContent('Cover image must be smaller than 5MB.');
    expect(input).toHaveAttribute('aria-describedby', 'cc-cover-help cc-cover-error');
  });
});
