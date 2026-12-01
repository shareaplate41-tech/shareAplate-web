import React, { useState, useMemo, useCallback, Suspense, lazy } from 'react';
import { CheckCircle2, AlertTriangle, Info, XCircle } from 'lucide-react';
import { FoodBridgeProvider, useFoodBridgeStore } from './store/useFoodBridgeStore.jsx';
import { Navbar } from './components/layout/Navbar.jsx';
import { NotificationDrawer } from './components/layout/NotificationDrawer.jsx';
import { LandingPage } from './components/landing/LandingPage.jsx';
import { HotelDashboard } from './components/hotel/HotelDashboard.jsx';
import { NgoDashboard } from './components/ngo/NgoDashboard.jsx';
import { ScenarioGuideDrawer } from './components/scenario/ScenarioGuideDrawer.jsx';
import { filterNotificationsForView } from './engine/notificationEngine.js';

const AdminDashboard = lazy(() =>
  import('./components/admin/AdminDashboard.jsx').then((m) => ({
    default: m.AdminDashboard,
  }))
);

function FoodBridgeShell() {
  const store = useFoodBridgeStore();
  const [activeView, setActiveView] = useState('landing');
  const [selectedHotelId, setSelectedHotelId] = useState('hotel-a');
  const [selectedNgoId, setSelectedNgoId] = useState('ngo-a');
  const [showNotifications, setShowNotifications] = useState(false);
  const [showScenarioGuide, setShowScenarioGuide] = useState(false);
  const [toasts, setToasts] = useState([]);

  const showToast = useCallback((message, type = 'info') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    setToasts((prev) => [...prev.slice(-2), { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5200);
  }, []);

  const currentRoleForNotifs =
    activeView === 'hotel' ? 'hotel' : activeView === 'ngo' ? 'ngo' : 'admin';
  const currentEntityForNotifs =
    activeView === 'hotel'
      ? selectedHotelId
      : activeView === 'ngo'
      ? selectedNgoId
      : null;

  const visibleNotifications = useMemo(
    () =>
      filterNotificationsForView(
        store.state.notifications,
        currentRoleForNotifs,
        currentEntityForNotifs
      ),
    [store.state.notifications, currentRoleForNotifs, currentEntityForNotifs]
  );

  const unreadCount = useMemo(
    () => visibleNotifications.filter((n) => !n.read).length,
    [visibleNotifications]
  );

  const handleNavigate = (view, opts = {}) => {
    if (opts.hotelId) setSelectedHotelId(opts.hotelId);
    if (opts.ngoId) setSelectedNgoId(opts.ngoId);
    setActiveView(view);
  };

  const handleLaunchScenarioA = () => {
    setSelectedHotelId('hotel-a');
    setActiveView('hotel');
    setShowScenarioGuide(true);
    showToast(
      'Opened Hotel A with Guided 10-Step Demo. Click "Execute Next Step" or run actions manually!',
      'info'
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <Navbar
        activeView={activeView}
        setActiveView={setActiveView}
        simTimeStr={store.simTimeStr}
        unreadCount={unreadCount}
        onOpenNotifications={() => setShowNotifications(true)}
        onAdvanceTime={(mins) => {
          store.advanceSimulationTime(mins);
          showToast(
            `Simulation clock advanced +${mins} mins. Reminders & deadline rules executed.`,
            'info'
          );
        }}
        onToggleScenarioGuide={() => setShowScenarioGuide((v) => !v)}
        showScenarioGuide={showScenarioGuide}
        onResetDemo={() => {
          store.resetToSeed();
          setSelectedHotelId('hotel-a');
          setSelectedNgoId('ngo-a');
          showToast('Demo state reset to initial seeded dataset.', 'info');
        }}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {activeView === 'landing' && (
          <LandingPage
            state={store.state}
            onSelectView={setActiveView}
            onOpenScenarioGuide={() => setShowScenarioGuide(true)}
            onLaunchScenarioAQuick={handleLaunchScenarioA}
          />
        )}

        {activeView === 'hotel' && (
          <HotelDashboard
            store={store}
            selectedHotelId={selectedHotelId}
            setSelectedHotelId={setSelectedHotelId}
            onToast={showToast}
          />
        )}

        {activeView === 'ngo' && (
          <NgoDashboard
            store={store}
            selectedNgoId={selectedNgoId}
            setSelectedNgoId={setSelectedNgoId}
            onToast={showToast}
          />
        )}

        {activeView === 'admin' && (
          <Suspense
            fallback={
              <div className="p-8 text-center text-sm text-slate-500">
                Loading Admin Control Tower & Analytics...
              </div>
            }
          >
            <AdminDashboard store={store} />
          </Suspense>
        )}
      </main>

      <NotificationDrawer
        open={showNotifications}
        onClose={() => setShowNotifications(false)}
        notifications={visibleNotifications}
        onMarkRead={store.markNotificationRead}
        onMarkAllRead={() =>
          store.markAllNotificationsRead(currentRoleForNotifs, currentEntityForNotifs)
        }
        roleLabel={
          activeView === 'hotel'
            ? 'Hotel'
            : activeView === 'ngo'
            ? 'NGO'
            : 'All Platform'
        }
      />

      <ScenarioGuideDrawer
        open={showScenarioGuide}
        onClose={() => setShowScenarioGuide(false)}
        store={store}
        onNavigate={handleNavigate}
        onToast={showToast}
      />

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
