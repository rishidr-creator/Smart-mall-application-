import type {
  AuthUser,
  BillingCounter,
  BuyerUser,
  ManagerUser,
  OrderRecord,
  Product,
  QueueStatePayload,
  QueueToken,
  ShoppingHistoryEntry,
  Trolley,
} from '../types/mall';

// In-memory Bearer session token (never stored in localStorage/sessionStorage)
let memoryToken: string | null = null;

export function setAuthToken(token: string | null) {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

async function apiRequest<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }

  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const mallApi = {
  // Auth
  async registerBuyer(payload: {
    fullName: string;
    mobile: string;
    email: string;
    password: string;
    confirmPassword: string;
  }): Promise<{ token: string; user: BuyerUser; assignedTrolley: Trolley | null }> {
    const data = await apiRequest<{ token: string; user: BuyerUser; assignedTrolley: Trolley | null }>(
      '/api/auth/buyer/register',
      { method: 'POST', body: JSON.stringify(payload) },
    );
    setAuthToken(data.token);
    return data;
  },

  async loginBuyer(payload: {
    identifier: string;
    password: string;
  }): Promise<{ token: string; user: BuyerUser; assignedTrolley: Trolley | null }> {
    const data = await apiRequest<{ token: string; user: BuyerUser; assignedTrolley: Trolley | null }>(
      '/api/auth/buyer/login',
      { method: 'POST', body: JSON.stringify(payload) },
    );
    setAuthToken(data.token);
    return data;
  },

  async resetBuyerPassword(payload: { email: string; mobile: string; newPassword: string }): Promise<{ message: string }> {
    return apiRequest<{ message: string }>('/api/auth/buyer/reset-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async getManagerBootstrapStatus(): Promise<{ initialized: boolean; envConfigured: boolean }> {
    return apiRequest<{ initialized: boolean; envConfigured: boolean }>('/api/auth/manager/bootstrap-status');
  },

  async bootstrapManager(payload: {
    managerId: string;
    fullName: string;
    department: string;
    password: string;
    confirmPassword: string;
  }): Promise<{ token: string; user: ManagerUser }> {
    const data = await apiRequest<{ token: string; user: ManagerUser }>('/api/auth/manager/bootstrap', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setAuthToken(data.token);
    return data;
  },

  async registerManager(payload: {
    managerId: string;
    fullName: string;
    department: string;
    password: string;
    confirmPassword: string;
    authorizingManagerId?: string;
    authorizingPassword?: string;
  }): Promise<{ token: string; user: ManagerUser }> {
    const data = await apiRequest<{ token: string; user: ManagerUser }>('/api/auth/manager/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setAuthToken(data.token);
    return data;
  },

  async loginManager(payload: { managerId: string; password: string }): Promise<{ token: string; user: ManagerUser }> {
    const data = await apiRequest<{ token: string; user: ManagerUser }>('/api/auth/manager/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setAuthToken(data.token);
    return data;
  },

  async logout(): Promise<void> {
    try {
      if (memoryToken) {
        await apiRequest('/api/auth/logout', { method: 'POST' });
      }
    } finally {
      setAuthToken(null);
    }
  },

  async getMe(): Promise<{ user: AuthUser; trolley: Trolley | null }> {
    return apiRequest<{ user: AuthUser; trolley: Trolley | null }>('/api/auth/me');
  },

  async updateBuyerProfile(payload: {
    fullName: string;
    mobile: string;
    newPassword?: string;
  }): Promise<{ user: BuyerUser }> {
    return apiRequest<{ user: BuyerUser }>('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  // Products & Barcodes
  async getProducts(q = '', category = 'All'): Promise<{ products: Product[] }> {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (category && category !== 'All') params.set('category', category);
    const qs = params.toString();
    return apiRequest<{ products: Product[] }>(`/api/products${qs ? `?${qs}` : ''}`);
  },

  async lookupBarcode(barcode: string): Promise<{ product: Product }> {
    return apiRequest<{ product: Product }>(`/api/products/barcode/${encodeURIComponent(barcode.trim())}`);
  },

  // Trolleys & Sensors
  async getTrolleys(): Promise<{ trolleys: Trolley[] }> {
    return apiRequest<{ trolleys: Trolley[] }>('/api/trolleys');
  },

  async assignTrolley(): Promise<{ trolley: Trolley }> {
    return apiRequest<{ trolley: Trolley }>('/api/trolleys/assign', { method: 'POST' });
  },

  async activateTrolley(qrCode: string): Promise<{ trolley: Trolley; user: BuyerUser }> {
    return apiRequest<{ trolley: Trolley; user: BuyerUser }>('/api/trolleys/activate', {
      method: 'POST',
      body: JSON.stringify({ qrCode }),
    });
  },

  async releaseTrolley(): Promise<{ user: BuyerUser }> {
    return apiRequest<{ user: BuyerUser }>('/api/trolleys/release', { method: 'POST' });
  },

  async updateCartItem(payload: {
    trolleyId: string;
    productId: string;
    deltaQty?: number;
    absoluteQty?: number;
  }): Promise<{ trolley: Trolley }> {
    return apiRequest<{ trolley: Trolley }>('/api/trolleys/cart', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // Checkout, History & Queue
  async checkout(payload: {
    trolleyId: string;
    idempotencyKey: string;
    paymentMethod: string;
  }): Promise<{ order: OrderRecord; history: ShoppingHistoryEntry; queueToken: QueueToken; trolley: Trolley | null }> {
    return apiRequest('/api/checkout', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async getHistory(): Promise<{ history: ShoppingHistoryEntry[] }> {
    return apiRequest<{ history: ShoppingHistoryEntry[] }>('/api/history');
  },

  async getQueue(): Promise<QueueStatePayload> {
    return apiRequest<QueueStatePayload>('/api/queue');
  },

  // Manager Operations
  async createProduct(payload: {
    barcode: string;
    name: string;
    category: string;
    priceUsd: number;
    stockQty: number;
    lowStockThreshold: number;
    weightGrams: number;
    imageUrl?: string;
  }): Promise<{ product: Product }> {
    return apiRequest<{ product: Product }>('/api/manager/products', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateProduct(
    productId: string,
    payload: Partial<Omit<Product, 'productId' | 'updatedAt'>>,
  ): Promise<{ product: Product }> {
    return apiRequest<{ product: Product }>(`/api/manager/products/${encodeURIComponent(productId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async deleteProduct(productId: string): Promise<{ ok: boolean }> {
    return apiRequest<{ ok: boolean }>(`/api/manager/products/${encodeURIComponent(productId)}`, {
      method: 'DELETE',
    });
  },

  async getManagerOrders(): Promise<{ orders: OrderRecord[] }> {
    return apiRequest<{ orders: OrderRecord[] }>('/api/manager/orders');
  },

  async getManagerTrolleys(): Promise<{ trolleys: Trolley[] }> {
    return apiRequest<{ trolleys: Trolley[] }>('/api/manager/trolleys');
  },

  async updateTrolleySensor(
    trolleyId: string,
    payload: { status?: 'available' | 'maintenance'; wheelLockState?: 'locked' | 'unlocked'; calibrate?: boolean },
  ): Promise<{ trolley: Trolley }> {
    return apiRequest<{ trolley: Trolley }>(`/api/manager/trolleys/${encodeURIComponent(trolleyId)}/sensor`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async updateCounter(
    counterId: string,
    payload: { status?: BillingCounter['status']; advanceQueue?: boolean },
  ): Promise<{ counter: BillingCounter }> {
    return apiRequest<{ counter: BillingCounter }>(`/api/manager/counters/${encodeURIComponent(counterId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async getManagerAccounts(): Promise<{ managers: ManagerUser[] }> {
    return apiRequest<{ managers: ManagerUser[] }>('/api/manager/accounts');
  },

  async createManagerAccount(payload: {
    managerId: string;
    fullName: string;
    department: string;
    password: string;
    confirmPassword: string;
  }): Promise<{ manager: ManagerUser }> {
    return apiRequest<{ manager: ManagerUser }>('/api/manager/accounts', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
