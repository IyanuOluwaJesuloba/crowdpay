import { useState, useEffect, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { api } from '../services/api';
import { useToast } from '../context/ToastContext';

export default function ReadingList() {
  const { toast } = useToast();
  const { t } = useTranslation();
  const [campaigns, setCampaigns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [removingIds, setRemovingIds] = useState(() => new Set());
  // Ref mirrors the state so a second activation before re-render is still caught.
  const removingIdsRef = useRef(new Set());

  const loadFavorites = useCallback(() => {
    setLoading(true);
    setLoadError(false);
    return api
      .getFavorites()
      .then((res) => {
        setCampaigns(res.data || []);
        setLoadError(false);
      })
      .catch(() => {
        setLoadError(true);
        toast('Failed to load reading list', 'error');
      })
      .finally(() => setLoading(false));
  }, [toast]);

  useEffect(() => {
    loadFavorites();
  }, [loadFavorites]);

  const handleRemove = async (campaignId) => {
    if (removingIdsRef.current.has(campaignId)) return;
    removingIdsRef.current.add(campaignId);
    setRemovingIds(new Set(removingIdsRef.current));
    try {
      await api.removeFavorite(campaignId);
      setCampaigns((prev) => prev.filter((c) => c.id !== campaignId));
      toast('Removed from reading list', 'info');
    } catch {
      toast('Failed to remove', 'error');
    } finally {
      removingIdsRef.current.delete(campaignId);
      setRemovingIds(new Set(removingIdsRef.current));
    }
  };

  const filtered = campaigns.filter((c) => {
    const matchSearch =
      !search ||
      c.title?.toLowerCase().includes(search.toLowerCase()) ||
      c.category?.toLowerCase().includes(search.toLowerCase());
    const matchFilter = filter === 'all' || c.status === filter;
    return matchSearch && matchFilter;
  });
  const filtersActive = search !== '' || filter !== 'all';

  const clearFilters = () => {
    setSearch('');
    setFilter('all');
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{t('readingList.title')}</h1>
          <p className="text-sm text-gray-500 mt-1">
            {campaigns.length}{' '}
            {t(campaigns.length === 1 ? 'readingList.campaign' : 'readingList.campaigns')}
          </p>
        </div>
        <Link
          to="/discover"
          className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 text-sm font-medium"
        >
          {t('readingList.discoverCampaigns')}
        </Link>
      </div>

      {/* Search and filter */}
      <div className="flex flex-wrap gap-3 mb-6">
        <label htmlFor="reading-list-search" className="sr-only">
          {t('readingList.searchLabel')}
        </label>
        <input
          id="reading-list-search"
          type="text"
          placeholder={t('readingList.searchPlaceholder')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="flex-1 min-w-[200px] px-3 py-2 border rounded-lg text-sm"
        />
        <label htmlFor="reading-list-status" className="sr-only">
          {t('readingList.statusLabel')}
        </label>
        <select
          id="reading-list-status"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="px-3 py-2 border rounded-lg text-sm"
        >
          <option value="all">{t('readingList.allStatus')}</option>
          <option value="active">{t('home.statusActive')}</option>
          <option value="funded">{t('home.statusFunded')}</option>
          <option value="in_progress">{t('readingList.statusInProgress')}</option>
          <option value="completed">{t('readingList.statusCompleted')}</option>
        </select>
      </div>

      {!loading && !loadError && campaigns.length > 0 && filtersActive && (
        <p className="text-sm text-gray-500 mb-4" role="status" aria-live="polite">
          {t('readingList.matchCount', { count: filtered.length, total: campaigns.length })}
        </p>
      )}

      {loading ? (
        <div className="text-center py-12 text-gray-400">{t('common.loading')}</div>
      ) : loadError ? (
        <div
          role="alert"
          className="text-center py-12 bg-red-50 border border-red-200 rounded-lg px-4"
        >
          <p className="text-red-700 font-medium mb-3">{t('readingList.loadError')}</p>
          <button
            type="button"
            onClick={loadFavorites}
            className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 text-sm font-medium"
          >
            {t('readingList.retry')}
          </button>
        </div>
      ) : filtered.length === 0 && campaigns.length > 0 ? (
        <div className="text-center py-12 text-gray-400">
          {t('readingList.noMatches')}
          <br />
          <button
            type="button"
            onClick={clearFilters}
            className="text-indigo-600 hover:text-indigo-800 text-sm font-medium mt-2 inline-block"
          >
            {t('common.clearFilters')}
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-12 text-gray-400">
          {t('readingList.empty')}
          <br />
          <Link
            to="/discover"
            className="text-indigo-600 hover:text-indigo-800 text-sm font-medium mt-2 inline-block"
          >
            {t('readingList.browseCampaigns')}
          </Link>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((camp) => {
            const pct = Math.min(100, (camp.raised_amount / camp.target_amount) * 100);
            return (
              <div
                key={camp.id}
                className="bg-white border rounded-lg p-4 hover:shadow-md transition-shadow"
              >
                <div className="flex items-start justify-between gap-3">
                  <Link to={`/campaigns/${camp.id}`} className="flex-1 min-w-0">
                    <h3 className="font-semibold text-gray-900 truncate">{camp.title}</h3>
                    {camp.category && (
                      <span className="inline-block mt-1 px-2 py-0.5 bg-gray-100 rounded text-xs text-gray-600">
                        {camp.category}
                      </span>
                    )}
                  </Link>
                  <button
                    type="button"
                    onClick={() => handleRemove(camp.id)}
                    disabled={removingIds.has(camp.id)}
                    aria-busy={removingIds.has(camp.id)}
                    className="shrink-0 px-2 py-1 text-xs text-red-600 hover:bg-red-50 rounded disabled:opacity-50 disabled:cursor-not-allowed"
                    title={t('readingList.removeFromList')}
                  >
                    {removingIds.has(camp.id) ? '…' : '✕'}
                  </button>
                </div>

                <div className="mt-3">
                  <div className="flex items-center justify-between text-sm mb-1">
                    <span className="text-gray-500">
                      {Number(camp.raised_amount).toLocaleString()} {t('readingList.raised')}
                    </span>
                    <span className="font-medium text-gray-700">{pct.toFixed(1)}%</span>
                  </div>
                  <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: pct >= 100 ? '#10b981' : '#2563eb',
                      }}
                    />
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between text-xs text-gray-500">
                  <span
                    className={`px-2 py-0.5 rounded-full font-medium ${
                      camp.status === 'active'
                        ? 'bg-green-100 text-green-700'
                        : camp.status === 'funded'
                          ? 'bg-blue-100 text-blue-700'
                          : camp.status === 'completed'
                            ? 'bg-gray-100 text-gray-600'
                            : 'bg-red-100 text-red-600'
                    }`}
                  >
                    {camp.status}
                  </span>
                  <Link
                    to={`/campaigns/${camp.id}`}
                    className="text-indigo-600 hover:text-indigo-800 font-medium"
                  >
                    {t('readingList.view')}
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
