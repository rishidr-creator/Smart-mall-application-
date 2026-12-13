import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BatteryCharging,
  Boxes,
  CheckCircle2,
  ClipboardList,
  Edit3,
  Lock,
  LogOut,
  PackagePlus,
  Plus,
  RefreshCw,
  ScanLine,
  Search,
  ShieldCheck,
  ShoppingCart,
  Trash2,
  Unlock,
  UserPlus,
  Wrench,
  X,
} from 'lucide-react';
import { mallApi } from '../services/mallApi';
import type { BillingCounter, ManagerUser, OrderRecord, Product, QueueToken, Trolley } from '../types/mall';
import { AppLogo } from './AppLogo';
import { CameraScanner } from './CameraScanner';
import { ProductVisual } from './ProductVisual';

type ManagerTab = 'inventory' | 'orders' | 'queue' | 'trolleys' | 'managers';

interface ManagerDashboardProps {
  manager: ManagerUser;
  onLogout: () => void;
}

export function ManagerDashboard({ manager, onLogout }: ManagerDashboardProps) {
  const [tab, setTab] = useState<ManagerTab>('inventory');
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [trolleys, setTrolleys] = useState<Trolley[]>([]);
  const [counters, setCounters] = useState<BillingCounter[]>([]);
  const [activeTokens, setActiveTokens] = useState<QueueToken[]>([]);
  const [managersList, setManagersList] = useState<ManagerUser[]>([]);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [stockFilter, setStockFilter] = useState<'all' | 'low'>('all');
  const [showScanner, setShowScanner] = useState(false);

  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Create Manager Account state
  const [newMgrId, setNewMgrId] = useState('');
  const [newMgrName, setNewMgrName] = useState('');
  const [newMgrDept, setNewMgrDept] = useState('Store Operations');
  const [newMgrPassword, setNewMgrPassword] = useState('');
  const [newMgrConfirm, setNewMgrConfirm] = useState('');
  const [creatingMgr, setCreatingMgr] = useState(false);

  // Add / Edit Product Modal Form state
  const [formOpen, setFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [formBarcode, setFormBarcode] = useState('');
  const [formName, setFormName] = useState('');
  const [formCategory, setFormCategory] = useState('Electronics');
  const [formPrice, setFormPrice] = useState('');
  const [formStock, setFormStock] = useState('');
  const [formThreshold, setFormThreshold] = useState('8');
  const [formWeight, setFormWeight] = useState('250');
  const [savingProduct, setSavingProduct] = useState(false);

  const loadManagerData = useCallback(async () => {
    try {
      const [prodRes, ordRes, trolRes, queueRes, mgrRes] = await Promise.all([
        mallApi.getProducts(),
        mallApi.getManagerOrders(),
        mallApi.getManagerTrolleys(),
        mallApi.getQueue(),
        mallApi.getManagerAccounts(),
      ]);
      setProducts(prodRes.products);
      setOrders(ordRes.orders);
      setTrolleys(trolRes.trolleys);
      setCounters(queueRes.counters);
      setActiveTokens(queueRes.allActiveTokens || []);
      setManagersList(mgrRes.managers);
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Failed to sync store operations.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadManagerData();
    const timer = window.setInterval(() => {
      void loadManagerData();
    }, 5000);
    return () => window.clearInterval(timer);
  }, [loadManagerData]);

  const lowStockProducts = useMemo(
    () => products.filter((p) => p.stockQty <= p.lowStockThreshold),
    [products],
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const matchStock = stockFilter === 'all' || p.stockQty <= p.lowStockThreshold;
      const matchQ =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);
      return matchStock && matchQ;
    });
  }, [products, searchQuery, stockFilter]);

  const totalRevenueUsd = useMemo(
    () => Number(orders.reduce((sum, o) => sum + o.totalUsd, 0).toFixed(2)),
    [orders],
  );

  function openNewProductForm(prefillBarcode = '') {
    setEditingProduct(null);
    setFormBarcode(prefillBarcode);
    setFormName('');
    setFormCategory('Electronics');
    setFormPrice('');
    setFormStock('20');
    setFormThreshold('8');
    setFormWeight('250');
    setFormOpen(true);
  }

  function openEditProductForm(p: Product) {
    setEditingProduct(p);
    setFormBarcode(p.barcode);
    setFormName(p.name);
    setFormCategory(p.category);
    setFormPrice(p.priceUsd.toFixed(2));
    setFormStock(String(p.stockQty));
    setFormThreshold(String(p.lowStockThreshold));
    setFormWeight(String(p.weightGrams));
    setFormOpen(true);
  }

  async function handleManagerBarcodeScan(rawCode: string) {
    setNotice(null);
    try {
      const { product } = await mallApi.lookupBarcode(rawCode);
      setNotice({
        type: 'success',
        text: `Found "${product.name}" (${product.stockQty} in stock). Opened editor.`,
      });
      openEditProductForm(product);
    } catch {
      // Unregistered barcode -> automatically open product registration form!
      setNotice({
        type: 'success',
        text: `Unregistered barcode ${rawCode} detected. Registration form opened automatically.`,
      });
      openNewProductForm(rawCode);
    }
  }

  async function handleSaveProduct(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setSavingProduct(true);
    try {
      const payload = {
        barcode: formBarcode.trim(),
        name: formName.trim(),
        category: formCategory.trim() || 'General',
        priceUsd: Number(formPrice),
        stockQty: Math.trunc(Number(formStock)),
        lowStockThreshold: Math.max(1, Math.trunc(Number(formThreshold))),
        weightGrams: Math.max(10, Math.trunc(Number(formWeight))),
      };

      if (editingProduct) {
        await mallApi.updateProduct(editingProduct.productId, payload);
        setNotice({ type: 'success', text: `Updated "${payload.name}" in live catalog.` });
      } else {
        await mallApi.createProduct(payload);
        setNotice({ type: 'success', text: `Added "${payload.name}" to live catalog.` });
      }
      setFormOpen(false);
      await loadManagerData();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Unable to save product.' });
    } finally {
      setSavingProduct(false);
    }
  }

  async function handleQuickRestock(product: Product, delta: number) {
    const nextQty = Math.max(0, product.stockQty + delta);
    try {
      await mallApi.updateProduct(product.productId, { stockQty: nextQty });
      await loadManagerData();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Failed to update stock.' });
    }
  }

  async function handleDeleteProduct(product: Product) {
    try {
      await mallApi.deleteProduct(product.productId);
      setNotice({ type: 'success', text: `Removed "${product.name}" from catalog.` });
      await loadManagerData();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Failed to delete product.' });
    }
  }

  async function handleAdvanceCounter(counterId: string) {
    try {
      await mallApi.updateCounter(counterId, { advanceQueue: true });
      await loadManagerData();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Failed to advance counter.' });
    }
  }

  async function handleToggleCounterStatus(counter: BillingCounter) {
    const nextStatus = counter.status === 'closed' ? 'open' : 'closed';
    try {
      await mallApi.updateCounter(counter.counterId, { status: nextStatus });
      await loadManagerData();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Failed to update counter status.' });
    }
  }

  async function handleTrolleyAction(
    trolleyId: string,
    payload: { status?: 'available' | 'maintenance'; wheelLockState?: 'locked' | 'unlocked'; calibrate?: boolean },
  ) {
    try {
      await mallApi.updateTrolleySensor(trolleyId, payload);
      await loadManagerData();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Failed to update trolley telemetry.' });
    }
  }

  async function handleCreateManager(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setCreatingMgr(true);
    try {
      const res = await mallApi.createManagerAccount({
        managerId: newMgrId,
        fullName: newMgrName,
        department: newMgrDept,
        password: newMgrPassword,
        confirmPassword: newMgrConfirm,
      });
      setNotice({
        type: 'success',
        text: `Created manager account ${res.manager.managerId} (${res.manager.fullName}).`,
      });
      setNewMgrId('');
      setNewMgrName('');
      setNewMgrDept('Store Operations');
      setNewMgrPassword('');
      setNewMgrConfirm('');
      await loadManagerData();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Unable to create manager account.' });
    } finally {
      setCreatingMgr(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Bar Contract: 3 Zones */}
      <header className="sticky top-0 z-30 w-full bg-navy-900 text-white border-b border-navy-800 px-4 sm:px-6 h-16 flex items-center">
        <div className="max-w-7xl w-full mx-auto flex items-center justify-between gap-8">
          <div className="text-lg font-bold tracking-tight whitespace-nowrap shrink-0 flex items-center gap-2.5">
            <AppLogo size="sm" />
            SMART MALL
          </div>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
            {[
              { id: 'inventory' as const, label: 'Inventory' },
              { id: 'orders' as const, label: `Orders (${orders.length})` },
              { id: 'queue' as const, label: 'Billing Lanes' },
              { id: 'trolleys' as const, label: 'Trolley Sensors' },
              { id: 'managers' as const, label: `Managers (${managersList.length})` },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  tab === item.id ? 'border-cyan-400 text-white font-semibold' : 'border-transparent hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => openNewProductForm('')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500 px-3.5 py-2 text-xs font-bold text-navy-950 hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Add Product
            </button>
            <button
              type="button"
              onClick={onLogout}
              aria-label="Sign out"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20 whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Tab Bar for Manager */}
      <div className="md:hidden bg-white border-b border-slate-200 px-3 py-2 flex items-center gap-1 overflow-x-auto">
        {[
          { id: 'inventory' as const, label: 'Inventory' },
          { id: 'orders' as const, label: `Orders (${orders.length})` },
          { id: 'queue' as const, label: 'Billing Lanes' },
          { id: 'trolleys' as const, label: 'Trolleys' },
          { id: 'managers' as const, label: 'Managers' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`rounded-lg px-3 py-2 text-xs font-semibold whitespace-nowrap ${
              tab === item.id ? 'bg-navy-900 text-white' : 'text-slate-600'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Operations Overview Strip */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl bg-white border border-slate-200 p-4">
            <p className="text-xs font-medium text-slate-500">Manager Session</p>
            <p className="text-base font-bold text-navy-900 mt-1 truncate">{manager.fullName}</p>
            <p className="text-xs font-mono text-slate-500 mt-0.5">
              {manager.managerId} · {manager.department}
            </p>
          </div>
          <div className="rounded-2xl bg-white border border-slate-200 p-4">
            <p className="text-xs font-medium text-slate-500">Catalog SKUs</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-navy-900 mt-1">{products.length}</p>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {products.reduce((s, p) => s + p.stockQty, 0)} total units on floor
            </p>
          </div>
          <div className="rounded-2xl bg-white border border-slate-200 p-4">
            <p className="text-xs font-medium text-slate-500">Low-Stock Alerts</p>
            <p
              className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
                lowStockProducts.length > 0 ? 'text-amber-600' : 'text-emerald-600'
              }`}
            >
              {lowStockProducts.length}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">Items at or below threshold</p>
          </div>
          <div className="rounded-2xl bg-white border border-slate-200 p-4">
            <p className="text-xs font-medium text-slate-500">Processed Sales</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-blue-600 mt-1">
              ${totalRevenueUsd.toFixed(2)}
            </p>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">{orders.length} verified orders</p>
          </div>
        </section>

        {notice && (
          <div
            className={`rounded-2xl border px-4 py-3 text-sm flex items-center justify-between gap-3 ${
              notice.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-red-200 bg-red-50 text-red-900'
            }`}
          >
            <div className="flex items-center gap-2">
              {notice.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
              )}
              <span>{notice.text}</span>
            </div>
            <button type="button" onClick={() => setNotice(null)} className="text-xs font-semibold underline">
              Dismiss
            </button>
          </div>
        )}

        {/* ================= TAB 1: INVENTORY & CAMERA BARCODE SCANNER ================= */}
        {tab === 'inventory' && (
          <div className="space-y-6">
            {/* Low-Stock Alert Callout */}
            {lowStockProducts.length > 0 && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-bold text-amber-950">
                      Low Stock Alert ({lowStockProducts.length} items)
                    </p>
                    <p className="text-xs text-amber-900 mt-0.5">
                      {lowStockProducts.map((p) => `${p.name} (${p.stockQty} left)`).join(' · ')}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setStockFilter((f) => (f === 'low' ? 'all' : 'low'))}
                  className="rounded-xl bg-amber-900 text-white px-3.5 py-2 text-xs font-semibold hover:bg-amber-800 whitespace-nowrap shrink-0"
                >
                  {stockFilter === 'low' ? 'Show All Stock' : 'Filter Low Stock'}
                </button>
              </div>
            )}

            {/* Toolbar */}
            <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search catalog by product name, barcode, or category..."
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowScanner((s) => !s)}
                  className="inline-flex items-center gap-2 rounded-xl bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-navy-800 whitespace-nowrap min-h-[44px]"
                >
                  <ScanLine className="w-4 h-4 text-cyan-400" />
                  {showScanner ? 'Close Scanner' : 'Scan Barcode to Add/Edit'}
                </button>
                <button
                  type="button"
                  onClick={() => openNewProductForm('')}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 whitespace-nowrap min-h-[44px]"
                >
                  <PackagePlus className="w-4 h-4" />
                  Register Product
                </button>
              </div>
            </div>

            {showScanner && (
              <CameraScanner
                mode="barcode"
                title="Manager Barcode Scanner"
                subtitle="Scan an existing product to edit stock, or scan an unregistered barcode to auto-open the registration form."
                placeholder="Scan or enter product barcode"
                onDetected={(code) => void handleManagerBarcodeScan(code)}
              />
            )}

            {/* Inventory Table */}
            <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="py-3.5 px-4">Product</th>
                      <th className="py-3.5 px-4">Barcode</th>
                      <th className="py-3.5 px-4">Category</th>
                      <th className="py-3.5 px-4 text-right">Price (USD)</th>
                      <th className="py-3.5 px-4 text-right">Stock</th>
                      <th className="py-3.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {loading ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-slate-500">
                          Loading live inventory...
                        </td>
                      </tr>
                    ) : filteredProducts.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-slate-500">
                          No products match your current filter.
                        </td>
                      </tr>
                    ) : (
                      filteredProducts.map((p) => {
                        const isLow = p.stockQty <= p.lowStockThreshold;
                        return (
                          <tr key={p.productId} className="hover:bg-slate-50/70">
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-3">
                                <div className="w-11 h-9 rounded-lg overflow-hidden bg-slate-100 shrink-0">
                                  <ProductVisual imageUrl={p.imageUrl} name={p.name} category={p.category} />
                                </div>
                                <span className="font-semibold text-navy-900">{p.name}</span>
                              </div>
                            </td>
                            <td className="py-3 px-4 font-mono text-xs text-slate-600">{p.barcode}</td>
                            <td className="py-3 px-4 text-xs text-slate-600">{p.category}</td>
                            <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-navy-900">
                              ${p.priceUsd.toFixed(2)}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <div className="inline-flex items-center gap-2 justify-end">
                                <span
                                  className={`font-mono font-bold tabular-nums ${
                                    p.stockQty === 0
                                      ? 'text-red-600'
                                      : isLow
                                        ? 'text-amber-600'
                                        : 'text-emerald-700'
                                  }`}
                                >
                                  {p.stockQty}
                                </span>
                                {isLow && (
                                  <span className="text-[11px] font-semibold text-amber-700">
                                    {p.stockQty === 0 ? 'Out' : 'Low'}
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={() => void handleQuickRestock(p, 5)}
                                  className="rounded-md border border-slate-200 px-1.5 py-0.5 text-xs font-mono text-slate-700 hover:bg-slate-100"
                                  title="Add 5 units"
                                >
                                  +5
                                </button>
                              </div>
                            </td>
                            <td className="py-3 px-4 text-right">
                              <div className="inline-flex items-center gap-1.5 justify-end">
                                <button
                                  type="button"
                                  onClick={() => openEditProductForm(p)}
                                  aria-label={`Edit ${p.name}`}
                                  className="p-2 rounded-lg text-slate-600 hover:bg-blue-50 hover:text-blue-600"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteProduct(p)}
                                  aria-label={`Delete ${p.name}`}
                                  className="p-2 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB 2: ALL CUSTOMER ORDERS ================= */}
        {tab === 'orders' && (
          <section className="rounded-2xl bg-white border border-slate-200 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-navy-900">Customer Orders</h2>
                <p className="text-xs text-slate-500 mt-0.5">Real-time record of all verified buyer checkouts across the mall.</p>
              </div>
              <button
                type="button"
                onClick={() => void loadManagerData()}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Refresh
              </button>
            </div>

            {orders.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500">
                No customer orders recorded yet. Orders appear here immediately after buyer checkout.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {orders.map((order) => {
                  const dt = new Date(order.createdAt);
                  return (
                    <div key={order.orderId} className="py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold text-sm text-navy-900">{order.orderId}</span>
                          <span className="text-xs text-slate-600">· {order.buyerName}</span>
                          <span className="text-xs font-mono text-blue-600">· {order.trolleyId}</span>
                          <span className="text-xs font-mono text-slate-500">
                            · {order.counterId} ({order.queueToken})
                          </span>
                        </div>
                        <p className="text-xs text-slate-600">
                          {order.items.map((i) => `${i.qty}× ${i.name}`).join(', ')}
                        </p>
                        <p className="text-[11px] text-slate-400 tabular-nums">
                          {dt.toLocaleDateString('en-US')} · {dt.toLocaleTimeString('en-US')} · {order.paymentMethod}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-base font-bold font-mono tabular-nums text-navy-900">
                          ${order.totalUsd.toFixed(2)}
                        </p>
                        <p className="text-xs font-semibold text-emerald-700">{order.paymentStatus}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ================= TAB 3: BILLING COUNTERS & QUEUE CONTROL ================= */}
        {tab === 'queue' && (
          <div className="space-y-6">
            <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {counters.map((c) => (
                <div key={c.counterId} className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-navy-900">{c.name}</h3>
                      <p className="text-xs font-mono text-slate-500">{c.counterId}</p>
                    </div>
                    <span
                      className={`text-xs font-semibold ${
                        c.status === 'open'
                          ? 'text-emerald-700'
                          : c.status === 'busy'
                            ? 'text-amber-700'
                            : 'text-slate-400'
                      }`}
                    >
                      {c.status.toUpperCase()}
                    </span>
                  </div>

                  <div className="rounded-xl bg-slate-50 border border-slate-100 p-3 space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Serving Token</span>
                      <span className="font-mono font-bold text-navy-900">{c.activeToken || 'Idle'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Queue Depth</span>
                      <span className="font-mono font-bold tabular-nums text-navy-900">{c.queueLength}</span>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void handleAdvanceCounter(c.counterId)}
                      disabled={c.queueLength === 0 && !c.activeToken}
                      className="flex-1 min-h-[38px] rounded-xl bg-blue-600 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-40 flex items-center justify-center gap-1"
                    >
                      Serve Next
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleCounterStatus(c)}
                      className="rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {c.status === 'closed' ? 'Open' : 'Close'}
                    </button>
                  </div>
                </div>
              ))}
            </section>

            <section className="rounded-2xl bg-white border border-slate-200 p-6">
              <h2 className="text-base font-bold text-navy-900 mb-3 flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-blue-600" />
                Active Queue Tickets ({activeTokens.length})
              </h2>
              {activeTokens.length === 0 ? (
                <p className="text-sm text-slate-500">All billing lanes are clear right now.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {activeTokens.map((tk) => (
                    <div key={tk.tokenId} className="py-3 flex items-center justify-between gap-4 text-sm">
                      <div className="flex items-center gap-3">
                        <span className="font-mono font-bold text-navy-900">{tk.tokenId}</span>
                        <span className="text-slate-700">{tk.buyerName}</span>
                        <span className="text-xs font-mono text-slate-500">· {tk.trolleyId}</span>
                      </div>
                      <div className="text-xs font-mono text-slate-600 tabular-nums">
                        {tk.counterId} · {tk.status} (#{tk.position})
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ================= TAB 4: SMART TROLLEY & SENSOR TELEMETRY ================= */}
        {tab === 'trolleys' && (
          <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {trolleys.map((t) => (
              <div key={t.trolleyId} className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-lg font-bold font-mono text-navy-900 flex items-center gap-2">
                      <ShoppingCart className="w-4 h-4 text-blue-600" />
                      {t.trolleyId}
                    </h3>
                    <p className="text-xs font-mono text-slate-500 mt-0.5">{t.qrCode}</p>
                  </div>
                  <span
                    className={`text-xs font-semibold ${
                      t.status === 'active'
                        ? 'text-blue-600'
                        : t.status === 'reserved'
                          ? 'text-amber-700'
                          : t.status === 'maintenance'
                            ? 'text-red-600'
                            : 'text-emerald-700'
                    }`}
                  >
                    {t.status.toUpperCase()}
                  </span>
                </div>

                <div className="rounded-xl bg-slate-50 border border-slate-100 p-3.5 space-y-1.5 text-xs tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Battery Level</span>
                    <span className="font-mono font-semibold text-slate-900 inline-flex items-center gap-1">
                      <BatteryCharging className="w-3.5 h-3.5 text-emerald-600" />
                      {t.sensor?.batteryPct ?? 95}%
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Load-Cell Weight</span>
                    <span className="font-mono font-semibold text-slate-900">{t.sensor?.weightGrams ?? 0} g</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Items in Basket</span>
                    <span className="font-mono font-semibold text-slate-900">
                      {t.cartItems.reduce((s, i) => s + i.qty, 0)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Wheel Lock</span>
                    <span className="font-mono font-semibold text-slate-900">
                      {t.sensor?.wheelLockState ?? 'unlocked'}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void handleTrolleyAction(t.trolleyId, {
                        wheelLockState: t.sensor?.wheelLockState === 'locked' ? 'unlocked' : 'locked',
                      })
                    }
                    className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {t.sensor?.wheelLockState === 'locked' ? (
                      <>
                        <Unlock className="w-3.5 h-3.5" />
                        Unlock Wheels
                      </>
                    ) : (
                      <>
                        <Lock className="w-3.5 h-3.5" />
                        Lock Wheels
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void handleTrolleyAction(t.trolleyId, {
                        status: t.status === 'maintenance' ? 'available' : 'maintenance',
                      })
                    }
                    className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Wrench className="w-3.5 h-3.5" />
                    {t.status === 'maintenance' ? 'Set Ready' : 'Maintenance'}
                  </button>
                </div>
              </div>
            ))}
          </section>
        )}

        {/* ================= TAB 5: MANAGER ACCOUNTS ================= */}
        {tab === 'managers' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <section className="lg:col-span-7 rounded-2xl bg-white border border-slate-200 p-6 space-y-4">
              <div>
                <h2 className="text-lg font-bold text-navy-900 flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-blue-600" />
                  Authorized Store Managers
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  All active manager credentials with inventory, counter, and trolley telemetry access.
                </p>
              </div>

              <div className="divide-y divide-slate-100">
                {managersList.map((m) => (
                  <div key={m.managerId} className="py-3.5 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-bold text-navy-900">{m.fullName}</p>
                      <p className="text-xs font-mono text-slate-500 mt-0.5">
                        {m.managerId} · {m.department}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="text-xs font-semibold text-blue-700">
                        {m.managerId === manager.managerId ? 'Current Session' : 'Active Manager'}
                      </span>
                      <p className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                        Added {new Date(m.createdAt).toLocaleDateString('en-US')}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="lg:col-span-5 rounded-2xl bg-white border border-slate-200 p-6 space-y-4">
              <div>
                <h3 className="text-base font-bold text-navy-900 flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-cyan-600" />
                  Create Manager Account
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Provision another store manager login with a unique Manager ID and password.
                </p>
              </div>

              <form onSubmit={handleCreateManager} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Manager ID</label>
                  <input
                    type="text"
                    required
                    value={newMgrId}
                    onChange={(e) => setNewMgrId(e.target.value.toUpperCase())}
                    placeholder="Enter Manager ID"
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm font-mono uppercase text-slate-900 placeholder:font-sans focus:border-navy-900 focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                    <input
                      type="text"
                      required
                      value={newMgrName}
                      onChange={(e) => setNewMgrName(e.target.value)}
                      placeholder="Enter manager full name"
                      className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-navy-900 focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Department</label>
                    <input
                      type="text"
                      required
                      value={newMgrDept}
                      onChange={(e) => setNewMgrDept(e.target.value)}
                      placeholder="Floor Operations"
                      className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-navy-900 focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={newMgrPassword}
                      onChange={(e) => setNewMgrPassword(e.target.value)}
                      placeholder="Min 6 characters"
                      className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-navy-900 focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Confirm Password</label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={newMgrConfirm}
                      onChange={(e) => setNewMgrConfirm(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-navy-900 focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={creatingMgr}
                  className="w-full min-h-[44px] rounded-xl bg-navy-900 text-sm font-semibold text-white hover:bg-navy-800 disabled:opacity-60"
                >
                  {creatingMgr ? 'Creating Manager...' : 'Create Manager Account'}
                </button>
              </form>
            </section>
          </div>
        )}
      </main>

      {/* Product Registration / Edit Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 bg-navy-950/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-3xl bg-white border border-slate-200 shadow-2xl overflow-hidden my-auto">
            <div className="bg-navy-900 text-white px-6 py-4 flex items-center justify-between">
              <h3 className="text-base font-bold">
                {editingProduct ? `Edit Product · ${editingProduct.barcode}` : 'Register New Product'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
                aria-label="Close product form"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Barcode Number</label>
                <input
                  type="text"
                  required
                  value={formBarcode}
                  onChange={(e) => setFormBarcode(e.target.value)}
                  placeholder="8901030841125"
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm font-mono text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Product Name</label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Smart Home Speaker"
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                  >
                    <option value="Electronics">Electronics</option>
                    <option value="Home & Kitchen">Home &amp; Kitchen</option>
                    <option value="Gourmet Pantry">Gourmet Pantry</option>
                    <option value="Apparel & Sport">Apparel &amp; Sport</option>
                    <option value="Personal Care">Personal Care</option>
                    <option value="General">General</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Price (USD $)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={formPrice}
                    onChange={(e) => setFormPrice(e.target.value)}
                    placeholder="49.99"
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm font-mono text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Stock Qty</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={formStock}
                    onChange={(e) => setFormStock(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-mono text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Low Alert At</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={formThreshold}
                    onChange={(e) => setFormThreshold(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-mono text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Weight (g)</label>
                  <input
                    type="number"
                    min="10"
                    required
                    value={formWeight}
                    onChange={(e) => setFormWeight(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-mono text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="flex-1 min-h-[44px] rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProduct}
                  className="flex-1 min-h-[44px] rounded-xl bg-blue-600 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {savingProduct ? 'Saving...' : editingProduct ? 'Save Updates' : 'Add to Catalog'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
