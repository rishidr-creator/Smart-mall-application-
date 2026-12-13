import { useEffect, useRef } from 'react';
import QRCode from 'qrcode';

interface QrCodeCanvasProps {
  value: string;
  size?: number;
  className?: string;
}

export function QrCodeCanvas({ value, size = 148, className = '' }: QrCodeCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!canvasRef.current || !value) return;
    const api =
      typeof QRCode?.toCanvas === 'function'
        ? QRCode
        : (QRCode as unknown as { default?: typeof QRCode })?.default;

    if (api && typeof api.toCanvas === 'function') {
      api.toCanvas(
        canvasRef.current,
        value,
        {
          width: size,
          margin: 1,
          color: {
            dark: '#0A192F',
            light: '#FFFFFF',
          },
        },
        (err) => {
          if (err) {
            console.error('QR render error:', err);
          }
        },
      );
    }
  }, [value, size]);

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      aria-label={`QR code for ${value}`}
      className={`rounded-lg bg-white p-1.5 border border-slate-200 ${className}`}
    />
  );
}
