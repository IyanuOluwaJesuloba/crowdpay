import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { api } from '../services/api';
import { stellarExpertTxUrl } from '../config/stellar';

function downloadBlob({ blob, filename }) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

const KNOWN_STATUSES = new Set([
  'active',
  'funded',
  'in_progress',
  'completed',
  'closed',
  'withdrawn',
  'failed',
  'refunded',
  'draft',
  'disputed',
]);

function resolveLocale(i18n) {
  return (i18n?.resolvedLanguage || i18n?.language || 'en').split('-')[0];
}

export function formatReceiptDate(value, locale) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(
      date
    );
  } catch {
    return date.toLocaleString('en');
  }
}

function toError(err, fallbackKey) {
  return err?.message ? { message: err.message } : { key: fallbackKey };
}

export function receiptStatusKey(status) {
  return KNOWN_STATUSES.has(status) ? `taxReceipts.status.${status}` : 'taxReceipts.status.unknown';
}

export default function TaxReceipts() {
  const { t, i18n } = useTranslation();
  const locale = resolveLocale(i18n);
  const [receipts, setReceipts] = useState([]);
  const [loading, setLoading] = useState(true);
  // Each request owns its own busy key ('all' or a receipt id), so finishing
  // one download never clears the busy state of another in-flight request.
  const [busyKeys, setBusyKeys] = useState(() => new Set());
  const inFlightRef = useRef(new Set());
  // Errors keep either the API's own message or a translation key, so the
  // fallback text follows the active language when it changes.
  const [loadError, setLoadError] = useState(null);
  const [downloadError, setDownloadError] = useState(null);
  const mountedRef = useRef(true);
  const loadGeneration = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      loadGeneration.current += 1;
    };
  }, []);

  const loadReceipts = useCallback(() => {
    const generation = ++loadGeneration.current;
    const isCurrent = () => mountedRef.current && loadGeneration.current === generation;
    setLoading(true);
    setLoadError(null);
    api
      .getTaxReceipts()
      .then((data) => {
        if (isCurrent()) setReceipts(data.receipts || []);
      })
      .catch((err) => {
        if (isCurrent()) setLoadError(toError(err, 'taxReceipts.loadError'));
      })
      .finally(() => {
        if (isCurrent()) setLoading(false);
      });
  }, []);

  useEffect(() => {
    loadReceipts();
  }, [loadReceipts]);

  async function runDownload(key, task, fallbackKey) {
    if (inFlightRef.current.has(key)) return;
    inFlightRef.current.add(key);
    setBusyKeys(new Set(inFlightRef.current));
    setDownloadError(null);
    try {
      downloadBlob(await task());
    } catch (err) {
      setDownloadError(toError(err, fallbackKey));
    } finally {
      inFlightRef.current.delete(key);
      setBusyKeys(new Set(inFlightRef.current));
    }
  }

  const downloadAll = () =>
    runDownload('all', () => api.downloadTaxReceiptsPdf(), 'taxReceipts.downloadAllError');

  const downloadOne = (id) =>
    runDownload(id, () => api.downloadTaxReceiptPdf(id), 'taxReceipts.downloadOneError');

  return (
    <main className="container" style={{ paddingTop: '2rem', paddingBottom: '3rem' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.75rem',
          flexWrap: 'wrap',
          marginBottom: '1rem',
        }}
      >
        <div>
          <h1 style={{ fontSize: '1.6rem', fontWeight: 800, margin: 0 }}>
            {t('taxReceipts.title')}
          </h1>
          <p style={{ color: 'var(--color-text-secondary)', margin: '0.35rem 0 0' }}>
            {t('taxReceipts.description')}
          </p>
        </div>
        {receipts.length > 0 && (
          <button
            type="button"
            className="btn-primary"
            disabled={busyKeys.has('all')}
            onClick={downloadAll}
          >
            {busyKeys.has('all') ? t('taxReceipts.preparing') : t('taxReceipts.downloadAll')}
          </button>
        )}
      </div>

      {downloadError && (
        <p className="alert alert--error">{downloadError.message || t(downloadError.key)}</p>
      )}

      {loading ? (
        <p style={{ color: 'var(--color-text-hint)' }}>{t('taxReceipts.loading')}</p>
      ) : loadError ? (
        <div
          className="alert alert--error"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
            flexWrap: 'wrap',
          }}
        >
          <span>{loadError.message || t(loadError.key)}</span>
          <button type="button" className="btn-primary" onClick={loadReceipts}>
            {t('common.retry', { defaultValue: 'Retry' })}
          </button>
        </div>
      ) : receipts.length === 0 ? (
        <p className="alert alert--info">
          {t('taxReceipts.empty')}{' '}
          <Link to="/discover" style={{ color: 'var(--color-accent)', fontWeight: 600 }}>
            {t('taxReceipts.browseCampaigns')}
          </Link>
          .
        </p>
      ) : (
        <div style={{ display: 'grid', gap: '0.75rem' }}>
          {receipts.map((receipt) => (
            <article key={receipt.id} className="campaign-card" style={{ minHeight: 'auto' }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: '0.75rem',
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <Link
                    to={`/campaigns/${receipt.campaign_id}`}
                    style={{ color: 'var(--color-accent)', fontWeight: 700 }}
                  >
                    {receipt.campaign_title}
                  </Link>
                  <div style={{ marginTop: '0.35rem', color: 'var(--color-text-primary)' }}>
                    {Number(receipt.amount).toLocaleString(locale)} {receipt.asset}
                  </div>
                  <div style={{ fontSize: '0.84rem', color: 'var(--color-text-secondary)' }}>
                    {[
                      formatReceiptDate(receipt.created_at, locale),
                      t(receiptStatusKey(receipt.campaign_status)),
                    ]
                      .filter(Boolean)
                      .join(' | ')}
                  </div>
                  {receipt.tx_hash && (
                    <a
                      href={stellarExpertTxUrl(receipt.tx_hash)}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        color: 'var(--color-accent)',
                        display: 'inline-block',
                        fontSize: '0.84rem',
                        marginTop: '0.35rem',
                      }}
                    >
                      {t('taxReceipts.viewTransaction')}
                    </a>
                  )}
                </div>
                <button
                  type="button"
                  disabled={busyKeys.has(receipt.id)}
                  onClick={() => downloadOne(receipt.id)}
                  style={{ alignSelf: 'flex-start' }}
                >
                  {busyKeys.has(receipt.id)
                    ? t('taxReceipts.preparing')
                    : t('taxReceipts.downloadOne')}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
