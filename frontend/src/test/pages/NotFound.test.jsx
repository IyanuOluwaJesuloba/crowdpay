import { describe, it, expect, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import NotFound from '../../pages/NotFound';

describe('NotFound page', () => {
  afterEach(() => {
    useTranslation().i18n.language = 'en';
  });

  it('renders the 404 heading and a link back to home', () => {
    render(
      <MemoryRouter>
        <NotFound />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: /Page not found/i })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Home/i })[0]).toBeInTheDocument();
  });

  it('renders all copy in French with unchanged destinations', () => {
    useTranslation().i18n.language = 'fr';
    render(
      <MemoryRouter>
        <NotFound />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: 'Page introuvable' })).toBeInTheDocument();
    expect(
      screen.getByText("La page que vous recherchez n'existe pas ou a été déplacée.")
    ).toBeInTheDocument();
    expect(screen.getByText('Vous cherchez peut-être :')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Accueil' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: 'Créer une campagne' })).toHaveAttribute(
      'href',
      '/campaigns/new'
    );
    expect(screen.getByRole('link', { name: 'Tableau de bord' })).toHaveAttribute(
      'href',
      '/dashboard'
    );
    expect(screen.getByRole('button', { name: '← Retour' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: "Retour à l'accueil" })).toBeInTheDocument();
    expect(screen.queryByText(/Page not found|Go back|Back to home/)).not.toBeInTheDocument();
  });
});
