import React, { useEffect, useState } from 'react';
import { Trip, Language, User, VehicleInspectionLog } from './types';
import { AuthProvider, useAuth } from './components/AuthContext';
import Login from './components/Login';
import ResetPassword from './components/ResetPassword';
import Dashboard from './components/Dashboard';
import TripForm from './components/TripForm';
import TripInvoiceList from './components/TripInvoiceList';
import InspectionDashboard from './components/InspectionDashboard';
import VehicleInspectionForm from './components/VehicleInspectionForm';
import FeedbackPage from './components/FeedbackPage';
import DriverVatDashboard from './components/DriverVatDashboard';
import SubscriptionAdminPage from './components/SubscriptionAdminPage';
import DriverReportPage from './components/DriverReportPage';
import StaffScanPage from './components/StaffScanPage';
import VehicleScanPage from './components/VehicleScanPage';
import DriverExpensesPage from './components/DriverExpensesPage';
import ExpenseApprovalsPage from './components/ExpenseApprovalsPage';
import DiagnosticsPage from './components/DiagnosticsPage';
import ProtectedRoute from './components/ProtectedRoute';
import { Layout } from './components/Layout';
import PaymentStatusGate from './components/PaymentStatusGate';
import { FrappeClient } from './services/frappe';
import BackendHealthAgent from './components/BackendHealthAgent';
import { saudiTodayKey } from './services/time';

type ActiveModule = 'trip' | 'trip_invoice' | 'inspection' | 'driver_vat' | 'subscription_admin' | 'diagnostics' | 'expense_demo' | 'feedback' | 'driver_report' | 'staff_scan' | 'vehicle_scan' | 'driver_expenses' | 'expense_approvals';
type CurrentView = 'dashboard' | 'create' | 'edit';
type NavigationTarget = CurrentView | ActiveModule | 'home' | 'trips' | 'trip_invoices' | 'inspections' | 'subscriptions';

function moduleFromPath(pathname: string): ActiveModule {
  if (pathname === '/dashboard/driver-vat') return 'driver_vat';
  if (pathname === '/admin/subscriptions') return 'subscription_admin';
  if (pathname === '/admin/diagnostics') return 'diagnostics';
  if (pathname === '/admin/driver-report') return 'driver_report';
  if (pathname === '/admin/staff-scan') return 'staff_scan';
  if (pathname === '/admin/vehicle-scan') return 'vehicle_scan';
  if (pathname === '/driver-expenses') return 'driver_expenses';
  if (pathname === '/admin/expense-approvals') return 'expense_approvals';
  if (pathname === '/expenses/demo') return 'driver_expenses';
  if (pathname === '/feedback') return 'feedback';
  if (pathname.startsWith('/trip-invoices')) return 'trip_invoice';
  if (pathname.startsWith('/inspections')) return 'inspection';
  return 'trip';
}

function moduleToPath(module: ActiveModule): string {
  switch (module) {
    case 'driver_vat': return '/dashboard/driver-vat';
    case 'subscription_admin': return '/admin/subscriptions';
    case 'diagnostics': return '/admin/diagnostics';
    case 'driver_report': return '/admin/driver-report';
    case 'staff_scan': return '/admin/staff-scan';
    case 'vehicle_scan': return '/admin/vehicle-scan';
    case 'driver_expenses': return '/driver-expenses';
    case 'expense_approvals': return '/admin/expense-approvals';
    case 'expense_demo': return '/expenses/demo';
    case 'feedback': return '/feedback';
    case 'trip_invoice': return '/trip-invoices';
    case 'inspection': return '/inspections';
    default: return '/trips';
  }
}

function AppContent() {
  const { user, loading, logout, refresh, continueOffline } = useAuth();
  const [activeModule, setActiveModule] = useState<ActiveModule>(() => moduleFromPath(window.location.pathname));
  const [currentView, setCurrentView] = useState<CurrentView>('dashboard');
  const [selectedTrip, setSelectedTrip] = useState<Partial<Trip> | null>(null);
  const [selectedInspection, setSelectedInspection] = useState<Partial<VehicleInspectionLog> | null>(null);
  const [lang, setLang] = useState<Language>('en');
  const [paymentStatus, setPaymentStatus] = useState<any>(null);
  const isAdmin = user?.user === 'Administrator' || user?.username === 'Administrator' || user?.roles?.includes('Administrator') || user?.roles?.includes('System Manager');
  // DISABLED (temporarily): soft notice shown to unpaid drivers on every click.
  // const [softNotice, setSoftNotice] = useState<string | null>(null);
  // useEffect(() => {
  //   if (!paymentStatus?.unpaid || !paymentStatus?.notice) return;
  //   const onAnyClick = () => {
  //     setSoftNotice(paymentStatus.notice);
  //     window.setTimeout(() => setSoftNotice(null), 3500);
  //   };
  //   document.addEventListener('click', onAnyClick, true);
  //   return () => document.removeEventListener('click', onAnyClick, true);
  // }, [paymentStatus]);

  useEffect(() => {
    const savedLang = localStorage.getItem('app_lang') as Language;
    if (savedLang) setLang(savedLang);

    const handlePopState = () => {
      setActiveModule(moduleFromPath(window.location.pathname));
      setCurrentView('dashboard');
      setSelectedTrip(null);
      setSelectedInspection(null);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    if (!user || isAdmin) {
      setPaymentStatus(null);
      return;
    }

    let cancelled = false;
    FrappeClient.getPaymentStatus()
      .then((status) => {
        if (!cancelled) setPaymentStatus(status);
      })
      .catch((err) => {
        console.error('Payment status failed', err);
      });
    return () => { cancelled = true; };
  }, [user, isAdmin]);

  const syncPath = (module: ActiveModule) => {
    const nextPath = moduleToPath(module);
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
  };

  const handleLogin = async (userData: User) => {
    if (!navigator.onLine) {
      await continueOffline();
      return;
    }
    try {
      await refresh();
    } catch {
      await continueOffline();
    }
  };

  const handleLogout = () => {
    setPaymentStatus(null);
    logout();
  };

  const handleLangChange = (newLang: Language) => {
    setLang(newLang);
    localStorage.setItem('app_lang', newLang);
  };

  const activateModule = (module: ActiveModule) => {
    setActiveModule(module);
    setCurrentView('dashboard');
    setSelectedTrip(null);
    setSelectedInspection(null);
    syncPath(module);
  };

  const startNewTrip = (initialData?: Partial<Trip>) => {
    setSelectedTrip(initialData || { trip_status: 'Scheduled', passengers: [] });
    setSelectedInspection(null);
    setActiveModule('trip');
    setCurrentView('create');
    syncPath('trip');
  };

  const startNewInspection = (initialData?: Partial<VehicleInspectionLog>) => {
    setSelectedInspection(initialData || {
      naming_series: 'VIL-.YYYY.-.#####',
      inspection_date: saudiTodayKey(),
      auto_fill_checklist: 1,
      items: [],
    });
    setSelectedTrip(null);
    setActiveModule('inspection');
    setCurrentView('create');
    syncPath('inspection');
  };

  const handleNavigate = (view: NavigationTarget) => {
    if (view === 'home') {
      setActiveModule('trip');
      setCurrentView('dashboard');
      setSelectedTrip(null);
      setSelectedInspection(null);
      if (window.location.pathname !== '/') {
        window.history.pushState({}, '', '/');
      }
      return;
    }
    if (view === 'trips') { activateModule('trip'); return; }
    if (view === 'trip_invoices') { activateModule('trip_invoice'); return; }
    if (view === 'inspections') { activateModule('inspection'); return; }
    if (view === 'subscriptions') { if (isAdmin) activateModule('subscription_admin'); return; }
    if (view === 'driver_vat' || view === 'subscription_admin' || view === 'diagnostics' || view === 'driver_report' || view === 'staff_scan' || view === 'vehicle_scan' || view === 'driver_expenses' || view === 'expense_approvals' || view === 'expense_demo' || view === 'feedback') {
      if ((view === 'subscription_admin' || view === 'diagnostics' || view === 'driver_report' || view === 'staff_scan' || view === 'vehicle_scan' || view === 'expense_approvals') && !isAdmin) return;
      activateModule(view); return;
    }
    if (view === 'create') {
      if (activeModule === 'trip') { startNewTrip(); }
      else if (activeModule === 'inspection') { startNewInspection(); }
      else { activateModule('trip'); }
      return;
    }
    setCurrentView('dashboard');
    setSelectedTrip(null);
    setSelectedInspection(null);
    syncPath(activeModule);
  };

  if (window.location.pathname === '/reset-password') {
    return <ResetPassword lang={lang} onLangChange={handleLangChange} />;
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-[var(--amber)] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) {
    return <Login onLogin={handleLogin} lang={lang} onLangChange={handleLangChange} />;
  }

  return (
    <Layout
      user={user}
      lang={lang}
      onLogout={handleLogout}
      onLangChange={handleLangChange}
      onNavigate={handleNavigate}
      currentView={currentView}
      activeModule={activeModule}
      isAdmin={Boolean(isAdmin)}
    >
      <BackendHealthAgent />
      <ProtectedRoute requiredCompany>
        {(
          <>
            {/* DISABLED (temporarily): subscription card shown to every driver
            {!isAdmin && <PaymentStatusGate status={paymentStatus} onStatusChange={setPaymentStatus} />} */}
        {activeModule === 'trip' && currentView === 'dashboard' && (
          <Dashboard
            lang={lang}
            onCreateNew={startNewTrip}
            onEditTrip={(trip) => {
              setSelectedTrip(trip);
              setActiveModule('trip');
              setCurrentView('edit');
            }}
          />
        )}
        {activeModule === 'trip' && (currentView === 'create' || currentView === 'edit') && (
          <TripForm
            lang={lang}
            trip={selectedTrip as Trip}
            user={user}
            onBack={() => { setCurrentView('dashboard'); setSelectedTrip(null); syncPath('trip'); }}
            onSave={() => { setCurrentView('dashboard'); syncPath('trip'); }}
          />
        )}
        {activeModule === 'trip_invoice' && currentView === 'dashboard' && (
          <TripInvoiceList lang={lang} />
        )}
        {activeModule === 'inspection' && currentView === 'dashboard' && (
          <InspectionDashboard
            lang={lang}
            onCreateNew={startNewInspection}
            onEditInspection={(log) => {
              setSelectedInspection(log);
              setActiveModule('inspection');
              setCurrentView('edit');
            }}
          />
        )}
        {activeModule === 'inspection' && (currentView === 'create' || currentView === 'edit') && (
          <VehicleInspectionForm
            lang={lang}
            inspection={selectedInspection as VehicleInspectionLog}
            user={user}
            onBack={() => { setCurrentView('dashboard'); setSelectedInspection(null); syncPath('inspection'); }}
            onSave={() => { setCurrentView('dashboard'); syncPath('inspection'); }}
          />
        )}
        {activeModule === 'driver_vat' && <DriverVatDashboard lang={lang} user={user} />}
        {activeModule === 'subscription_admin' && isAdmin && <SubscriptionAdminPage />}
        {activeModule === 'driver_report' && isAdmin && <DriverReportPage />}
        {activeModule === 'staff_scan' && isAdmin && <StaffScanPage />}
        {activeModule === 'vehicle_scan' && isAdmin && <VehicleScanPage />}
        {activeModule === 'driver_expenses' && <DriverExpensesPage />}
        {activeModule === 'expense_approvals' && isAdmin && <ExpenseApprovalsPage />}
        {activeModule === 'diagnostics' && isAdmin && <DiagnosticsPage />}
        {activeModule === 'feedback' && <FeedbackPage lang={lang} user={user} />}
          </>
        )}
        {/* DISABLED: soft notice toast (see above)
        {softNotice && (
          <div className="fixed bottom-4 left-4 right-4 z-50 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-900 shadow-lg">
            {softNotice}
          </div>
        )}
        */}
      </ProtectedRoute>
    </Layout>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
