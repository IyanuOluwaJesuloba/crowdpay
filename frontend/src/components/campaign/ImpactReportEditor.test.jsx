import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ImpactReportEditor } from './ImpactReportEditor';
import { apiClient } from '../../services/api';

vi.mock('../../services/api', () => ({
  apiClient: { post: vi.fn(), put: vi.fn() },
}));

vi.mock('../../context/ToastContext', () => ({
  useToast: () => ({ showToast: vi.fn() }),
}));

vi.mock('react-simplemde-editor', () => ({
  default: ({ value, onChange }) => (
    <textarea
      aria-label="Report Content"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  ),
}));

vi.mock('easymde/dist/easymde.min.css', () => ({}));

describe('ImpactReportEditor report ID retention (#1491)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiClient.post.mockResolvedValue({ data: { id: 'report-1' } });
    apiClient.put.mockResolvedValue({ data: { success: true } });
  });

  it('updates the same report on later saves, before and after a parent refresh', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <ImpactReportEditor campaignId="camp-1" existingReport={null} onPublished={vi.fn()} />
    );

    await user.type(screen.getByLabelText('Report Title'), 'Impact');
    await user.type(screen.getByLabelText('Report Content'), 'We did it');
    await user.click(screen.getByRole('button', { name: 'Save Draft' }));

    expect(apiClient.post).toHaveBeenCalledTimes(1);
    expect(apiClient.post).toHaveBeenCalledWith(
      '/campaigns/camp-1/impact-report',
      expect.objectContaining({ title: 'Impact', content: 'We did it' })
    );
    expect(apiClient.put).not.toHaveBeenCalled();

    // Rerender before the parent refetches: existingReport is still null, but
    // the stored ID must make this save an update, not a second create.
    rerender(
      <ImpactReportEditor campaignId="camp-1" existingReport={null} onPublished={vi.fn()} />
    );
    await user.type(screen.getByLabelText('Report Title'), ' updated');
    await user.click(screen.getByRole('button', { name: 'Save Draft' }));

    expect(apiClient.post).toHaveBeenCalledTimes(1);
    expect(apiClient.put).toHaveBeenCalledTimes(1);
    expect(apiClient.put).toHaveBeenCalledWith(
      '/campaigns/camp-1/impact-report',
      expect.objectContaining({ title: 'Impact updated' })
    );

    // After a parent refresh supplies the report, saves still update it.
    rerender(
      <ImpactReportEditor
        campaignId="camp-1"
        existingReport={{ id: 'report-1', title: 'Impact updated', content: 'We did it' }}
        onPublished={vi.fn()}
      />
    );
    await user.click(screen.getByRole('button', { name: 'Save Draft' }));

    expect(apiClient.post).toHaveBeenCalledTimes(1);
    expect(apiClient.put).toHaveBeenCalledTimes(2);
  });
});
