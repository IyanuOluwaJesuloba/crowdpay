import { useState, useEffect } from 'react';
import { api } from '../services/api';

const LANGUAGE_LABELS = {
  en: 'English',
  es: 'Español',
  fr: 'Français',
  de: 'Deutsch',
  it: 'Italiano',
  pt: 'Português',
  ru: 'Русский',
  ja: '日本語',
  ko: '한국어',
  zh: '中文',
  ar: 'العربية',
  hi: 'हिन्दी',
  bn: 'বাংলা',
  pa: 'ਪੰਜਾਬੀ',
  tr: 'Türkçe',
  nl: 'Nederlands',
  pl: 'Polski',
  sv: 'Svenska',
  da: 'Dansk',
  fi: 'Suomi',
};

function normalizeLanguage(value) {
  return (value || '')
    .replace(/_/g, '-')
    .split('-')[0]
    .toLowerCase();
}

export default function LanguageToggle({
  campaignId,
  defaultLanguage,
  defaultTitle,
  defaultDescription,
  onTranslationChange,
}) {
  const sourceLang = normalizeLanguage(defaultLanguage || 'en');
  const [translations, setTranslations] = useState([]);
  const [activeLang, setActiveLang] = useState(sourceLang);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    if (!campaignId) return;
    let cancelled = false;
    setLoading(true);
    setLoadError(false);
    setTranslations([]);
    setActiveLang(sourceLang);
    api
      .getCampaignTranslations(campaignId)
      .then((res) => {
        const list = Array.isArray(res) ? res : res?.data || [];
        if (cancelled) return;
        setTranslations(list);
        const available = new Set(
          list.map((translation) =>
            normalizeLanguage(translation.locale || translation.language)
          )
        );
        const browserLang = normalizeLanguage(navigator.language);
        setActiveLang(available.has(browserLang) ? browserLang : sourceLang);
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [campaignId, sourceLang]);

  const choices = [
    sourceLang,
    ...translations.map((translation) =>
      normalizeLanguage(translation.locale || translation.language)
    ),
  ].filter((language, index, all) => language && all.indexOf(language) === index);
  const activeTranslation =
    activeLang === sourceLang
      ? null
      : translations.find(
          (translation) =>
            normalizeLanguage(translation.locale || translation.language) === activeLang
        );

  const displayTitle = activeTranslation?.title || defaultTitle;
  const displayDescription = activeTranslation?.description || defaultDescription;

  // Notify parent of current translation state
  useEffect(() => {
    onTranslationChange?.({
      title: displayTitle,
      description: displayDescription,
      language: activeLang,
    });
  }, [displayTitle, displayDescription, activeLang, onTranslationChange]);

  if (translations.length === 0 && !loading && !loadError) return null;

  return (
    <div className="flex flex-wrap items-center gap-2 mb-4">
      {loading ? (
        <span className="text-xs text-gray-400">Loading translations...</span>
      ) : loadError ? (
        <span className="text-xs text-gray-500" role="status">
          Translations unavailable; showing campaign default.
        </span>
      ) : (
        <>
          <span className="text-xs text-gray-500 font-medium">🌐</span>
          {choices.map((loc) => {
            return (
              <button
                type="button"
                key={loc}
                onClick={() => setActiveLang(loc)}
                aria-pressed={activeLang === loc}
                className={`px-2 py-0.5 rounded text-xs font-medium transition-colors ${
                  activeLang === loc
                    ? 'bg-indigo-100 text-indigo-700 border border-indigo-300'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200 border border-transparent'
                }`}
              >
                {LANGUAGE_LABELS[loc] || loc.toUpperCase()}
              </button>
            );
          })}
          {activeLang !== sourceLang && defaultTitle && (
            <span className="text-xs text-gray-400 ml-1">
              Showing {LANGUAGE_LABELS[activeLang] || activeLang.toUpperCase()} translation
            </span>
          )}
        </>
      )}
    </div>
  );
}
