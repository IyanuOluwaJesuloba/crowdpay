import { afterEach, describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { useTranslation } from 'react-i18next';
import ImpactReportDisplay from '../../components/campaign/ImpactReportDisplay';

describe('ImpactReportDisplay', () => {
  it('renders formatted report content without interpreting unsafe HTML', () => {
    render(
      <ImpactReportDisplay
        campaignTitle="Community garden"
        report={{
          title: 'What we achieved',
          summary: 'A successful season',
          publishedAt: '2026-04-15T12:00:00Z',
          content: '## Results\n\n**Impact:** 40 gardens\n\n<img src=x onerror=alert(1)>',
          viewsCount: 12,
        }}
      />
    );

    expect(screen.getByRole('heading', { name: 'What we achieved' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Results', level: 2 })).toBeInTheDocument();
    expect(screen.getByText('Impact:', { exact: false })).toBeInTheDocument();
    expect(screen.getByText(/<img src=x onerror=alert\(1\)>/)).toBeInTheDocument();
    expect(document.querySelector('img')).not.toBeInTheDocument();
    expect(document.querySelector('[onerror]')).not.toBeInTheDocument();
  });

  it('displays the view metric with singular and plural labels', () => {
    const { rerender } = render(
      <ImpactReportDisplay
        campaignTitle="Community garden"
        report={{ title: 'Report', publishedAt: '2026-04-15', viewsCount: 1 }}
      />
    );

    expect(screen.getByText('1 view')).toBeInTheDocument();

    rerender(
      <ImpactReportDisplay
        campaignTitle="Community garden"
        report={{ title: 'Report', publishedAt: '2026-04-15', viewsCount: 3 }}
      />
    );

    expect(screen.getByText('3 views')).toBeInTheDocument();
  });

  it('renders no section when the report is missing', () => {
    const { rerender, container } = render(
      <ImpactReportDisplay campaignTitle="Community garden" />
    );

    expect(container.firstChild).toBeNull();

    rerender(<ImpactReportDisplay campaignTitle="Community garden" report={null} />);

    expect(container.firstChild).toBeNull();
  });

  it('omits optional sections when the report has no content or media', () => {
    render(
      <ImpactReportDisplay
        campaignTitle="Community garden"
        report={{ title: 'Brief update', publishedAt: '2026-04-15', content: '', viewsCount: 0 }}
      />
    );

    const section = screen.getByRole('region', { name: 'Brief update' });
    expect(section).toBeInTheDocument();
    expect(within(section).queryByText('📸 Gallery')).not.toBeInTheDocument();
    expect(within(section).queryByText('🎬 Videos')).not.toBeInTheDocument();
    expect(within(section).queryByText('🎯')).not.toBeInTheDocument();
    expect(within(section).getByText('0 views')).toBeInTheDocument();
  });

  describe('date labels', () => {
    const report = {
      title: 'Report',
      publishedAt: '2026-04-15T12:00:00Z',
      milestones: [{ title: 'Phase one', achievedAt: '2026-03-02T12:00:00Z' }],
    };

    afterEach(() => {
      useTranslation().i18n.language = 'en';
    });

    it('formats dates in English when English is active', () => {
      const browserLanguage = navigator.language;
      render(<ImpactReportDisplay campaignTitle="Garden" report={report} />);

      expect(screen.getByText('Published on April 15, 2026')).toBeInTheDocument();
      expect(screen.getByText('Achieved on March 2, 2026')).toBeInTheDocument();
      expect(navigator.language).toBe(browserLanguage);
    });

    it('formats dates in French when French is active, regardless of browser language', () => {
      const browserLanguage = navigator.language;
      useTranslation().i18n.language = 'fr';
      render(<ImpactReportDisplay campaignTitle="Garden" report={report} />);

      expect(screen.getByText('Publié le 15 avril 2026')).toBeInTheDocument();
      expect(screen.getByText('Atteint le 2 mars 2026')).toBeInTheDocument();
      expect(navigator.language).toBe(browserLanguage);
    });

    it('omits absent or invalid dates instead of rendering Invalid Date', () => {
      const { container, rerender } = render(
        <ImpactReportDisplay
          campaignTitle="Garden"
          report={{
            title: 'Report',
            publishedAt: 'not-a-date',
            milestones: [{ title: 'Phase one', achievedAt: 'garbage' }],
          }}
        />
      );

      expect(container).not.toHaveTextContent('Invalid Date');
      expect(screen.queryByText(/Published on/)).not.toBeInTheDocument();
      expect(screen.queryByText(/Achieved on/)).not.toBeInTheDocument();

      rerender(
        <ImpactReportDisplay
          campaignTitle="Garden"
          report={{ title: 'Report', milestones: [{ title: 'Phase one' }] }}
        />
      );

      expect(container).not.toHaveTextContent('Invalid Date');
      expect(screen.queryByText(/Published on/)).not.toBeInTheDocument();
      expect(screen.getByText(/Phase one/)).toBeInTheDocument();
    });
  });
});
