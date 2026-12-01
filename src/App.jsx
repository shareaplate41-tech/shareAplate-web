import React, { useState, useMemo, useCallback, Suspense, lazy } from 'react';
import { CheckCircle2, AlertTriangle, Info, XCircle } from 'lucide-react';
import { FoodBridgeProvider, useFoodBridgeStore } from './store/useFoodBridgeStore.jsx';
import { Navbar } from './components/layout/Navbar.jsx';
import { NotificationDrawer } from './components/layout/NotificationDrawer.jsx';
import { LandingPage } from './components/landing/LandingPage.jsx';
import { HotelDashboard } from './components/hotel/HotelDashboard.jsx';
import { NgoDashboard } from './components/ngo/NgoDashboard.jsx';
import { AuthModal } from './components/auth/AuthModal.jsx';
import { AssistantWidget } from './components/chat/AssistantWidget.jsx';
import { filterNotificationsForView } from './engine/notificationEngine.js';

const AdminDashboard = lazy(() =>
  import('./components/admin/AdminDashboard.jsx').then((m) => ({
    default: m.AdminDashboard,
  }))
);

function FoodBridgeShell() {
  const store = useFoodBridgeStore();
  const { user, authLoading } = store;

  const [authModal, setAuthModal] = useState({
    open: false,
    mode: 'login',
    roleHint: 'hotel',
  });
  const [showNotifications, setShowNotifications] = useState(false);
  const [toasts, setToasts] = useState([]);

  const showToast = useCallback((message, type = 'info') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    setToasts((prev) => [...prev.slice(-2), { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5200);
  }, []);

  const visibleNotifications = useMemo(() => {
    if (!user) return [];
    return filterNotificationsForView(
      store.state.notifications,
      user.role,
      user.entityId || null
    );
  }, [store.state.notifications, user]);

  const unreadCount = useMemo(
    () => visibleNotifications.filter((n) => !n.read).length,
    [visibleNotifications]
  );

  const openAuth = (mode = 'login', roleHint = 'hotel') => {
    setAuthModal({ open: true, mode, roleHint });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <Navbar
        user={user}
        simTimeStr={store.simTimeStr}
        unreadCount={unreadCount}
        onOpenNotifications={() => setShowNotifications(true)}
        onOpenAuth={openAuth}
        onLogout={() => {
          store.logout();
          setShowNotifications(false);
          showToast('Signed out cleanly.', 'info');
        }}
        onAdvanceTime={async (mins) => {
          await store.advanceSimulationTime(mins);
          showToast(
            `Platform clock advanced +${mins} mins. Reminders & deadline rules executed.`,
            'info'
          );
        }}
        onResetDemo={async () => {
          await store.resetToSeed();
          showToast('Platform data reset to initial seeded dataset.', 'info');
        }}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {authLoading ? (
          <div className="p-12 text-center text-sm text-slate-500">
            Restoring your ShareAplate session...
          </div>
        ) : !user ? (
          <LandingPage
            publicStats={store.publicStats}
            onOpenAuth={openAuth}
          />
        ) : user.role === 'hotel' ? (
          <HotelDashboard
            store={store}
            selectedHotelId={user.entityId}
            onToast={showToast}
          />
        ) : user.role === 'ngo' ? (
          <NgoDashboard
            store={store}
            selectedNgoId={user.entityId}
            onToast={showToast}
          />
        ) : (
          <Suspense
            fallback={
              <div className="p-8 text-center text-sm text-slate-500">
                Loading Admin Control Tower &amp; Analytics...
              </div>
            }
          >
            <AdminDashboard store={store} onToast={showToast} />
          </Suspense>
        )}
      </main>

      {user && (
        <NotificationDrawer
          open={showNotifications}
          onClose={() => setShowNotifications(false)}
          notifications={visibleNotifications}
          onMarkRead={store.markNotificationRead}
          onMarkAllRead={() => store.markAllNotificationsRead()}
          roleLabel={
            user.role === 'hotel'
              ? 'Hotel'
              : user.role === 'ngo'
              ? 'NGO'
              : 'All Platform'
          }
        />
      )}

      <AuthModal
        open={authModal.open}
        onClose={() => setAuthModal((prev) => ({ ...prev, open: false }))}
        initialMode={authModal.mode}
        initialRoleHint={authModal.roleHint}
        store={store}
        onToast={showToast}
      />

      <AssistantWidget store={store} onToast={showToast} />

      {/* Toast Container */}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
        {toasts.map((t) => {
          const styles = {
            success: 'bg-emerald-900 text-white border-emerald-700',
            warning: 'bg-amber-900 text-white border-amber-700',
            danger: 'bg-rose-900 text-white border-rose-700',
            info: 'bg-slate-900 text-white border-slate-700',
          };
          const Icon =
            t.type === 'success'
              ? CheckCircle2
              : t.type === 'warning'
              ? AlertTriangle
              : t.type === 'danger'
              ? XCircle
              : Info;
          return (
            <div
              key={t.id}
              className={`pointer-events-auto flex items-start gap-2.5 p-3.5 rounded-xl border shadow-lg text-xs font-medium ${
                styles[t.type] || styles.info
              }`}
            >
              <Icon className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{t.message}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <FoodBridgeProvider>
      <FoodBridgeShell />
    </FoodBridgeProvider>
  );
}
