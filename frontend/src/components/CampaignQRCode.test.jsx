import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import QRCode from 'qrcode';
import CampaignQRCode from './CampaignQRCode';

vi.mock('qrcode', () => ({
  default: {
    toCanvas: vi.fn(),
  },
}));

describe('CampaignQRCode', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    QRCode.toCanvas.mockResolvedValue(undefined);
  });

  it('renders a canvas and enables download only after the current URL is ready', async () => {
    const url = 'https://crowdpay.app/campaigns/abc-123';
    const { container } = render(<CampaignQRCode url={url} />);

    const canvas = container.querySelector('canvas');
    expect(canvas).toBeInTheDocument();
    const downloadButton = screen.getByRole('button', { name: 'Download QR' });
    expect(downloadButton).toBeDisabled();

    await waitFor(() => expect(QRCode.toCanvas).toHaveBeenCalledTimes(1));
    expect(QRCode.toCanvas).toHaveBeenCalledWith(canvas, url, {
      width: 180,
      margin: 2,
      color: { dark: '#111111', light: '#ffffff' },
    });
    await waitFor(() => expect(downloadButton).toBeEnabled());
  });

  it('uses a custom size and regenerates when url or size changes', async () => {
    const url1 = 'https://crowdpay.app/campaigns/first';
    const url2 = 'https://crowdpay.app/campaigns/second';
    const { container, rerender } = render(<CampaignQRCode url={url1} size={240} />);
    const canvas = container.querySelector('canvas');

    await waitFor(() =>
      expect(QRCode.toCanvas).toHaveBeenLastCalledWith(canvas, url1, {
        width: 240,
        margin: 2,
        color: { dark: '#111111', light: '#ffffff' },
      })
    );

    rerender(<CampaignQRCode url={url2} size={300} />);
    expect(screen.getByRole('button', { name: 'Download QR' })).toBeDisabled();
    const updatedCanvas = container.querySelector('canvas');
    expect(updatedCanvas).not.toBe(canvas);
    await waitFor(() => expect(QRCode.toCanvas).toHaveBeenCalledTimes(2));
    expect(QRCode.toCanvas).toHaveBeenLastCalledWith(updatedCanvas, url2, {
      width: 300,
      margin: 2,
      color: { dark: '#111111', light: '#ffffff' },
    });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Download QR' })).toBeEnabled());
  });

  it('ignores a previous URL generation that completes after the URL changes', async () => {
    let finishFirstRender;
    let finishSecondRender;
    QRCode.toCanvas
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finishFirstRender = resolve;
          })
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finishSecondRender = resolve;
          })
      );

    const { rerender } = render(<CampaignQRCode url="https://crowdpay.app/campaigns/old" />);
    await waitFor(() => expect(QRCode.toCanvas).toHaveBeenCalledTimes(1));

    rerender(<CampaignQRCode url="https://crowdpay.app/campaigns/current" />);
    await waitFor(() => expect(QRCode.toCanvas).toHaveBeenCalledTimes(2));

    finishFirstRender();
    await Promise.resolve();
    expect(screen.getByRole('button', { name: 'Download QR' })).toBeDisabled();

    finishSecondRender();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Download QR' })).toBeEnabled());
  });

  it('does not invoke QRCode.toCanvas when url is empty or missing', async () => {
    render(<CampaignQRCode url="" />);
    await Promise.resolve();
    expect(QRCode.toCanvas).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Download QR' })).toBeDisabled();
  });

  it('downloads the rendered canvas PNG when clicking Download QR', async () => {
    const user = userEvent.setup();
    const dataUrl = 'data:image/png;base64,iVBORw0KGgo=';
    const { container } = render(<CampaignQRCode url="https://crowdpay.app/campaigns/qr-1" />);
    const canvas = container.querySelector('canvas');
    canvas.toDataURL = vi.fn(() => dataUrl);

    const createdAnchor = { download: '', href: '', click: vi.fn() };
    const origCreateElement = document.createElement.bind(document);
    const createSpy = vi.spyOn(document, 'createElement').mockImplementation((tag) => {
      if (tag === 'a') return createdAnchor;
      return origCreateElement(tag);
    });

    try {
      const downloadButton = screen.getByRole('button', { name: 'Download QR' });
      await waitFor(() => expect(downloadButton).toBeEnabled());
      await user.click(downloadButton);
      expect(canvas.toDataURL).toHaveBeenCalledTimes(1);
      expect(createdAnchor.download).toBe('campaign-qr.png');
      expect(createdAnchor.href).toBe(dataUrl);
      expect(createdAnchor.click).toHaveBeenCalledTimes(1);
    } finally {
      createSpy.mockRestore();
    }
  });

  it('shows a direct campaign-link fallback when QR generation fails', async () => {
    const url = 'https://crowdpay.app/campaigns/unavailable';
    QRCode.toCanvas.mockRejectedValueOnce(new Error('Canvas failed'));

    render(<CampaignQRCode url={url} />);

    expect(await screen.findByRole('status')).toHaveTextContent('QR code unavailable');
    expect(screen.getByRole('link', { name: 'Campaign link' })).toHaveAttribute('href', url);
    expect(screen.getByRole('button', { name: 'Download QR' })).toBeDisabled();
  });
});
