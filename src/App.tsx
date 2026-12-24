import React from 'react';
import { AccessBlockedScreen } from './components/AccessBlockedScreen';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginScreen } from './components/LoginScreen';
import { OfflineIndicator } from './components/PWAInstallButton';
import { ShopWorkspace } from './components/shop/ShopWorkspace';
import { SuperAdminDashboard } from './components/SuperAdminDashboard';
import { ToastProvider } from './components/Toast';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { APP_BRAND } from './lib/constants';

const LoadingScreen: React.FC = () => (
  <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-4 p-4">
    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-900 font-display text-xl font-bold text-white">
      S
    </div>
    <div className="text-center">
      <div className="font-display text-sm font-bold text-slate-900">{APP_BRAND.NAME}</div>
      <div className="mt-1 text-xs text-slate-500">Connecting securely...</div>
    </div>
    <div className="h-1 w-32 overflow-hidden rounded-full bg-slate-200">
      <div className="h-full w-1/2 rounded-full bg-teal-700 animate-pulse" />
    </div>
  </div>
);

const AppRouter: React.FC = () => {
  const { accessState } = useAuth();

  switch (accessState) {
    case 'loading':
      return <LoadingScreen />;
    case 'signed_out':
      return <LoginScreen />;
    case 'super_admin':
      return <SuperAdminDashboard />;
    case 'shop_owner':
      return <ShopWorkspace />;
    case 'unverified_email':
    case 'no_shop_assigned':
    case 'shop_inactive':
    case 'shop_blocked':
    case 'subscription_expired':
      return <AccessBlockedScreen state={accessState} />;
    default:
      return <LoginScreen />;
  }
};

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <AppRouter />
          <OfflineIndicator />
          {/* Dedicated isolated thermal print root */}
          <div id="thermal-print-root" aria-hidden="true" />
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
