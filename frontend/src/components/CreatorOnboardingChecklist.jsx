import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  dismissCreatorChecklist,
  getCreatorChecklistProgress,
  isCreatorChecklistDismissed,
  shouldShowCreatorChecklist,
} from '../lib/onboarding';
import { loadDraft } from '../lib/campaignDraft';

/**
 * Lightweight creator onboarding checklist for the dashboard.
 * Progress is derived from already-loaded user/campaign state (no extra fetches).
 */
export default function CreatorOnboardingChecklist({ user, campaigns = [], stats = null }) {
  const { t } = useTranslation();
  const [dismissed, setDismissed] = useState(() => isCreatorChecklistDismissed());

  const draftForm = useMemo(() => {
    try {
      return loadDraft()?.form || null;
    } catch {
      return null;
    }
  }, []);

  const progress = useMemo(
    () => getCreatorChecklistProgress(user, campaigns, draftForm),
    [user, campaigns, draftForm]
  );

  const visible = shouldShowCreatorChecklist({ user, campaigns, stats, dismissed });
  if (!visible) return null;

  function handleDismiss() {
    dismissCreatorChecklist();
    setDismissed(true);
  }

  return (
    <section
      className="creator-checklist"
      aria-label={t('creatorChecklist.ariaLabel')}
      data-testid="creator-onboarding-checklist"
    >
      <div className="creator-checklist__header">
        <div>
          <h2 className="creator-checklist__title">{t('creatorChecklist.title')}</h2>
          <p className="creator-checklist__subtitle">{t('creatorChecklist.subtitle')}</p>
        </div>
        <button type="button" className="creator-checklist__dismiss" onClick={handleDismiss}>
          {t('creatorChecklist.dismiss')}
        </button>
      </div>

      <div className="creator-checklist__progress">
        <div
          className="progress-bar"
          role="progressbar"
          aria-label={t('creatorChecklist.progressLabel')}
          aria-valuenow={progress.percent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuetext={t(
            progress.doneCount === 1
              ? 'creatorChecklist.progressText_one'
              : 'creatorChecklist.progressText_other',
            { count: progress.doneCount, total: progress.total }
          )}
        >
          <div
            className="progress-bar-fill"
            style={{ width: `${progress.percent}%`, background: 'var(--color-accent)' }}
          />
        </div>
        <span className="creator-checklist__percent">
          {progress.doneCount}/{progress.total} · {progress.percent}%
        </span>
      </div>

      <ul className="creator-checklist__list">
        {progress.items.map((item) => (
          <li key={item.id} className={`creator-checklist__item${item.done ? ' is-done' : ''}`}>
            <span className="creator-checklist__check" aria-hidden="true">
              {item.done ? '✓' : ''}
            </span>
            {item.done ? (
              <span className="creator-checklist__label">
                {t(`creatorChecklist.items.${item.id}`)}
              </span>
            ) : (
              <Link className="creator-checklist__link" to={item.href}>
                {t(`creatorChecklist.items.${item.id}`)}
              </Link>
            )}
            <span className="sr-only">
              {item.done ? t('creatorChecklist.completed') : t('creatorChecklist.incomplete')}
            </span>
          </li>
        ))}
      </ul>
      <p className="creator-checklist__hint">
        {t('creatorChecklist.hintPrefix')}
        <Link to="/profile">{t('creatorChecklist.hintLink')}</Link>
        {t('creatorChecklist.hintSuffix')}
      </p>
    </section>
  );
}
