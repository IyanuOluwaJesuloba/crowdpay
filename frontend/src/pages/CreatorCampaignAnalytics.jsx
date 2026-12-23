import React, { useEffect, useState, useCallback, useRef } from 'react';
import { Link, useParams, Navigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import VelocityWidget from '../components/campaign/VelocityWidget';

import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
} from 'recharts';

const DONUT_COLORS = ['#7c3aed', '#22c55e', '#f59e0b', '#ef4444', '#3b82f6', '#ec4899', '#14b8a6'];

function isRateLimitError(err) {
  return err?.status === 429 || err?.response?.status === 429;
}

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function StatCard({ label, value }) {
  return (
    <div className="campaign-card" style={{ minHeight: 'auto', padding: '0.6rem 0.75rem' }}>
      <strong style={{ fontSize: '1rem' }}>{value}</strong>
      <div style={{ fontSize: '0.78rem', color: 'var(--color-text-hint)' }}>{label}</div>
    </div>
  );
}

export default function CreatorCampaignAnalytics() {
  const { campaignId } = useParams();
  const { user, ready } = useAuth();
  const { t } = useTranslation();
  const [data, setData] = useState(null);
  const [loadedCampaignId, setLoadedCampaignId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [errorCampaignId, setErrorCampaignId] = useState(null);
  const [exportFeedback, setExportFeedback] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const analyticsRequestIdRef = useRef(0);
  const activeCampaignIdRef = useRef(campaignId);
  activeCampaignIdRef.current = campaignId;

  const isCreator = user?.role === 'creator' || user?.role === 'admin';

  useEffect(() => {
    if (!user || !isCreator || !campaignId) return;
    const requestId = ++analyticsRequestIdRef.current;
    let cancelled = false;
    setLoading(true);
    setData(null);
    setLoadedCampaignId(null);
    setError('');
    setErrorCampaignId(null);
    setExportFeedback(null);
    api
      .getCreatorCampaignAnalytics(campaignId)
      .then((result) => {
        if (cancelled || requestId !== analyticsRequestIdRef.current) return;
        setData(result);
        setLoadedCampaignId(campaignId);
      })
      .catch((err) => {
        if (cancelled || requestId !== analyticsRequestIdRef.current) return;
        setData(null);
        setLoadedCampaignId(null);
        setError(err.message || 'Failed to load campaign analytics');
        setErrorCampaignId(campaignId);
      })
      .finally(() => {
        if (cancelled || requestId !== analyticsRequestIdRef.current) return;
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user, isCreator, campaignId]);

  const handleExport = useCallback(async () => {
    if (!campaignId) return;
    setExporting(true);
    setExportFeedback((prev) =>
      prev?.campaignId === campaignId && prev.kind === 'rate_limit' ? prev : null
    );
    try {
      const { blob, filename } = await api.exportCreatorCampaignData(campaignId);
      triggerBlobDownload(blob, filename);
      if (activeCampaignIdRef.current === campaignId) {
        setExportFeedback(null);
      }
    } catch (err) {
      if (activeCampaignIdRef.current !== campaignId) return;
      if (isRateLimitError(err)) {
        setExportFeedback({
          campaignId,
          kind: 'rate_limit',
          message: t('creatorCampaignAnalytics.exportRateLimitGuidance'),
        });
      } else {
        setExportFeedback({
          campaignId,
          kind: 'error',
          message: t('creatorCampaignAnalytics.exportFailed'),
        });
      }
    } finally {
      setExporting(false);
    }
  }, [campaignId, t]);

  const handleDownloadReport = useCallback(async () => {
    if (!campaignId) return;
    setDownloadingPdf(true);
    setExportFeedback((prev) =>
      prev?.campaignId === campaignId && prev.kind === 'rate_limit' ? prev : null
    );
    try {
      const { blob, filename } = await api.exportCampaignReport(campaignId);
      triggerBlobDownload(blob, filename);
      if (activeCampaignIdRef.current === campaignId) {
        setExportFeedback(null);
      }
    } catch (err) {
      if (activeCampaignIdRef.current !== campaignId) return;
      if (isRateLimitError(err)) {
        setExportFeedback({
          campaignId,
          kind: 'rate_limit',
          message: t('creatorCampaignAnalytics.exportRateLimitGuidance'),
        });
      } else {
        setExportFeedback({
          campaignId,
          kind: 'error',
          message: t('creatorCampaignAnalytics.reportDownloadFailed'),
        });
      }
    } finally {
      setDownloadingPdf(false);
    }
  }, [campaignId, t]);

  if (!ready) return null;
  if (!user) return <Navigate to="/login" replace />;
  if (!isCreator) return <Navigate to="/dashboard" replace />;

  const activeData = loadedCampaignId === campaignId ? data : null;
  const activeError = errorCampaignId === campaignId ? error : '';
  const activeExportFeedback = exportFeedback?.campaignId === campaignId ? exportFeedback : null;

  const retention = activeData?.contributor_retention;
  const retentionData = retention
    ? [
        { name: 'New', value: retention.new },
        { name: 'Returning', value: retention.returning },
      ]
    : [];

  const assetMixData = (activeData?.asset_mix || []).map((a) => ({
    name: a.asset,
    value: Number(a.total),
    count: a.count,
  }));

  const milestonesData = (activeData?.milestones || []).map((m) => ({
    name: m.title,
    progress: m.progress_pct,
    target: m.percentage,
    status: m.status,
  }));

  return (
    <main className="container" style={{ paddingTop: '2rem', paddingBottom: '3rem' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.5rem',
          marginBottom: '1.25rem',
        }}
      >
        <h1 style={{ fontSize: '1.6rem', fontWeight: 800 }}>
          {activeData?.campaign?.title || 'Campaign Analytics'}
        </h1>
        <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
          <button
            type="button"
            className="btn-secondary"
            onClick={handleExport}
            disabled={exporting}
          >
            {exporting ? 'Exporting…' : 'Export CSV'}
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={handleDownloadReport}
            disabled={downloadingPdf}
          >
            {downloadingPdf ? 'Generating…' : 'Download Report'}
          </button>
          <Link
            to="/dashboard/analytics"
            style={{ color: 'var(--color-accent)', fontWeight: 600, fontSize: '0.9rem' }}
          >
            ← Back to Analytics
          </Link>
        </div>
      </div>

      {activeError && (
        <p className="alert alert--error" role="alert" style={{ marginBottom: '1rem' }}>
          {activeError}
        </p>
      )}
      {activeExportFeedback?.kind === 'rate_limit' && (
        <div
          className="alert alert--warning"
          role="status"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: '0.75rem',
            marginBottom: '1rem',
          }}
        >
          <div>
            <strong>{t('creatorCampaignAnalytics.exportRateLimitTitle')}</strong>{' '}
            {activeExportFeedback.message}
          </div>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setExportFeedback(null)}
            style={{ padding: '0.2rem 0.6rem', fontSize: '0.8rem', flexShrink: 0 }}
          >
            {t('common.dismiss')}
          </button>
        </div>
      )}
      {activeExportFeedback?.kind === 'error' && (
        <p className="alert alert--error" role="alert" style={{ marginBottom: '1rem' }}>
          {activeExportFeedback.message}
        </p>
      )}
      {loading && <p style={{ color: 'var(--color-text-hint)' }}>{t('common.loading')}</p>}

      {campaignId && (
        <div style={{ marginBottom: '1.5rem' }}>
          <VelocityWidget campaignId={campaignId} />
        </div>
      )}

      {activeData && !loading && (
        <>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))',
              gap: '0.75rem',
              marginBottom: '1.25rem',
            }}
          >
            <StatCard
              label="Raised"
              value={`${Number(activeData.campaign.raised_amount).toLocaleString()} ${activeData.campaign.asset_type}`}
            />
            <StatCard
              label="Target"
              value={`${Number(activeData.campaign.target_amount).toLocaleString()} ${activeData.campaign.asset_type}`}
            />
            <StatCard
              label="Goal %"
              value={`${Number(activeData.campaign.target_amount) > 0 ? Math.min(100, (Number(activeData.campaign.raised_amount) / Number(activeData.campaign.target_amount)) * 100).toFixed(1) : 0}%`}
            />
            <StatCard label="Contributors" value={retention?.total || 0} />
            <StatCard label="Retention Rate" value={`${retention?.retention_rate || 0}%`} />
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))',
              gap: '1.25rem',
            }}
          >
            <div className="campaign-card">
              <h3 style={{ marginBottom: '1rem', fontSize: '1.1rem' }}>Asset Mix</h3>
              {assetMixData.length > 0 ? (
                <div style={{ width: '100%', height: '220px' }}>
                  <ResponsiveContainer>
                    <PieChart>
                      <Pie
                        data={assetMixData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius={80}
                        label
                      >
                        {assetMixData.map((_, index) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={DONUT_COLORS[index % DONUT_COLORS.length]}
                          />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p style={{ color: 'var(--color-text-hint)' }}>No contribution data</p>
              )}
            </div>

            <div className="campaign-card">
              <h3 style={{ marginBottom: '1rem', fontSize: '1.1rem' }}>Milestone Progress</h3>
              {milestonesData.length > 0 ? (
                <div style={{ width: '100%', height: '220px' }}>
                  <ResponsiveContainer>
                    <BarChart
                      data={milestonesData}
                      layout="vertical"
                      margin={{ top: 5, right: 20, left: 20, bottom: 5 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis type="number" domain={[0, 100]} />
                      <YAxis dataKey="name" type="category" width={80} />
                      <Tooltip />
                      <Bar dataKey="progress" fill="#22c55e" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p style={{ color: 'var(--color-text-hint)' }}>No milestones defined</p>
              )}
            </div>
          </div>
        </>
      )}
    </main>
  );
}
