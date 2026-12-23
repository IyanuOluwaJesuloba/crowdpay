import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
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
    expect(screen.getByRole('link', { name: "Retour à l'accueil" })).toHaveAttribute('href', '/');
    expect(screen.queryByRole('button', { name: "Retour à l'accueil" })).not.toBeInTheDocument();
    expect(screen.queryByText(/Page not found|Go back|Back to home/)).not.toBeInTheDocument();
  });

  it('Back to home is a single link control, not a button nested in a link (#1392)', () => {
    render(
      <MemoryRouter>
        <NotFound />
      </MemoryRouter>
    );
    const backHome = screen.getByRole('link', { name: /Back to home/i });
    expect(backHome).toHaveAttribute('href', '/');
    expect(backHome.querySelector('button')).toBeNull();
    expect(screen.queryByRole('button', { name: /Back to home/i })).not.toBeInTheDocument();
  });

  it('Go back recovers home on a direct 404 visit with no in-app history (#1394)', () => {
    render(
      <MemoryRouter initialEntries={['/no-such-route']}>
        <Routes>
          <Route path="/" element={<p>Home page</p>} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </MemoryRouter>
    );
    fireEvent.click(screen.getByRole('button', { name: /Go back/i }));
    expect(screen.getByText('Home page')).toBeInTheDocument();
  });

  it('Go back returns to the previous in-app page when history exists (#1394)', () => {
    render(
      <MemoryRouter initialEntries={['/dashboard', '/no-such-route']} initialIndex={1}>
        <Routes>
          <Route path="/dashboard" element={<p>Dashboard page</p>} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </MemoryRouter>
    );
    fireEvent.click(screen.getByRole('button', { name: /Go back/i }));
    expect(screen.getByText('Dashboard page')).toBeInTheDocument();
  });
});
