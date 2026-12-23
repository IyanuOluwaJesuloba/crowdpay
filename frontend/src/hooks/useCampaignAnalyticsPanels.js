import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../services/api';

const IDLE = { status: 'idle', data: null };

function usePanelRequest(request) {
  const [state, setState] = useState(IDLE);
  const requestIdRef = useRef(0);
  const loadedForRef = useRef(null);

  const reset = useCallback(() => {
    requestIdRef.current += 1;
    loadedForRef.current = null;
    setState(IDLE);
  }, []);

  const load = useCallback(
    (campaignId, { background = false } = {}) => {
      const requestId = ++requestIdRef.current;
      const refresh = background && loadedForRef.current === campaignId;
      if (!refresh) {
        loadedForRef.current = null;
        setState({ status: 'loading', data: null });
      }
      request(campaignId)
        .then((data) => {
          if (requestId !== requestIdRef.current) return;
          loadedForRef.current = campaignId;
          setState({ status: 'success', data: data ?? null });
        })
        .catch(() => {
          if (requestId !== requestIdRef.current || refresh) return;
          setState({ status: 'error', data: null });
        });
    },
    [request]
  );

  useEffect(
    () => () => {
      requestIdRef.current += 1;
    },
    []
  );

  return { state, load, reset };
}

const fetchOverview = (campaignId) => api.getCampaignAnalytics(campaignId);
const fetchBackers = (campaignId) => api.getCampaignBackerInsights(campaignId);

export default function useCampaignAnalyticsPanels({
  campaignId,
  enabled,
  analyticsTab,
  refreshKey,
}) {
  const overview = usePanelRequest(fetchOverview);
  const backers = usePanelRequest(fetchBackers);
  const { load: loadOverview, reset: resetOverview } = overview;
  const { load: loadBackers, reset: resetBackers } = backers;

  useEffect(() => {
    if (!campaignId || !refreshKey || !enabled) {
      resetOverview();
      return;
    }
    loadOverview(campaignId, { background: true });
  }, [campaignId, enabled, refreshKey, loadOverview, resetOverview]);

  useEffect(() => {
    if (!campaignId || !enabled || analyticsTab !== 'backers') {
      resetBackers();
      return;
    }
    loadBackers(campaignId);
  }, [campaignId, enabled, analyticsTab, loadBackers, resetBackers]);

  const retryOverview = useCallback(() => {
    if (campaignId && enabled) loadOverview(campaignId);
  }, [campaignId, enabled, loadOverview]);

  const retryBackers = useCallback(() => {
    if (campaignId && enabled && analyticsTab === 'backers') loadBackers(campaignId);
  }, [campaignId, enabled, analyticsTab, loadBackers]);

  return {
    overview: overview.state,
    backers: backers.state,
    retryOverview,
    retryBackers,
  };
}
