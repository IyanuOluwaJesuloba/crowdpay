import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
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

describe('ImpactReportEditor Write/Preview tabs (#1500)', () => {
  it('exposes the selected mode and its panel to assistive technology', () => {
    render(
      <ImpactReportEditor
        campaignId="campaign-1"
        existingReport={{
          title: 'Report',
          content: 'Hello **world**',
          summary: '',
          milestones: [],
        }}
      />
    );

    const writeTab = screen.getByRole('tab', { name: /Write/i });
    const previewTab = screen.getByRole('tab', { name: /Preview/i });
    expect(screen.getByRole('tablist')).toBeInTheDocument();
    expect(writeTab).toHaveAttribute('aria-selected', 'true');
    expect(previewTab).toHaveAttribute('aria-selected', 'false');
    expect(writeTab).toHaveAttribute('aria-controls', 'impact-report-write-panel');
    expect(screen.getByRole('tabpanel')).toHaveAttribute('id', 'impact-report-write-panel');
    expect(screen.getByRole('tabpanel')).toHaveAttribute(
      'aria-labelledby',
      'impact-report-write-tab'
    );

    fireEvent.click(previewTab);

    expect(previewTab).toHaveAttribute('aria-selected', 'true');
    expect(writeTab).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByRole('tabpanel')).toHaveAttribute('id', 'impact-report-preview-panel');
    expect(screen.getByRole('tabpanel')).toHaveAttribute(
      'aria-labelledby',
      'impact-report-preview-tab'
    );
  });

  it('switches modes with arrow keys, moves focus, and preserves content', () => {
    render(
      <ImpactReportEditor
        campaignId="campaign-1"
        existingReport={{ title: 'Report', content: 'Draft text', summary: '', milestones: [] }}
      />
    );

    const writeTab = screen.getByRole('tab', { name: /Write/i });
    const previewTab = screen.getByRole('tab', { name: /Preview/i });
    expect(writeTab).toHaveAttribute('tabindex', '0');
    expect(previewTab).toHaveAttribute('tabindex', '-1');

    writeTab.focus();
    fireEvent.keyDown(writeTab, { key: 'ArrowRight' });

    expect(previewTab).toHaveAttribute('aria-selected', 'true');
    expect(document.activeElement).toBe(previewTab);
    expect(screen.getByText('Draft text')).toBeInTheDocument();

    fireEvent.keyDown(previewTab, { key: 'ArrowLeft' });

    expect(writeTab).toHaveAttribute('aria-selected', 'true');
    expect(document.activeElement).toBe(writeTab);
    expect(screen.getByLabelText('Report Content')).toHaveValue('Draft text');
  });
});
