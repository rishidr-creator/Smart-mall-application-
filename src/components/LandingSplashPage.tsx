import { ArrowRight, QrCode, ScanLine, ShieldCheck, Sparkles, Store, Timer, UserPlus } from 'lucide-react';
import { motion } from 'motion/react';
import { AppLogo, SMART_MALL_LOGO_SRC } from './AppLogo';

export type EntryAuthIntent = 'buyer-login' | 'buyer-register' | 'manager-login';

interface LandingSplashPageProps {
  onContinue: (intent?: EntryAuthIntent) => void;
}

export function LandingSplashPage({ onContinue }: LandingSplashPageProps) {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* 3-Zone Top Bar */}
      <header className="w-full bg-white/95 backdrop-blur-md border-b border-slate-200 px-6 py-4 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-8">
          <div className="text-xl font-bold tracking-tight text-navy-900 whitespace-nowrap shrink-0 flex items-center gap-2.5">
            <AppLogo size="md" />
            SMART MALL
          </div>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#mall-highlights" className="hover:text-navy-900 transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
            <button
              type="button"
              onClick={() => onContinue('buyer-login')}
              className="hover:text-navy-900 transition-colors whitespace-nowrap shrink-0"
            >
              Buyer Sign In
            </button>
            <button
              type="button"
              onClick={() => onContinue('buyer-register')}
              className="hover:text-navy-900 transition-colors whitespace-nowrap shrink-0"
            >
              Create Account
            </button>
            <button
              type="button"
              onClick={() => onContinue('manager-login')}
              className="hover:text-navy-900 transition-colors whitespace-nowrap shrink-0"
            >
              Manager Portal
            </button>
          </nav>

          <button
            type="button"
            onClick={() => onContinue('buyer-login')}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
          >
            Enter Store
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Centerpiece Landing Hero */}
      <main className="flex-1">
        <section className="relative overflow-hidden bg-gradient-to-b from-white via-slate-50 to-blue-50/40 border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            {/* Left: Editorial Copy & Entry Portals */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-6 space-y-6"
            >
              <div className="text-xs font-semibold tracking-wide text-blue-600 flex flex-wrap items-center gap-2">
                <span>Smart Retail Platform</span>
                <span aria-hidden="true">·</span>
                <span>Live Trolley Sync</span>
                <span aria-hidden="true">·</span>
                <span>Express Billing Lanes</span>
              </div>

              <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-navy-900 [text-wrap:balance] leading-[1.12]">
                Shop Smart. Scan Fast. Skip the Queue.
              </h1>

              <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
                Step inside SMART MALL with your digital shopping companion. Pair a smart trolley via QR code, scan items directly on the aisle with your camera, monitor your live USD total, and walk straight to your assigned express lane.
              </p>

              {/* Primary CTA + Direct Role Shortcuts */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onContinue('buyer-login')}
                  className="inline-flex items-center justify-center gap-2.5 rounded-2xl bg-blue-600 px-7 py-3.5 text-base font-semibold text-white hover:bg-blue-700 transition-colors shadow-lg shadow-blue-600/20 whitespace-nowrap min-h-[52px]"
                >
                  Continue to Sign In
                  <ArrowRight className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => onContinue('buyer-register')}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-white px-5 py-3.5 text-sm font-semibold text-navy-900 hover:border-navy-900 hover:bg-slate-50 transition-colors whitespace-nowrap min-h-[52px]"
                >
                  <UserPlus className="w-4 h-4 text-cyan-600" />
                  Create Buyer Account
                </button>
              </div>

              <div className="pt-2 flex flex-wrap items-center gap-5 text-sm text-slate-600 border-t border-slate-200/80">
                <button
                  type="button"
                  onClick={() => onContinue('manager-login')}
                  className="inline-flex items-center gap-2 font-semibold text-navy-900 hover:text-blue-600 transition-colors py-1"
                >
                  <Store className="w-4 h-4 text-blue-600" />
                  Store Manager Sign In
                </button>
                <span aria-hidden="true" className="text-slate-300">|</span>
                <span className="text-xs text-slate-500">
                  Separate buyer and manager authentication
                </span>
              </div>
            </motion.div>

            {/* Right: Custom Sculptural Emblem Frame */}
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-6"
            >
              <div className="relative rounded-3xl bg-white border border-slate-200 shadow-xl shadow-navy-900/10 p-5 sm:p-8 overflow-hidden">
                {/* Subtle Corner Scanner Reticles */}
                <div className="pointer-events-none absolute top-4 left-4 w-5 h-5 border-t-2 border-l-2 border-cyan-500 rounded-tl-md" />
                <div className="pointer-events-none absolute top-4 right-4 w-5 h-5 border-t-2 border-r-2 border-cyan-500 rounded-tr-md" />
                <div className="pointer-events-none absolute bottom-4 left-4 w-5 h-5 border-b-2 border-l-2 border-blue-600 rounded-bl-md" />
                <div className="pointer-events-none absolute bottom-4 right-4 w-5 h-5 border-b-2 border-r-2 border-blue-600 rounded-br-md" />

                <div className="flex items-center justify-center bg-white rounded-2xl overflow-hidden">
                  <img
                    src={SMART_MALL_LOGO_SRC}
                    alt="SMART MALL — Shop Smart. Scan Fast. Skip the Queue."
                    className="w-full max-w-[520px] h-auto object-contain mx-auto select-none"
                  />
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
                  <span className="font-medium text-navy-900 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-cyan-600" />
                    SMART MALL Automated Experience
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">
                    QR TROLLEY · BARCODE SCAN · USD BILLING
                  </span>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* 3-Step Flow Strip */}
        <section id="mall-highlights" className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="rounded-2xl bg-white border border-slate-200 p-6 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-navy-900 text-cyan-400 flex items-center justify-center">
                <QrCode className="w-5 h-5" />
              </div>
              <h2 className="text-base font-bold text-navy-900">01. Auto-Assigned Smart Trolley</h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Reserve the next docked trolley on sign-in and scan its handle QR tag with your camera to unlock wheels and sync load sensors.
              </p>
            </div>

            <div className="rounded-2xl bg-white border border-slate-200 p-6 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center">
                <ScanLine className="w-5 h-5" />
              </div>
              <h2 className="text-base font-bold text-navy-900">02. Instant Camera Barcode Scan</h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Scan EAN-13, UPC-A, and Code-128 retail barcodes in real time to verify pricing, track live stock, and build your USD bill automatically.
              </p>
            </div>

            <div className="rounded-2xl bg-white border border-slate-200 p-6 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-cyan-500 text-navy-950 flex items-center justify-center">
                <Timer className="w-5 h-5" />
              </div>
              <h2 className="text-base font-bold text-navy-900">03. Queue Token &amp; Digital Receipt</h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Receive automatic shortest-wait billing counter assignment, an instant queue token, and permanent timestamped digital receipts.
              </p>
            </div>
          </div>

          <div className="mt-8 rounded-2xl bg-navy-900 text-white px-6 py-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <ShieldCheck className="w-5 h-5 text-cyan-400 shrink-0" />
              <p className="text-sm text-slate-200">
                Ready to start shopping or manage live store inventory? Enter the SMART MALL portal now.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onContinue('buyer-login')}
              className="rounded-xl bg-cyan-500 px-5 py-2.5 text-sm font-bold text-navy-950 hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0"
            >
              Go to Login Page
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}
