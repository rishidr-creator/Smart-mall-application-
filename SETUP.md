# SMART MALL — Setup & Deployment Guide

## 1. Local / Preview Runtime (Ready Out-of-the-Box)

1. Install dependencies:
   ```bash
   npm install
   ```
2. Start the full-stack Express + Vite server on port `3000`:
   ```bash
   npm run dev
   ```
3. On first visit to the **Manager** portal, complete the one-time **First-Run Manager Setup** form (or set `MANAGER_INITIAL_PASSCODE` in your environment secrets) to claim your Manager ID and password.

## 2. Connecting Your Own Firebase Project (Optional)

SMART MALL includes `firebase-blueprint.json`, `firestore.rules`, and `src/lib/firebaseClient.ts` ready for your own Firebase project:

1. In the Firebase Console, enable **Cloud Firestore** and **Authentication (Email/Password)**.
2. Deploy the security rules from `firestore.rules`:
   ```bash
   firebase deploy --only firestore:rules
   ```
3. Add your Firebase Web App credentials in your environment or AI Studio Secrets panel (matching `.env.example`):
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_STORAGE_BUCKET`
   - `VITE_FIREBASE_MESSAGING_SENDER_ID`
   - `VITE_FIREBASE_APP_ID`
   - `VITE_FIREBASE_DATABASE_ID`

## 3. Production Build

```bash
npm run build
NODE_ENV=production npm start
```
