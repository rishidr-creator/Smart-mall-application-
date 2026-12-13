import { useEffect, useState } from 'react';
import { ArrowRight, KeyRound, Lock, Mail, Phone, ShieldCheck, Store, User, UserPlus } from 'lucide-react';
import { mallApi } from '../services/mallApi';
import type { BuyerUser, ManagerUser, Trolley } from '../types/mall';
import { AppLogo } from './AppLogo';

export type AuthPanel = 'buyer-login' | 'buyer-register' | 'buyer-forgot' | 'manager-login';

interface WelcomeAuthPageProps {
  initialPanel?: AuthPanel;
  onBackToLanding?: () => void;
  onBuyerAuthenticated: (user: BuyerUser, assignedTrolley: Trolley | null) => void;
  onManagerAuthenticated: (manager: ManagerUser) => void;
}

export function WelcomeAuthPage({
  initialPanel = 'buyer-login',
  onBackToLanding,
  onBuyerAuthenticated,
  onManagerAuthenticated,
}: WelcomeAuthPageProps) {
  const [panel, setPanel] = useState<AuthPanel>(initialPanel);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Buyer Sign In state
  const [identifier, setIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Buyer Registration state
  const [regName, setRegName] = useState('');
  const [regMobile, setRegMobile] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirm, setRegConfirm] = useState('');

  // Buyer Forgot Password state
  const [resetEmail, setResetEmail] = useState('');
  const [resetMobile, setResetMobile] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');

  // Manager Sign In & Account Creation state
  const [managerInitialized, setManagerInitialized] = useState(true);
  const [managerEnvConfigured, setManagerEnvConfigured] = useState(false);
  const [managerMode, setManagerMode] = useState<'signin' | 'create'>('signin');
  const [managerId, setManagerId] = useState('');
  const [managerName, setManagerName] = useState('');
  const [managerDept, setManagerDept] = useState('Store Operations');
  const [managerPassword, setManagerPassword] = useState('');
  const [managerConfirm, setManagerConfirm] = useState('');
  const [authManagerId, setAuthManagerId] = useState('');
  const [authManagerPassword, setAuthManagerPassword] = useState('');

  useEffect(() => {
    mallApi
      .getManagerBootstrapStatus()
      .then((res) => {
        setManagerInitialized(res.initialized);
        setManagerEnvConfigured(res.envConfigured);
        if (!res.initialized && !res.envConfigured) {
          setManagerMode('create');
        }
      })
      .catch(() => {
        setManagerInitialized(true);
      });
  }, [panel]);

  function switchPanel(next: AuthPanel) {
    setPanel(next);
    setError(null);
    setSuccessMsg(null);
  }

  async function handleBuyerLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await mallApi.loginBuyer({ identifier, password: loginPassword });
      onBuyerAuthenticated(res.user, res.assignedTrolley);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  }

  async function handleBuyerRegister(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await mallApi.registerBuyer({
        fullName: regName,
        mobile: regMobile,
        email: regEmail,
        password: regPassword,
        confirmPassword: regConfirm,
      });
      onBuyerAuthenticated(res.user, res.assignedTrolley);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create account.');
    } finally {
      setLoading(false);
    }
  }

  async function handleForgotPassword(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setLoading(true);
    try {
      const res = await mallApi.resetBuyerPassword({
        email: resetEmail,
        mobile: resetMobile,
        newPassword: resetNewPassword,
      });
      setSuccessMsg(res.message);
      setResetNewPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleManagerSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (managerMode === 'create' || (!managerInitialized && !managerEnvConfigured)) {
        const res = await mallApi.registerManager({
          managerId,
          fullName: managerName,
          department: managerDept,
          password: managerPassword,
          confirmPassword: managerConfirm,
          authorizingManagerId: authManagerId || undefined,
          authorizingPassword: authManagerPassword || undefined,
        });
        onManagerAuthenticated(res.user);
      } else {
        const res = await mallApi.loginManager({
          managerId,
          password: managerPassword,
        });
        onManagerAuthenticated(res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Manager authentication failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top 3-zone Brand Bar */}
      <header className="w-full bg-white/90 backdrop-blur-md border-b border-slate-200 px-6 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => onBackToLanding?.()}
            className="text-xl font-bold tracking-tight text-navy-900 whitespace-nowrap shrink-0 flex items-center gap-2.5 hover:opacity-85 transition-opacity"
          >
            <AppLogo size="md" />
            SMART MALL
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            {onBackToLanding && (
              <button
                type="button"
                onClick={onBackToLanding}
                className="hover:text-navy-900 transition-colors whitespace-nowrap shrink-0"
              >
                Home
              </button>
            )}
            <button
              type="button"
              onClick={() => switchPanel('buyer-login')}
              className="hover:text-navy-900 transition-colors whitespace-nowrap shrink-0"
            >
              Buyer Sign In
            </button>
            <button
              type="button"
              onClick={() => switchPanel('buyer-register')}
              className="hover:text-navy-900 transition-colors whitespace-nowrap shrink-0"
            >
              Create Account
            </button>
            <button
              type="button"
              onClick={() => switchPanel('manager-login')}
              className="hover:text-navy-900 transition-colors whitespace-nowrap shrink-0"
            >
              Manager Portal
            </button>
          </nav>

          <button
            type="button"
            onClick={() => switchPanel(panel === 'buyer-register' ? 'buyer-login' : 'buyer-register')}
            className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
          >
            {panel === 'buyer-register' ? 'Sign In' : 'Start Shopping'}
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 lg:py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left: Editorial Mall Showcase */}
        <section className="lg:col-span-7 relative overflow-hidden rounded-3xl bg-navy-900 text-white flex flex-col justify-between min-h-[340px] lg:min-h-[600px]">
          <img
            src="/src/assets/images/smart_mall_hero_1796988617343.jpg"
            alt="SMART MALL bright architectural atrium with docked smart trolleys"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-navy-950 via-navy-950/65 to-navy-900/35" />

          <div className="relative z-10 p-6 sm:p-10 flex flex-col justify-between h-full gap-8">
            <div className="text-xs font-medium tracking-wide text-cyan-300 flex items-center gap-2">
              <span>Automated Retail Mall</span>
              <span aria-hidden="true">·</span>
              <span>Live Trolley Sync</span>
              <span aria-hidden="true">·</span>
              <span>Express Queues</span>
            </div>

            <div className="max-w-xl">
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white [text-wrap:balance] leading-tight">
                Shop Smart. Scan Fast. Skip the Queue.
              </h1>
              <p className="mt-4 text-base text-slate-200 leading-relaxed max-w-lg">
                Pair your Smart Trolley via QR code, scan retail barcodes straight from your phone camera, track your itemized USD bill in real time, and breeze through assigned express billing lanes.
              </p>

              <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-white/15 pt-6">
                <div>
                  <p className="text-sm font-semibold text-white">Camera Barcode Scan</p>
                  <p className="text-xs text-slate-300 mt-1">Instant price, stock &amp; trolley weight sync</p>
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">Smart Trolley QR</p>
                  <p className="text-xs text-slate-300 mt-1">Auto-assigned &amp; verified at store entry</p>
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">Live Queue Tokens</p>
                  <p className="text-xs text-slate-300 mt-1">Shortest-wait lane assignment &amp; digital receipts</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Right: Three-Option Authentication Card */}
        <section className="lg:col-span-5 bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 flex flex-col justify-center">
          <div className="mb-6">
            <h2 className="text-2xl font-bold text-navy-900">Access SMART MALL</h2>
            <p className="text-sm text-slate-500 mt-1">
              Choose your portal below. Buyer and manager credentials are strictly isolated.
            </p>
          </div>

          {/* Primary 3-Option Selector */}
          <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-xl mb-6">
            <button
              type="button"
              onClick={() => switchPanel('buyer-login')}
              className={`flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2.5 text-xs font-semibold transition-all whitespace-nowrap min-h-[42px] ${
                panel === 'buyer-login' || panel === 'buyer-forgot'
                  ? 'bg-white text-navy-900 shadow-sm'
                  : 'text-slate-600 hover:text-navy-900'
              }`}
            >
              <User className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              Buyer Sign In
            </button>
            <button
              type="button"
              onClick={() => switchPanel('buyer-register')}
              className={`flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2.5 text-xs font-semibold transition-all whitespace-nowrap min-h-[42px] ${
                panel === 'buyer-register'
                  ? 'bg-white text-navy-900 shadow-sm'
                  : 'text-slate-600 hover:text-navy-900'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5 text-cyan-600 shrink-0" />
              Create Account
            </button>
            <button
              type="button"
              onClick={() => switchPanel('manager-login')}
              className={`flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2.5 text-xs font-semibold transition-all whitespace-nowrap min-h-[42px] ${
                panel === 'manager-login'
                  ? 'bg-navy-900 text-white shadow-sm'
                  : 'text-slate-600 hover:text-navy-900'
              }`}
            >
              <Store className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              Manager
            </button>
          </div>

          {error && (
            <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {error}
            </div>
          )}
          {successMsg && (
            <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
              {successMsg}
            </div>
          )}

          {/* 1. BUYER SIGN IN */}
          {panel === 'buyer-login' && (
            <form onSubmit={handleBuyerLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Mobile Number or Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="you@example.com or +15551234567"
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-slate-700">Password</label>
                  <button
                    type="button"
                    onClick={() => switchPanel('buyer-forgot')}
                    className="text-xs font-semibold text-blue-600 hover:text-blue-700"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[46px] rounded-xl bg-blue-600 text-white font-semibold text-sm hover:bg-blue-700 transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {loading ? 'Signing In...' : 'Buyer Sign In'}
                <ArrowRight className="w-4 h-4" />
              </button>

              <p className="text-xs text-slate-500 text-center pt-1">
                New to SMART MALL?{' '}
                <button
                  type="button"
                  onClick={() => switchPanel('buyer-register')}
                  className="font-semibold text-blue-600 hover:underline"
                >
                  Create a buyer account
                </button>
              </p>
            </form>
          )}

          {/* FORGOT PASSWORD */}
          {panel === 'buyer-forgot' && (
            <form onSubmit={handleForgotPassword} className="space-y-4">
              <div className="rounded-xl bg-blue-50/70 border border-blue-100 p-3.5 text-xs text-navy-900">
                Verify your registered email and mobile number to set a new buyer password.
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Registered Email</label>
                <input
                  type="email"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Registered Mobile Number</label>
                <input
                  type="tel"
                  required
                  value={resetMobile}
                  onChange={(e) => setResetMobile(e.target.value)}
                  placeholder="+15551234567"
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">New Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={resetNewPassword}
                  onChange={(e) => setResetNewPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => switchPanel('buyer-login')}
                  className="flex-1 min-h-[44px] rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Back to Sign In
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 min-h-[44px] rounded-xl bg-blue-600 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {loading ? 'Updating...' : 'Reset Password'}
                </button>
              </div>
            </form>
          )}

          {/* 2. BUYER CREATE ACCOUNT */}
          {panel === 'buyer-register' && (
            <form onSubmit={handleBuyerRegister} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="Alex Morgan"
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Mobile Number</label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="tel"
                      required
                      value={regMobile}
                      onChange={(e) => setRegMobile(e.target.value)}
                      placeholder="+15551234567"
                      className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="alex@example.com"
                      className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="Min 6 characters"
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Confirm Password</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={regConfirm}
                    onChange={(e) => setRegConfirm(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[46px] rounded-xl bg-blue-600 text-white font-semibold text-sm hover:bg-blue-700 transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {loading ? 'Creating Account...' : 'Create Buyer Account'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          {/* 3. MANAGER SIGN IN & CREATE MANAGER ACCOUNT */}
          {panel === 'manager-login' && (
            <form onSubmit={handleManagerSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setManagerMode('signin');
                    setError(null);
                  }}
                  disabled={!managerInitialized && !managerEnvConfigured}
                  className={`rounded-lg px-3 py-2 text-xs font-semibold transition-all whitespace-nowrap disabled:opacity-45 ${
                    managerMode === 'signin'
                      ? 'bg-white text-navy-900 shadow-sm'
                      : 'text-slate-600 hover:text-navy-900'
                  }`}
                >
                  Manager Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setManagerMode('create');
                    setError(null);
                  }}
                  className={`rounded-lg px-3 py-2 text-xs font-semibold transition-all whitespace-nowrap ${
                    managerMode === 'create'
                      ? 'bg-navy-900 text-white shadow-sm'
                      : 'text-slate-600 hover:text-navy-900'
                  }`}
                >
                  Create Manager Account
                </button>
              </div>

              {!managerInitialized && !managerEnvConfigured ? (
                <div className="rounded-xl border border-cyan-200 bg-cyan-50/70 p-3.5 text-xs text-navy-900 flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-cyan-700 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">First-Run Manager Setup</p>
                    <p className="text-slate-600 mt-0.5">
                      No manager account is registered yet. Create your primary Manager ID and password to unlock the Manager Console.
                    </p>
                  </div>
                </div>
              ) : managerMode === 'create' ? (
                <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 text-xs text-navy-900 flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Authorized Manager Onboarding</p>
                    <p className="text-slate-600 mt-0.5">
                      Enter an existing manager&apos;s credentials below to approve a new manager account, or sign in and add managers from the Managers tab.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700 flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-navy-900 shrink-0 mt-0.5" />
                  <span>Authorized store personnel only. Buyers cannot access inventory or counter controls.</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {managerMode === 'create' ? 'New Manager ID' : 'Manager ID'}
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={managerId}
                    onChange={(e) => setManagerId(e.target.value.toUpperCase())}
                    placeholder={managerMode === 'create' ? 'MGR-002' : 'MGR-001'}
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 text-sm font-mono uppercase text-slate-900 focus:border-navy-900 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              {managerMode === 'create' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Full Name</label>
                    <input
                      type="text"
                      required
                      value={managerName}
                      onChange={(e) => setManagerName(e.target.value)}
                      placeholder="Jordan Vance"
                      className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-navy-900 focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Department</label>
                    <input
                      type="text"
                      required
                      value={managerDept}
                      onChange={(e) => setManagerDept(e.target.value)}
                      placeholder="Store Operations"
                      className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-navy-900 focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>
              )}

              <div className={managerMode === 'create' ? 'grid grid-cols-1 sm:grid-cols-2 gap-3' : ''}>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Password</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={managerPassword}
                      onChange={(e) => setManagerPassword(e.target.value)}
                      placeholder="Min 6 characters"
                      className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 text-sm text-slate-900 focus:border-navy-900 focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                {managerMode === 'create' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Confirm Password</label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={managerConfirm}
                      onChange={(e) => setManagerConfirm(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-navy-900 focus:bg-white focus:outline-none"
                    />
                  </div>
                )}
              </div>

              {managerMode === 'create' && (managerInitialized || managerEnvConfigured) && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
                  <p className="text-xs font-bold text-navy-900">
                    {managerInitialized ? 'Existing Manager Authorization' : 'Store Manager Passcode Authorization'}
                  </p>
                  <div className={`grid grid-cols-1 ${managerInitialized ? 'sm:grid-cols-2' : ''} gap-2.5`}>
                    {managerInitialized && (
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Authorizing Manager ID
                        </label>
                        <input
                          type="text"
                          required={!managerEnvConfigured}
                          value={authManagerId}
                          onChange={(e) => setAuthManagerId(e.target.value.toUpperCase())}
                          placeholder="MGR-001"
                          className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-mono uppercase text-slate-900 focus:border-navy-900 focus:outline-none"
                        />
                      </div>
                    )}
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        {managerInitialized ? 'Authorizing Password' : 'Manager Initial Passcode'}
                      </label>
                      <input
                        type="password"
                        required
                        value={authManagerPassword}
                        onChange={(e) => setAuthManagerPassword(e.target.value)}
                        placeholder={managerInitialized ? 'Manager password' : 'Enter configured store passcode'}
                        className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-navy-900 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[46px] rounded-xl bg-navy-900 text-white font-semibold text-sm hover:bg-navy-800 transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {loading
                  ? 'Verifying...'
                  : managerMode === 'create'
                    ? !managerInitialized && !managerEnvConfigured
                      ? 'Initialize & Sign In as Manager'
                      : 'Create Manager Account & Sign In'
                    : 'Manager Sign In'}
                <ArrowRight className="w-4 h-4 text-cyan-400" />
              </button>

              {managerMode === 'signin' && (
                <p className="text-xs text-slate-500 text-center pt-1">
                  Adding a new store manager?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setManagerMode('create');
                      setError(null);
                    }}
                    className="font-semibold text-navy-900 hover:underline"
                  >
                    Create Manager Account
                  </button>
                </p>
              )}
            </form>
          )}
        </section>
      </main>
    </div>
  );
}
