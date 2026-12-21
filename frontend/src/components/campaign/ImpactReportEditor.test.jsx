import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ImpactReportEditor } from './ImpactReportEditor';

vi.mock('react-simplemde-editor', () => ({
  default: ({ value, onChange }) => (
    <textarea
      aria-label="Report Content"
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  ),
}));

vi.mock('../../context/ToastContext', () => ({
  useToast: () => ({ showToast: vi.fn() }),
}));

vi.mock('../../services/api', () => ({
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn() },
}));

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
