import { useState } from 'react';
import { BuyerDashboard } from './components/BuyerDashboard';
import { LandingSplashPage, type EntryAuthIntent } from './components/LandingSplashPage';
import { ManagerDashboard } from './components/ManagerDashboard';
import { TrolleyActivationGate } from './components/TrolleyActivationGate';
import { WelcomeAuthPage, type AuthPanel } from './components/WelcomeAuthPage';
import { mallApi } from './services/mallApi';
import type { BuyerUser, ManagerUser, Trolley } from './types/mall';

export default function App() {
  const [showLanding, setShowLanding] = useState(true);
  const [authPanelIntent, setAuthPanelIntent] = useState<AuthPanel>('buyer-login');
  const [sessionState, setSessionState] = useState<
    | { kind: 'anonymous' }
    | { kind: 'buyer'; user: BuyerUser; trolley: Trolley | null }
    | { kind: 'manager'; user: ManagerUser }
  >({ kind: 'anonymous' });

  async function handleLogout() {
    await mallApi.logout();
    setSessionState({ kind: 'anonymous' });
    setShowLanding(true);
  }

  function handleContinueFromLanding(intent: EntryAuthIntent = 'buyer-login') {
    setAuthPanelIntent(intent);
    setShowLanding(false);
  }

  if (sessionState.kind === 'anonymous') {
    if (showLanding) {
      return <LandingSplashPage onContinue={handleContinueFromLanding} />;
    }
    return (
      <WelcomeAuthPage
        initialPanel={authPanelIntent}
        onBackToLanding={() => setShowLanding(true)}
        onBuyerAuthenticated={(user, assignedTrolley) =>
          setSessionState({ kind: 'buyer', user, trolley: assignedTrolley })
        }
        onManagerAuthenticated={(manager) =>
          setSessionState({ kind: 'manager', user: manager })
        }
      />
    );
  }

  if (sessionState.kind === 'manager') {
    return (
      <ManagerDashboard
        manager={sessionState.user}
        onLogout={() => void handleLogout()}
      />
    );
  }

  // Buyer flow: enforce Smart Trolley QR activation gate until trolley status === 'active'
  if (!sessionState.trolley || sessionState.trolley.status !== 'active') {
    return (
      <TrolleyActivationGate
        buyer={sessionState.user}
        reservedTrolley={sessionState.trolley}
        onActivated={(activatedTrolley, updatedUser) =>
          setSessionState({ kind: 'buyer', user: updatedUser, trolley: activatedTrolley })
        }
        onLogout={() => void handleLogout()}
      />
    );
  }

  return (
    <BuyerDashboard
      buyer={sessionState.user}
      initialTrolley={sessionState.trolley}
      onUserUpdated={(updatedUser) =>
        setSessionState((prev) =>
          prev.kind === 'buyer' ? { ...prev, user: updatedUser } : prev,
        )
      }
      onTrolleyReleased={() =>
        setSessionState((prev) =>
          prev.kind === 'buyer' ? { ...prev, trolley: null } : prev,
        )
      }
      onLogout={() => void handleLogout()}
    />
  );
}
