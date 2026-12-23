import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ThankYouModal from '../../components/ThankYouModal';
import { api } from '../../services/api';

vi.mock('../../services/api', () => ({
  api: {
    sendBulkThankYou: vi.fn(),
    sendContributionThankYou: vi.fn(),
  },
}));

vi.mock('react-i18next', () => (
  {
    useTranslation: () => ({
      t: (key, fallback) => (typeof fallback === 'string' ? fallback : key),
    }),
  }
));

describe('ThankYouModal Persistent Label and Draft Preservation', () => {
  const mockOnClose = vi.fn();
  const mockOnSent = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('has a persistent accessible label and aria-describedby for character count', () => {
    render(
      <ThankYouModal
        campaignId="camp-1"
        contribution={null}
        onClose={mockOnClose}
        onSent={mockOnSent}
      />
    );

    const textarea = screen.getByRole('textbox', { name: /thank you message/i });
    expect(textarea).toBeInTheDocument();
    expect(textarea).toHaveAttribute('aria-describedby', 'thank-you-char-count');
    expect(document.getElementById('thank-you-char-count')).toBeInTheDocument();
  });

  it('preserves entered draft when send fails', async () => {
    api.sendBulkThankYou.mockRejectedValueOnce(new Error('Server error'));

    render(
      <ThankYouModal
        campaignId="camp-1"
        contribution={null}
        onClose={mockOnClose}
        onSent={mockOnSent}
      />
    );

    const textarea = screen.getByRole('textbox', { name: /thank you message/i });
    fireEvent.change(textarea, { target: { value: 'My custom heartfelt thanks draft' } });

    const submitButton = screen.getByRole('button', { name: /send/i });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(screen.getByText('Server error')).toBeInTheDocument();
    });

    expect(textarea.value).toBe('My custom heartfelt thanks draft');
    expect(mockOnSent).not.toHaveBeenCalled();
    expect(mockOnClose).not.toHaveBeenCalled();
  });
});
