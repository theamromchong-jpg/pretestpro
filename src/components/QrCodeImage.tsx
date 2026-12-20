import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface QrCodeImageProps {
  value: string;
  size?: number;
  className?: string;
  alt?: string;
}

/**
 * Generates a crisp, locally rendered QR code image (no external API calls, works offline).
 */
export const QrCodeImage: React.FC<QrCodeImageProps> = ({
  value,
  size = 200,
  className = '',
  alt = 'QR Code សម្រាប់ស្កែនមើលស្លាយលើទូរស័ព្ទ',
}) => {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let cancelled = false;
    if (!value) {
      setDataUrl('');
      return;
    }
    void QRCode.toDataURL(value, {
      width: Math.max(160, Math.round(size * 2)),
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (!cancelled) setDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className={`rounded-xl bg-white/90 animate-pulse ${className}`}
        aria-hidden="true"
      />
    );
  }

  return (
    <img
      src={dataUrl}
      width={size}
      height={size}
      alt={alt}
      data-testid="tv-cast-qr-image"
      draggable={false}
      className={`rounded-xl bg-white p-1.5 shadow-md select-none ${className}`}
    />
  );
};
