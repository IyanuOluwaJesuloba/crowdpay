import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../services/api';

const POLL_INTERVAL_MS = 60_000;
const STORAGE_KEY = 'crowdpay.dismissedAnnouncements';
const SEVERITY_RANK = {
  critical: 0,
  warning: 1,
  info: 2,
};

function readDismissed() {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(value) ? new Set(value) : new Set();
  } catch {
    return new Set();
  }
}

function announcementKey(announcement) {
  return `${announcement.id}:${announcement.message}`;
}

function sortAnnouncements(announcements) {
  return [...announcements].sort((a, b) => {
    const severityDiff =
      (SEVERITY_RANK[a.severity] ?? SEVERITY_RANK.info) -
      (SEVERITY_RANK[b.severity] ?? SEVERITY_RANK.info);
    if (severityDiff !== 0) return severityDiff;
    return new Date(b.active_from || 0).getTime() - new Date(a.active_from || 0).getTime();
  });
}

export default function AnnouncementBanner() {
  const { t } = useTranslation();
  const [announcements, setAnnouncements] = useState([]);
  const [dismissed, setDismissed] = useState(() => readDismissed());
  const [, refreshExpiry] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function loadAnnouncements() {
      try {
        const data = await api.getActiveAnnouncements();
        if (!cancelled) setAnnouncements(Array.isArray(data) ? data : []);
      } catch {
        // Preserve current announcements on transient fetch failure so users don't lose active notices
      }
    }

    loadAnnouncements();
    const timer = setInterval(loadAnnouncements, POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  const now = Date.now();
  const visibleAnnouncement = sortAnnouncements(announcements).find((item) => {
    const expiry = Date.parse(item.active_until);
    return !dismissed.has(announcementKey(item)) && (!Number.isFinite(expiry) || expiry > now);
  });
  const visibleExpiry = Date.parse(visibleAnnouncement?.active_until);

  useEffect(() => {
    if (!Number.isFinite(visibleExpiry)) return;
    let timeout;
    function scheduleExpiry() {
      const remaining = visibleExpiry - Date.now();
      if (remaining <= 0) {
        refreshExpiry((revision) => revision + 1);
        return;
      }
      timeout = setTimeout(scheduleExpiry, Math.min(remaining, 2_147_483_647));
    }
    scheduleExpiry();
    return () => clearTimeout(timeout);
  }, [visibleExpiry]);

  if (!visibleAnnouncement) return null;

  function dismiss() {
    const next = new Set(dismissed);
    next.add(announcementKey(visibleAnnouncement));
    setDismissed(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...next]));
  }

  const severity = visibleAnnouncement.severity || 'info';

  return (
    <div role="status" className={`announcement-banner announcement-banner--${severity}`}>
      <div className="announcement-banner__content">
        <span className="announcement-banner__message">{visibleAnnouncement.message}</span>
        {visibleAnnouncement.details_url && (
          <a
            className="announcement-banner__link"
            href={visibleAnnouncement.details_url}
            target="_blank"
            rel="noreferrer"
          >
            {visibleAnnouncement.details_label || t('announcement.details', 'Details')}
            {t('common.details', 'Details')}
          </a>
        )}
      </div>
      <button
        type="button"
        className="announcement-banner__dismiss"
        onClick={dismiss}
        aria-label="Dismiss announcement"
      >
        &times;
      </button>
    </div>
  );
}
