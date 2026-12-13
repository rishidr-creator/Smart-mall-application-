import { useEffect, useState } from 'react';
import { BatteryCharging, CheckCircle2, LogOut, QrCode, RefreshCw, ShieldCheck } from 'lucide-react';
import { mallApi } from '../services/mallApi';
import type { BuyerUser, Trolley } from '../types/mall';
import { AppLogo } from './AppLogo';
import { CameraScanner } from './CameraScanner';
import { QrCodeCanvas } from './QrCodeCanvas';

interface TrolleyActivationGateProps {
  buyer: BuyerUser;
  reservedTrolley: Trolley | null;
  onActivated: (trolley: Trolley, updatedUser: BuyerUser) => void;
  onLogout: () => void;
}

export function TrolleyActivationGate({
  buyer,
  reservedTrolley,
  onActivated,
  onLogout,
}: TrolleyActivationGateProps) {
  const [trolley, setTrolley] = useState<Trolley | null>(reservedTrolley);
  const [allTrolleys, setAllTrolleys] = useState<Trolley[]>([]);
  const [activating, setActivating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function refreshTrolleys() {
    try {
      const res = await mallApi.getTrolleys();
      setAllTrolleys(res.trolleys);
      if (!trolley) {
        const assigned = await mallApi.assignTrolley();
        setTrolley(assigned.trolley);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load smart trolleys.');
    }
  }

  useEffect(() => {
    void refreshTrolleys();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handlePair(codeOrId: string) {
    if (activating) return;
    setError(null);
    setActivating(true);
    try {
      const res = await mallApi.activateTrolley(codeOrId);
      onActivated(res.trolley, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to pair trolley.');
    } finally {
      setActivating(false);
    }
  }

  const availableChoices = allTrolleys.filter(
    (t) => t.status === 'available' || t.trolleyId === trolley?.trolleyId,
  );

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="w-full bg-navy-900 text-white px-6 py-4 border-b border-navy-800">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-6">
          <div className="text-lg font-bold tracking-tight whitespace-nowrap shrink-0 flex items-center gap-2.5">
            <AppLogo size="sm" />
            SMART MALL
          </div>
          <div className="text-sm text-slate-300 hidden sm:block truncate">
            Welcome, <span className="font-semibold text-white">{buyer.fullName}</span> · Trolley Activation Required
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/20 transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Auto-Assigned Smart Trolley Card + QR */}
        <section className="lg:col-span-5 rounded-3xl bg-white border border-slate-200 p-6 space-y-6">
          <div>
            <p className="text-xs font-semibold text-blue-600 uppercase tracking-wider">
              Step 1 · Smart Trolley Reserved
            </p>
            <h1 className="text-2xl font-bold text-navy-900 mt-1 [text-wrap:balance]">
              Pair your Smart Trolley to enter the store
            </h1>
            <p className="text-sm text-slate-500 mt-2 leading-relaxed">
              We have automatically reserved the next ready trolley for your shopping trip. Scan its QR tag with your camera or confirm pairing below.
            </p>
          </div>

          {trolley ? (
            <div className="rounded-2xl bg-navy-900 text-white p-5 space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="text-xs text-cyan-300 font-medium">Assigned Unit</span>
                  <div className="text-2xl font-bold font-mono tracking-tight mt-0.5">{trolley.trolleyId}</div>
                  <div className="text-xs text-slate-300 mt-1 font-mono">{trolley.qrCode}</div>
                </div>
                <div className="text-right text-xs text-slate-300 space-y-1">
                  <div className="inline-flex items-center gap-1 text-emerald-300 font-medium">
                    <BatteryCharging className="w-4 h-4" />
                    <span className="tabular-nums">{trolley.sensor?.batteryPct ?? 98}%</span>
                  </div>
                  <div>Dock ready</div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-4 bg-white/5 rounded-xl p-4 border border-white/10">
                <QrCodeCanvas value={trolley.qrCode} size={132} />
                <div className="text-xs text-slate-200 space-y-2">
                  <p className="font-semibold text-white flex items-center gap-1.5">
                    <QrCode className="w-4 h-4 text-cyan-400" />
                    Trolley Handle QR Tag
                  </p>
                  <p className="text-slate-300 leading-relaxed">
                    Point your device camera at this QR code or enter <span className="font-mono text-cyan-300">{trolley.trolleyId}</span> to unlock wheels and sync weight sensors.
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={activating}
                onClick={() => void handlePair(trolley.qrCode)}
                className="w-full min-h-[46px] rounded-xl bg-cyan-500 text-navy-950 font-bold text-sm hover:bg-cyan-400 transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <CheckCircle2 className="w-4 h-4" />
                {activating ? 'Unlocking Trolley...' : `Confirm & Unlock ${trolley.trolleyId}`}
              </button>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 p-6 text-center text-sm text-slate-500">
              Assigning an available smart trolley...
            </div>
          )}

          {/* Switch to another available trolley */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-xs font-semibold text-slate-700">Available Mall Trolleys</span>
              <button
                type="button"
                onClick={() => void refreshTrolleys()}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
              >
                <RefreshCw className="w-3 h-3" />
                Refresh
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {availableChoices.map((item) => {
                const selected = item.trolleyId === trolley?.trolleyId;
                return (
                  <button
                    key={item.trolleyId}
                    type="button"
                    onClick={() => setTrolley(item)}
                    className={`rounded-xl border px-3 py-2.5 text-left transition-colors ${
                      selected
                        ? 'border-blue-600 bg-blue-50 text-navy-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <div className="text-xs font-bold font-mono">{item.trolleyId}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                      {item.sensor?.batteryPct ?? 95}% · {item.status === 'reserved' ? 'Reserved' : 'Ready'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Right: Live Camera QR Scanner */}
        <section className="lg:col-span-7 space-y-4">
          {error && (
            <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {error}
            </div>
          )}

          <CameraScanner
            mode="qr"
            title="Scan Smart Trolley QR Code"
            subtitle="Grant camera permission to scan the QR plate on any docked Smart Trolley."
            placeholder="Or enter Trolley ID / QR (e.g. TROLLEY 001)"
            onDetected={(code) => void handlePair(code)}
          />

          <div className="rounded-2xl border border-slate-200 bg-white p-5 flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
            <div className="text-sm text-slate-600">
              <p className="font-semibold text-slate-900">Why trolley pairing is required</p>
              <p className="mt-1">
                Linking your account to a physical trolley activates its live load-cell weight verification and synchronizes scanned items directly with express billing counters.
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
