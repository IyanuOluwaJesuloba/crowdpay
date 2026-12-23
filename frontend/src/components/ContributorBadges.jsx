import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api';

export function BadgeChip({ badge }) {
  const earnedDate = badge.earned_at ? new Date(badge.earned_at).toLocaleDateString() : null;

  return (
    <details style={{ position: 'relative' }}>
      <summary
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.4rem',
          cursor: 'pointer',
          listStylePosition: 'inside',
          fontSize: '0.78rem',
          fontWeight: 600,
          padding: '0.3rem 0.65rem',
          borderRadius: '99px',
          border: '1px solid var(--color-border-lighter)',
          color: badge.earned ? 'var(--color-accent)' : 'var(--color-text-hint)',
          background: badge.earned ? 'var(--color-accent-bg, rgba(99,102,241,0.1))' : 'transparent',
        }}
      >
        <span>{badge.label}</span>
        <span>{badge.earned ? 'Earned' : 'Not earned'}</span>
      </summary>
      <div
        style={{
          position: 'absolute',
          zIndex: 1,
          top: '100%',
          left: 0,
          width: 'max-content',
          maxWidth: 'min(18rem, 80vw)',
          marginTop: '0.35rem',
          padding: '0.75rem',
          border: '1px solid var(--color-border-lighter)',
          borderRadius: '0.5rem',
          background: 'var(--color-surface, white)',
          color: 'var(--color-text, #111827)',
          boxShadow: '0 4px 12px rgba(0, 0, 0, 0.12)',
          fontSize: '0.8rem',
        }}
      >
        <p>{badge.description}</p>
        <p style={{ marginTop: '0.35rem' }}>
          {badge.earned
            ? earnedDate
              ? `Earned on ${earnedDate}`
              : 'Earned date unavailable'
            : 'Not earned yet'}
        </p>
      </div>
    </details>
  );
}

export default function ContributorBadges() {
  const [badges, setBadges] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .getMyBadges()
      .then(setBadges)
      .catch((err) => setError(err.message || 'Could not load badges'));
  }, []);

  const earnedCount = badges?.filter((badge) => badge.earned).length || 0;

  return (
    <div className="campaign-card" style={{ marginBottom: '2rem' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.75rem',
          flexWrap: 'wrap',
          marginBottom: '0.75rem',
        }}
      >
        <h2 style={{ fontSize: '1.15rem', fontWeight: 700 }}>
          Badges {badges && `(${earnedCount}/${badges.length})`}
        </h2>
        <Link
          to="/leaderboard"
          style={{ color: 'var(--color-accent)', fontWeight: 600, fontSize: '0.85rem' }}
        >
          View leaderboard
        </Link>
      </div>

      {error && <p className="alert alert--error">{error}</p>}
      {!badges && !error && <p style={{ color: 'var(--color-text-hint)' }}>Loading badges…</p>}

      {badges && (
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          {badges.map((badge) => (
            <BadgeChip key={badge.id} badge={badge} />
          ))}
        </div>
      )}
    </div>
  );
}
