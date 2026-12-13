import { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { Camera, CameraOff, Check, Keyboard, RefreshCw } from 'lucide-react';

interface CameraScannerProps {
  mode: 'barcode' | 'qr';
  title: string;
  subtitle?: string;
  placeholder?: string;
  onDetected: (code: string) => void;
  autoStart?: boolean;
}

export function CameraScanner({
  mode,
  title,
  subtitle,
  placeholder,
  onDetected,
  autoStart = false,
}: CameraScannerProps) {
  const rawId = useId();
  const containerId = `scanner-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastScanRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });
  const onDetectedRef = useRef(onDetected);
  onDetectedRef.current = onDetected;

  const [cameraActive, setCameraActive] = useState(false);
  const [starting, setStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState('');

  async function stopCamera() {
    const instance = scannerRef.current;
    scannerRef.current = null;
    setCameraActive(false);
    setStarting(false);
    if (instance) {
      try {
        if (instance.isScanning) {
          await instance.stop();
        }
        instance.clear();
      } catch {
        // Ignore cleanup errors if stream already stopped
      }
    }
  }

  async function startCamera() {
    if (starting || cameraActive) return;
    setCameraError(null);
    setStarting(true);

    try {
      const formats =
        mode === 'qr'
          ? [Html5QrcodeSupportedFormats.QR_CODE]
          : [
              Html5QrcodeSupportedFormats.EAN_13,
              Html5QrcodeSupportedFormats.EAN_8,
              Html5QrcodeSupportedFormats.UPC_A,
              Html5QrcodeSupportedFormats.UPC_E,
              Html5QrcodeSupportedFormats.CODE_128,
              Html5QrcodeSupportedFormats.CODE_39,
              Html5QrcodeSupportedFormats.QR_CODE,
            ];

      const html5Qr = new Html5Qrcode(containerId, {
        formatsToSupport: formats,
        verbose: false,
      });
      scannerRef.current = html5Qr;

      await html5Qr.start(
        { facingMode: 'environment' },
        {
          fps: 10,
          qrbox: mode === 'qr' ? { width: 220, height: 220 } : { width: 270, height: 150 },
          aspectRatio: 1.333,
        },
        (decodedText) => {
          const cleaned = decodedText.trim();
          const now = Date.now();
          // Debounce duplicate consecutive frames within 1.8s
          if (cleaned && (cleaned !== lastScanRef.current.code || now - lastScanRef.current.at > 1800)) {
            lastScanRef.current = { code: cleaned, at: now };
            onDetectedRef.current(cleaned);
          }
        },
        () => {
          // Ignore per-frame decode misses while aiming camera
        },
      );

      setCameraActive(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('notallowed')) {
        setCameraError('Camera permission was denied. Grant camera access in browser settings or enter the code below.');
      } else if (msg.toLowerCase().includes('notfound') || msg.toLowerCase().includes('no camera')) {
        setCameraError('No camera hardware detected on this device. Use manual code entry below.');
      } else {
        setCameraError('Unable to open device camera right now. You can enter the code directly below.');
      }
      await stopCamera();
    } finally {
      setStarting(false);
    }
  }

  useEffect(() => {
    if (autoStart) {
      void startCamera();
    }
    return () => {
      void stopCamera();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = manualCode.trim();
    if (!trimmed) return;
    onDetectedRef.current(trimmed);
    setManualCode('');
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900">{title}</h3>
          {subtitle && <p className="text-sm text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        <button
          type="button"
          onClick={() => (cameraActive ? void stopCamera() : void startCamera())}
          disabled={starting}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[44px] ${
            cameraActive
              ? 'bg-slate-900 text-white hover:bg-slate-800'
              : 'bg-blue-600 text-white hover:bg-blue-700'
          }`}
        >
          {starting ? (
            <>
              <RefreshCw className="w-4 h-4 animate-spin" />
              Opening Camera...
            </>
          ) : cameraActive ? (
            <>
              <CameraOff className="w-4 h-4" />
              Stop Camera
            </>
          ) : (
            <>
              <Camera className="w-4 h-4" />
              Open Camera
            </>
          )}
        </button>
      </div>

      {/* Live Video Viewport */}
      <div className="relative overflow-hidden rounded-xl bg-navy-950 border border-navy-800 min-h-[220px] flex items-center justify-center">
        <div id={containerId} className="w-full" />
        {!cameraActive && !starting && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 text-white">
            <div className="w-12 h-12 rounded-2xl bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center mb-3">
              <Camera className="w-6 h-6 text-cyan-400" />
            </div>
            <p className="text-sm font-medium text-white">
              {mode === 'qr' ? 'Ready to scan Smart Trolley QR code' : 'Ready to scan product barcode'}
            </p>
            <p className="text-xs text-slate-300 mt-1 max-w-xs">
              Click Open Camera to grant camera permission and scan EAN-13, UPC-A, Code-128, or QR codes.
            </p>
          </div>
        )}
        {cameraActive && (
          <div className="pointer-events-none absolute inset-x-0 bottom-2 flex justify-center">
            <span className="rounded-md bg-navy-950/80 px-2.5 py-1 text-xs font-medium text-cyan-300 border border-cyan-400/30">
              Align {mode === 'qr' ? 'QR code' : 'barcode'} inside the frame
            </span>
          </div>
        )}
      </div>

      {cameraError && (
        <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
          {cameraError}
        </div>
      )}

      {/* Manual Keyboard / Hardware Scanner Entry */}
      <form onSubmit={handleManualSubmit} className="mt-4 flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Keyboard className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            placeholder={placeholder || (mode === 'qr' ? 'Enter Trolley ID or QR (e.g. TROLLEY 001)' : 'Enter or paste barcode number')}
            className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-3.5 text-sm font-mono text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
          />
        </div>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-navy-800 transition-colors whitespace-nowrap shrink-0 min-h-[44px]"
        >
          <Check className="w-4 h-4 text-cyan-400" />
          Submit Code
        </button>
      </form>
    </div>
  );
}
