export const SALES_TAX_RATE = 0.0825; // 8.25% USD sales tax

export type UserRole = 'buyer' | 'manager';

export interface BuyerUser {
  uid: string;
  fullName: string;
  mobile: string;
  email: string;
  role: 'buyer';
  activeTrolleyId: string | null;
  createdAt: string;
}

export interface ManagerUser {
  managerId: string;
  fullName: string;
  department: string;
  role: 'manager';
  createdAt: string;
}

export type AuthUser = BuyerUser | ManagerUser;

export interface Product {
  productId: string;
  barcode: string;
  name: string;
  category: string;
  priceUsd: number;
  weightGrams: number;
  stockQty: number;
  lowStockThreshold: number;
  imageUrl: string;
  updatedAt: string;
}

export interface CartItem {
  productId: string;
  barcode: string;
  name: string;
  category: string;
  priceUsd: number;
  weightGrams: number;
  qty: number;
  imageUrl: string;
}

export type TrolleyStatus = 'available' | 'reserved' | 'active' | 'maintenance';

export interface SensorStatus {
  trolleyId: string;
  batteryPct: number;
  weightGrams: number;
  expectedWeightGrams: number;
  weightSynced: boolean;
  wheelLockState: 'unlocked' | 'locked';
  lastHeartbeat: string;
}

export interface Trolley {
  trolleyId: string;
  qrCode: string;
  status: TrolleyStatus;
  assignedUserId: string | null;
  cartItems: CartItem[];
  updatedAt: string;
  sensor?: SensorStatus;
}

export interface OrderItem {
  productId: string;
  barcode: string;
  name: string;
  priceUsd: number;
  qty: number;
  lineTotalUsd: number;
}

export interface OrderRecord {
  orderId: string;
  idempotencyKey: string;
  userId: string;
  buyerName: string;
  trolleyId: string;
  counterId: string;
  queueToken: string;
  items: OrderItem[];
  subtotalUsd: number;
  taxUsd: number;
  totalUsd: number;
  paymentMethod: string;
  paymentStatus: 'Paid' | 'Pending';
  createdAt: string;
}

export interface ShoppingHistoryEntry {
  historyId: string;
  orderId: string;
  userId: string;
  shoppingDate: string;
  shoppingTime: string;
  items: OrderItem[];
  subtotalUsd: number;
  taxUsd: number;
  totalUsd: number;
  paymentStatus: 'Paid' | 'Pending';
  receipt: OrderRecord;
  createdAt: string;
}

export interface BillingCounter {
  counterId: string;
  name: string;
  status: 'open' | 'busy' | 'closed';
  activeToken: string | null;
  avgServiceMinutes: number;
  queueLength: number;
}

export interface QueueToken {
  tokenId: string;
  orderId: string;
  userId: string;
  buyerName: string;
  trolleyId: string;
  counterId: string;
  position: number;
  estimatedWaitMinutes: number;
  status: 'waiting' | 'serving' | 'completed';
  createdAt: string;
}

export interface QueueStatePayload {
  counters: BillingCounter[];
  myTokens: QueueToken[];
  allActiveTokens?: QueueToken[];
}
