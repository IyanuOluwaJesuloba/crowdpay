import React from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router-dom';

export default function NotFound() {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();

  const handleGoBack = () => {
    // A direct visit to an invalid route has no in-app entry to return to:
    // react-router marks that first location with the "default" key and the
    // browser history index stays at 0. Fall back home instead of leaving
    // the app (or doing nothing) via navigate(-1).
    const historyIndex = window.history.state?.idx;
    const hasInAppHistory =
      location.key !== 'default' || (typeof historyIndex === 'number' && historyIndex > 0);
    if (hasInAppHistory) {
      navigate(-1);
    } else {
      navigate('/');
    }
  };

  return (
    <main
      className="container page-narrow"
      style={{ paddingTop: '4rem', paddingBottom: '4rem', textAlign: 'center' }}
    >
      <div style={styles.code}>404</div>
      <h1 style={styles.heading}>{t('notFound.heading')}</h1>
      <p style={styles.sub}>{t('notFound.description')}</p>
      <div style={styles.suggestions}>
        <p style={styles.suggestionsTitle}>{t('notFound.suggestionsTitle')}</p>
        <div style={styles.suggestionsList}>
          <Link to="/" style={styles.suggestionLink}>
            {t('notFound.home')}
          </Link>
          <span style={styles.separator}>•</span>
          <Link to="/campaigns/new" style={styles.suggestionLink}>
            {t('notFound.createCampaign')}
          </Link>
          <span style={styles.separator}>•</span>
          <Link to="/dashboard" style={styles.suggestionLink}>
            {t('notFound.dashboard')}
          </Link>
        </div>
      </div>
      <div style={styles.actions}>
        <button type="button" className="btn-primary" onClick={handleGoBack}>
          {t('notFound.goBack')}
        </button>
        <Link
          to="/"
          className="btn-secondary"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '0.6rem 1.2rem',
            borderRadius: '8px',
            fontSize: '0.95rem',
            textDecoration: 'none',
          }}
        >
          {t('notFound.backHome')}
        </Link>
      </div>
    </main>
  );
}

const styles = {
  code: {
    fontSize: '5rem',
    fontWeight: 800,
    color: 'var(--color-accent-lighter)',
    lineHeight: 1,
    marginBottom: '0.5rem',
  },
  heading: {
    fontSize: '1.5rem',
    fontWeight: 700,
    color: 'var(--color-text-primary)',
    marginBottom: '0.75rem',
  },
  sub: {
    color: 'var(--color-text-hint)',
    fontSize: '1rem',
    lineHeight: 1.55,
    marginBottom: '1.5rem',
  },
  suggestions: {
    marginBottom: '2rem',
    padding: '1rem',
    backgroundColor: 'var(--color-bg-secondary)',
    borderRadius: '8px',
  },
  suggestionsTitle: {
    fontSize: '0.9rem',
    fontWeight: 600,
    color: 'var(--color-text-primary)',
    marginBottom: '0.5rem',
  },
  suggestionsList: {
    display: 'flex',
    gap: '0.5rem',
    justifyContent: 'center',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  suggestionLink: {
    color: 'var(--color-accent)',
    textDecoration: 'none',
    fontSize: '0.9rem',
  },
  separator: { color: 'var(--color-text-hint)' },
  actions: {
    display: 'flex',
    gap: '0.75rem',
    justifyContent: 'center',
    flexWrap: 'wrap',
  },
};
