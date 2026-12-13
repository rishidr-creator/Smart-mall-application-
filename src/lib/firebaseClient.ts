import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore, type Firestore } from 'firebase/firestore';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedDb: Firestore | null = null;

export function getFirebaseEnvConfig() {
  const apiKey = (import.meta.env.VITE_FIREBASE_API_KEY as string | undefined)?.trim() || '';
  const authDomain = (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined)?.trim() || '';
  const projectId = (import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined)?.trim() || '';
  const storageBucket = (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined)?.trim() || '';
  const messagingSenderId = (import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined)?.trim() || '';
  const appId = (import.meta.env.VITE_FIREBASE_APP_ID as string | undefined)?.trim() || '';
  const databaseId = (import.meta.env.VITE_FIREBASE_DATABASE_ID as string | undefined)?.trim() || '(default)';

  return { apiKey, authDomain, projectId, storageBucket, messagingSenderId, appId, databaseId };
}

function isRealValue(val: string): boolean {
  if (!val) return false;
  const upper = val.toUpperCase();
  return !upper.startsWith('MY_') && !upper.includes('YOUR_') && !upper.includes('EXAMPLE');
}

export function isFirebaseConfigured(): boolean {
  const cfg = getFirebaseEnvConfig();
  return isRealValue(cfg.apiKey) && isRealValue(cfg.projectId) && isRealValue(cfg.appId);
}

export function initFirebaseServices(): { app: FirebaseApp; auth: Auth; db: Firestore } | null {
  if (!isFirebaseConfigured()) return null;
  if (cachedApp && cachedAuth && cachedDb) {
    return { app: cachedApp, auth: cachedAuth, db: cachedDb };
  }

  const cfg = getFirebaseEnvConfig();
  cachedApp = initializeApp({
    apiKey: cfg.apiKey,
    authDomain: cfg.authDomain || `${cfg.projectId}.firebaseapp.com`,
    projectId: cfg.projectId,
    storageBucket: cfg.storageBucket || `${cfg.projectId}.appspot.com`,
    messagingSenderId: cfg.messagingSenderId,
    appId: cfg.appId,
  });
  cachedAuth = getAuth(cachedApp);
  cachedDb = getFirestore(cachedApp, cfg.databaseId);
  return { app: cachedApp, auth: cachedAuth, db: cachedDb };
}

export async function testFirebaseConnection(): Promise<boolean> {
  const services = initFirebaseServices();
  if (!services) return false;
  try {
    await getDocFromServer(doc(services.db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firebase Firestore is offline or not yet provisioned; using Express + SQLite live store.');
    }
    return false;
  }
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const services = initFirebaseServices();
  const currentUser = services?.auth.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: currentUser?.uid,
      email: currentUser?.email,
      emailVerified: currentUser?.emailVerified,
      isAnonymous: currentUser?.isAnonymous,
      tenantId: currentUser?.tenantId,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
