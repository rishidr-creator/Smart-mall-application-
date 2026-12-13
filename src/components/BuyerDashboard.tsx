import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Barcode,
  BatteryCharging,
  CheckCircle2,
  Clock,
  CreditCard,
  History,
  LogOut,
  Minus,
  Plus,
  QrCode,
  Receipt,
  Scale,
  ScanLine,
  Search,
  Settings,
  ShoppingCart,
  Trash2,
  User,
} from 'lucide-react';
import { mallApi } from '../services/mallApi';
import {
  SALES_TAX_RATE,
  type BillingCounter,
  type BuyerUser,
  type OrderRecord,
  type Product,
  type QueueToken,
  type ShoppingHistoryEntry,
  type Trolley,
} from '../types/mall';
import { AppLogo } from './AppLogo';
import { CameraScanner } from './CameraScanner';
import { ProductVisual } from './ProductVisual';
import { QrCodeCanvas } from './QrCodeCanvas';
import { ReceiptModal } from './ReceiptModal';

type BuyerTab = 'store' | 'trolley' | 'queue' | 'history' | 'profile';

interface BuyerDashboardProps {
  buyer: BuyerUser;
  initialTrolley: Trolley;
  onUserUpdated: (user: BuyerUser) => void;
  onTrolleyReleased: () => void;
  onLogout: () => void;
}

export function BuyerDashboard({
  buyer,
  initialTrolley,
  onUserUpdated,
  onTrolleyReleased,
  onLogout,
}: BuyerDashboardProps) {
  const [tab, setTab] = useState<BuyerTab>('store');
  const [products, setProducts] = useState<Product[]>([]);
  const [trolley, setTrolley] = useState<Trolley>(initialTrolley);
  const [counters, setCounters] = useState<BillingCounter[]>([]);
  const [myTokens, setMyTokens] = useState<QueueToken[]>([]);
  const [history, setHistory] = useState<ShoppingHistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [showScanner, setShowScanner] = useState(false);

  const [scanResult, setScanResult] = useState<{
    status: 'found' | 'not-found';
    barcode: string;
    product?: Product;
    message: string;
  } | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);

  // Checkout state
  const [paymentMethod, setPaymentMethod] = useState('Smart Mall Digital Pay');
  const [checkingOut, setCheckingOut] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(() => `chk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
  const [activeReceipt, setActiveReceipt] = useState<{
    receipt: OrderRecord;
    token?: QueueToken | null;
    shoppingDate?: string;
    shoppingTime?: string;
  } | null>(null);

  // Profile edit state
  const [profileName, setProfileName] = useState(buyer.fullName);
  const [profileMobile, setProfileMobile] = useState(buyer.mobile);
  const [profilePassword, setProfilePassword] = useState('');
  const [profileNotice, setProfileNotice] = useState<string | null>(null);

  const loadBuyerData = useCallback(async () => {
    try {
      const [prodRes, meRes, queueRes, histRes] = await Promise.all([
        mallApi.getProducts(),
        mallApi.getMe(),
        mallApi.getQueue(),
        mallApi.getHistory(),
      ]);
      setProducts(prodRes.products);
      if (meRes.trolley) {
        setTrolley(meRes.trolley);
      }
      setCounters(queueRes.counters);
      setMyTokens(queueRes.myTokens);
      setHistory(histRes.history);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Unable to sync mall data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBuyerData();
    const timer = window.setInterval(() => {
      void loadBuyerData();
    }, 4000);
    return () => window.clearInterval(timer);
  }, [loadBuyerData]);

  const categories = useMemo(() => {
    const cats = new Set<string>(['All']);
    products.forEach((p) => cats.add(p.category));
    return Array.from(cats);
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const matchCat = selectedCategory === 'All' || p.category === selectedCategory;
      const matchSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);
      return matchCat && matchSearch;
    });
  }, [products, searchQuery, selectedCategory]);

  const cartItemCount = useMemo(() => trolley.cartItems.reduce((sum, i) => sum + i.qty, 0), [trolley.cartItems]);
  const subtotalUsd = useMemo(
    () => Number(trolley.cartItems.reduce((sum, i) => sum + i.priceUsd * i.qty, 0).toFixed(2)),
    [trolley.cartItems],
  );
  const taxUsd = Number((subtotalUsd * SALES_TAX_RATE).toFixed(2));
  const totalUsd = Number((subtotalUsd + taxUsd).toFixed(2));

  const fastestOpenCounter = useMemo(() => {
    const open = counters.filter((c) => c.status !== 'closed');
    if (!open.length) return null;
    return open.slice().sort((a, b) => a.queueLength - b.queueLength)[0];
  }, [counters]);

  async function handleAdjustCart(productId: string, deltaQty?: number, absoluteQty?: number) {
    setBannerError(null);
    try {
      const res = await mallApi.updateCartItem({
        trolleyId: trolley.trolleyId,
        productId,
        deltaQty,
        absoluteQty,
      });
      setTrolley(res.trolley);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Unable to update trolley.');
    }
  }

  async function handleBarcodeScanned(rawCode: string) {
    setBannerError(null);
    try {
      const { product } = await mallApi.lookupBarcode(rawCode);
      if (product.stockQty <= 0) {
        setScanResult({
          status: 'not-found',
          barcode: rawCode,
          message: `"${product.name}" is currently out of stock.`,
        });
        return;
      }
      const res = await mallApi.updateCartItem({
        trolleyId: trolley.trolleyId,
        productId: product.productId,
        deltaQty: 1,
      });
      setTrolley(res.trolley);
      setScanResult({
        status: 'found',
        barcode: rawCode,
        product,
        message: `Added ${product.name} ($${product.priceUsd.toFixed(2)}) to ${trolley.trolleyId}.`,
      });
    } catch (err) {
      setScanResult({
        status: 'not-found',
        barcode: rawCode,
        message: err instanceof Error ? err.message : `Barcode ${rawCode} is not registered.`,
      });
    }
  }

  async function handleCheckout() {
    if (checkingOut || trolley.cartItems.length === 0) return;
    setBannerError(null);
    setCheckingOut(true);
    try {
      const res = await mallApi.checkout({
        trolleyId: trolley.trolleyId,
        idempotencyKey,
        paymentMethod,
      });
      if (res.trolley) {
        setTrolley(res.trolley);
      }
      // Fresh idempotency key for the next shopping trip
      setIdempotencyKey(`chk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
      setActiveReceipt({
        receipt: res.order,
        token: res.queueToken,
        shoppingDate: res.history.shoppingDate,
        shoppingTime: res.history.shoppingTime,
      });
      await loadBuyerData();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Checkout could not be completed.');
    } finally {
      setCheckingOut(false);
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setProfileNotice(null);
    setBannerError(null);
    try {
      const res = await mallApi.updateBuyerProfile({
        fullName: profileName,
        mobile: profileMobile,
        newPassword: profilePassword || undefined,
      });
      onUserUpdated(res.user);
      setProfilePassword('');
      setProfileNotice('Profile settings saved.');
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Failed to update profile.');
    }
  }

  async function handleSwitchTrolley() {
    try {
      await mallApi.releaseTrolley();
      onTrolleyReleased();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Could not release trolley.');
    }
  }

  function getQtyInTrolley(productId: string): number {
    return trolley.cartItems.find((i) => i.productId === productId)?.qty ?? 0;
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col pb-20 lg:pb-0">
      {/* Top Bar Contract: 3 Zones (Brand — 4 Nav Links — 1 Primary Action) */}
      <header className="sticky top-0 z-30 w-full bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 sm:px-6 h-16 flex items-center">
        <div className="max-w-7xl w-full mx-auto flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setTab('store')}
            className="text-lg font-bold tracking-tight text-navy-900 whitespace-nowrap shrink-0 flex items-center gap-2.5"
          >
            <AppLogo size="sm" />
            SMART MALL
          </button>

          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => setTab('store')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                tab === 'store' ? 'border-blue-600 text-navy-900 font-semibold' : 'border-transparent hover:text-navy-900'
              }`}
            >
              Store &amp; Scan
            </button>
            <button
              type="button"
              onClick={() => setTab('trolley')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                tab === 'trolley' ? 'border-blue-600 text-navy-900 font-semibold' : 'border-transparent hover:text-navy-900'
              }`}
            >
              My Trolley ({cartItemCount})
            </button>
            <button
              type="button"
              onClick={() => setTab('queue')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                tab === 'queue' ? 'border-blue-600 text-navy-900 font-semibold' : 'border-transparent hover:text-navy-900'
              }`}
            >
              Billing Queue
            </button>
            <button
              type="button"
              onClick={() => setTab('history')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                tab === 'history' ? 'border-blue-600 text-navy-900 font-semibold' : 'border-transparent hover:text-navy-900'
              }`}
            >
              History
            </button>
            <button
              type="button"
              onClick={() => setTab('profile')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                tab === 'profile' ? 'border-blue-600 text-navy-900 font-semibold' : 'border-transparent hover:text-navy-900'
              }`}
            >
              Profile
            </button>
          </nav>

          <button
            type="button"
            onClick={() => setTab('trolley')}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <ShoppingCart className="w-4 h-4" />
            <span className="tabular-nums">{cartItemCount} Scanned · ${totalUsd.toFixed(2)}</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {bannerError && (
          <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{bannerError}</span>
            </div>
            <button type="button" onClick={() => setBannerError(null)} className="text-xs font-semibold underline">
              Dismiss
            </button>
          </div>
        )}

        {/* Persistent Buyer Summary Strip */}
        <section className="rounded-3xl bg-navy-900 text-white p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          <div className="lg:col-span-5">
            <p className="text-xs font-medium text-cyan-300">
              Welcome back, {buyer.fullName} · Active Shopping Session
            </p>
            <div className="mt-1 flex flex-wrap items-baseline gap-3">
              <h1 className="text-xl sm:text-2xl font-bold font-mono tracking-tight">{trolley.trolleyId}</h1>
              <span className="text-xs text-slate-300 tabular-nums">
                {trolley.sensor?.batteryPct ?? 98}% battery · {(trolley.sensor?.weightGrams ?? 0)}g synced
              </span>
            </div>
          </div>

          <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-white/5 border border-white/10 px-4 py-3">
              <p className="text-[11px] text-slate-300">Items Scanned</p>
              <p className="text-xl font-bold font-mono tabular-nums mt-0.5">{cartItemCount}</p>
              <p className="text-[11px] text-slate-400 tabular-nums">{trolley.cartItems.length} unique SKUs</p>
            </div>
            <div className="rounded-2xl bg-cyan-500/15 border border-cyan-400/30 px-4 py-3">
              <p className="text-[11px] text-cyan-200">Live Bill Total</p>
              <p className="text-xl font-bold font-mono tabular-nums text-cyan-300 mt-0.5">${totalUsd.toFixed(2)}</p>
              <p className="text-[11px] text-slate-300 tabular-nums">Sub ${subtotalUsd.toFixed(2)} + tax</p>
            </div>
            <div className="rounded-2xl bg-white/5 border border-white/10 px-4 py-3">
              <p className="text-[11px] text-slate-300">Fastest Lane</p>
              <p className="text-sm font-semibold mt-1 truncate">
                {fastestOpenCounter ? `${fastestOpenCounter.name}` : 'All Closed'}
              </p>
            </div>
            <div className="rounded-2xl bg-white/5 border border-white/10 px-4 py-3">
              <p className="text-[11px] text-slate-300">Queue Position</p>
              <p className="text-sm font-semibold font-mono tabular-nums mt-1">
                {myTokens.length > 0 ? `${myTokens[0].tokenId} (#${myTokens[0].position})` : 'No active token'}
              </p>
            </div>
          </div>
        </section>

        {/* ================= TAB 1: STORE & BARCODE SCANNER ================= */}
        {tab === 'store' && (
          <div className="space-y-6">
            {/* Search + Scanner Bar */}
            <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search products by name, category, or barcode..."
                  className="w-full min-h-[46px] rounded-2xl border border-slate-200 bg-white pl-11 pr-4 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => setShowScanner((prev) => !prev)}
                className={`inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[46px] ${
                  showScanner
                    ? 'bg-navy-900 text-white hover:bg-navy-800'
                    : 'bg-cyan-500 text-navy-950 hover:bg-cyan-400'
                }`}
              >
                <ScanLine className="w-4 h-4" />
                {showScanner ? 'Hide Barcode Scanner' : 'Scan Product Barcode'}
              </button>
            </div>

            {/* Live Camera Barcode Scanner Panel */}
            {showScanner && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-7">
                  <CameraScanner
                    mode="barcode"
                    title="Scan Product Barcode"
                    subtitle="Point your camera at a retail barcode to identify price, stock, and add it to your trolley."
                    placeholder="Enter product barcode (e.g. 8901030841125)"
                    onDetected={(code) => void handleBarcodeScanned(code)}
                  />
                </div>
                <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                  {/* Live Scan Count & Bill Total Telemetry Box */}
                  <div className="rounded-2xl bg-navy-900 text-white p-4 grid grid-cols-2 gap-3">
                    <div>
                      <p className="text-[11px] text-slate-300">Total Scanned</p>
                      <p className="text-2xl font-bold font-mono tabular-nums mt-0.5">{cartItemCount} items</p>
                      <p className="text-[11px] text-slate-400 tabular-nums">{trolley.cartItems.length} products</p>
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] text-cyan-300">Live Bill Total</p>
                      <p className="text-2xl font-bold font-mono tabular-nums text-cyan-300 mt-0.5">
                        ${totalUsd.toFixed(2)}
                      </p>
                      <p className="text-[11px] text-slate-300 tabular-nums">
                        Sub ${subtotalUsd.toFixed(2)} · Tax ${taxUsd.toFixed(2)}
                      </p>
                    </div>
                  </div>

                  <h3 className="text-base font-semibold text-navy-900">Last Scan Result</h3>
                  {scanResult ? (
                    <div
                      className={`rounded-xl border p-4 space-y-3 ${
                        scanResult.status === 'found'
                          ? 'border-emerald-200 bg-emerald-50/70'
                          : 'border-amber-200 bg-amber-50'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        {scanResult.status === 'found' ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                        ) : (
                          <AlertCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                        )}
                        <div className="text-sm">
                          <p className="font-semibold text-slate-900">{scanResult.message}</p>
                          <p className="text-xs font-mono text-slate-600 mt-0.5">Barcode: {scanResult.barcode}</p>
                        </div>
                      </div>

                      {scanResult.product && (
                        <div className="flex items-center justify-between gap-3 pt-2 border-t border-emerald-200/80">
                          <div className="text-xs text-slate-700">
                            In trolley: <span className="font-bold tabular-nums">{getQtyInTrolley(scanResult.product.productId)}</span> · Stock:{' '}
                            <span className="tabular-nums">{scanResult.product.stockQty}</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleAdjustCart(scanResult.product!.productId, -1)}
                              className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center hover:bg-slate-50"
                              aria-label="Decrease quantity"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleAdjustCart(scanResult.product!.productId, 1)}
                              className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center hover:bg-blue-700"
                              aria-label="Increase quantity"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-sm text-slate-500">
                      Scan any product barcode using the camera or manual input to see instant pricing and add it directly to{' '}
                      <span className="font-mono font-semibold text-slate-800">{trolley.trolleyId}</span>.
                    </p>
                  )}

                  {trolley.cartItems.length > 0 && (
                    <div className="border-t border-slate-100 pt-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-semibold text-slate-700">Scanned Trolley List</p>
                        <button
                          type="button"
                          onClick={() => setTab('trolley')}
                          className="text-xs font-semibold text-blue-600 hover:underline"
                        >
                          Checkout (${totalUsd.toFixed(2)})
                        </button>
                      </div>
                      <div className="max-h-36 overflow-y-auto divide-y divide-slate-100 pr-1">
                        {trolley.cartItems.map((item) => (
                          <div key={item.productId} className="py-1.5 flex items-center justify-between gap-2 text-xs">
                            <span className="truncate text-slate-800 font-medium">
                              {item.qty}× {item.name}
                            </span>
                            <span className="font-mono font-semibold tabular-nums text-navy-900 shrink-0">
                              ${(item.priceUsd * item.qty).toFixed(2)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="border-t border-slate-100 pt-3">
                    <p className="text-xs font-semibold text-slate-700 mb-2">Quick Barcode Reference (Catalog)</p>
                    <div className="flex flex-wrap gap-1.5">
                      {products.slice(0, 4).map((p) => (
                        <button
                          key={p.productId}
                          type="button"
                          onClick={() => void handleBarcodeScanned(p.barcode)}
                          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-mono text-slate-700 hover:border-blue-500 hover:bg-blue-50 transition-colors"
                        >
                          {p.barcode}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Category Filter Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[38px] ${
                    selectedCategory === cat
                      ? 'bg-navy-900 text-white'
                      : 'bg-white border border-slate-200 text-slate-600 hover:text-navy-900'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Catalog Grid */}
            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-80 rounded-2xl bg-white border border-slate-200 animate-pulse" />
                ))}
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
                <p className="text-base font-semibold text-slate-900">No matching products found</p>
                <p className="text-sm text-slate-500 mt-1">Try clearing your search or selecting another category.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredProducts.map((product) => {
                  const inQty = getQtyInTrolley(product.productId);
                  const outOfStock = product.stockQty <= 0;
                  return (
                    <article
                      key={product.productId}
                      className="group rounded-2xl bg-white border border-slate-200 overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md"
                    >
                      <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
                        <ProductVisual imageUrl={product.imageUrl} name={product.name} category={product.category} />
                      </div>
                      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                        <div>
                          <div className="text-xs text-slate-500 flex items-center gap-1.5">
                            <span className="font-medium text-blue-600">{product.category}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono">{product.barcode}</span>
                          </div>
                          <h3 className="text-base font-semibold text-navy-900 mt-1 leading-snug">{product.name}</h3>
                          <p className="text-xs text-slate-500 mt-1 tabular-nums">
                            {outOfStock ? 'Out of stock' : `${product.stockQty} available`} · {product.weightGrams}g
                          </p>
                        </div>

                        <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100">
                          <span className="text-lg font-bold font-mono tabular-nums text-navy-900">
                            ${product.priceUsd.toFixed(2)}
                          </span>

                          {inQty > 0 ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => void handleAdjustCart(product.productId, -1)}
                                className="w-9 h-9 rounded-xl border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-50"
                                aria-label={`Remove one ${product.name}`}
                              >
                                <Minus className="w-4 h-4" />
                              </button>
                              <span className="w-8 text-center font-mono font-bold text-sm tabular-nums">{inQty}</span>
                              <button
                                type="button"
                                disabled={inQty >= product.stockQty}
                                onClick={() => void handleAdjustCart(product.productId, 1)}
                                className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center hover:bg-blue-700 disabled:opacity-40"
                                aria-label={`Add one ${product.name}`}
                              >
                                <Plus className="w-4 h-4" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={outOfStock}
                              onClick={() => void handleAdjustCart(product.productId, 1)}
                              className="rounded-xl bg-navy-900 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-600 transition-colors disabled:opacity-40 whitespace-nowrap min-h-[40px]"
                            >
                              {outOfStock ? 'Sold Out' : 'Add to Trolley'}
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ================= TAB 2: MY TROLLEY & BILLING ================= */}
        {tab === 'trolley' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Trolley Items + Sensor Card */}
            <section className="lg:col-span-7 space-y-6">
              {/* Smart Trolley Sensor Status Card */}
              <div className="rounded-2xl bg-white border border-slate-200 p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <QrCodeCanvas value={trolley.qrCode} size={72} />
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-lg font-bold font-mono text-navy-900">{trolley.trolleyId}</h2>
                      <span className="text-xs font-semibold text-emerald-700">· Active &amp; Synced</span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-600 tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <BatteryCharging className="w-3.5 h-3.5 text-emerald-600" />
                        {trolley.sensor?.batteryPct ?? 98}%
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Scale className="w-3.5 h-3.5 text-blue-600" />
                        {trolley.sensor?.weightGrams ?? 0}g load cell
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <QrCode className="w-3.5 h-3.5 text-navy-900" />
                        {trolley.sensor?.wheelLockState ?? 'unlocked'}
                      </span>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleSwitchTrolley()}
                  className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  Switch Trolley
                </button>
              </div>

              {/* Cart Items */}
              <div className="rounded-2xl bg-white border border-slate-200 p-5">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-base font-semibold text-navy-900">Trolley Items ({cartItemCount})</h2>
                  <button
                    type="button"
                    onClick={() => {
                      setTab('store');
                      setShowScanner(true);
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700"
                  >
                    <Barcode className="w-4 h-4" />
                    Scan Another Item
                  </button>
                </div>

                {trolley.cartItems.length === 0 ? (
                  <div className="py-10 text-center space-y-3">
                    <p className="text-sm font-medium text-slate-700">Your smart trolley is currently empty.</p>
                    <button
                      type="button"
                      onClick={() => setTab('store')}
                      className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      Browse Products or Scan Barcode
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {trolley.cartItems.map((item) => (
                      <div key={item.productId} className="py-4 flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div className="w-16 h-12 rounded-xl overflow-hidden bg-slate-100 shrink-0">
                            <ProductVisual imageUrl={item.imageUrl} name={item.name} category={item.category} />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 truncate">{item.name}</p>
                            <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                              ${item.priceUsd.toFixed(2)} each · {item.barcode}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleAdjustCart(item.productId, -1)}
                              className="w-8 h-8 rounded-lg border border-slate-200 flex items-center justify-center hover:bg-slate-50"
                              aria-label="Decrease quantity"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-7 text-center font-mono text-sm font-bold tabular-nums">{item.qty}</span>
                            <button
                              type="button"
                              onClick={() => void handleAdjustCart(item.productId, 1)}
                              className="w-8 h-8 rounded-lg border border-slate-200 flex items-center justify-center hover:bg-slate-50"
                              aria-label="Increase quantity"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <span className="w-20 text-right font-mono font-bold text-sm tabular-nums text-navy-900">
                            ${(item.priceUsd * item.qty).toFixed(2)}
                          </span>

                          <button
                            type="button"
                            onClick={() => void handleAdjustCart(item.productId, 0, 0)}
                            aria-label={`Remove ${item.name}`}
                            className="p-2 text-slate-400 hover:text-red-600 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* Right: Billing & Express Queue Checkout */}
            <aside className="lg:col-span-5 rounded-2xl bg-white border border-slate-200 p-6 space-y-5">
              <div>
                <h2 className="text-lg font-bold text-navy-900">Billing Summary</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Automatic USD calculation with instant counter queue assignment.
                </p>
              </div>

              <div className="space-y-2.5 text-sm border-y border-slate-200 py-4">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal ({cartItemCount} items)</span>
                  <span className="font-mono tabular-nums">${subtotalUsd.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Estimated Sales Tax (8.25%)</span>
                  <span className="font-mono tabular-nums">${taxUsd.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-base font-bold text-navy-900 pt-2 border-t border-slate-100">
                  <span>Final Total</span>
                  <span className="font-mono tabular-nums">${totalUsd.toFixed(2)}</span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">Payment Method</label>
                <div className="space-y-2">
                  {['Smart Mall Digital Pay', 'Express Visa •••• 4242', 'Mobile Wallet Tap'].map((method) => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setPaymentMethod(method)}
                      className={`w-full flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm transition-colors ${
                        paymentMethod === method
                          ? 'border-blue-600 bg-blue-50 text-navy-900 font-semibold'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <CreditCard className="w-4 h-4 text-blue-600" />
                        {method}
                      </span>
                      {paymentMethod === method && <CheckCircle2 className="w-4 h-4 text-blue-600" />}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                disabled={checkingOut || trolley.cartItems.length === 0}
                onClick={() => void handleCheckout()}
                className="w-full min-h-[48px] rounded-xl bg-blue-600 text-white font-semibold text-sm hover:bg-blue-700 transition-colors disabled:opacity-40 flex items-center justify-center gap-2"
              >
                <Receipt className="w-4 h-4" />
                {checkingOut ? 'Processing Checkout...' : `Complete Billing · $${totalUsd.toFixed(2)}`}
              </button>
            </aside>
          </div>
        )}

        {/* ================= TAB 3: BILLING QUEUE & COUNTERS ================= */}
        {tab === 'queue' && (
          <div className="space-y-6">
            <section className="rounded-2xl bg-white border border-slate-200 p-6">
              <h2 className="text-lg font-bold text-navy-900">Your Active Queue Tokens</h2>
              {myTokens.length === 0 ? (
                <p className="text-sm text-slate-500 mt-2">
                  You have no active queue tokens. Complete trolley billing to receive your priority counter token.
                </p>
              ) : (
                <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                  {myTokens.map((tk) => (
                    <div key={tk.tokenId} className="rounded-2xl bg-navy-900 text-white p-5 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-xs text-cyan-300 font-medium">
                          {tk.counterId} · {tk.status === 'serving' ? 'Now Serving' : `Position #${tk.position}`}
                        </p>
                        <p className="text-3xl font-bold font-mono mt-1">{tk.tokenId}</p>
                        <p className="text-xs text-slate-300 mt-1 tabular-nums">
                          Order {tk.orderId} · Est. wait {tk.estimatedWaitMinutes} min
                        </p>
                      </div>
                      <QrCodeCanvas value={`SMARTMALL:TOKEN:${tk.tokenId}`} size={84} />
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-2xl bg-white border border-slate-200 p-6">
              <h2 className="text-lg font-bold text-navy-900 mb-4">Live Billing Counters</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {counters.map((c) => (
                  <div key={c.counterId} className="rounded-2xl border border-slate-200 p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-navy-900">{c.name}</span>
                      <span
                        className={`text-xs font-semibold ${
                          c.status === 'open'
                            ? 'text-emerald-700'
                            : c.status === 'busy'
                              ? 'text-amber-700'
                              : 'text-slate-400'
                        }`}
                      >
                        {c.status === 'open' ? 'Open' : c.status === 'busy' ? 'Busy' : 'Closed'}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 flex items-center justify-between tabular-nums">
                      <span>Now Serving</span>
                      <span className="font-mono font-semibold text-slate-900">{c.activeToken || '—'}</span>
                    </div>
                    <div className="text-xs text-slate-500 flex items-center justify-between tabular-nums">
                      <span>Queue Length</span>
                      <span className="font-mono font-semibold text-slate-900">{c.queueLength}</span>
                    </div>
                    <div className="text-xs text-slate-500 flex items-center justify-between tabular-nums">
                      <span>Est. Wait</span>
                      <span className="font-mono font-semibold text-blue-600">
                        {c.status === 'closed' ? '—' : `${c.queueLength * c.avgServiceMinutes} min`}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* ================= TAB 4: SHOPPING HISTORY ================= */}
        {tab === 'history' && (
          <section className="rounded-2xl bg-white border border-slate-200 p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-bold text-navy-900">Personal Shopping History</h2>
                <p className="text-xs text-slate-500 mt-0.5">All verified orders with actual purchase date, time, and digital receipts.</p>
              </div>
              <span className="text-xs font-mono font-semibold text-slate-600 tabular-nums">{history.length} orders</span>
            </div>

            {history.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500">
                No completed purchases yet. Your digital receipts will appear here after checkout.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {history.map((entry) => (
                  <div
                    key={entry.historyId}
                    className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-navy-900">{entry.orderId}</span>
                        <span className="text-xs text-slate-500 tabular-nums">
                          · {entry.shoppingDate} at {entry.shoppingTime}
                        </span>
                        <span className="text-xs font-semibold text-emerald-700">· {entry.paymentStatus}</span>
                      </div>
                      <p className="text-xs text-slate-600">
                        {entry.items.map((i) => `${i.qty}× ${i.name}`).join(', ')}
                      </p>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      <span className="text-base font-bold font-mono tabular-nums text-navy-900">
                        ${entry.totalUsd.toFixed(2)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setActiveReceipt({
                            receipt: entry.receipt,
                            shoppingDate: entry.shoppingDate,
                            shoppingTime: entry.shoppingTime,
                          })
                        }
                        className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-blue-600 hover:bg-blue-50 whitespace-nowrap"
                      >
                        View Receipt
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* ================= TAB 5: PROFILE & SETTINGS ================= */}
        {tab === 'profile' && (
          <section className="max-w-2xl rounded-2xl bg-white border border-slate-200 p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-navy-900">Buyer Profile &amp; Settings</h2>
                <p className="text-xs text-slate-500 mt-0.5">Manage your contact details and account password.</p>
              </div>
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>

            {profileNotice && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                {profileNotice}
              </div>
            )}

            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Mobile Number</label>
                <input
                  type="tel"
                  required
                  value={profileMobile}
                  onChange={(e) => setProfileMobile(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Email (Account Identifier)</label>
                <input
                  type="email"
                  disabled
                  value={buyer.email}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-100 px-3.5 text-sm text-slate-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">New Password (optional)</label>
                <input
                  type="password"
                  minLength={6}
                  value={profilePassword}
                  onChange={(e) => setProfilePassword(e.target.value)}
                  placeholder="Leave blank to keep current password"
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="min-h-[44px] rounded-xl bg-navy-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-navy-800"
              >
                Save Changes
              </button>
            </form>
          </section>
        )}
      </main>

      {/* Mobile Bottom Thumb Navigation (Strictly <= 15% viewport height) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-5 h-16">
        {[
          { id: 'store' as const, label: 'Store', icon: ScanLine },
          { id: 'trolley' as const, label: `Trolley (${cartItemCount})`, icon: ShoppingCart },
          { id: 'queue' as const, label: 'Queue', icon: Clock },
          { id: 'history' as const, label: 'History', icon: History },
          { id: 'profile' as const, label: 'Profile', icon: User },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
                active ? 'text-blue-600' : 'text-slate-500'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="truncate max-w-[68px]">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {activeReceipt && (
        <ReceiptModal
          receipt={activeReceipt.receipt}
          queueToken={activeReceipt.token}
          shoppingDate={activeReceipt.shoppingDate}
          shoppingTime={activeReceipt.shoppingTime}
          onClose={() => setActiveReceipt(null)}
        />
      )}
    </div>
  );
}
