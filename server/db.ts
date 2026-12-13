import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {
  BillingCounter,
  BuyerUser,
  CartItem,
  ManagerUser,
  OrderItem,
  OrderRecord,
  Product,
  QueueToken,
  SensorStatus,
  ShoppingHistoryEntry,
  Trolley,
} from '../src/types/mall.ts';

const TAX_RATE = 0.0825;

function resolveWritableDataDir(): string {
  const preferred = path.resolve(process.cwd(), 'data');
  try {
    if (!fs.existsSync(preferred)) {
      fs.mkdirSync(preferred, { recursive: true });
    }
    fs.accessSync(preferred, fs.constants.W_OK);
    return preferred;
  } catch {
    const fallback = path.join(os.tmpdir(), 'smartmall-data');
    if (!fs.existsSync(fallback)) {
      fs.mkdirSync(fallback, { recursive: true });
    }
    return fallback;
  }
}

const dataDir = resolveWritableDataDir();
const dbPath = path.join(dataDir, 'smartmall.db');
export const sqlite = new Database(dbPath);
sqlite.pragma('journal_mode = WAL');
sqlite.pragma('foreign_keys = ON');

// Initialize all 9 domain collections + sessions
sqlite.exec(`
  CREATE TABLE IF NOT EXISTS users (
    uid TEXT PRIMARY KEY,
    fullName TEXT NOT NULL,
    mobile TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL UNIQUE,
    passwordHash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'buyer',
    activeTrolleyId TEXT,
    createdAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS managers (
    managerId TEXT PRIMARY KEY,
    fullName TEXT NOT NULL,
    department TEXT NOT NULL,
    passwordHash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'manager',
    createdAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS products (
    productId TEXT PRIMARY KEY,
    barcode TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    priceUsd REAL NOT NULL,
    weightGrams INTEGER NOT NULL DEFAULT 250,
    stockQty INTEGER NOT NULL,
    lowStockThreshold INTEGER NOT NULL DEFAULT 8,
    imageUrl TEXT NOT NULL DEFAULT '',
    updatedAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS trolleys (
    trolleyId TEXT PRIMARY KEY,
    qrCode TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'available',
    assignedUserId TEXT,
    cartItemsJson TEXT NOT NULL DEFAULT '[]',
    updatedAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sensor_status (
    trolleyId TEXT PRIMARY KEY,
    batteryPct INTEGER NOT NULL DEFAULT 98,
    weightGrams INTEGER NOT NULL DEFAULT 0,
    expectedWeightGrams INTEGER NOT NULL DEFAULT 0,
    weightSynced INTEGER NOT NULL DEFAULT 1,
    wheelLockState TEXT NOT NULL DEFAULT 'unlocked',
    lastHeartbeat TEXT NOT NULL,
    FOREIGN KEY (trolleyId) REFERENCES trolleys(trolleyId) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS orders (
    orderId TEXT PRIMARY KEY,
    idempotencyKey TEXT NOT NULL UNIQUE,
    userId TEXT NOT NULL,
    buyerName TEXT NOT NULL,
    trolleyId TEXT NOT NULL,
    counterId TEXT NOT NULL,
    queueToken TEXT NOT NULL,
    itemsJson TEXT NOT NULL,
    subtotalUsd REAL NOT NULL,
    taxUsd REAL NOT NULL,
    totalUsd REAL NOT NULL,
    paymentMethod TEXT NOT NULL,
    paymentStatus TEXT NOT NULL,
    createdAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS shopping_history (
    historyId TEXT PRIMARY KEY,
    orderId TEXT NOT NULL UNIQUE,
    userId TEXT NOT NULL,
    shoppingDate TEXT NOT NULL,
    shoppingTime TEXT NOT NULL,
    itemsJson TEXT NOT NULL,
    subtotalUsd REAL NOT NULL,
    taxUsd REAL NOT NULL,
    totalUsd REAL NOT NULL,
    paymentStatus TEXT NOT NULL,
    receiptJson TEXT NOT NULL,
    createdAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS billing_counters (
    counterId TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open',
    activeToken TEXT,
    avgServiceMinutes INTEGER NOT NULL DEFAULT 3,
    queueLength INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS queue_management (
    tokenId TEXT PRIMARY KEY,
    orderId TEXT NOT NULL,
    userId TEXT NOT NULL,
    buyerName TEXT NOT NULL,
    trolleyId TEXT NOT NULL,
    counterId TEXT NOT NULL,
    position INTEGER NOT NULL,
    estimatedWaitMinutes INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'waiting',
    createdAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    subjectId TEXT NOT NULL,
    role TEXT NOT NULL,
    expiresAt INTEGER NOT NULL
  );
`);

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derived = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuf, derived);
}

// Seed initial catalog products, smart trolleys, sensor status, and billing counters once
function seedMallInfrastructure() {
  const now = new Date().toISOString();

  const productCountRow = sqlite.prepare('SELECT COUNT(*) as cnt FROM products').get() as { cnt: number };
  if (productCountRow.cnt === 0) {
    const insertProduct = sqlite.prepare(`
      INSERT INTO products (productId, barcode, name, category, priceUsd, weightGrams, stockQty, lowStockThreshold, imageUrl, updatedAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const initialProducts: Omit<Product, 'updatedAt'>[] = [
      {
        productId: 'prod-101',
        barcode: '8901030841125',
        name: 'AeroStudio Wireless ANC Headphones',
        category: 'Electronics',
        priceUsd: 249.00,
        weightGrams: 310,
        stockQty: 18,
        lowStockThreshold: 6,
        imageUrl: '/src/assets/images/product_wireless_headphones_1796988617017.jpg',
      },
      {
        productId: 'prod-102',
        barcode: '049000028904',
        name: 'Barista Pro Compact Espresso Machine',
        category: 'Home & Kitchen',
        priceUsd: 389.00,
        weightGrams: 4200,
        stockQty: 5,
        lowStockThreshold: 6,
        imageUrl: '/src/assets/images/product_espresso_maker_1796988620714.jpg',
      },
      {
        productId: 'prod-103',
        barcode: '4902430881234',
        name: 'Hikari Ceremonial Organic Matcha Set',
        category: 'Gourmet Pantry',
        priceUsd: 42.50,
        weightGrams: 280,
        stockQty: 26,
        lowStockThreshold: 8,
        imageUrl: '/src/assets/images/product_organic_matcha_1796988619234.jpg',
      },
      {
        productId: 'prod-104',
        barcode: '885909950805',
        name: 'Strider Knit Performance Running Shoes',
        category: 'Apparel & Sport',
        priceUsd: 138.00,
        weightGrams: 640,
        stockQty: 14,
        lowStockThreshold: 5,
        imageUrl: '/src/assets/images/product_running_shoes_1796988621652.jpg',
      },
      {
        productId: 'prod-105',
        barcode: '0194253081425',
        name: 'Chronos Titanium Smart Watch',
        category: 'Electronics',
        priceUsd: 329.00,
        weightGrams: 120,
        stockQty: 4,
        lowStockThreshold: 5,
        imageUrl: '/src/assets/images/product_smart_watch_1796988620783.jpg',
      },
      {
        productId: 'prod-106',
        barcode: '078742123456',
        name: 'Artisan Cold-Pressed Olive Oil 750ml',
        category: 'Gourmet Pantry',
        priceUsd: 24.95,
        weightGrams: 950,
        stockQty: 32,
        lowStockThreshold: 10,
        imageUrl: '',
      },
      {
        productId: 'prod-107',
        barcode: '036000291452',
        name: 'PureMist Ultrasonic Aroma Diffuser',
        category: 'Home & Kitchen',
        priceUsd: 54.00,
        weightGrams: 490,
        stockQty: 11,
        lowStockThreshold: 5,
        imageUrl: '',
      },
      {
        productId: 'prod-108',
        barcode: '6920459910023',
        name: 'VoltEdge 65W GaN Fast Charger',
        category: 'Electronics',
        priceUsd: 46.00,
        weightGrams: 165,
        stockQty: 22,
        lowStockThreshold: 8,
        imageUrl: '',
      },
    ];

    const tx = sqlite.transaction(() => {
      for (const p of initialProducts) {
        insertProduct.run(
          p.productId,
          p.barcode,
          p.name,
          p.category,
          p.priceUsd,
          p.weightGrams,
          p.stockQty,
          p.lowStockThreshold,
          p.imageUrl,
          now,
        );
      }
    });
    tx();
  }

  const trolleyCountRow = sqlite.prepare('SELECT COUNT(*) as cnt FROM trolleys').get() as { cnt: number };
  if (trolleyCountRow.cnt === 0) {
    const insertTrolley = sqlite.prepare(`
      INSERT INTO trolleys (trolleyId, qrCode, status, assignedUserId, cartItemsJson, updatedAt)
      VALUES (?, ?, 'available', NULL, '[]', ?)
    `);
    const insertSensor = sqlite.prepare(`
      INSERT INTO sensor_status (trolleyId, batteryPct, weightGrams, expectedWeightGrams, weightSynced, wheelLockState, lastHeartbeat)
      VALUES (?, ?, 0, 0, 1, 'unlocked', ?)
    `);

    const trolleyIds = ['TROLLEY 001', 'TROLLEY 002', 'TROLLEY 003', 'TROLLEY 004', 'TROLLEY 005', 'TROLLEY 006'];
    const batteries = [98, 94, 89, 96, 91, 87];
    const tx = sqlite.transaction(() => {
      trolleyIds.forEach((id, i) => {
        const qr = `SMARTMALL:${id.replace(/\s+/g, '-')}`;
        insertTrolley.run(id, qr, now);
        insertSensor.run(id, batteries[i], now);
      });
    });
    tx();
  }

  const counterCountRow = sqlite.prepare('SELECT COUNT(*) as cnt FROM billing_counters').get() as { cnt: number };
  if (counterCountRow.cnt === 0) {
    const insertCounter = sqlite.prepare(`
      INSERT INTO billing_counters (counterId, name, status, activeToken, avgServiceMinutes, queueLength)
      VALUES (?, ?, ?, NULL, ?, 0)
    `);
    const tx = sqlite.transaction(() => {
      insertCounter.run('CTR-01', 'Express Counter 1', 'open', 2);
      insertCounter.run('CTR-02', 'Express Counter 2', 'open', 2);
      insertCounter.run('CTR-03', 'Smart Lane 3', 'open', 3);
      insertCounter.run('CTR-04', 'Priority Lane 4', 'open', 3);
    });
    tx();
  }
}

seedMallInfrastructure();

export function createSession(subjectId: string, role: 'buyer' | 'manager'): string {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = Date.now() + 1000 * 60 * 60 * 24 * 7; // 7 days
  sqlite.prepare('INSERT INTO sessions (token, subjectId, role, expiresAt) VALUES (?, ?, ?, ?)').run(
    token,
    subjectId,
    role,
    expiresAt,
  );
  return token;
}

export function getSession(token: string): { subjectId: string; role: 'buyer' | 'manager' } | null {
  const row = sqlite
    .prepare('SELECT subjectId, role, expiresAt FROM sessions WHERE token = ?')
    .get(token) as { subjectId: string; role: 'buyer' | 'manager'; expiresAt: number } | undefined;
  if (!row) return null;
  if (row.expiresAt < Date.now()) {
    sqlite.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }
  return { subjectId: row.subjectId, role: row.role };
}

export function deleteSession(token: string): void {
  sqlite.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

export function getBuyerById(uid: string): BuyerUser | null {
  const row = sqlite
    .prepare('SELECT uid, fullName, mobile, email, role, activeTrolleyId, createdAt FROM users WHERE uid = ?')
    .get(uid) as BuyerUser | undefined;
  return row ?? null;
}

export function getManagerById(managerId: string): ManagerUser | null {
  const row = sqlite
    .prepare('SELECT managerId, fullName, department, role, createdAt FROM managers WHERE managerId = ?')
    .get(managerId) as ManagerUser | undefined;
  return row ?? null;
}

export function serializeTrolley(row: {
  trolleyId: string;
  qrCode: string;
  status: string;
  assignedUserId: string | null;
  cartItemsJson: string;
  updatedAt: string;
}): Trolley {
  const sensorRow = sqlite
    .prepare('SELECT trolleyId, batteryPct, weightGrams, expectedWeightGrams, weightSynced, wheelLockState, lastHeartbeat FROM sensor_status WHERE trolleyId = ?')
    .get(row.trolleyId) as {
    trolleyId: string;
    batteryPct: number;
    weightGrams: number;
    expectedWeightGrams: number;
    weightSynced: number;
    wheelLockState: 'unlocked' | 'locked';
    lastHeartbeat: string;
  } | undefined;

  let cartItems: CartItem[] = [];
  try {
    cartItems = JSON.parse(row.cartItemsJson) as CartItem[];
  } catch {
    cartItems = [];
  }

  return {
    trolleyId: row.trolleyId,
    qrCode: row.qrCode,
    status: row.status as Trolley['status'],
    assignedUserId: row.assignedUserId,
    cartItems,
    updatedAt: row.updatedAt,
    sensor: sensorRow
      ? {
          ...sensorRow,
          weightSynced: Boolean(sensorRow.weightSynced),
        }
      : undefined,
  };
}

export function assignAvailableTrolleyToBuyer(userId: string): Trolley | null {
  return sqlite.transaction(() => {
    const existing = sqlite
      .prepare('SELECT * FROM trolleys WHERE assignedUserId = ? AND status IN (?, ?)')
      .get(userId, 'reserved', 'active') as any;
    if (existing) {
      sqlite.prepare('UPDATE users SET activeTrolleyId = ? WHERE uid = ?').run(existing.trolleyId, userId);
      return serializeTrolley(existing);
    }

    let nextOpen = sqlite
      .prepare("SELECT * FROM trolleys WHERE status = 'available' ORDER BY trolleyId ASC LIMIT 1")
      .get() as any;

    const now = new Date().toISOString();
    if (!nextOpen) {
      const totalRow = sqlite.prepare('SELECT COUNT(*) as cnt FROM trolleys').get() as { cnt: number };
      const nextNum = String(totalRow.cnt + 1).padStart(3, '0');
      const newId = `TROLLEY ${nextNum}`;
      const newQr = `SMARTMALL:TROLLEY-${nextNum}`;
      sqlite
        .prepare("INSERT INTO trolleys (trolleyId, qrCode, status, assignedUserId, cartItemsJson, updatedAt) VALUES (?, ?, 'available', NULL, '[]', ?)")
        .run(newId, newQr, now);
      sqlite
        .prepare("INSERT INTO sensor_status (trolleyId, batteryPct, weightGrams, expectedWeightGrams, weightSynced, wheelLockState, lastHeartbeat) VALUES (?, 97, 0, 0, 1, 'unlocked', ?)")
        .run(newId, now);
      nextOpen = sqlite.prepare('SELECT * FROM trolleys WHERE trolleyId = ?').get(newId) as any;
    }

    sqlite
      .prepare("UPDATE trolleys SET status = 'reserved', assignedUserId = ?, updatedAt = ? WHERE trolleyId = ?")
      .run(userId, now, nextOpen.trolleyId);
    sqlite.prepare('UPDATE users SET activeTrolleyId = ? WHERE uid = ?').run(nextOpen.trolleyId, userId);

    const updated = sqlite.prepare('SELECT * FROM trolleys WHERE trolleyId = ?').get(nextOpen.trolleyId) as any;
    return serializeTrolley(updated);
  })();
}

export function activateTrolleyForBuyer(userId: string, qrOrTrolleyId: string): Trolley {
  return sqlite.transaction(() => {
    let normalized = qrOrTrolleyId.trim().toUpperCase();
    // Normalize formats like "001", "1", "TROLLEY-001", "TROLLEY 001", "SMARTMALL:TROLLEY-001"
    if (/^\d{1,3}$/.test(normalized)) {
      normalized = `TROLLEY ${normalized.padStart(3, '0')}`;
    } else if (/^TROLLEY-\d{1,3}$/.test(normalized)) {
      normalized = normalized.replace('-', ' ');
    }

    const target = sqlite
      .prepare('SELECT * FROM trolleys WHERE UPPER(qrCode) = ? OR UPPER(trolleyId) = ?')
      .get(normalized, normalized) as any;

    if (!target) {
      throw new Error('Invalid trolley QR code. Please scan a valid SMART MALL trolley (e.g. TROLLEY 001).');
    }
    if (target.status === 'maintenance') {
      throw new Error(`${target.trolleyId} is currently under maintenance.`);
    }
    if (target.assignedUserId && target.assignedUserId !== userId) {
      throw new Error(`${target.trolleyId} is currently assigned to another shopper.`);
    }

    const now = new Date().toISOString();
    sqlite
      .prepare("UPDATE trolleys SET status = 'available', assignedUserId = NULL, cartItemsJson = '[]', updatedAt = ? WHERE assignedUserId = ? AND trolleyId != ?")
      .run(now, userId, target.trolleyId);

    sqlite
      .prepare("UPDATE trolleys SET status = 'active', assignedUserId = ?, updatedAt = ? WHERE trolleyId = ?")
      .run(userId, now, target.trolleyId);
    sqlite
      .prepare("UPDATE sensor_status SET wheelLockState = 'unlocked', lastHeartbeat = ? WHERE trolleyId = ?")
      .run(now, target.trolleyId);
    sqlite.prepare('UPDATE users SET activeTrolleyId = ? WHERE uid = ?').run(target.trolleyId, userId);

    const updated = sqlite.prepare('SELECT * FROM trolleys WHERE trolleyId = ?').get(target.trolleyId) as any;
    return serializeTrolley(updated);
  })();
}

export function updateTrolleyCartItem(
  userId: string,
  trolleyId: string,
  productId: string,
  deltaQty: number,
  absoluteQty?: number,
): Trolley {
  return sqlite.transaction(() => {
    const trolleyRow = sqlite.prepare('SELECT * FROM trolleys WHERE trolleyId = ?').get(trolleyId) as any;
    if (!trolleyRow) throw new Error('Trolley not found.');
    if (trolleyRow.assignedUserId !== userId || trolleyRow.status !== 'active') {
      throw new Error('Trolley is not actively paired to your session.');
    }

    const product = sqlite.prepare('SELECT * FROM products WHERE productId = ?').get(productId) as Product | undefined;
    if (!product) throw new Error('Product no longer exists in catalog.');

    let items: CartItem[] = [];
    try {
      items = JSON.parse(trolleyRow.cartItemsJson) as CartItem[];
    } catch {
      items = [];
    }

    const idx = items.findIndex((i) => i.productId === productId);
    const currentQty = idx >= 0 ? items[idx].qty : 0;
    const nextQty = typeof absoluteQty === 'number' ? absoluteQty : currentQty + deltaQty;

    if (nextQty > product.stockQty) {
      throw new Error(`Only ${product.stockQty} units of "${product.name}" available in stock.`);
    }

    if (nextQty <= 0) {
      if (idx >= 0) items.splice(idx, 1);
    } else if (idx >= 0) {
      items[idx] = {
        ...items[idx],
        name: product.name,
        priceUsd: product.priceUsd,
        weightGrams: product.weightGrams,
        imageUrl: product.imageUrl,
        qty: nextQty,
      };
    } else {
      items.push({
        productId: product.productId,
        barcode: product.barcode,
        name: product.name,
        category: product.category,
        priceUsd: product.priceUsd,
        weightGrams: product.weightGrams,
        qty: nextQty,
        imageUrl: product.imageUrl,
      });
    }

    const totalWeight = items.reduce((sum, item) => sum + item.weightGrams * item.qty, 0);
    const now = new Date().toISOString();

    sqlite
      .prepare('UPDATE trolleys SET cartItemsJson = ?, updatedAt = ? WHERE trolleyId = ?')
      .run(JSON.stringify(items), now, trolleyId);
    sqlite
      .prepare('UPDATE sensor_status SET weightGrams = ?, expectedWeightGrams = ?, weightSynced = 1, lastHeartbeat = ? WHERE trolleyId = ?')
      .run(totalWeight, totalWeight, now, trolleyId);

    const updated = sqlite.prepare('SELECT * FROM trolleys WHERE trolleyId = ?').get(trolleyId) as any;
    return serializeTrolley(updated);
  })();
}

export function processCheckoutTransaction(params: {
  userId: string;
  trolleyId: string;
  idempotencyKey: string;
  paymentMethod: string;
}): { order: OrderRecord; history: ShoppingHistoryEntry; queueToken: QueueToken } {
  return sqlite.transaction(() => {
    // 1. Idempotency check (prevent duplicate order processing)
    const existingOrder = sqlite
      .prepare('SELECT * FROM orders WHERE idempotencyKey = ?')
      .get(params.idempotencyKey) as any;
    if (existingOrder) {
      const existingHistory = sqlite
        .prepare('SELECT * FROM shopping_history WHERE orderId = ?')
        .get(existingOrder.orderId) as any;
      const existingToken = sqlite
        .prepare('SELECT * FROM queue_management WHERE orderId = ?')
        .get(existingOrder.orderId) as QueueToken;
      return {
        order: {
          ...existingOrder,
          items: JSON.parse(existingOrder.itemsJson),
        },
        history: {
          ...existingHistory,
          items: JSON.parse(existingHistory.itemsJson),
          receipt: JSON.parse(existingHistory.receiptJson),
        },
        queueToken: existingToken,
      };
    }

    const buyer = getBuyerById(params.userId);
    if (!buyer) throw new Error('Buyer account not found.');

    const trolleyRow = sqlite.prepare('SELECT * FROM trolleys WHERE trolleyId = ?').get(params.trolleyId) as any;
    if (!trolleyRow || trolleyRow.assignedUserId !== params.userId || trolleyRow.status !== 'active') {
      throw new Error('Your smart trolley is not active.');
    }

    const cartItems = JSON.parse(trolleyRow.cartItemsJson) as CartItem[];
    if (!cartItems.length) {
      throw new Error('Your smart trolley is empty.');
    }

    // 2. Verify live prices and stock from database
    const verifiedItems: OrderItem[] = [];
    for (const ci of cartItems) {
      const prod = sqlite.prepare('SELECT * FROM products WHERE productId = ?').get(ci.productId) as Product | undefined;
      if (!prod) throw new Error(`Product "${ci.name}" is no longer available.`);
      if (prod.stockQty < ci.qty) {
        throw new Error(`Insufficient stock for "${prod.name}". Remaining: ${prod.stockQty}.`);
      }
      const lineTotalUsd = Number((prod.priceUsd * ci.qty).toFixed(2));
      verifiedItems.push({
        productId: prod.productId,
        barcode: prod.barcode,
        name: prod.name,
        priceUsd: prod.priceUsd,
        qty: ci.qty,
        lineTotalUsd,
      });
    }

    const subtotalUsd = Number(verifiedItems.reduce((sum, i) => sum + i.lineTotalUsd, 0).toFixed(2));
    const taxUsd = Number((subtotalUsd * TAX_RATE).toFixed(2));
    const totalUsd = Number((subtotalUsd + taxUsd).toFixed(2));

    // 3. Assign shortest-wait open billing counter
    const counters = sqlite
      .prepare("SELECT * FROM billing_counters WHERE status != 'closed' ORDER BY queueLength ASC, avgServiceMinutes ASC")
      .all() as BillingCounter[];
    const chosenCounter = counters[0];
    if (!chosenCounter) {
      throw new Error('No billing counters are currently open. Please contact a store manager.');
    }

    const tokenSeq = (sqlite.prepare('SELECT COUNT(*) as cnt FROM queue_management').get() as { cnt: number }).cnt + 101;
    const tokenId = `Q-${tokenSeq}`;
    const nowDate = new Date();
    const createdAt = nowDate.toISOString();
    const dateStamp = createdAt.slice(0, 10).replace(/-/g, '');
    const randSuffix = crypto.randomBytes(2).toString('hex').toUpperCase();
    const orderId = `SM-${dateStamp}-${randSuffix}`;

    const shoppingDate = nowDate.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
    });
    const shoppingTime = nowDate.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    // 4. Deduct product inventory atomically
    const deductStmt = sqlite.prepare('UPDATE products SET stockQty = stockQty - ?, updatedAt = ? WHERE productId = ?');
    for (const item of verifiedItems) {
      deductStmt.run(item.qty, createdAt, item.productId);
    }

    const newPosition = chosenCounter.queueLength + 1;
    const estimatedWaitMinutes = Math.max(1, newPosition * chosenCounter.avgServiceMinutes);
    const tokenStatus: QueueToken['status'] = newPosition === 1 && !chosenCounter.activeToken ? 'serving' : 'waiting';

    // 5. Update counter + insert queue token
    sqlite
      .prepare('UPDATE billing_counters SET queueLength = queueLength + 1, activeToken = COALESCE(activeToken, ?), status = ? WHERE counterId = ?')
      .run(tokenId, newPosition >= 3 ? 'busy' : 'open', chosenCounter.counterId);

    const queueToken: QueueToken = {
      tokenId,
      orderId,
      userId: params.userId,
      buyerName: buyer.fullName,
      trolleyId: params.trolleyId,
      counterId: chosenCounter.counterId,
      position: newPosition,
      estimatedWaitMinutes,
      status: tokenStatus,
      createdAt,
    };

    sqlite
      .prepare(`
        INSERT INTO queue_management (tokenId, orderId, userId, buyerName, trolleyId, counterId, position, estimatedWaitMinutes, status, createdAt)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        queueToken.tokenId,
        queueToken.orderId,
        queueToken.userId,
        queueToken.buyerName,
        queueToken.trolleyId,
        queueToken.counterId,
        queueToken.position,
        queueToken.estimatedWaitMinutes,
        queueToken.status,
        queueToken.createdAt,
      );

    // 6. Save order & shopping history
    const orderRecord: OrderRecord = {
      orderId,
      idempotencyKey: params.idempotencyKey,
      userId: params.userId,
      buyerName: buyer.fullName,
      trolleyId: params.trolleyId,
      counterId: chosenCounter.counterId,
      queueToken: tokenId,
      items: verifiedItems,
      subtotalUsd,
      taxUsd,
      totalUsd,
      paymentMethod: params.paymentMethod || 'Smart Mall Digital Pay',
      paymentStatus: 'Paid',
      createdAt,
    };

    sqlite
      .prepare(`
        INSERT INTO orders (orderId, idempotencyKey, userId, buyerName, trolleyId, counterId, queueToken, itemsJson, subtotalUsd, taxUsd, totalUsd, paymentMethod, paymentStatus, createdAt)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        orderRecord.orderId,
        orderRecord.idempotencyKey,
        orderRecord.userId,
        orderRecord.buyerName,
        orderRecord.trolleyId,
        orderRecord.counterId,
        orderRecord.queueToken,
        JSON.stringify(orderRecord.items),
        orderRecord.subtotalUsd,
        orderRecord.taxUsd,
        orderRecord.totalUsd,
        orderRecord.paymentMethod,
        orderRecord.paymentStatus,
        orderRecord.createdAt,
      );

    const historyId = `HIST-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const historyEntry: ShoppingHistoryEntry = {
      historyId,
      orderId,
      userId: params.userId,
      shoppingDate,
      shoppingTime,
      items: verifiedItems,
      subtotalUsd,
      taxUsd,
      totalUsd,
      paymentStatus: 'Paid',
      receipt: orderRecord,
      createdAt,
    };

    sqlite
      .prepare(`
        INSERT INTO shopping_history (historyId, orderId, userId, shoppingDate, shoppingTime, itemsJson, subtotalUsd, taxUsd, totalUsd, paymentStatus, receiptJson, createdAt)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        historyEntry.historyId,
        historyEntry.orderId,
        historyEntry.userId,
        historyEntry.shoppingDate,
        historyEntry.shoppingTime,
        JSON.stringify(historyEntry.items),
        historyEntry.subtotalUsd,
        historyEntry.taxUsd,
        historyEntry.totalUsd,
        historyEntry.paymentStatus,
        JSON.stringify(historyEntry.receipt),
        historyEntry.createdAt,
      );

    // 7. Reset trolley cart & sensor weight so shopper can start fresh or dock
    sqlite
      .prepare("UPDATE trolleys SET cartItemsJson = '[]', updatedAt = ? WHERE trolleyId = ?")
      .run(createdAt, params.trolleyId);
    sqlite
      .prepare('UPDATE sensor_status SET weightGrams = 0, expectedWeightGrams = 0, weightSynced = 1, lastHeartbeat = ? WHERE trolleyId = ?')
      .run(createdAt, params.trolleyId);

    return { order: orderRecord, history: historyEntry, queueToken };
  })();
}
