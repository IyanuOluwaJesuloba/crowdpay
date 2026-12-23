import { useEffect, useState, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import SimpleMDE from 'react-simplemde-editor';
import 'easymde/dist/easymde.min.css';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import OnboardingCallout from '../components/OnboardingCallout';
import KycPrompt from '../components/KycPrompt';
import { isCreatorOnboardingVisible, dismissCreatorOnboarding } from '../lib/onboarding';
import { saveDraft, loadDraft, clearDraft, hasDraftContent } from '../lib/campaignDraft';
import { validateMonetaryInput, parseDecimal, compareDecimals } from '../utils/decimal';

const DRAFT_SAVE_DEBOUNCE_MS = 800;
const SERVER_DRAFT_SAVE_MS = 30_000;

const ASSETS = [
  {
    value: 'USDC',
    label: 'USDC',
    hint: 'Stable dollar value on Stellar. Best when backers think in USD.',
  },
  {
    value: 'XLM',
    label: 'XLM',
    hint: 'Native Stellar asset. Simple for contributors who already hold XLM.',
  },
];

const CATEGORIES = [
  { value: 'technology', label: 'Technology' },
  { value: 'community', label: 'Community' },
  { value: 'arts', label: 'Arts & Culture' },
  { value: 'education', label: 'Education' },
  { value: 'environment', label: 'Environment' },
  { value: 'health', label: 'Health' },
  { value: 'business', label: 'Business' },
  { value: 'open_source', label: 'Open Source' },
  { value: 'other', label: 'Other' },
];
function emptyMilestone() {
  return { title: '', description: '', release_percentage: '' };
}

function emptyTier() {
  return {
    title: '',
    description: '',
    min_amount: '',
    limit: '',
    estimated_delivery: '',
    nft_enabled: false,
    nft_metadata_url: '',
    nft_artwork_url: '',
  };
}

function milestonePercentTotal(milestones) {
  return milestones.reduce(
    (sum, milestone) => sum + (Number(milestone.release_percentage) || 0),
    0
  );
}

const SUPPORTED_LOCALES = [
  { code: 'fr', label: 'French (Français)' },
  { code: 'es', label: 'Spanish (Español)' },
  { code: 'de', label: 'German (Deutsch)' },
];

export default function CreateCampaign() {
  const { t } = useTranslation();
  const { user, ready, updateUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [step, setStep] = useState(1);
  const [translations, setTranslations] = useState({});
  const [activeTranslationLocale, setActiveTranslationLocale] = useState(null);
  const [form, setForm] = useState({
    title: location.state?.prefill?.title || '',
    description: location.state?.prefill?.description || '',
    target_amount: location.state?.prefill?.target_amount || '',
    asset_type: location.state?.prefill?.asset_type || 'USDC',
    deadline: '',
    category: '',
    country: '',
    min_contribution: location.state?.prefill?.min_contribution || '',
    max_contribution: location.state?.prefill?.max_contribution || '',
    max_per_user: location.state?.prefill?.max_per_user || '',
    show_backer_amounts: location.state?.prefill?.show_backer_amounts ?? true,
    template_id: '',
    // Soroban treasury (#687). 'standard' keeps the threshold-2 multisig wallet;
    // 'contract' deploys a treasury contract that enforces the policy below.
    wallet_mode: 'standard',
    treasury_policy: {
      minHoldDays: 0,
      maxSingleWithdrawalPct: 100,
      withdrawalCooldownHours: 0,
      requireAuditorForAbove: '0',
      autoRefundOnMiss: false,
    },
    milestones: [],
    reward_tiers: [],
  });
  const [coverImageFile, setCoverImageFile] = useState(null);
  const [coverImagePreview, setCoverImagePreview] = useState('');
  const [coverImageError, setCoverImageError] = useState('');
  const [isDragOverCover, setIsDragOverCover] = useState(false);
  const coverReadGeneration = useRef(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [duplicateWarning, setDuplicateWarning] = useState(null);
  const today = new Date().toISOString().split('T')[0];
  const [showCreatorTips, setShowCreatorTips] = useState(isCreatorOnboardingVisible);
  // A draft found in storage on load. Auto-save stays paused until the creator
  // restores or discards it, so an untouched form cannot overwrite it.
  const [pendingDraft, setPendingDraft] = useState(() =>
    location.state?.prefill ? null : loadDraft()
  );
  const [draftSavedAt, setDraftSavedAt] = useState(null);
  const [draftSaving, setDraftSaving] = useState(false);
  const [draftId, setDraftId] = useState(null);
  const [templates, setTemplates] = useState([]);
  const [templatesStatus, setTemplatesStatus] = useState('loading');
  const templatesRequest = useRef(0);
  const [createdCampaign, setCreatedCampaign] = useState(null);
  const [failedTranslationLocales, setFailedTranslationLocales] = useState([]);
  const [retryingTranslations, setRetryingTranslations] = useState(false);

  // Local storage save (immediate indicator, updated by server save)
  const localSaveTimer = useRef(null);

  useEffect(() => {
    if (pendingDraft) return;
    if (!hasDraftContent(form)) return;

    if (localSaveTimer.current) clearTimeout(localSaveTimer.current);
    localSaveTimer.current = setTimeout(() => {
      const draft = saveDraft(form, step);
      if (draft && !draftId) setDraftSavedAt(draft.saved_at);
    }, DRAFT_SAVE_DEBOUNCE_MS);

    return () => {
      if (localSaveTimer.current) clearTimeout(localSaveTimer.current);
    };
  }, [form, step, pendingDraft, draftId]);

  // Server auto-save every 30s (debounced, with indicator)
  const serverSaveTimer = useRef(null);

  useEffect(() => {
    if (pendingDraft) return;
    if (!hasDraftContent(form)) return;
    if (!user) return;

    if (serverSaveTimer.current) clearTimeout(serverSaveTimer.current);

    serverSaveTimer.current = setTimeout(async () => {
      setDraftSaving(true);
      try {
        const result = await api.saveCampaignDraft({ form_data: form, step });
        setDraftId(result.id);
        setDraftSavedAt(result.saved_at);
        saveDraft(form, step);
      } catch {
        // server save failed — local storage is the fallback
      }
      setDraftSaving(false);
    }, SERVER_DRAFT_SAVE_MS);

    return () => {
      if (serverSaveTimer.current) clearTimeout(serverSaveTimer.current);
    };
  }, [form, step, pendingDraft, user]);

  // On mount, check for a server draft and offer to restore it
  useEffect(() => {
    if (!user) return;
    if (location.state?.prefill) return;

    let cancelled = false;

    api
      .getMyCampaignDraft()
      .then((serverDraft) => {
        if (cancelled) return;
        const localDraft = loadDraft();

        const serverTime = new Date(serverDraft.saved_at).getTime();
        const localTime = localDraft ? new Date(localDraft.saved_at).getTime() : 0;

        if (serverTime > localTime) {
          setPendingDraft({
            form: serverDraft.form_data,
            step: serverDraft.step,
            saved_at: serverDraft.saved_at,
          });
          setDraftId(serverDraft.id);
        } else if (localDraft) {
          setDraftId(null);
        }
      })
      .catch(() => {
        if (cancelled) return;
      });

    return () => {
      cancelled = true;
    };
  }, [user, location.state?.prefill]);

  function restoreDraft() {
    setForm(pendingDraft.form);
    setStep(pendingDraft.step || 1);
    setDraftSavedAt(pendingDraft.saved_at);
    setPendingDraft(null);
  }

  function discardDraft() {
    if (draftId) {
      api.deleteCampaignDraft(draftId).catch(() => {});
    }
    clearDraft();
    setPendingDraft(null);
    setDraftSavedAt(null);
    setDraftId(null);
  }

  function discardCurrentDraft() {
    if (draftId) {
      api.deleteCampaignDraft(draftId).catch(() => {});
    }
    clearDraft();
    setDraftSavedAt(null);
    setDraftId(null);
    setForm({
      title: '',
      description: '',
      target_amount: '',
      asset_type: 'USDC',
      deadline: '',
      category: '',
      country: '',
      min_contribution: '',
      max_contribution: '',
      max_per_user: '',
      show_backer_amounts: true,
      template_id: '',
      milestones: [],
      reward_tiers: [],
      min_reputation_score: 0,
      required_attestations: [],
    });
    setStep(1);
    setError('');
  }

  useEffect(() => {
    if (ready && !user) {
      navigate('/login', { replace: true, state: { from: '/campaigns/new' } });
    }
  }, [ready, user, navigate]);

  useEffect(() => {
    if (!user) return;
    api
      .getMe()
      .then(updateUser)
      .catch(() => {});
  }, [user, updateUser]);

  function loadTemplates() {
    const request = ++templatesRequest.current;
    setTemplatesStatus('loading');
    api
      .getCampaignTemplates()
      .then((result) => {
        if (request !== templatesRequest.current) return;
        setTemplates(Array.isArray(result) ? result : []);
        setTemplatesStatus('ready');
      })
      .catch(() => {
        if (request !== templatesRequest.current) return;
        setTemplatesStatus('error');
      });
  }

  useEffect(() => {
    loadTemplates();
    return () => {
      templatesRequest.current += 1;
    };
  }, []);

  function setField(field) {
    return (e) => setForm((f) => ({ ...f, [field]: e.target.value }));
  }

  function updateTreasuryPolicy(field, value) {
    setForm((f) => ({ ...f, treasury_policy: { ...f.treasury_policy, [field]: value } }));
  }

  function setDescription(value) {
    setForm((f) => ({ ...f, description: value }));
  }

  function selectAsset(value) {
    setForm((f) => ({ ...f, asset_type: value }));
  }

  function applyTemplate(templateId) {
    const template = templates.find((item) => item.id === templateId);
    if (!template) {
      setForm((f) => ({ ...f, template_id: '' }));
      return;
    }
    const data = template.template_data || {};
    setForm((f) => ({
      ...f,
      template_id: template.id,
      title: data.title || f.title,
      description: data.description || f.description,
      target_amount: data.target_amount || f.target_amount,
      category: template.category || f.category,
      milestones: Array.isArray(data.milestones) ? data.milestones : f.milestones,
      reward_tiers: Array.isArray(data.reward_tiers) ? data.reward_tiers : f.reward_tiers,
    }));
    setError('');
  }

  useEffect(() => {
    return () => {
      coverReadGeneration.current += 1;
    };
  }, []);

  function setCoverImage(file) {
    const requestId = ++coverReadGeneration.current;
    if (!file) {
      setCoverImageFile(null);
      setCoverImagePreview('');
      setCoverImageError('');
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setCoverImageFile(null);
      setCoverImagePreview('');
      setCoverImageError('Cover image must be JPG, PNG, or WEBP.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setCoverImageFile(null);
      setCoverImagePreview('');
      setCoverImageError('Cover image must be smaller than 5MB.');
      return;
    }
    setCoverImageFile(file);
    setCoverImageError('');
    const reader = new FileReader();
    reader.onload = () => {
      if (coverReadGeneration.current !== requestId) return;
      setCoverImagePreview(typeof reader.result === 'string' ? reader.result : '');
    };
    reader.readAsDataURL(file);
  }

  function handleCoverImageChange(e) {
    setCoverImage(e.target.files?.[0] || null);
  }

  function handleCoverImageDrop(e) {
    e.preventDefault();
    setIsDragOverCover(false);
    const file = e.dataTransfer?.files?.[0] || null;
    setCoverImage(file);
  }

  function dismissTips() {
    dismissCreatorOnboarding();
    setShowCreatorTips(false);
  }

  function setMilestoneField(index, field, value) {
    setForm((f) => ({
      ...f,
      milestones: f.milestones.map((milestone, milestoneIndex) =>
        milestoneIndex === index ? { ...milestone, [field]: value } : milestone
      ),
    }));
  }

  function addMilestone() {
    setForm((f) => {
      if (f.milestones.length >= 5) return f;
      return { ...f, milestones: [...f.milestones, emptyMilestone()] };
    });
  }

  function removeMilestone(index) {
    setForm((f) => ({
      ...f,
      milestones: f.milestones.filter((_, milestoneIndex) => milestoneIndex !== index),
    }));
  }

  function setTierField(index, field, value) {
    setForm((f) => ({
      ...f,
      reward_tiers: f.reward_tiers.map((tier, tierIndex) =>
        tierIndex === index ? { ...tier, [field]: value } : tier
      ),
    }));
  }

  function addTier() {
    setForm((f) => {
      if (f.reward_tiers.length >= 10) return f;
      return { ...f, reward_tiers: [...f.reward_tiers, emptyTier()] };
    });
  }

  function removeTier(index) {
    setForm((f) => ({
      ...f,
      reward_tiers: f.reward_tiers.filter((_, tierIndex) => tierIndex !== index),
    }));
  }

  function validateTiers() {
    if (form.reward_tiers.length === 0) {
      setError('');
      return true;
    }
    if (form.reward_tiers.length > 10) {
      setError('Campaigns can define at most 10 reward tiers.');
      return false;
    }

    for (let index = 0; index < form.reward_tiers.length; index += 1) {
      const tier = form.reward_tiers[index];
      if (!tier.title.trim()) {
        setError(`Reward tier ${index + 1} needs a title.`);
        focusField(`cc-tier-${index}-title`);
        return false;
      }
      const tierMinCheck = validateMonetaryInput(tier.min_amount, {
        fieldName: `Reward tier ${index + 1} minimum amount`,
        allowZero: false,
      });
      if (!tierMinCheck.isValid) {
        setError(
          tierMinCheck.error === `Reward tier ${index + 1} minimum amount is required.` ||
            tierMinCheck.error ===
              `Reward tier ${index + 1} minimum amount must be greater than zero.`
            ? `Reward tier ${index + 1} needs a minimum amount greater than zero.`
            : tierMinCheck.error
        );
        focusField(`cc-tier-${index}-min`);
        return false;
      }
      if (tier.limit && (Number(tier.limit) <= 0 || !Number.isInteger(Number(tier.limit)))) {
        setError(`Reward tier ${index + 1} limit must be a positive whole number.`);
        focusField(`cc-tier-${index}-limit`);
        return false;
      }
      if (tier.estimated_delivery && tier.estimated_delivery < today) {
        setError(`Reward tier ${index + 1} estimated delivery must be today or in the future.`);
        focusField(`cc-tier-${index}-delivery`);
        return false;
      }
    }

    setError('');
    return true;
  }

  function focusField(id) {
    const el = document.getElementById(id);
    if (el) el.focus();
  }

  function validateStep1() {
    if (!form.title.trim()) {
      setError('Please enter a campaign title.');
      focusField('cc-title');
      return false;
    }
    const targetCheck = validateMonetaryInput(form.target_amount, {
      fieldName: 'Fundraising goal',
      allowZero: false,
    });
    if (!targetCheck.isValid) {
      setError(
        targetCheck.error === 'Fundraising goal is required.' ||
          targetCheck.error === 'Fundraising goal must be greater than zero.'
          ? 'Enter a fundraising goal greater than zero.'
          : targetCheck.error
      );
      focusField('cc-target');
      return false;
    }
    setError('');
    return true;
  }

  function validateStep2() {
    if (form.deadline) {
      const deadlineDate = new Date(form.deadline);
      const now = new Date();
      if (deadlineDate.getTime() <= now.getTime()) {
        setError('Deadline must be today or in the future (UTC).');
        focusField('cc-deadline');
        return false;
      }
    }
    if (form.min_contribution) {
      const minCheck = validateMonetaryInput(form.min_contribution, {
        fieldName: 'Minimum contribution',
        allowZero: false,
      });
      if (!minCheck.isValid) {
        setError(
          minCheck.error === 'Minimum contribution is required.' ||
            minCheck.error === 'Minimum contribution must be greater than zero.'
            ? 'Minimum contribution must be greater than zero.'
            : minCheck.error
        );
        focusField('cc-min');
        return false;
      }
    }
    if (form.max_contribution) {
      const maxCheck = validateMonetaryInput(form.max_contribution, {
        fieldName: 'Maximum contribution',
        allowZero: false,
      });
      if (!maxCheck.isValid) {
        setError(
          maxCheck.error === 'Maximum contribution is required.' ||
            maxCheck.error === 'Maximum contribution must be greater than zero.'
            ? 'Maximum contribution must be greater than zero.'
            : maxCheck.error
        );
        focusField('cc-max');
        return false;
      }
      if (
        form.min_contribution &&
        compareDecimals(form.max_contribution, form.min_contribution) <= 0
      ) {
        setError('Maximum contribution must be greater than minimum contribution.');
        focusField('cc-max');
        return false;
      }
      if (form.target_amount && compareDecimals(form.max_contribution, form.target_amount) > 0) {
        setError('Maximum contribution cannot exceed the target amount.');
        focusField('cc-max');
        return false;
      }
    }
    if (form.max_per_user) {
      const capCheck = validateMonetaryInput(form.max_per_user, {
        fieldName: 'Per-contributor cap',
        allowZero: false,
      });
      if (!capCheck.isValid) {
        setError(
          capCheck.error === 'Per-contributor cap is required.' ||
            capCheck.error === 'Per-contributor cap must be greater than zero.'
            ? 'Per-contributor cap must be greater than zero.'
            : capCheck.error
        );
        focusField('cc-maxuser');
        return false;
      }
      if (form.min_contribution && compareDecimals(form.max_per_user, form.min_contribution) <= 0) {
        setError('Per-contributor cap must be greater than minimum contribution.');
        focusField('cc-maxuser');
        return false;
      }
    }

    setError('');
    return true;
  }

  function validateMilestones() {
    if (form.milestones.length === 0) {
      setError('');
      return true;
    }
    if (form.milestones.length > 5) {
      setError('Campaigns can define at most 5 milestones.');
      return false;
    }

    for (let index = 0; index < form.milestones.length; index += 1) {
      const milestone = form.milestones[index];
      if (!milestone.title.trim()) {
        setError(`Milestone ${index + 1} needs a title.`);
        focusField(`cc-milestone-${index}-title`);
        return false;
      }
      if (!milestone.description.trim()) {
        setError(`Milestone ${index + 1} needs a description.`);
        focusField(`cc-milestone-${index}-description`);
        return false;
      }
      if (!milestone.release_percentage || Number(milestone.release_percentage) <= 0) {
        setError(`Milestone ${index + 1} needs a release percentage greater than zero.`);
        focusField(`cc-milestone-${index}-pct`);
        return false;
      }
    }

    const total = milestonePercentTotal(form.milestones);
    if (Math.abs(total - 100) > 0.0001) {
      setError('Milestone percentages must sum to exactly 100%.');
      focusField(`cc-milestone-0-pct`);
      return false;
    }

    setError('');
    return true;
  }

  async function saveTranslations(campaignId, locales) {
    const failed = [];
    for (const locale of locales) {
      const trans = translations[locale];
      try {
        await api.saveCampaignTranslation(campaignId, {
          locale,
          title: trans.title.trim(),
          description: trans.description?.trim() || null,
          milestone_titles: trans.milestone_titles || [],
        });
      } catch {
        failed.push(locale);
      }
    }
    return failed;
  }

  function goToCampaign(campaignId, coverUploadError) {
    navigate(`/campaigns/${campaignId}`, {
      state: { created: true, coverUploadError: coverUploadError || undefined },
    });
  }

  async function retryFailedTranslations() {
    setRetryingTranslations(true);
    const stillFailed = await saveTranslations(createdCampaign.id, failedTranslationLocales);
    setRetryingTranslations(false);
    setFailedTranslationLocales(stillFailed);
    if (!stillFailed.length) goToCampaign(createdCampaign.id, createdCampaign.coverUploadError);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (createdCampaign) return;
    if (!validateStep1() || !validateStep2() || !validateMilestones() || !validateTiers()) return;

    if (!duplicateWarning) {
      setLoading(true);
      try {
        const checkRes = await api.checkDuplicateCampaign({
          title: form.title.trim(),
          description: form.description.trim(),
        });
        if (checkRes.isDuplicate) {
          setDuplicateWarning(
            `This campaign resembles an existing campaign: "${checkRes.similarTo}". It will be flagged for admin review.`
          );
          setLoading(false);
          return;
        }
      } catch {
        // ignore error and proceed
      }
    }

    setLoading(true);
    setError('');
    try {
      let formattedDeadline = undefined;
      if (form.deadline) {
        // Convert YYYY-MM-DD date string to ISO 8601 with UTC (Z suffix)
        const [year, month, day] = form.deadline.split('-').map(Number);
        const deadlineDate = new Date(Date.UTC(year, month - 1, day, 23, 59, 59, 999));
        formattedDeadline = deadlineDate.toISOString();
      }

      const campaign = await api.createCampaign({
        title: form.title.trim(),
        description: form.description.trim() || undefined,
        target_amount: parseDecimal(form.target_amount),
        asset_type: form.asset_type,
        deadline: formattedDeadline,
        category: form.category || undefined,
        country: form.country?.trim() || undefined,
        min_contribution: form.min_contribution ? parseDecimal(form.min_contribution) : undefined,
        max_contribution: form.max_contribution ? parseDecimal(form.max_contribution) : undefined,
        max_per_user: form.max_per_user ? parseDecimal(form.max_per_user) : undefined,
        template_id: form.template_id || undefined,
        milestones: form.milestones.length
          ? form.milestones.map((milestone) => ({
              title: milestone.title.trim(),
              description: milestone.description.trim(),
              release_percentage: Number(milestone.release_percentage),
            }))
          : undefined,
        reward_tiers: form.reward_tiers.length
          ? form.reward_tiers.map((tier) => ({
              title: tier.title.trim(),
              description: tier.description.trim() || null,
              min_amount: Number(tier.min_amount),
              limit: tier.limit ? parseInt(tier.limit, 10) : null,
              estimated_delivery: tier.estimated_delivery || null,
              nft_enabled: Boolean(tier.nft_enabled),
              nft_metadata_url: tier.nft_metadata_url?.trim() || null,
              nft_artwork_url: tier.nft_artwork_url?.trim() || null,
            }))
          : undefined,
      });

      const pendingLocales = Object.entries(translations)
        .filter(([, trans]) => trans?.title?.trim())
        .map(([locale]) => locale);
      const failedLocales = await saveTranslations(campaign.id, pendingLocales);

      // The policy needs a campaign to attach to, so it is saved once the campaign
      // exists. A failure here leaves the campaign on the standard wallet rather
      // than presenting it as contract-backed when it is not.
      if (form.wallet_mode === 'contract') {
        try {
          await api.setTreasuryPolicy(campaign.id, form.treasury_policy);
        } catch (policyError) {
          setError(
            policyError.message ||
              'Campaign created, but the treasury policy could not be saved. Set it in campaign settings.'
          );
        }
      }

      // Save contributor requirements if any were set (#689)
      const hasRequirements =
        form.min_reputation_score > 0 || (form.required_attestations ?? []).length > 0;
      if (hasRequirements) {
        try {
          await api.setCampaignRequirements(campaign.id, {
            min_reputation_score: form.min_reputation_score ?? 0,
            required_attestations: form.required_attestations ?? [],
          });
        } catch (reqErr) {
          // Non-fatal: campaign exists, requirements can be set later in settings
          setError(
            reqErr.message ||
              'Campaign created, but contributor requirements could not be saved. Update them in campaign settings.'
          );
        }
      }

      clearDraft();
      if (draftId) {
        api.deleteCampaignDraft(draftId).catch(() => {});
        setDraftId(null);
      }

      let coverUploadError = '';
      if (coverImageFile) {
        try {
          await api.uploadCampaignCoverImage(campaign.id, coverImageFile);
        } catch (uploadError) {
          coverUploadError =
            uploadError.message || 'Campaign created, but cover image upload failed.';
        }
      }

      if (failedLocales.length) {
        setCreatedCampaign({ id: campaign.id, coverUploadError });
        setFailedTranslationLocales(failedLocales);
        setLoading(false);
        return;
      }

      goToCampaign(campaign.id, coverUploadError);
    } catch (err) {
      if (err.status === 401) {
        setError('Your session expired. Please log in again.');
        navigate('/login', { state: { from: '/campaigns/new' } });
      } else {
        setError(err.message || 'Could not create campaign. Try again.');
      }
      setLoading(false);
    }
  }

  if (!ready) {
    return (
      <main className="container page-narrow" style={{ paddingTop: '3rem' }}>
        <p className="alert alert--info">Restoring your session…</p>
      </main>
    );
  }

  if (createdCampaign) {
    return (
      <main className="container page-narrow" style={{ paddingTop: '3rem' }}>
        <div className="alert alert--warning" role="alert">
          <p>
            <strong>Your campaign was created</strong>, but some translations could not be saved.
            Their text is kept below so you can retry just those languages.
          </p>
        </div>
        {error && (
          <p className="alert alert--error" style={{ marginTop: '1rem' }}>
            {error}
          </p>
        )}
        <ul style={{ margin: '1rem 0', paddingLeft: '1.25rem' }}>
          {failedTranslationLocales.map((locale) => (
            <li key={locale} style={{ marginBottom: '0.5rem' }}>
              <strong>
                {SUPPORTED_LOCALES.find((loc) => loc.code === locale)?.label || locale}
              </strong>
              : {translations[locale].title}
              {translations[locale].description && (
                <p style={{ fontSize: '0.85rem', color: 'var(--color-text-hint)' }}>
                  {translations[locale].description}
                </p>
              )}
            </li>
          ))}
        </ul>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
          <button
            type="button"
            className="btn-primary"
            disabled={retryingTranslations}
            onClick={retryFailedTranslations}
          >
            {retryingTranslations ? 'Retrying translations…' : 'Retry failed translations'}
          </button>
          <button
            type="button"
            className="btn-secondary"
            disabled={retryingTranslations}
            onClick={() => goToCampaign(createdCampaign.id, createdCampaign.coverUploadError)}
          >
            Continue to campaign
          </button>
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="container page-narrow" style={{ paddingTop: '3rem' }}>
        <p className="alert alert--info">Redirecting to sign in…</p>
      </main>
    );
  }

  if (user?.role !== 'creator' && user?.role !== 'admin') {
    return (
      <main className="container page-narrow" style={{ paddingTop: '3rem' }}>
        <p className="alert alert--info">Only creator or admin accounts can start campaigns.</p>
      </main>
    );
  }

  const kycRequired =
    user?.kyc_required_for_campaigns ??
    String(import.meta.env.VITE_KYC_REQUIRED_FOR_CAMPAIGNS ?? 'true').toLowerCase() !== 'false';

  const verificationStatus = user?.verification_status || user?.kyc_status || 'unverified';
  const verificationTier = user?.verification_tier || 'none';
  const isVerified = verificationStatus === 'verified' || verificationStatus === 'approved';

  const TIER_LIMITS = { none: 0, basic: 5000, standard: 50000, enhanced: Infinity };
  const tierLimit = TIER_LIMITS[verificationTier] ?? 0;
  const goalAmount = Number(form.target_amount) || 0;
  const exceedsTierLimit =
    kycRequired && isVerified && goalAmount > tierLimit && tierLimit < Infinity;

  if (kycRequired && !isVerified) {
    return (
      <main className="container page-narrow" style={{ paddingTop: '3rem', paddingBottom: '3rem' }}>
        <KycPrompt onUserUpdate={updateUser} title="Complete Verification to Create Campaigns" />
        <p style={{ marginTop: '1rem', fontSize: '0.9rem', color: 'var(--color-text-hint)' }}>
          Current verification status: <strong>{verificationStatus}</strong>.
        </p>
      </main>
    );
  }

  const milestoneTotal = milestonePercentTotal(form.milestones);
  const milestoneDifference = 100 - milestoneTotal;
  const milestoneIsAllocated = Math.abs(milestoneDifference) <= 0.0001;
  const milestoneAllocationHint = milestoneIsAllocated
    ? t('createCampaign.milestoneAllocationComplete', 'Milestone allocation totals 100%.')
    : t(
        milestoneDifference < 0
          ? 'createCampaign.milestoneAllocationOver'
          : 'createCampaign.milestoneAllocationRemaining',
        {
          defaultValue:
            milestoneDifference < 0
              ? '{{allocated}}% allocated. Reduce by {{difference}}% to reach 100%.'
              : '{{allocated}}% allocated, {{difference}}% remaining.',
          allocated: milestoneTotal.toLocaleString(),
          difference: Math.abs(milestoneDifference).toLocaleString(),
        }
      );

  return (
    <main className="container page-mid" style={{ paddingTop: '1.75rem', paddingBottom: '3rem' }}>
      <nav aria-label="Progress" style={{ marginBottom: '1.25rem' }}>
        <ol
          style={{
            listStyle: 'none',
            display: 'flex',
            gap: '0.5rem',
            flexWrap: 'wrap',
            fontSize: '0.8rem',
            fontWeight: 600,
            color: 'var(--color-text-hint)',
          }}
        >
          <li aria-current={step === 1 ? 'step' : undefined}>
            <span style={{ color: step === 1 ? 'var(--color-accent)' : 'var(--color-text-muted)' }}>
              {t('createCampaign.steps.goalAsset')}
            </span>
          </li>
          <li aria-hidden="true">→</li>
          <li aria-current={step === 2 ? 'step' : undefined}>
            <span style={{ color: step === 2 ? 'var(--color-accent)' : 'var(--color-text-muted)' }}>
              {t('createCampaign.steps.detailsLaunch')}
            </span>
          </li>
        </ol>
      </nav>

      <h1
        style={{
          fontSize: 'clamp(1.5rem, 4vw, 1.85rem)',
          fontWeight: 800,
          marginBottom: '0.35rem',
        }}
      >
        {t('createCampaign.title')}
      </h1>
      <p
        style={{
          color: 'var(--color-text-secondary)',
          marginBottom: '1.25rem',
          fontSize: '0.95rem',
          lineHeight: 1.55,
        }}
      >
        {t('createCampaign.subtitle')}
      </p>

      {showCreatorTips && (
        <OnboardingCallout title={t('createCampaign.tipsTitle')} onDismiss={dismissTips}>
          <ul>
            <li>{t('createCampaign.tip1')}</li>
            <li>{t('createCampaign.tip2')}</li>
            <li>{t('createCampaign.tip3')}</li>
          </ul>
        </OnboardingCallout>
      )}

      {pendingDraft && (
        <div className="alert alert--info" style={{ marginBottom: '1.25rem' }} role="status">
          <p>
            You have an unsaved draft from{' '}
            <strong>{new Date(pendingDraft.saved_at).toLocaleString()}</strong>.
          </p>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.65rem' }}>
            <button type="button" className="btn-primary" onClick={restoreDraft}>
              Restore draft
            </button>
            <button type="button" className="btn-secondary" onClick={discardDraft}>
              Discard draft
            </button>
          </div>
        </div>
      )}

      {!pendingDraft && (draftSaving || draftSavedAt) && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.65rem',
            flexWrap: 'wrap',
            marginBottom: '1rem',
            fontSize: '0.8rem',
            color: 'var(--color-text-hint)',
          }}
          role="status"
          aria-live="polite"
        >
          <span>
            {draftSaving
              ? 'Saving draft…'
              : `Draft saved ${new Date(draftSavedAt).toLocaleTimeString()}`}
          </span>
          {draftSavedAt && (
            <button
              type="button"
              onClick={discardCurrentDraft}
              style={{
                background: 'none',
                border: 'none',
                padding: 0,
                color: 'var(--color-accent)',
                fontWeight: 600,
                cursor: 'pointer',
                fontSize: '0.8rem',
              }}
            >
              Discard draft
            </button>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit}>
        {location.state?.prefill && (
          <div className="alert alert--info" style={{ marginBottom: '1.25rem' }}>
            Pre-filled from an existing campaign. Review and adjust before launching.
          </div>
        )}
        {step === 1 && (
          <>
            {templatesStatus === 'error' && (
              <div className="alert alert--error" role="alert" style={{ marginBottom: '1rem' }}>
                <p>Campaign templates could not be loaded.</p>
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ marginTop: '0.5rem' }}
                  onClick={loadTemplates}
                >
                  Retry templates
                </button>
              </div>
            )}
            {templatesStatus === 'ready' && templates.length > 0 && (
              <div className="form-stack" style={{ marginBottom: '1rem' }}>
                <label className="label-strong" htmlFor="cc-template">
                  Start with a template (Optional)
                </label>
                <select
                  id="cc-template"
                  value={form.template_id}
                  onChange={(event) => applyTemplate(event.target.value)}
                >
                  <option value="">Start from scratch</option>
                  {templates.map((template) => (
                    <option key={template.id} value={template.id}>
                      {template.name} — {template.description}
                    </option>
                  ))}
                </select>
                {form.template_id && (
                  <small style={{ color: 'var(--color-text-hint)' }}>
                    The template filled in your campaign details. You can customize every field.
                  </small>
                )}
              </div>
            )}
            <div className="form-stack">
              <label className="label-strong" htmlFor="cc-title">
                {t('createCampaign.campaignTitle')}
              </label>
              <input
                id="cc-title"
                value={form.title}
                onChange={setField('title')}
                placeholder={t('createCampaign.campaignTitlePlaceholder')}
                required
                aria-required="true"
                autoComplete="off"
              />
            </div>

            <div className="form-stack" style={{ marginTop: '1rem' }}>
              <label className="label-strong" htmlFor="cc-target">
                {t('createCampaign.fundraisingGoal')}
              </label>
              <input
                id="cc-target"
                type="number"
                inputMode="decimal"
                min="0.0000001"
                step="any"
                value={form.target_amount}
                onChange={setField('target_amount')}
                placeholder={t('createCampaign.targetAmountPlaceholder')}
                required
                aria-required="true"
              />
              {kycRequired && isVerified && verificationTier !== 'enhanced' && (
                <small style={{ color: 'var(--color-text-hint)', fontSize: '0.8rem' }}>
                  Your {verificationTier} tier allows campaign goals up to $
                  {tierLimit.toLocaleString()}.
                  {verificationTier === 'basic' && ' Upgrade to Standard for up to $50,000.'}
                  {verificationTier === 'standard' && ' Upgrade to Enhanced for unlimited goals.'}
                </small>
              )}
              {exceedsTierLimit && (
                <div
                  className="alert alert--warning"
                  style={{ marginTop: '0.5rem', fontSize: '0.85rem' }}
                >
                  <strong>
                    Goal exceeds your {verificationTier} tier limit of ${tierLimit.toLocaleString()}
                    .
                  </strong>
                  <p style={{ margin: '0.35rem 0 0', fontSize: '0.82rem' }}>
                    {verificationTier === 'basic' &&
                      'Upgrade to Standard verification (ID + address) to run campaigns up to $50,000.'}
                    {verificationTier === 'standard' &&
                      'Upgrade to Enhanced verification (ID + address + liveness) for unlimited campaign goals.'}
                  </p>
                </div>
              )}
            </div>

            <div className="form-stack" style={{ marginTop: '1rem' }}>
              <label className="label-strong" htmlFor="cc-category">
                {t('createCampaign.contributionLimits')}
              </label>
              <input
                id="cc-category"
                value={form.category}
                onChange={setField('category')}
                placeholder={t('createCampaign.categoryPlaceholder')}
                autoComplete="off"
              />
            </div>

            <div
              style={{
                marginTop: '1.25rem',
                border: '1px dashed var(--color-border)',
                padding: '1rem',
                borderRadius: '8px',
              }}
            >
              <h3 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '0.5rem' }}>
                {t('createCampaign.contributionLimits')}
              </h3>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div className="form-stack">
                  <label className="label-strong" htmlFor="cc-min-contrib">
                    {t('createCampaign.minContribution')}
                  </label>
                  <input
                    id="cc-min-contrib"
                    type="number"
                    inputMode="decimal"
                    min="0.0000001"
                    step="any"
                    value={form.min_contribution}
                    onChange={setField('min_contribution')}
                    placeholder={t('createCampaign.minContributionPlaceholder')}
                  />
                </div>
                <div className="form-stack">
                  <label className="label-strong" htmlFor="cc-max-contrib">
                    {t('createCampaign.maxContribution')}
                  </label>
                  <input
                    id="cc-max-contrib"
                    type="number"
                    inputMode="decimal"
                    min="0.0000001"
                    step="any"
                    value={form.max_contribution}
                    onChange={setField('max_contribution')}
                    placeholder={t('createCampaign.maxContributionPlaceholder')}
                  />
                </div>
              </div>
            </div>

            <fieldset style={{ border: 'none', margin: '1.25rem 0 0', padding: 0 }}>
              <legend className="label-strong" style={{ marginBottom: '0.5rem' }}>
                {t('createCampaign.settlementAsset')}
              </legend>
              <p
                style={{
                  fontSize: '0.8rem',
                  color: 'var(--color-text-hint)',
                  marginBottom: '0.65rem',
                }}
              >
                {t('createCampaign.settlementAssetHelp')}
              </p>
              <div className="asset-picker" role="radiogroup" aria-label="Settlement asset">
                {ASSETS.map((a) => (
                  <label
                    key={a.value}
                    className={`asset-picker__option${form.asset_type === a.value ? ' asset-picker__option--selected' : ''}`}
                  >
                    <input
                      type="radio"
                      name="asset_type"
                      value={a.value}
                      checked={form.asset_type === a.value}
                      onChange={() => selectAsset(a.value)}
                    />
                    <div className="asset-picker__code">{a.label}</div>
                    <div className="asset-picker__hint">{a.hint}</div>
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="form-stack" style={{ marginTop: '1rem' }}>
              <legend className="label-strong">Treasury mode</legend>
              <p style={{ color: 'var(--color-text-muted)', marginBottom: '0.65rem' }}>
                Standard uses the two-of-two multisig wallet. Contract holds the funds in a Soroban
                treasury that enforces your spending rules on-chain — the rules cannot be changed
                once the campaign is created.
              </p>
              <div role="radiogroup" aria-label="Treasury mode">
                <label>
                  <input
                    type="radio"
                    name="wallet_mode"
                    value="standard"
                    checked={form.wallet_mode === 'standard'}
                    onChange={() => setForm((f) => ({ ...f, wallet_mode: 'standard' }))}
                  />
                  Standard multisig
                </label>
                <label>
                  <input
                    type="radio"
                    name="wallet_mode"
                    value="contract"
                    checked={form.wallet_mode === 'contract'}
                    onChange={() => setForm((f) => ({ ...f, wallet_mode: 'contract' }))}
                  />
                  Soroban contract treasury
                </label>
              </div>

              {form.wallet_mode === 'contract' && (
                <div className="form-stack" aria-label="Treasury policy">
                  <label htmlFor="cc-min-hold">
                    Minimum hold period: <strong>{form.treasury_policy.minHoldDays} days</strong>{' '}
                    after the deadline
                  </label>
                  <input
                    id="cc-min-hold"
                    type="range"
                    min="0"
                    max="90"
                    value={form.treasury_policy.minHoldDays}
                    onChange={(e) => updateTreasuryPolicy('minHoldDays', Number(e.target.value))}
                  />

                  <label htmlFor="cc-max-pct">
                    Maximum single withdrawal:{' '}
                    <strong>{form.treasury_policy.maxSingleWithdrawalPct}%</strong> of the balance
                  </label>
                  <input
                    id="cc-max-pct"
                    type="range"
                    min="10"
                    max="100"
                    value={form.treasury_policy.maxSingleWithdrawalPct}
                    onChange={(e) =>
                      updateTreasuryPolicy('maxSingleWithdrawalPct', Number(e.target.value))
                    }
                  />

                  <label htmlFor="cc-cooldown">
                    Cooldown between withdrawals:{' '}
                    <strong>{form.treasury_policy.withdrawalCooldownHours} hours</strong>
                  </label>
                  <input
                    id="cc-cooldown"
                    type="range"
                    min="0"
                    max="168"
                    value={form.treasury_policy.withdrawalCooldownHours}
                    onChange={(e) =>
                      updateTreasuryPolicy('withdrawalCooldownHours', Number(e.target.value))
                    }
                  />

                  <label htmlFor="cc-auditor-above">
                    Auditor required above ({form.asset_type})
                  </label>
                  <input
                    id="cc-auditor-above"
                    type="text"
                    inputMode="decimal"
                    value={form.treasury_policy.requireAuditorForAbove}
                    onChange={(e) => updateTreasuryPolicy('requireAuditorForAbove', e.target.value)}
                  />

                  <label htmlFor="cc-auto-refund">
                    <input
                      id="cc-auto-refund"
                      type="checkbox"
                      checked={form.treasury_policy.autoRefundOnMiss}
                      onChange={(e) => updateTreasuryPolicy('autoRefundOnMiss', e.target.checked)}
                    />
                    Refund contributors automatically if the goal is missed
                  </label>
                  <small style={{ color: 'var(--color-text-muted)' }}>
                    Anyone can trigger the refund once the deadline passes, so contributors are not
                    dependent on you or CrowdPay acting.
                  </small>
                </div>
              )}
            </fieldset>

            <div className="form-stack" style={{ marginTop: '1rem' }}>
              <label className="label-strong" htmlFor="cc-category">
                Category{' '}
                <span style={{ fontWeight: 500, color: 'var(--color-text-muted)' }}>
                  (optional)
                </span>
              </label>
              <select id="cc-category" value={form.category} onChange={setField('category')}>
                <option value="">Select a category</option>
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group" style={{ marginTop: '1rem' }}>
              <label className="label-strong" htmlFor="cc-country">
                Location{' '}
                <span style={{ fontWeight: 500, color: 'var(--color-text-muted)' }}>
                  (optional)
                </span>
              </label>
              <input
                id="cc-country"
                type="text"
                value={form.country}
                onChange={setField('country')}
                placeholder={t('createCampaign.countryPlaceholder')}
                maxLength={80}
              />
            </div>

            {error && (
              <p className="alert alert--error" style={{ marginTop: '1rem' }} role="alert">
                {error}
              </p>
            )}

            <button
              type="button"
              className="btn-primary"
              style={{ width: '100%', marginTop: '1.25rem' }}
              onClick={() => {
                if (validateStep1()) setStep(2);
              }}
            >
              {t('createCampaign.continueToDetails')}
            </button>
          </>
        )}

        {step === 2 && (
          <>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: '0.75rem',
                background: 'var(--color-surface)',
                border: '1px solid var(--color-border-lightest)',
                borderRadius: '12px',
                padding: '1rem',
                marginBottom: '1rem',
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setStep(1);
                }}
                style={{
                  border: 'none',
                  background: 'transparent',
                  color: 'var(--color-accent)',
                  padding: 0,
                  cursor: 'pointer',
                  fontWeight: 600,
                }}
              >
                ← Edit
              </button>
              <span style={{ fontWeight: 700 }}>{form.title || 'Untitled campaign'}</span>
              <span style={{ color: 'var(--color-text-muted)' }}>
                Goal: {form.target_amount || '—'} {form.asset_type || ''}
              </span>
            </div>
            <div className="form-stack">
              <label className="label-strong" htmlFor="cc-desc">
                {t('createCampaign.description')}{' '}
                <span style={{ fontWeight: 500, color: 'var(--color-text-muted)' }}>
                  {t('createCampaign.optional')}
                </span>
              </label>
              <SimpleMDE
                id="cc-desc"
                value={form.description}
                onChange={setDescription}
                options={{
                  spellChecker: false,
                  placeholder: t('createCampaign.descriptionPlaceholder'),
                }}
              />
            </div>

            <div className="form-stack" style={{ marginTop: '1rem' }}>
              <label className="label-strong" htmlFor="cc-cover">
                {t('createCampaign.coverImage')}{' '}
                <span style={{ fontWeight: 500, color: 'var(--color-text-muted)' }}>
                  {t('createCampaign.optional')}
                </span>
              </label>
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragOverCover(true);
                }}
                onDragLeave={() => setIsDragOverCover(false)}
                onDrop={handleCoverImageDrop}
                style={{
                  border: `2px dashed ${isDragOverCover ? 'var(--color-accent)' : 'var(--color-border-lightest)'}`,
                  borderRadius: '12px',
                  padding: '0.9rem',
                  background: isDragOverCover
                    ? 'var(--color-accent-lightest)'
                    : 'var(--color-surface)',
                }}
              >
                <input
                  id="cc-cover"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleCoverImageChange}
                  aria-invalid={Boolean(coverImageError)}
                  aria-describedby={`cc-cover-help${coverImageError ? ' cc-cover-error' : ''}`}
                />
                <p
                  id="cc-cover-help"
                  style={{
                    marginTop: '0.45rem',
                    marginBottom: 0,
                    color: 'var(--color-text-hint)',
                    fontSize: '0.8rem',
                  }}
                >
                  {t('createCampaign.coverImageHelp')}
                </p>
                {coverImageError && (
                  <p
                    id="cc-cover-error"
                    role="alert"
                    style={{ marginTop: '0.45rem', marginBottom: 0, color: 'var(--color-danger)' }}
                  >
                    {coverImageError}
                  </p>
                )}
              </div>
              {coverImagePreview && (
                <img
                  src={coverImagePreview}
                  alt="Cover preview"
                  style={{
                    marginTop: '0.75rem',
                    width: '100%',
                    borderRadius: '12px',
                    maxHeight: '220px',
                    objectFit: 'cover',
                  }}
                />
              )}
            </div>

            <div className="form-stack" style={{ marginTop: '1rem' }}>
              <label className="label-strong" htmlFor="cc-deadline">
                {t('createCampaign.deadline')}{' '}
                <span style={{ fontWeight: 500, color: 'var(--color-text-muted)' }}>
                  {t('createCampaign.optional')}
                </span>
              </label>
              <input
                id="cc-deadline"
                type="date"
                min={today}
                value={form.deadline}
                onChange={setField('deadline')}
              />
            </div>

            <div
              className="form-stack"
              style={{
                marginTop: '1.25rem',
                flexDirection: 'row',
                alignItems: 'center',
                gap: '0.5rem',
              }}
            >
              <input
                id="cc-show-backers"
                type="checkbox"
                style={{ width: 'auto', margin: 0 }}
                checked={form.show_backer_amounts}
                onChange={(e) => setForm((f) => ({ ...f, show_backer_amounts: e.target.checked }))}
              />
              <label
                htmlFor="cc-show-backers"
                style={{ fontWeight: 600, fontSize: '0.9rem', cursor: 'pointer' }}
              >
                {t('createCampaign.showAmounts')}
              </label>
            </div>
            <p
              style={{ fontSize: '0.8rem', color: 'var(--color-text-hint)', marginTop: '0.35rem' }}
            >
              {t('createCampaign.showAmountsHelp')}
            </p>

            <details style={{ marginTop: '1rem' }}>
              <summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: '0.9rem' }}>
                Contribution limits (optional)
              </summary>
              <div
                style={{
                  marginTop: '0.75rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.75rem',
                }}
              >
                <div className="form-stack">
                  <label htmlFor="cc-min">Minimum per contribution ({form.asset_type})</label>
                  <input
                    id="cc-min"
                    type="number"
                    min="0"
                    step="any"
                    value={form.min_contribution}
                    onChange={setField('min_contribution')}
                    placeholder="No minimum"
                  />
                </div>
                <div className="form-stack">
                  <label htmlFor="cc-max">Maximum per contribution ({form.asset_type})</label>
                  <input
                    id="cc-max"
                    type="number"
                    min="0"
                    step="any"
                    value={form.max_contribution}
                    onChange={setField('max_contribution')}
                    placeholder="No maximum"
                  />
                </div>
                <div className="form-stack">
                  <label htmlFor="cc-maxuser">Per-contributor cap ({form.asset_type})</label>
                  <input
                    id="cc-maxuser"
                    type="number"
                    min="0"
                    step="any"
                    value={form.max_per_user}
                    onChange={setField('max_per_user')}
                    placeholder="No cap"
                  />
                </div>
              </div>
            </details>

            <div
              style={{
                marginTop: '1.5rem',
                borderTop: '1px solid var(--color-border-lightest)',
                paddingTop: '1.25rem',
              }}
            >
              <h3 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                Translations (Optional)
              </h3>
              <p
                style={{
                  fontSize: '0.85rem',
                  color: 'var(--color-text-muted)',
                  marginBottom: '0.75rem',
                }}
              >
                Provide translated versions of your campaign for international contributors.
              </p>
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '0.5rem',
                  marginBottom: '0.75rem',
                }}
              >
                {SUPPORTED_LOCALES.map((loc) => {
                  const hasTranslation = Boolean(translations[loc.code]?.title);
                  const isActive = activeTranslationLocale === loc.code;
                  return (
                    <button
                      key={loc.code}
                      type="button"
                      className={isActive ? 'btn-primary' : 'btn-secondary'}
                      style={{ fontSize: '0.85rem', padding: '0.35rem 0.65rem' }}
                      onClick={() => setActiveTranslationLocale(isActive ? null : loc.code)}
                    >
                      {hasTranslation ? `✓ Edit ${loc.label}` : `+ Add Translation (${loc.label})`}
                    </button>
                  );
                })}
              </div>

              {activeTranslationLocale && (
                <div
                  style={{
                    background: 'var(--color-surface, #f9fafb)',
                    border: '1px solid var(--color-border-lightest, #e5e7eb)',
                    borderRadius: '8px',
                    padding: '1rem',
                    marginBottom: '1rem',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '0.5rem',
                    }}
                  >
                    <span style={{ fontWeight: 600, fontSize: '0.9rem' }}>
                      {SUPPORTED_LOCALES.find((l) => l.code === activeTranslationLocale)?.label}{' '}
                      Translation
                    </span>
                    {translations[activeTranslationLocale]?.title && (
                      <button
                        type="button"
                        style={{
                          background: 'none',
                          border: 'none',
                          color: 'var(--color-error, #ef4444)',
                          fontSize: '0.8rem',
                          cursor: 'pointer',
                          padding: 0,
                        }}
                        onClick={() => {
                          const next = { ...translations };
                          delete next[activeTranslationLocale];
                          setTranslations(next);
                          setActiveTranslationLocale(null);
                        }}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <div className="form-stack" style={{ marginBottom: '0.5rem' }}>
                    <label style={{ fontSize: '0.85rem', fontWeight: 600 }}>
                      Translated Title *
                    </label>
                    <input
                      type="text"
                      value={translations[activeTranslationLocale]?.title || ''}
                      onChange={(e) =>
                        setTranslations((prev) => ({
                          ...prev,
                          [activeTranslationLocale]: {
                            ...prev[activeTranslationLocale],
                            title: e.target.value,
                          },
                        }))
                      }
                      placeholder={`Title in ${SUPPORTED_LOCALES.find((l) => l.code === activeTranslationLocale)?.label}`}
                    />
                  </div>
                  <div className="form-stack" style={{ marginBottom: '0.5rem' }}>
                    <label style={{ fontSize: '0.85rem', fontWeight: 600 }}>
                      Translated Description (optional)
                    </label>
                    <textarea
                      value={translations[activeTranslationLocale]?.description || ''}
                      onChange={(e) =>
                        setTranslations((prev) => ({
                          ...prev,
                          [activeTranslationLocale]: {
                            ...prev[activeTranslationLocale],
                            description: e.target.value,
                          },
                        }))
                      }
                      rows={3}
                      placeholder={`Description in ${SUPPORTED_LOCALES.find((l) => l.code === activeTranslationLocale)?.label}`}
                      style={{
                        width: '100%',
                        padding: '0.5rem',
                        border: '1px solid var(--color-border-lightest)',
                        borderRadius: '6px',
                        fontSize: '0.85rem',
                        boxSizing: 'border-box',
                        resize: 'vertical',
                      }}
                    />
                  </div>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ fontSize: '0.8rem', padding: '0.35rem 0.65rem' }}
                    onClick={() => setActiveTranslationLocale(null)}
                  >
                    Done
                  </button>
                </div>
              )}
            </div>

            {error && (
              <p className="alert alert--error" style={{ marginTop: '1rem' }} role="alert">
                {error}
              </p>
            )}

            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '0.65rem',
                marginTop: '1.25rem',
              }}
            >
              <button
                type="button"
                className="btn-primary"
                style={{ width: '100%' }}
                onClick={() => {
                  if (validateStep2()) setStep(3);
                }}
              >
                {t('createCampaign.continueToMilestones')}
              </button>
              <button
                type="button"
                className="btn-secondary"
                style={{ width: '100%' }}
                onClick={() => {
                  setError('');
                  setStep(1);
                }}
              >
                {t('createCampaign.back')}
              </button>
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <div className="campaign-card" style={{ marginBottom: '1rem' }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: '0.75rem',
                  flexWrap: 'wrap',
                  marginBottom: '0.5rem',
                }}
              >
                <strong>{t('createCampaign.milestonePlan')}</strong>
                <span
                  style={{
                    fontSize: '0.85rem',
                    color:
                      milestoneIsAllocated || form.milestones.length === 0
                        ? 'var(--color-success-text)'
                        : 'var(--color-warning-text)',
                  }}
                >
                  {t('createCampaign.milestoneTotal', { count: milestoneTotal.toLocaleString() })}
                </span>
              </div>
              <p
                style={{
                  color: 'var(--color-text-secondary)',
                  fontSize: '0.88rem',
                  lineHeight: 1.5,
                }}
              >
                {t('createCampaign.milestoneHelp')}
              </p>
            </div>

            {form.milestones.length === 0 ? (
              <div className="alert alert--info" style={{ marginBottom: '1rem' }}>
                {t('createCampaign.noMilestones')}
              </div>
            ) : (
              <div style={{ display: 'grid', gap: '0.85rem' }}>
                {form.milestones.map((milestone, index) => (
                  <div key={index} className="campaign-card">
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: '0.75rem',
                        alignItems: 'center',
                        marginBottom: '0.5rem',
                      }}
                    >
                      <strong>{t('createCampaign.milestone', { count: index + 1 })}</strong>
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => removeMilestone(index)}
                        style={{ fontSize: '0.8rem' }}
                      >
                        Remove
                      </button>
                    </div>
                    <div className="form-stack">
                      <label className="label-strong" htmlFor={`cc-milestone-${index}-title`}>
                        {t('createCampaign.milestoneTitle')}
                      </label>
                      <input
                        id={`cc-milestone-${index}-title`}
                        value={milestone.title}
                        onChange={(e) => setMilestoneField(index, 'title', e.target.value)}
                        placeholder={t('createCampaign.milestoneTitlePlaceholder')}
                      />
                    </div>
                    <div className="form-stack" style={{ marginTop: '0.75rem' }}>
                      <label className="label-strong" htmlFor={`cc-milestone-${index}-description`}>
                        {t('createCampaign.milestoneDescription')}
                      </label>
                      <textarea
                        id={`cc-milestone-${index}-description`}
                        value={milestone.description}
                        onChange={(e) => setMilestoneField(index, 'description', e.target.value)}
                        rows={3}
                        placeholder={t('createCampaign.milestoneDescriptionPlaceholder')}
                      />
                    </div>
                    <div className="form-stack" style={{ marginTop: '0.75rem' }}>
                      <label className="label-strong" htmlFor={`cc-milestone-${index}-pct`}>
                        {t('createCampaign.milestoneRelease')}
                      </label>
                      <input
                        id={`cc-milestone-${index}-pct`}
                        type="number"
                        inputMode="decimal"
                        min="0.01"
                        step="0.01"
                        aria-describedby={`milestone-allocation-${index}`}
                        value={milestone.release_percentage}
                        onChange={(e) =>
                          setMilestoneField(index, 'release_percentage', e.target.value)
                        }
                        placeholder={t('createCampaign.milestoneReleasePlaceholder')}
                      />
                      <small
                        id={`milestone-allocation-${index}`}
                        style={{
                          color: milestoneIsAllocated
                            ? 'var(--color-success-text)'
                            : 'var(--color-text-hint)',
                        }}
                      >
                        {milestoneAllocationHint}
                      </small>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {form.milestones.length < 5 && (
              <button
                type="button"
                className="btn-secondary"
                style={{ width: '100%', marginTop: '1rem' }}
                onClick={addMilestone}
              >
                {t('createCampaign.addMilestone')}
              </button>
            )}

            <div className="campaign-card" style={{ marginTop: '1.75rem', marginBottom: '1rem' }}>
              <strong>
                {t('createCampaign.rewardTiers')}{' '}
                <span style={{ fontWeight: 500, color: 'var(--color-text-muted)' }}>
                  {t('createCampaign.rewardTiersOptional')}
                </span>
              </strong>
              <p
                style={{
                  color: 'var(--color-text-secondary)',
                  fontSize: '0.88rem',
                  lineHeight: 1.5,
                  marginTop: '0.35rem',
                }}
              >
                {t('createCampaign.rewardTiersHelp')}
              </p>
            </div>

            {form.reward_tiers.length === 0 ? (
              <div className="alert alert--info" style={{ marginBottom: '1rem' }}>
                {t('createCampaign.noRewardTiers')}
              </div>
            ) : (
              <div style={{ display: 'grid', gap: '0.85rem' }}>
                {form.reward_tiers.map((tier, index) => (
                  <div key={index} className="campaign-card">
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: '0.75rem',
                        alignItems: 'center',
                        marginBottom: '0.5rem',
                      }}
                    >
                      <strong>{t('createCampaign.tierLabel', { count: index + 1 })}</strong>
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => removeTier(index)}
                        style={{ fontSize: '0.8rem' }}
                      >
                        {t('createCampaign.removeTier')}
                      </button>
                    </div>
                    <div className="form-stack">
                      <label className="label-strong" htmlFor={`cc-tier-${index}-title`}>
                        {t('createCampaign.tierTitle')}
                      </label>
                      <input
                        id={`cc-tier-${index}-title`}
                        value={tier.title}
                        onChange={(e) => setTierField(index, 'title', e.target.value)}
                        placeholder={t('createCampaign.tierTitlePlaceholder')}
                      />
                    </div>
                    <div className="form-stack" style={{ marginTop: '0.75rem' }}>
                      <label className="label-strong">
                        {t('createCampaign.tierDescription')}{' '}
                        <span style={{ fontWeight: 500, color: 'var(--color-text-muted)' }}>
                          {t('createCampaign.tierDescriptionOptional')}
                        </span>
                      </label>
                      <textarea
                        value={tier.description}
                        onChange={(e) => setTierField(index, 'description', e.target.value)}
                        rows={2}
                        placeholder={t('createCampaign.tierDescriptionPlaceholder')}
                      />
                    </div>
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '1fr 1fr',
                        gap: '0.75rem',
                        marginTop: '0.75rem',
                      }}
                    >
                      <div className="form-stack">
                        <label className="label-strong" htmlFor={`cc-tier-${index}-min`}>
                          {t('createCampaign.tierMinAmount', { asset: form.asset_type })}
                        </label>
                        <input
                          id={`cc-tier-${index}-min`}
                          type="number"
                          inputMode="decimal"
                          min="0.0000001"
                          step="any"
                          value={tier.min_amount}
                          onChange={(e) => setTierField(index, 'min_amount', e.target.value)}
                          placeholder={t('createCampaign.tierMinAmountPlaceholder')}
                        />
                      </div>
                      <div className="form-stack">
                        <label className="label-strong" htmlFor={`cc-tier-${index}-limit`}>
                          {t('createCampaign.tierLimit')}{' '}
                          <span style={{ fontWeight: 500, color: 'var(--color-text-muted)' }}>
                            {t('createCampaign.tierLimitOptional')}
                          </span>
                        </label>
                        <input
                          id={`cc-tier-${index}-limit`}
                          type="number"
                          inputMode="numeric"
                          min="1"
                          step="1"
                          value={tier.limit}
                          onChange={(e) => setTierField(index, 'limit', e.target.value)}
                          placeholder={t('createCampaign.tierLimitPlaceholder')}
                        />
                      </div>
                    </div>
                    <div className="form-stack" style={{ marginTop: '0.75rem' }}>
                      <label className="label-strong" htmlFor={`cc-tier-${index}-delivery`}>
                        {t('createCampaign.tierEstimatedDelivery')}{' '}
                        <span style={{ fontWeight: 500, color: 'var(--color-text-muted)' }}>
                          {t('createCampaign.tierEstimatedDeliveryOptional')}
                        </span>
                      </label>
                      <input
                        id={`cc-tier-${index}-delivery`}
                        type="date"
                        min={today}
                        value={tier.estimated_delivery}
                        onChange={(e) => setTierField(index, 'estimated_delivery', e.target.value)}
                      />
                    </div>
                    <div
                      className="campaign-card"
                      style={{ marginTop: '0.75rem', padding: '0.85rem' }}
                    >
                      <label
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.5rem',
                          fontWeight: 700,
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(tier.nft_enabled)}
                          onChange={(e) => setTierField(index, 'nft_enabled', e.target.checked)}
                        />
                        {t('createCampaign.tierNftEnabled')}
                      </label>
                      <p
                        style={{
                          marginTop: '0.45rem',
                          marginBottom: '0.65rem',
                          fontSize: '0.84rem',
                          color: 'var(--color-text-secondary)',
                        }}
                      >
                        {t('createCampaign.tierNftHelp')}
                      </p>
                      {Boolean(tier.nft_enabled) && (
                        <div style={{ display: 'grid', gap: '0.65rem' }}>
                          <div className="form-stack">
                            <label className="label-strong">
                              {t('createCampaign.tierMetadataUrl')}{' '}
                              <span style={{ fontWeight: 500, color: 'var(--color-text-muted)' }}>
                                {t('createCampaign.tierMetadataUrlOptional')}
                              </span>
                            </label>
                            <input
                              value={tier.nft_metadata_url || ''}
                              onChange={(e) =>
                                setTierField(index, 'nft_metadata_url', e.target.value)
                              }
                              placeholder={t('createCampaign.tierMetadataUrlPlaceholder')}
                            />
                          </div>
                          <div className="form-stack">
                            <label className="label-strong">
                              {t('createCampaign.tierArtworkUrl')}{' '}
                              <span style={{ fontWeight: 500, color: 'var(--color-text-muted)' }}>
                                {t('createCampaign.tierArtworkUrlOptional')}
                              </span>
                            </label>
                            <input
                              value={tier.nft_artwork_url || ''}
                              onChange={(e) =>
                                setTierField(index, 'nft_artwork_url', e.target.value)
                              }
                              placeholder={t('createCampaign.tierArtworkUrlPlaceholder')}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {form.reward_tiers.length < 10 && (
              <button
                type="button"
                className="btn-secondary"
                style={{ width: '100%', marginTop: '1rem' }}
                onClick={addTier}
              >
                {t('createCampaign.addRewardTier')}
              </button>
            )}

            <div className="alert alert--info" style={{ marginTop: '1.25rem' }} role="status">
              <strong>{t('createCampaign.launchSummary')}</strong> {form.title || 'Untitled'} with a
              goal of {form.target_amount || '—'} {form.asset_type}
              {form.min_contribution && ` (Min: ${form.min_contribution} ${form.asset_type})`}
              {form.max_contribution && ` (Max: ${form.max_contribution} ${form.asset_type})`}
              {form.max_per_user && ` (Cap: ${form.max_per_user} ${form.asset_type})`}
              {form.milestones.length
                ? ` and ${form.milestones.length} milestone release${form.milestones.length > 1 ? 's' : ''}.`
                : ' and no milestone plan.'}
            </div>

            {/* ── Contributor Requirements (#689) ─────────────────────────── */}
            <div className="campaign-card" style={{ marginTop: '1.25rem' }}>
              <strong style={{ display: 'block', marginBottom: '0.5rem' }}>
                Contributor Requirements
              </strong>
              <p
                style={{
                  fontSize: '0.85rem',
                  color: 'var(--color-text-secondary)',
                  marginBottom: '1rem',
                }}
              >
                Optionally restrict who can contribute to this campaign. Contributors who don&apos;t
                meet these requirements will be blocked.
              </p>

              {/* Minimum reputation score */}
              <label className="label-strong" htmlFor="min_reputation_score">
                Minimum reputation score (0 = no minimum)
              </label>
              <input
                id="min_reputation_score"
                type="range"
                min="0"
                max="500"
                step="10"
                value={form.min_reputation_score ?? 0}
                onChange={(e) =>
                  setForm((f) => ({ ...f, min_reputation_score: Number(e.target.value) }))
                }
                style={{ width: '100%', margin: '0.5rem 0' }}
              />
              <div
                style={{
                  fontSize: '0.85rem',
                  color: 'var(--color-text-secondary)',
                  marginBottom: '1rem',
                }}
              >
                Selected: <strong>{form.min_reputation_score ?? 0}</strong>
              </div>

              {/* Required attestations */}
              <label className="label-strong" style={{ display: 'block', marginBottom: '0.5rem' }}>
                Required KYC attestations
              </label>
              {[
                { value: 'kyc_basic', label: 'KYC Basic' },
                { value: 'kyc_standard', label: 'KYC Standard' },
                { value: 'kyc_enhanced', label: 'KYC Enhanced' },
              ].map(({ value, label }) => {
                const current = form.required_attestations ?? [];
                const checked = current.includes(value);
                return (
                  <label
                    key={value}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                      marginBottom: '0.4rem',
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setForm((f) => ({
                          ...f,
                          required_attestations: checked
                            ? (f.required_attestations ?? []).filter((a) => a !== value)
                            : [...(f.required_attestations ?? []), value],
                        }))
                      }
                    />
                    <span style={{ fontSize: '0.875rem' }}>{label}</span>
                  </label>
                );
              })}

              {(form.min_reputation_score > 0 || (form.required_attestations ?? []).length > 0) && (
                <div
                  className="alert alert--info"
                  style={{ marginTop: '0.75rem', fontSize: '0.82rem' }}
                >
                  Contributors without these requirements will be blocked from contributing to this
                  campaign.
                </div>
              )}
            </div>

            {error && (
              <p className="alert alert--error" style={{ marginTop: '1rem' }} role="alert">
                {error}
              </p>
            )}

            {duplicateWarning && (
              <div className="alert alert--warning" style={{ marginTop: '1rem' }} role="alert">
                <p>
                  <strong>Warning:</strong> {duplicateWarning}
                </p>
                <p style={{ marginTop: '0.5rem', fontSize: '0.9rem' }}>
                  You can still launch it, but it will be hidden until reviewed by an admin.
                </p>
              </div>
            )}

            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '0.65rem',
                marginTop: '1.25rem',
              }}
            >
              <button
                type="submit"
                className="btn-primary"
                disabled={loading}
                style={{ width: '100%' }}
              >
                {loading ? t('createCampaign.creatingWallet') : t('createCampaign.launchCampaign')}
              </button>
              <button
                type="button"
                className="btn-secondary"
                style={{ width: '100%' }}
                disabled={loading}
                onClick={() => {
                  setError('');
                  setStep(2);
                }}
              >
                Back
              </button>
            </div>
          </>
        )}
      </form>

      <p style={{ marginTop: '1.5rem', fontSize: '0.85rem', color: 'var(--color-text-hint)' }}>
        <Link to="/discover" style={{ color: 'var(--color-accent)', fontWeight: 600 }}>
          {t('createCampaign.backToCampaigns')}
        </Link>
      </p>
    </main>
  );
}
