import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  activateTrolleyForBuyer,
  assignAvailableTrolleyToBuyer,
  createSession,
  deleteSession,
  getBuyerById,
  getManagerById,
  getSession,
  hashPassword,
  processCheckoutTransaction,
  serializeTrolley,
  sqlite,
  updateTrolleyCartItem,
  verifyPassword,
} from './server/db.ts';
import type { BillingCounter, Product, QueueToken } from './src/types/mall.ts';

dotenv.config();

interface AuthedRequest extends Request {
  authSession?: {
    token: string;
    subjectId: string;
    role: 'buyer' | 'manager';
  };
}

function parseBearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim() || null;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const token = parseBearer(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const session = getSession(token);
  if (!session) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }
  req.authSession = { token, ...session };
  next();
}

function requireBuyer(req: AuthedRequest, res: Response, next: NextFunction) {
  requireAuth(req, res, () => {
    if (req.authSession?.role !== 'buyer') {
      res.status(403).json({ error: 'Buyer account required for this action.' });
      return;
    }
    next();
  });
}

function requireManager(req: AuthedRequest, res: Response, next: NextFunction) {
  requireAuth(req, res, () => {
    if (req.authSession?.role !== 'manager') {
      res.status(403).json({ error: 'Manager authorization required. Access denied.' });
      return;
    }
    next();
  });
}

function sanitizeString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Health & runtime mode check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'smart-mall-api', timestamp: new Date().toISOString() });
});

// ================= AUTHENTICATION ROUTES =================

// Buyer registration
app.post('/api/auth/buyer/register', (req, res) => {
  try {
    const fullName = sanitizeString(req.body?.fullName, 80);
    const mobile = sanitizeString(req.body?.mobile, 24).replace(/\s+/g, '');
    const email = sanitizeString(req.body?.email, 120).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

    if (fullName.length < 2) {
      res.status(400).json({ error: 'Please enter your full name.' });
      return;
    }
    if (!/^[+\d(][\d\-()]{6,22}$/.test(mobile)) {
      res.status(400).json({ error: 'Please enter a valid mobile number.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
      return;
    }
    if (password !== confirmPassword) {
      res.status(400).json({ error: 'Passwords do not match.' });
      return;
    }

    const existing = sqlite
      .prepare('SELECT uid FROM users WHERE email = ? OR mobile = ?')
      .get(email, mobile);
    if (existing) {
      res.status(409).json({ error: 'An account with that email or mobile number already exists.' });
      return;
    }

    const uid = `usr_${crypto.randomBytes(6).toString('hex')}`;
    const createdAt = new Date().toISOString();
    const passwordHash = hashPassword(password);

    sqlite
      .prepare('INSERT INTO users (uid, fullName, mobile, email, passwordHash, role, activeTrolleyId, createdAt) VALUES (?, ?, ?, ?, ?, ?, NULL, ?)')
      .run(uid, fullName, mobile, email, passwordHash, 'buyer', createdAt);

    const assignedTrolley = assignAvailableTrolleyToBuyer(uid);
    const user = getBuyerById(uid);
    const token = createSession(uid, 'buyer');

    res.status(201).json({ token, user, assignedTrolley });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Registration failed.' });
  }
});

// Buyer login (mobile or email + password)
app.post('/api/auth/buyer/login', (req, res) => {
  try {
    const identifier = sanitizeString(req.body?.identifier, 120);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!identifier || !password) {
      res.status(400).json({ error: 'Mobile/email and password are required.' });
      return;
    }

    const normalizedEmail = identifier.toLowerCase();
    const normalizedMobile = identifier.replace(/\s+/g, '');

    const row = sqlite
      .prepare('SELECT * FROM users WHERE email = ? OR mobile = ?')
      .get(normalizedEmail, normalizedMobile) as any;

    if (!row || !verifyPassword(password, row.passwordHash)) {
      res.status(401).json({ error: 'Invalid mobile/email or password.' });
      return;
    }

    const assignedTrolley = assignAvailableTrolleyToBuyer(row.uid);
    const user = getBuyerById(row.uid);
    const token = createSession(row.uid, 'buyer');

    res.json({ token, user, assignedTrolley });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Sign-in failed.' });
  }
});

// Buyer forgot-password recovery (verifies registered email + mobile pair)
app.post('/api/auth/buyer/reset-password', (req, res) => {
  try {
    const email = sanitizeString(req.body?.email, 120).toLowerCase();
    const mobile = sanitizeString(req.body?.mobile, 24).replace(/\s+/g, '');
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!email || !mobile || newPassword.length < 6) {
      res.status(400).json({ error: 'Registered email, mobile number, and a 6+ character password are required.' });
      return;
    }

    const row = sqlite
      .prepare('SELECT uid FROM users WHERE email = ? AND mobile = ?')
      .get(email, mobile) as { uid: string } | undefined;

    if (!row) {
      res.status(404).json({ error: 'No buyer account matches that email and mobile combination.' });
      return;
    }

    const passwordHash = hashPassword(newPassword);
    sqlite.prepare('UPDATE users SET passwordHash = ? WHERE uid = ?').run(passwordHash, row.uid);
    res.json({ ok: true, message: 'Password updated successfully. You can now sign in.' });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Password reset failed.' });
  }
});

// Manager bootstrap status check (first-run setup vs normal sign-in)
app.get('/api/auth/manager/bootstrap-status', (_req, res) => {
  const count = (sqlite.prepare('SELECT COUNT(*) as cnt FROM managers').get() as { cnt: number }).cnt;
  const envPasscode = (process.env.MANAGER_INITIAL_PASSCODE || '').trim();
  res.json({
    initialized: count > 0,
    envConfigured: envPasscode.length > 0,
  });
});

// One-time first-run manager setup (locks itself once claimed or when env passcode is configured)
app.post('/api/auth/manager/bootstrap', (req, res) => {
  try {
    const envPasscode = (process.env.MANAGER_INITIAL_PASSCODE || '').trim();
    const count = (sqlite.prepare('SELECT COUNT(*) as cnt FROM managers').get() as { cnt: number }).cnt;
    if (count > 0 || envPasscode.length > 0) {
      res.status(403).json({ error: 'Manager access has already been initialized. Please sign in.' });
      return;
    }

    const managerId = sanitizeString(req.body?.managerId, 32).toUpperCase();
    const fullName = sanitizeString(req.body?.fullName, 80);
    const department = sanitizeString(req.body?.department, 60) || 'Store Operations';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

    if (!/^[A-Z0-9\-_]{3,24}$/.test(managerId)) {
      res.status(400).json({ error: 'Manager ID must be 3–24 alphanumeric characters (e.g. MGR-001).' });
      return;
    }
    if (fullName.length < 2) {
      res.status(400).json({ error: 'Please enter the manager full name.' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
      return;
    }
    if (password !== confirmPassword) {
      res.status(400).json({ error: 'Passwords do not match.' });
      return;
    }

    const createdAt = new Date().toISOString();
    const passwordHash = hashPassword(password);
    sqlite
      .prepare('INSERT INTO managers (managerId, fullName, department, passwordHash, role, createdAt) VALUES (?, ?, ?, ?, ?, ?)')
      .run(managerId, fullName, department, passwordHash, 'manager', createdAt);

    const manager = getManagerById(managerId);
    const token = createSession(managerId, 'manager');
    res.status(201).json({ token, user: manager });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Manager setup failed.' });
  }
});

// Manager account creation (first-run directly, or authorized by existing manager / env passcode)
app.post('/api/auth/manager/register', (req, res) => {
  try {
    const envPasscode = (process.env.MANAGER_INITIAL_PASSCODE || '').trim();
    const count = (sqlite.prepare('SELECT COUNT(*) as cnt FROM managers').get() as { cnt: number }).cnt;
    const isFirstRun = count === 0 && envPasscode.length === 0;

    if (!isFirstRun) {
      const authManagerId = sanitizeString(req.body?.authorizingManagerId, 32).toUpperCase();
      const authPassword = typeof req.body?.authorizingPassword === 'string' ? req.body.authorizingPassword : '';

      if (!authPassword) {
        res.status(403).json({
          error: 'Existing manager authorization is required to create a new manager account.',
        });
        return;
      }

      const envMatch =
        envPasscode.length > 0 &&
        Buffer.byteLength(authPassword) === Buffer.byteLength(envPasscode) &&
        crypto.timingSafeEqual(Buffer.from(authPassword), Buffer.from(envPasscode));

      const authRow = authManagerId
        ? (sqlite.prepare('SELECT * FROM managers WHERE managerId = ?').get(authManagerId) as any)
        : null;
      const dbMatch = Boolean(authRow && verifyPassword(authPassword, authRow.passwordHash));

      if (!envMatch && !dbMatch) {
        res.status(403).json({
          error: 'Invalid authorizing Manager ID or password. New manager accounts must be approved by an existing manager.',
        });
        return;
      }
    }

    const managerId = sanitizeString(req.body?.managerId, 32).toUpperCase();
    const fullName = sanitizeString(req.body?.fullName, 80);
    const department = sanitizeString(req.body?.department, 60) || 'Store Operations';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

    if (!/^[A-Z0-9\-_]{3,24}$/.test(managerId)) {
      res.status(400).json({ error: 'Manager ID must be 3–24 alphanumeric characters (e.g. MGR-002).' });
      return;
    }
    if (fullName.length < 2) {
      res.status(400).json({ error: 'Please enter the manager full name.' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
      return;
    }
    if (password !== confirmPassword) {
      res.status(400).json({ error: 'Passwords do not match.' });
      return;
    }

    const existing = sqlite.prepare('SELECT managerId FROM managers WHERE managerId = ?').get(managerId);
    if (existing) {
      res.status(409).json({ error: `Manager ID ${managerId} already exists.` });
      return;
    }

    const createdAt = new Date().toISOString();
    const passwordHash = hashPassword(password);
    sqlite
      .prepare('INSERT INTO managers (managerId, fullName, department, passwordHash, role, createdAt) VALUES (?, ?, ?, ?, ?, ?)')
      .run(managerId, fullName, department, passwordHash, 'manager', createdAt);

    const manager = getManagerById(managerId);
    const token = createSession(managerId, 'manager');
    res.status(201).json({ token, user: manager });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Manager registration failed.' });
  }
});

// Manager login (Manager ID + Password)
app.post('/api/auth/manager/login', (req, res) => {
  try {
    const managerId = sanitizeString(req.body?.managerId, 32).toUpperCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!managerId || !password) {
      res.status(400).json({ error: 'Manager ID and password are required.' });
      return;
    }

    const envPasscode = (process.env.MANAGER_INITIAL_PASSCODE || '').trim();
    const row = sqlite.prepare('SELECT * FROM managers WHERE managerId = ?').get(managerId) as any;

    if (envPasscode && password === envPasscode) {
      if (!row) {
        const createdAt = new Date().toISOString();
        sqlite
          .prepare('INSERT INTO managers (managerId, fullName, department, passwordHash, role, createdAt) VALUES (?, ?, ?, ?, ?, ?)')
          .run(managerId, 'Store Manager', 'Operations', hashPassword(password), 'manager', createdAt);
      }
      const manager = getManagerById(managerId);
      const token = createSession(managerId, 'manager');
      res.json({ token, user: manager });
      return;
    }

    if (!row || !verifyPassword(password, row.passwordHash)) {
      res.status(401).json({ error: 'Invalid Manager ID or password.' });
      return;
    }

    const manager = getManagerById(managerId);
    const token = createSession(managerId, 'manager');
    res.json({ token, user: manager });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Manager sign-in failed.' });
  }
});

app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res) => {
  if (req.authSession?.token) {
    deleteSession(req.authSession.token);
  }
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  if (!req.authSession) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  if (req.authSession.role === 'buyer') {
    const user = getBuyerById(req.authSession.subjectId);
    const trolleyRow = user?.activeTrolleyId
      ? (sqlite.prepare('SELECT * FROM trolleys WHERE trolleyId = ?').get(user.activeTrolleyId) as any)
      : null;
    res.json({ user, trolley: trolleyRow ? serializeTrolley(trolleyRow) : null });
    return;
  }
  const user = getManagerById(req.authSession.subjectId);
  res.json({ user, trolley: null });
});

app.patch('/api/auth/profile', requireBuyer, (req: AuthedRequest, res) => {
  try {
    const uid = req.authSession!.subjectId;
    const fullName = sanitizeString(req.body?.fullName, 80);
    const mobile = sanitizeString(req.body?.mobile, 24).replace(/\s+/g, '');
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (fullName.length < 2) {
      res.status(400).json({ error: 'Full name must be at least 2 characters.' });
      return;
    }
    if (!/^[+\d(][\d\-()]{6,22}$/.test(mobile)) {
      res.status(400).json({ error: 'Please enter a valid mobile number.' });
      return;
    }

    const conflict = sqlite
      .prepare('SELECT uid FROM users WHERE mobile = ? AND uid != ?')
      .get(mobile, uid);
    if (conflict) {
      res.status(409).json({ error: 'That mobile number is already registered to another account.' });
      return;
    }

    if (newPassword) {
      if (newPassword.length < 6) {
        res.status(400).json({ error: 'New password must be at least 6 characters.' });
        return;
      }
      sqlite
        .prepare('UPDATE users SET fullName = ?, mobile = ?, passwordHash = ? WHERE uid = ?')
        .run(fullName, mobile, hashPassword(newPassword), uid);
    } else {
      sqlite.prepare('UPDATE users SET fullName = ?, mobile = ? WHERE uid = ?').run(fullName, mobile, uid);
    }

    res.json({ user: getBuyerById(uid) });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Profile update failed.' });
  }
});

// ================= CATALOG & BARCODE ROUTES =================

app.get('/api/products', requireAuth, (req, res) => {
  const q = sanitizeString(req.query.q, 80).toLowerCase();
  const category = sanitizeString(req.query.category, 60);

  let rows = sqlite.prepare('SELECT * FROM products ORDER BY name ASC').all() as Product[];
  if (category && category !== 'All') {
    rows = rows.filter((p) => p.category === category);
  }
  if (q) {
    rows = rows.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q),
    );
  }
  res.json({ products: rows });
});

app.get('/api/products/barcode/:barcode', requireAuth, (req, res) => {
  const barcode = sanitizeString(req.params.barcode, 64);
  if (!barcode) {
    res.status(400).json({ error: 'Barcode is required.' });
    return;
  }
  const product = sqlite.prepare('SELECT * FROM products WHERE barcode = ?').get(barcode) as Product | undefined;
  if (!product) {
    res.status(404).json({ error: `Barcode ${barcode} is not registered in the SMART MALL catalog.`, barcode });
    return;
  }
  res.json({ product });
});

// ================= SMART TROLLEY & SENSOR ROUTES =================

app.get('/api/trolleys', requireAuth, (req: AuthedRequest, res) => {
  const rows = sqlite.prepare('SELECT * FROM trolleys ORDER BY trolleyId ASC').all() as any[];
  const trolleys = rows.map((row) => {
    const serialized = serializeTrolley(row);
    if (req.authSession?.role === 'buyer' && serialized.assignedUserId !== req.authSession.subjectId) {
      return {
        ...serialized,
        assignedUserId: serialized.assignedUserId ? 'occupied' : null,
        cartItems: [],
      };
    }
    return serialized;
  });
  res.json({ trolleys });
});

app.post('/api/trolleys/assign', requireBuyer, (req: AuthedRequest, res) => {
  const trolley = assignAvailableTrolleyToBuyer(req.authSession!.subjectId);
  if (!trolley) {
    res.status(409).json({ error: 'All smart trolleys are currently in use. Please try again shortly.' });
    return;
  }
  res.json({ trolley });
});

app.post('/api/trolleys/activate', requireBuyer, (req: AuthedRequest, res) => {
  try {
    const qrCode = sanitizeString(req.body?.qrCode, 64);
    if (!qrCode) {
      res.status(400).json({ error: 'Trolley QR code or ID is required.' });
      return;
    }
    const trolley = activateTrolleyForBuyer(req.authSession!.subjectId, qrCode);
    const user = getBuyerById(req.authSession!.subjectId);
    res.json({ trolley, user });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to activate trolley.' });
  }
});

app.post('/api/trolleys/release', requireBuyer, (req: AuthedRequest, res) => {
  const uid = req.authSession!.subjectId;
  const now = new Date().toISOString();
  sqlite
    .prepare("UPDATE trolleys SET status = 'available', assignedUserId = NULL, cartItemsJson = '[]', updatedAt = ? WHERE assignedUserId = ?")
    .run(now, uid);
  sqlite.prepare('UPDATE users SET activeTrolleyId = NULL WHERE uid = ?').run(uid);
  res.json({ user: getBuyerById(uid) });
});

app.post('/api/trolleys/cart', requireBuyer, (req: AuthedRequest, res) => {
  try {
    const uid = req.authSession!.subjectId;
    const trolleyId = sanitizeString(req.body?.trolleyId, 32);
    const productId = sanitizeString(req.body?.productId, 64);
    const deltaQty = typeof req.body?.deltaQty === 'number' ? Math.trunc(req.body.deltaQty) : 0;
    const absoluteQty = typeof req.body?.absoluteQty === 'number' ? Math.trunc(req.body.absoluteQty) : undefined;

    if (!trolleyId || !productId) {
      res.status(400).json({ error: 'Trolley ID and Product ID are required.' });
      return;
    }

    const trolley = updateTrolleyCartItem(uid, trolleyId, productId, deltaQty, absoluteQty);
    res.json({ trolley });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update trolley.' });
  }
});

// ================= BILLING, QUEUE & HISTORY ROUTES =================

app.post('/api/checkout', requireBuyer, (req: AuthedRequest, res) => {
  try {
    const uid = req.authSession!.subjectId;
    const trolleyId = sanitizeString(req.body?.trolleyId, 32);
    const idempotencyKey = sanitizeString(req.body?.idempotencyKey, 80);
    const paymentMethod = sanitizeString(req.body?.paymentMethod, 48) || 'Smart Mall Digital Pay';

    if (!trolleyId || !idempotencyKey) {
      res.status(400).json({ error: 'Trolley ID and checkout key are required.' });
      return;
    }

    const result = processCheckoutTransaction({
      userId: uid,
      trolleyId,
      idempotencyKey,
      paymentMethod,
    });

    const trolleyRow = sqlite.prepare('SELECT * FROM trolleys WHERE trolleyId = ?').get(trolleyId) as any;
    res.status(201).json({
      ...result,
      trolley: trolleyRow ? serializeTrolley(trolleyRow) : null,
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Checkout failed.' });
  }
});

app.get('/api/history', requireBuyer, (req: AuthedRequest, res) => {
  const uid = req.authSession!.subjectId;
  const rows = sqlite
    .prepare('SELECT * FROM shopping_history WHERE userId = ? ORDER BY createdAt DESC LIMIT 50')
    .all(uid) as any[];
  const history = rows.map((r) => ({
    historyId: r.historyId,
    orderId: r.orderId,
    userId: r.userId,
    shoppingDate: r.shoppingDate,
    shoppingTime: r.shoppingTime,
    items: JSON.parse(r.itemsJson),
    subtotalUsd: r.subtotalUsd,
    taxUsd: r.taxUsd,
    totalUsd: r.totalUsd,
    paymentStatus: r.paymentStatus,
    receipt: JSON.parse(r.receiptJson),
    createdAt: r.createdAt,
  }));
  res.json({ history });
});

app.get('/api/queue', requireAuth, (req: AuthedRequest, res) => {
  const counters = sqlite.prepare('SELECT * FROM billing_counters ORDER BY counterId ASC').all() as BillingCounter[];
  if (req.authSession?.role === 'manager') {
    const allActiveTokens = sqlite
      .prepare("SELECT * FROM queue_management WHERE status != 'completed' ORDER BY createdAt ASC LIMIT 100")
      .all() as QueueToken[];
    res.json({ counters, myTokens: allActiveTokens, allActiveTokens });
    return;
  }
  const myTokens = sqlite
    .prepare("SELECT * FROM queue_management WHERE userId = ? AND status != 'completed' ORDER BY createdAt DESC LIMIT 20")
    .all(req.authSession!.subjectId) as QueueToken[];
  res.json({ counters, myTokens });
});

// ================= MANAGER-ONLY ROUTES =================

app.post('/api/manager/products', requireManager, (req, res) => {
  try {
    const barcode = sanitizeString(req.body?.barcode, 64);
    const name = sanitizeString(req.body?.name, 120);
    const category = sanitizeString(req.body?.category, 60) || 'General';
    const priceUsd = Number(req.body?.priceUsd);
    const stockQty = Math.trunc(Number(req.body?.stockQty));
    const lowStockThreshold = Math.max(1, Math.trunc(Number(req.body?.lowStockThreshold ?? 8)));
    const weightGrams = Math.max(10, Math.trunc(Number(req.body?.weightGrams ?? 250)));
    const imageUrl = sanitizeString(req.body?.imageUrl, 240);

    if (!barcode || !/^[a-zA-Z0-9\-_]{3,64}$/.test(barcode)) {
      res.status(400).json({ error: 'Valid barcode (3–64 alphanumeric characters) is required.' });
      return;
    }
    if (name.length < 2) {
      res.status(400).json({ error: 'Product name must be at least 2 characters.' });
      return;
    }
    if (!Number.isFinite(priceUsd) || priceUsd <= 0 || priceUsd > 50000) {
      res.status(400).json({ error: 'Price must be a valid positive USD amount.' });
      return;
    }
    if (!Number.isFinite(stockQty) || stockQty < 0 || stockQty > 100000) {
      res.status(400).json({ error: 'Stock quantity must be 0 or greater.' });
      return;
    }

    const dup = sqlite.prepare('SELECT productId FROM products WHERE barcode = ?').get(barcode);
    if (dup) {
      res.status(409).json({ error: `Barcode ${barcode} is already registered to another product.` });
      return;
    }

    const productId = `prod-${crypto.randomBytes(4).toString('hex')}`;
    const updatedAt = new Date().toISOString();

    sqlite
      .prepare(`
        INSERT INTO products (productId, barcode, name, category, priceUsd, weightGrams, stockQty, lowStockThreshold, imageUrl, updatedAt)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(productId, barcode, name, category, Number(priceUsd.toFixed(2)), weightGrams, stockQty, lowStockThreshold, imageUrl, updatedAt);

    const product = sqlite.prepare('SELECT * FROM products WHERE productId = ?').get(productId) as Product;
    res.status(201).json({ product });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to create product.' });
  }
});

app.patch('/api/manager/products/:productId', requireManager, (req, res) => {
  try {
    const productId = sanitizeString(req.params.productId, 64);
    const existing = sqlite.prepare('SELECT * FROM products WHERE productId = ?').get(productId) as Product | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const barcode = req.body?.barcode !== undefined ? sanitizeString(req.body.barcode, 64) : existing.barcode;
    const name = req.body?.name !== undefined ? sanitizeString(req.body.name, 120) : existing.name;
    const category = req.body?.category !== undefined ? sanitizeString(req.body.category, 60) : existing.category;
    const priceUsd = req.body?.priceUsd !== undefined ? Number(req.body.priceUsd) : existing.priceUsd;
    const stockQty = req.body?.stockQty !== undefined ? Math.trunc(Number(req.body.stockQty)) : existing.stockQty;
    const lowStockThreshold =
      req.body?.lowStockThreshold !== undefined ? Math.max(1, Math.trunc(Number(req.body.lowStockThreshold))) : existing.lowStockThreshold;
    const weightGrams =
      req.body?.weightGrams !== undefined ? Math.max(10, Math.trunc(Number(req.body.weightGrams))) : existing.weightGrams;

    if (!barcode || name.length < 2 || !Number.isFinite(priceUsd) || priceUsd <= 0 || !Number.isFinite(stockQty) || stockQty < 0) {
      res.status(400).json({ error: 'Invalid product fields provided.' });
      return;
    }

    const conflict = sqlite.prepare('SELECT productId FROM products WHERE barcode = ? AND productId != ?').get(barcode, productId);
    if (conflict) {
      res.status(409).json({ error: `Barcode ${barcode} belongs to another product.` });
      return;
    }

    const updatedAt = new Date().toISOString();
    sqlite
      .prepare(`
        UPDATE products
        SET barcode = ?, name = ?, category = ?, priceUsd = ?, weightGrams = ?, stockQty = ?, lowStockThreshold = ?, updatedAt = ?
        WHERE productId = ?
      `)
      .run(barcode, name, category, Number(priceUsd.toFixed(2)), weightGrams, stockQty, lowStockThreshold, updatedAt, productId);

    const product = sqlite.prepare('SELECT * FROM products WHERE productId = ?').get(productId) as Product;
    res.json({ product });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update product.' });
  }
});

app.delete('/api/manager/products/:productId', requireManager, (req, res) => {
  const productId = sanitizeString(req.params.productId, 64);
  const result = sqlite.prepare('DELETE FROM products WHERE productId = ?').run(productId);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  res.json({ ok: true });
});

app.get('/api/manager/orders', requireManager, (_req, res) => {
  const rows = sqlite.prepare('SELECT * FROM orders ORDER BY createdAt DESC LIMIT 100').all() as any[];
  const orders = rows.map((r) => ({
    ...r,
    items: JSON.parse(r.itemsJson),
  }));
  res.json({ orders });
});

app.get('/api/manager/trolleys', requireManager, (_req, res) => {
  const rows = sqlite.prepare('SELECT * FROM trolleys ORDER BY trolleyId ASC').all() as any[];
  res.json({ trolleys: rows.map(serializeTrolley) });
});

app.patch('/api/manager/trolleys/:trolleyId/sensor', requireManager, (req, res) => {
  const trolleyId = sanitizeString(req.params.trolleyId, 32);
  const existing = sqlite.prepare('SELECT * FROM trolleys WHERE trolleyId = ?').get(trolleyId) as any;
  if (!existing) {
    res.status(404).json({ error: 'Trolley not found.' });
    return;
  }

  const now = new Date().toISOString();
  const status = req.body?.status;
  if (status && ['available', 'maintenance'].includes(status)) {
    sqlite
      .prepare('UPDATE trolleys SET status = ?, assignedUserId = NULL, cartItemsJson = ?, updatedAt = ? WHERE trolleyId = ?')
      .run(status, '[]', now, trolleyId);
  }

  const wheelLockState = req.body?.wheelLockState;
  if (wheelLockState && ['locked', 'unlocked'].includes(wheelLockState)) {
    sqlite.prepare('UPDATE sensor_status SET wheelLockState = ?, lastHeartbeat = ? WHERE trolleyId = ?').run(wheelLockState, now, trolleyId);
  }

  if (req.body?.calibrate === true) {
    sqlite.prepare('UPDATE sensor_status SET weightSynced = 1, lastHeartbeat = ? WHERE trolleyId = ?').run(now, trolleyId);
  }

  const updated = sqlite.prepare('SELECT * FROM trolleys WHERE trolleyId = ?').get(trolleyId) as any;
  res.json({ trolley: serializeTrolley(updated) });
});

app.patch('/api/manager/counters/:counterId', requireManager, (req, res) => {
  const counterId = sanitizeString(req.params.counterId, 32);
  const counter = sqlite.prepare('SELECT * FROM billing_counters WHERE counterId = ?').get(counterId) as BillingCounter | undefined;
  if (!counter) {
    res.status(404).json({ error: 'Billing counter not found.' });
    return;
  }

  const status = req.body?.status;
  if (status && ['open', 'busy', 'closed'].includes(status)) {
    sqlite.prepare('UPDATE billing_counters SET status = ? WHERE counterId = ?').run(status, counterId);
  }

  if (req.body?.advanceQueue === true) {
    sqlite.transaction(() => {
      if (counter.activeToken) {
        sqlite.prepare("UPDATE queue_management SET status = 'completed', position = 0, estimatedWaitMinutes = 0 WHERE tokenId = ?").run(counter.activeToken);
      }
      const waiting = sqlite
        .prepare("SELECT * FROM queue_management WHERE counterId = ? AND status = 'waiting' ORDER BY createdAt ASC")
        .all(counterId) as QueueToken[];

      if (waiting.length > 0) {
        const nextToken = waiting[0];
        sqlite.prepare("UPDATE queue_management SET status = 'serving', position = 1, estimatedWaitMinutes = 1 WHERE tokenId = ?").run(nextToken.tokenId);
        waiting.slice(1).forEach((t, idx) => {
          const pos = idx + 2;
          sqlite.prepare('UPDATE queue_management SET position = ?, estimatedWaitMinutes = ? WHERE tokenId = ?').run(pos, pos * counter.avgServiceMinutes, t.tokenId);
        });
        sqlite
          .prepare('UPDATE billing_counters SET activeToken = ?, queueLength = ?, status = ? WHERE counterId = ?')
          .run(nextToken.tokenId, waiting.length, waiting.length >= 3 ? 'busy' : 'open', counterId);
      } else {
        sqlite
          .prepare("UPDATE billing_counters SET activeToken = NULL, queueLength = 0, status = 'open' WHERE counterId = ?")
          .run(counterId);
      }
    })();
  }

  const updated = sqlite.prepare('SELECT * FROM billing_counters WHERE counterId = ?').get(counterId);
  res.json({ counter: updated });
});

app.get('/api/manager/accounts', requireManager, (_req, res) => {
  const managers = sqlite
    .prepare('SELECT managerId, fullName, department, role, createdAt FROM managers ORDER BY createdAt ASC')
    .all();
  res.json({ managers });
});

app.post('/api/manager/accounts', requireManager, (req, res) => {
  try {
    const managerId = sanitizeString(req.body?.managerId, 32).toUpperCase();
    const fullName = sanitizeString(req.body?.fullName, 80);
    const department = sanitizeString(req.body?.department, 60) || 'Store Operations';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

    if (!/^[A-Z0-9\-_]{3,24}$/.test(managerId)) {
      res.status(400).json({ error: 'Manager ID must be 3–24 alphanumeric characters (e.g. MGR-002).' });
      return;
    }
    if (fullName.length < 2) {
      res.status(400).json({ error: 'Please enter the manager full name.' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
      return;
    }
    if (password !== confirmPassword) {
      res.status(400).json({ error: 'Passwords do not match.' });
      return;
    }

    const existing = sqlite.prepare('SELECT managerId FROM managers WHERE managerId = ?').get(managerId);
    if (existing) {
      res.status(409).json({ error: `Manager ID ${managerId} already exists.` });
      return;
    }

    const createdAt = new Date().toISOString();
    const passwordHash = hashPassword(password);
    sqlite
      .prepare('INSERT INTO managers (managerId, fullName, department, passwordHash, role, createdAt) VALUES (?, ?, ?, ?, ?, ?)')
      .run(managerId, fullName, department, passwordHash, 'manager', createdAt);

    const manager = getManagerById(managerId);
    res.status(201).json({ manager });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to create manager account.' });
  }
});

// ================= VITE / STATIC SERVING =================

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

async function startServer() {
  const isRunningTsx = process.execArgv.some((arg) => arg.includes('tsx'));
  const distDir = path.resolve(process.cwd(), 'dist');
  const distIndex = path.join(distDir, 'index.html');
  const isProd =
    process.env.NODE_ENV === 'production' ||
    process.env.npm_lifecycle_event === 'start' ||
    (!isRunningTsx && fs.existsSync(distIndex));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      if (fs.existsSync(distIndex)) {
        res.sendFile(distIndex);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`SMART MALL server running at http://0.0.0.0:${port} (${isProd ? 'production' : 'development'})`);
  });
}

startServer();
