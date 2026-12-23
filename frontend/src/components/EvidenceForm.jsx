import { useEffect, useRef, useState } from 'react';
import { api } from '../services/api';

let nextUrlRowId = 1;

function createUrlRow(value = '') {
  const id = nextUrlRowId;
  nextUrlRowId += 1;
  return { id, value };
}

export default function EvidenceForm({ disputeId, onSubmitted, onClose }) {
  const [text, setText] = useState('');
  const [urls, setUrls] = useState(() => [createUrlRow()]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const inputRefs = useRef(new Map());
  const addButtonRef = useRef(null);
  const pendingFocusId = useRef(null);

  useEffect(() => {
    const target = pendingFocusId.current;
    if (target === null) return;
    pendingFocusId.current = null;
    if (target === 'add') {
      addButtonRef.current?.focus();
      return;
    }
    inputRefs.current.get(target)?.focus();
  }, [urls]);

  function updateUrl(id, value) {
    setUrls((prev) => prev.map((row) => (row.id === id ? { ...row, value } : row)));
  }

  function addUrlField() {
    const row = createUrlRow();
    pendingFocusId.current = row.id;
    setUrls((prev) => [...prev, row]);
  }

  function removeUrlField(id) {
    setUrls((prev) => {
      const index = prev.findIndex((row) => row.id === id);
      const next = prev.filter((row) => row.id !== id);
      const remaining = next.length ? next : [createUrlRow()];
      const adjacent = remaining[index] || remaining[index - 1];
      pendingFocusId.current = adjacent ? adjacent.id : 'add';
      return remaining;
    });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (!text.trim()) {
      setError('Please describe your evidence.');
      return;
    }
    setBusy(true);
    try {
      await api.submitDisputeEvidence(disputeId, {
        text: text.trim(),
        attachmentUrls: urls.map((row) => row.value.trim()).filter(Boolean),
      });
      setText('');
      setUrls([createUrlRow()]);
      onSubmitted?.();
      onClose?.();
    } catch (err) {
      setError(err.message || 'Could not submit evidence');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} style={{ display: 'grid', gap: '0.75rem' }}>
      <div>
        <label style={labelStyle} htmlFor="evidence-text">
          Describe your evidence
        </label>
        <textarea
          id="evidence-text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={4}
          placeholder="Explain what happened and how this supports your side..."
          style={{ width: '100%' }}
          required
        />
      </div>

      <fieldset style={{ border: 0, margin: 0, padding: 0 }}>
        <legend style={labelStyle}>Attachment links (optional)</legend>
        {urls.map((row, i) => {
          const inputId = `evidence-attachment-url-${row.id}`;
          return (
            <div key={row.id} style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.4rem' }}>
              <label htmlFor={inputId} style={visuallyHiddenStyle}>
                Attachment URL {i + 1}
              </label>
              <input
                id={inputId}
                name={`attachmentUrls[${i}]`}
                ref={(node) => {
                  if (node) inputRefs.current.set(row.id, node);
                  else inputRefs.current.delete(row.id);
                }}
                type="url"
                value={row.value}
                onChange={(e) => updateUrl(row.id, e.target.value)}
                placeholder="https://..."
                style={{ flex: 1 }}
              />
              {urls.length > 1 && (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => removeUrlField(row.id)}
                  aria-label={`Remove attachment URL ${i + 1}`}
                >
                  Remove
                </button>
              )}
            </div>
          );
        })}
        <button
          ref={addButtonRef}
          type="button"
          className="btn-secondary"
          onClick={addUrlField}
          style={{ fontSize: '0.85rem' }}
        >
          + Add URL
        </button>
      </fieldset>

      {error && (
        <p className="alert alert--error" role="alert">
          {error}
        </p>
      )}

      <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end' }}>
        {onClose && (
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>
            Cancel
          </button>
        )}
        <button type="submit" className="btn-primary" disabled={busy}>
          {busy ? 'Submitting...' : 'Submit evidence'}
        </button>
      </div>
    </form>
  );
}

const labelStyle = {
  display: 'block',
  fontWeight: 600,
  fontSize: '0.9rem',
  marginBottom: '0.35rem',
};

const visuallyHiddenStyle = {
  position: 'absolute',
  width: '1px',
  height: '1px',
  padding: 0,
  margin: '-1px',
  overflow: 'hidden',
  clip: 'rect(0, 0, 0, 0)',
  whiteSpace: 'nowrap',
  border: 0,
};
