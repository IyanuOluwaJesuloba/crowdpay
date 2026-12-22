import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import LanguageToggle from '../../components/LanguageToggle';

const apiMocks = vi.hoisted(() => ({
  getCampaignTranslations: vi.fn(),
}));

vi.mock('../../services/api', () => ({ api: apiMocks }));

describe('LanguageToggle component', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('renders nothing when no translations exist', async () => {
    apiMocks.getCampaignTranslations.mockResolvedValueOnce([]);

    const { container } = render(
      <LanguageToggle
        campaignId="c1"
        defaultLanguage="en"
        defaultTitle="English Title"
        defaultDescription="English Desc"
      />
    );

    await waitFor(() => {
      expect(container.firstChild).toBeNull();
    });
  });

  it('renders language buttons when translations exist and switches translation on click', async () => {
    apiMocks.getCampaignTranslations.mockResolvedValueOnce([
      { locale: 'fr', title: 'Titre Français', description: 'Description Française' },
      { locale: 'es', title: 'Título Español', description: 'Descripción Española' },
    ]);

    const onTranslationChange = vi.fn();

    render(
      <LanguageToggle
        campaignId="c1"
        defaultLanguage="en"
        defaultTitle="English Title"
        defaultDescription="English Desc"
        onTranslationChange={onTranslationChange}
      />
    );

    const frButton = await screen.findByRole('button', { name: /Français/i });
    expect(frButton).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Español/i })).toBeInTheDocument();

    fireEvent.click(frButton);

    await waitFor(() => {
      expect(onTranslationChange).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Titre Français',
          description: 'Description Française',
          language: 'fr',
        })
      );
    });
  });

  it('supports translations with language key instead of locale key', async () => {
    apiMocks.getCampaignTranslations.mockResolvedValueOnce([
      { language: 'de', title: 'Deutscher Titel', description: 'Deutsche Beschreibung' },
    ]);

    const onTranslationChange = vi.fn();

    render(
      <LanguageToggle
        campaignId="c1"
        defaultLanguage="en"
        defaultTitle="English Title"
        defaultDescription="English Desc"
        onTranslationChange={onTranslationChange}
      />
    );

    const deButton = await screen.findByRole('button', { name: /Deutsch/i });
    expect(deButton).toBeInTheDocument();

    fireEvent.click(deButton);

    await waitFor(() => {
      expect(onTranslationChange).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Deutscher Titel',
          description: 'Deutsche Beschreibung',
          language: 'de',
        })
      );
    });

    it('keeps the source language available and avoids duplicate source choices', async () => {
      apiMocks.getCampaignTranslations.mockResolvedValueOnce([
        { locale: 'en', title: 'English API Title', description: 'English API Description' },
        { locale: 'fr', title: 'Titre Français', description: 'Description Française' },
      ]);
      const onTranslationChange = vi.fn();

      render(
        <LanguageToggle
          campaignId="c1"
          defaultLanguage="en"
          defaultTitle="English Source Title"
          defaultDescription="English Source Description"
          onTranslationChange={onTranslationChange}
        />
      );

      const englishButton = await screen.findByRole('button', { name: /English/i });
      expect(screen.getAllByRole('button', { name: /English/i })).toHaveLength(1);

      fireEvent.click(screen.getByRole('button', { name: /Français/i }));
      await waitFor(() => {
        expect(onTranslationChange).toHaveBeenCalledWith(
          expect.objectContaining({
            title: 'Titre Français',
            language: 'fr',
          })
        );
      });

      fireEvent.click(englishButton);
      await waitFor(() => {
        expect(onTranslationChange).toHaveBeenCalledWith(
          expect.objectContaining({
            title: 'English Source Title',
            description: 'English Source Description',
            language: 'en',
          })
        );
      });
    });
  });

  it('uses the campaign locale when the browser language has no translation', async () => {
    apiMocks.getCampaignTranslations.mockResolvedValueOnce([
      { locale: 'fr', title: 'Titre traduit', description: 'Description traduite' },
    ]);
    const onTranslationChange = vi.fn();

    render(
      <LanguageToggle
        campaignId="c1"
        defaultLanguage="fr-CA"
        defaultTitle="Titre par défaut"
        defaultDescription="Description par défaut"
        onTranslationChange={onTranslationChange}
      />
    );

    await waitFor(() => {
      expect(onTranslationChange).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Titre traduit',
          description: 'Description traduite',
          language: 'fr',
        })
      );
    });
  });

  it('keeps the campaign content available and shows a status when translations fail to load', async () => {
    apiMocks.getCampaignTranslations.mockRejectedValueOnce(new Error('network error'));
    render(
      <LanguageToggle
        campaignId="c1"
        defaultLanguage="en"
        defaultTitle="English Title"
        defaultDescription="English description"
      />
    );

    expect(await screen.findByRole('status')).toHaveTextContent(/showing campaign default/i);
  });
});
