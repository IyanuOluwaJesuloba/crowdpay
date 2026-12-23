import { describe, it, expect, vi, afterEach } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import CreateCampaign from '../../pages/CreateCampaign';
import { renderWithProviders } from '../renderWithProviders';

const mockNavigate = vi.hoisted(() => vi.fn());

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, useNavigate: () => mockNavigate };
});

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
  getMe: vi.fn(),
  checkDuplicateCampaign: vi.fn(),
  createCampaign: vi.fn(),
  getCampaignTemplates: vi.fn(),
  getMyCampaignDraft: vi.fn(),
  saveCampaignDraft: vi.fn(),
  deleteCampaignDraft: vi.fn(),
  saveCampaignTranslation: vi.fn(),
}));

vi.mock('../../services/api', () => ({ api: apiMocks }));

const TEMPLATE = { id: 'tpl-1', name: 'Community project', description: 'Local causes' };

function resetApi() {
  apiMocks.getMe.mockResolvedValue({ id: 'user1', role: 'creator' });
  apiMocks.checkDuplicateCampaign.mockResolvedValue({ isDuplicate: false });
  apiMocks.createCampaign.mockResolvedValue({ id: 'new-campaign' });
  apiMocks.getCampaignTemplates.mockResolvedValue([]);
  apiMocks.getMyCampaignDraft.mockResolvedValue(null);
  apiMocks.saveCampaignDraft.mockResolvedValue({
    id: 'draft-1',
    saved_at: new Date().toISOString(),
  });
  apiMocks.deleteCampaignDraft.mockResolvedValue({});
  apiMocks.saveCampaignTranslation.mockResolvedValue({ id: 'trans-1' });
}

function addTranslation(label, title) {
  fireEvent.click(
    screen.getByRole('button', { name: new RegExp(`\\+ Add Translation \\(${label}`, 'i') })
  );
  fireEvent.change(screen.getByPlaceholderText(new RegExp(`Title in ${label}`, 'i')), {
    target: { value: title },
  });
  fireEvent.click(screen.getByRole('button', { name: /Done/i }));
}

describe('CreateCampaign template catalog recovery', () => {
  afterEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('shows a retry when templates fail and reloads only templates, keeping typed values', async () => {
    resetApi();
    apiMocks.getCampaignTemplates
      .mockRejectedValueOnce(new Error('network down'))
      .mockResolvedValueOnce([TEMPLATE]);
    renderWithProviders(<CreateCampaign />);

    const alert = await screen.findByText(/Campaign templates could not be loaded/i);
    expect(alert.closest('[role="alert"]')).toBeInTheDocument();
    expect(screen.queryByLabelText(/Start with a template/i)).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Campaign title/i), {
      target: { value: 'Typed title' },
    });
    fireEvent.change(screen.getByLabelText(/Fundraising goal/i), { target: { value: '250' } });

    fireEvent.click(screen.getByRole('button', { name: /Retry templates/i }));

    expect(await screen.findByLabelText(/Start with a template/i)).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Community project/i })).toBeInTheDocument();
    expect(screen.queryByText(/Campaign templates could not be loaded/i)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Campaign title/i)).toHaveValue('Typed title');
    expect(screen.getByLabelText(/Fundraising goal/i)).toHaveValue(250);
    expect(apiMocks.getCampaignTemplates).toHaveBeenCalledTimes(2);
  });

  it('treats an empty catalog as success with no error or retry', async () => {
    resetApi();
    renderWithProviders(<CreateCampaign />);

    await screen.findByLabelText(/Campaign title/i);
    await waitFor(() => expect(apiMocks.getCampaignTemplates).toHaveBeenCalledTimes(1));
    expect(screen.queryByText(/Campaign templates could not be loaded/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Retry templates/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Start with a template/i)).not.toBeInTheDocument();
  });
});

describe('CreateCampaign translation save recovery', () => {
  afterEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  async function launchWithTranslations() {
    renderWithProviders(<CreateCampaign />);
    fireEvent.change(await screen.findByLabelText(/Campaign title/i), {
      target: { value: 'Global campaign' },
    });
    fireEvent.change(screen.getByLabelText(/Fundraising goal/i), { target: { value: '1000' } });
    fireEvent.click(screen.getByRole('button', { name: /Continue to details/i }));
    await screen.findByRole('button', { name: /\+ Add Translation \(French/i });
    addTranslation('French', 'Campagne mondiale');
    addTranslation('Spanish', 'Campaña global');
    fireEvent.click(screen.getByRole('button', { name: /Continue to milestones/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Launch campaign/i }));
  }

  it('keeps failed locales, retries only those, and never recreates the campaign', async () => {
    resetApi();
    apiMocks.saveCampaignTranslation.mockImplementation((id, { locale }) =>
      locale === 'fr' ? Promise.reject(new Error('fail')) : Promise.resolve({ id: 't' })
    );
    await launchWithTranslations();

    expect(await screen.findByText(/some translations could not be saved/i)).toBeInTheDocument();
    expect(screen.getByText(/Campagne mondiale/)).toBeInTheDocument();
    expect(screen.queryByText(/Campaña global/)).not.toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalledWith('/campaigns/new-campaign', expect.anything());

    apiMocks.saveCampaignTranslation.mockResolvedValue({ id: 't' });
    fireEvent.click(screen.getByRole('button', { name: /Retry failed translations/i }));

    await waitFor(() =>
      expect(mockNavigate).toHaveBeenCalledWith('/campaigns/new-campaign', {
        state: { created: true, coverUploadError: undefined },
      })
    );
    const calls = apiMocks.saveCampaignTranslation.mock.calls.map(([, body]) => body.locale);
    expect(calls).toEqual(['fr', 'es', 'fr']);
    expect(apiMocks.saveCampaignTranslation).toHaveBeenLastCalledWith(
      'new-campaign',
      expect.objectContaining({ locale: 'fr', title: 'Campagne mondiale' })
    );
    expect(apiMocks.createCampaign).toHaveBeenCalledTimes(1);
  });

  it('keeps the recovery panel when a retry fails again', async () => {
    resetApi();
    apiMocks.saveCampaignTranslation.mockRejectedValue(new Error('fail'));
    await launchWithTranslations();

    await screen.findByText(/some translations could not be saved/i);
    fireEvent.click(screen.getByRole('button', { name: /Retry failed translations/i }));

    await waitFor(() => expect(apiMocks.saveCampaignTranslation).toHaveBeenCalledTimes(4));
    expect(await screen.findByRole('button', { name: /Retry failed translations/i })).toBeEnabled();
    expect(screen.getByText(/Campagne mondiale/)).toBeInTheDocument();
    expect(screen.getByText(/Campaña global/)).toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalledWith('/campaigns/new-campaign', expect.anything());
    expect(apiMocks.createCampaign).toHaveBeenCalledTimes(1);
  });

  it('navigates straight to the campaign when every translation saves', async () => {
    resetApi();
    await launchWithTranslations();

    await waitFor(() =>
      expect(mockNavigate).toHaveBeenCalledWith('/campaigns/new-campaign', expect.anything())
    );
    expect(screen.queryByText(/some translations could not be saved/i)).not.toBeInTheDocument();
  });
});
