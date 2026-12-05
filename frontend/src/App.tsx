import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Building2,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  PackagePlus,
  Play,
  RotateCcw,
  Route,
  Warehouse,
  X,
} from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { BranchesView } from './components/BranchesView';
import { CourierApp } from './components/CourierApp';
import { DemoPhase, DemoWalkthroughBar } from './components/DemoWalkthroughBar';
import { OperationsDashboard } from './components/OperationsDashboard';
import { ProblemsIncidentsView } from './components/ProblemsIncidentsView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { ReceiverPortal } from './components/ReceiverPortal';
import { ReportsView } from './components/ReportsView';
import { RoutesFleetView } from './components/RoutesFleetView';
import { ShipmentsView } from './components/ShipmentsView';
import { GuideSpotlightBanner, TopBarAssistant } from './components/TopBarAssistant';
import { WarehouseView } from './components/WarehouseView';
import { createSampleProofPhotoSvg, DEMO_ACCOUNTS } from './data/seedData';
import type { AuthResponse, AuthSession } from './types/auth';
import { evaluateScheduleRisks, logisticsApi } from './services/logisticsApi';
import {
  CreateShipmentInput,
  CustomerNotificationDraft,
  DemoAccount,
  GuideStep,
  LogisticsState,
  NavSection,
  Shipment,
  UpdateShipmentInput,
  UserRole,
} from './types/logistics';

const NAV_ITEMS: { id: NavSection; label: string; Icon: typeof LayoutDashboard }[] = [
  { id: 'operations', label: 'Operations', Icon: LayoutDashboard },
  { id: 'shipments', label: 'Shipments', Icon: Package },
  { id: 'branches', label: 'Branches', Icon: Building2 },
  { id: 'routes', label: 'Routes & Dispatch', Icon: Route },
  { id: 'warehouse', label: 'Warehouse', Icon: Warehouse },
  { id: 'problems', label: 'Problems & Incidents', Icon: AlertTriangle },
  { id: 'reports', label: 'Reports', Icon: BarChart3 },
];

const SECTION_TITLES: Record<NavSection, string> = {
  operations: 'Operations Dashboard',
  shipments: 'Shipments',
  branches: 'Branches & Pickup Locations',
  routes: 'Routes & Dispatch',
  warehouse: 'Warehouse & Branch Staging',
  problems: 'Problems & Incidents',
  reports: 'Reports & Analytics',
};

function readInitialTrackParam(): string {
  if (typeof window === 'undefined') return '';
  return (new URLSearchParams(window.location.search).get('track') || '').trim().toUpperCase();
}

export default function App() {
  const initialTrack = readInitialTrackParam();
  const [state, setState] = useState<LogisticsState>(() => logisticsApi.loadState());
  const [demoAccounts, setDemoAccounts] = useState<DemoAccount[]>(DEMO_ACCOUNTS);
  const [receiverTrackParam, setReceiverTrackParam] = useState<string>(initialTrack);
  const [activeRole, setActiveRole] = useState<UserRole | null>(
    initialTrack ? 'receiver' : null
  );
  const [activeAccount, setActiveAccount] = useState<DemoAccount | null>(null);
  // Real backend session (mock mode off). Kept in memory only, like activeAccount:
  // the project persists no auth data, so a page reload returns to the sign-in screen.
  const [, setAuthSession] = useState<AuthSession | null>(null);

  // Team Member / Operations Manager workspace navigation
  const [activeSection, setActiveSection] = useState<NavSection>('operations');
  const [selectedShipmentId, setSelectedShipmentId] = useState<string | null>(null);
  const [createModalTrigger, setCreateModalTrigger] = useState<number>(0);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Ephemeral interactive guide spotlight triggered by TopBarAssistant
  const [guideSteps, setGuideSteps] = useState<GuideStep[]>([]);
  const [guideIndex, setGuideIndex] = useState<number>(0);

  // Single 9-step Demo Walkthrough state
  const [demoPhase, setDemoPhase] = useState<DemoPhase>('idle');
  const [demoStep, setDemoStep] = useState<number>(0);
  const demoShipmentIdRef = useRef<string | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 4000);
  }, []);

  const navigateTo = (section: NavSection) => {
    setActiveSection(section);
    setMobileNavOpen(false);
  };

  const handleSelectShipment = (shipmentId: string | null) => {
    setSelectedShipmentId(shipmentId);
    if (shipmentId) {
      setActiveSection('shipments');
    }
  };

  const handleCreateShipment = (input: CreateShipmentInput): Shipment => {
    const result = logisticsApi.createShipment(stateRef.current, input);
    setState(result.state);
    showToast(
      `Registered ${result.createdShipment.trackingNumber} from ${result.createdShipment.branchName}.`
    );
    return result.createdShipment;
  };

  const handleEditShipment = (
    shipmentId: string,
    updates: UpdateShipmentInput
  ): { updated: boolean; reason?: string } => {
    const actor = activeAccount?.name || 'Team Manager';
    const res = logisticsApi.editShipment(stateRef.current, shipmentId, updates, actor);
    if (res.updated) {
      setState(res.state);
      showToast(`Updated shipment ${shipmentId} details.`);
    }
    return { updated: res.updated, reason: res.reason };
  };

  const handleRescheduleShipment = (
    shipmentId: string,
    newDate: string,
    newWindow: string
  ) => {
    const actor =
      activeRole === 'receiver'
        ? 'Receiver Tracking Portal'
        : activeAccount?.name || 'Team Manager';
    const next = logisticsApi.rescheduleShipment(
      stateRef.current,
      shipmentId,
      newDate,
      newWindow,
      actor
    );
    setState(next);
    showToast(`Rescheduled ${shipmentId} to ${newDate} (${newWindow}).`);
  };

  const handleResetDemo = () => {
    const fresh = logisticsApi.resetDemoData();
    setState(fresh);
    setSelectedShipmentId(null);
    setDemoPhase('idle');
    setDemoStep(0);
    demoShipmentIdRef.current = null;
    showToast('Demo data reset to initial Sahara Deliveries state.');
  };

  // Execute a specific automated demo step (steps 2 through 8)
  const executeDemoStep = useCallback((nextStep: number) => {
    const current = stateRef.current;
    const targetId = demoShipmentIdRef.current;

    if (nextStep === 2 && targetId) {
      const next = logisticsApi.scanWarehouseItem(current, targetId, 'At warehouse');
      setState(next);
      setActiveSection('warehouse');
      setDemoStep(2);
      return;
    }

    if (nextStep === 3 && targetId) {
      const next = logisticsApi.scanWarehouseItem(current, targetId, 'Sorted');
      setState(next);
      setActiveSection('warehouse');
      setDemoStep(3);
      return;
    }

    if (nextStep === 4 && targetId) {
      const next = logisticsApi.assignWarehouseItemToRoute(current, targetId, 'c-2');
      setState(next);
      setActiveSection('routes');
      setDemoStep(4);
      return;
    }

    if (nextStep === 5) {
      // Simulate Courier c-1 scanning QR custody and confirming delivery with drop-off photo
      const courierRoute = current.routes.find((r) => r.courierId === 'c-1');
      const nextStop = courierRoute?.stops.find(
        (st) => st.status === 'In progress' || st.status === 'Pending'
      );
      const stopShipId = nextStop?.shipmentIds[0];
      if (stopShipId) {
        const afterScan = logisticsApi.courierAcceptCustodyScan(current, 'c-1', stopShipId);
        const targetShip = afterScan.state.shipments.find((s) => s.id === stopShipId);
        const afterDrop = logisticsApi.courierMarkDeliveryResult(
          afterScan.state,
          'c-1',
          stopShipId,
          'Delivered',
          'Confirmed drop-off at reception with photo proof',
          createSampleProofPhotoSvg(
            targetShip?.trackingNumber || stopShipId,
            targetShip?.deliveryAddress || nextStop?.address || 'Sunport Metro',
            afterScan.state.simulatedClock
          )
        );
        setState(afterDrop);
      }
      setActiveSection('operations');
      setDemoStep(5);
      return;
    }

    if (nextStep === 6) {
      const next = logisticsApi.triggerProblemScenario(
        current,
        'breakdown',
        'c-2',
        'Estimated Route Schedule Monitor'
      );
      setState(next);
      setActiveSection('operations');
      setDemoStep(6);
      return;
    }

    if (nextStep === 7) {
      setActiveSection('problems');
      setDemoStep(7);
      return;
    }

    if (nextStep === 8) {
      setActiveSection('problems');
      setDemoStep(8);
      setDemoPhase('paused_confirm');
    }
  }, []);

  const handleStartDemo = () => {
    const fresh = logisticsApi.resetDemoData();
    const { state: afterCreate, createdShipment } = logisticsApi.createShipment(fresh, {
      branchId: 'br-north',
      senderName: 'Ember Candle Studio',
      senderEmail: 'orders@embercandles.demo',
      recipientName: 'Sally Morales',
      recipientEmail: 'sally@sunport.demo',
      deliveryAddress: '450 River Rd',
      parcelDescription: 'Box of scented soy candles',
      weightKg: 2.4,
      deliveryDate: '2026-11-26',
      deliveryWindow: '12:00–15:00',
      deliveryNotes: 'Fragile wax jars — keep upright',
      urgency: 'High',
    });
    setState(afterCreate);
    demoShipmentIdRef.current = createdShipment.id;
    setSelectedShipmentId(createdShipment.id);
    setActiveSection('shipments');
    setDemoStep(1);
    setDemoPhase('running');
  };

  useEffect(() => {
    if (demoPhase !== 'running') return;
    if (demoStep < 1 || demoStep >= 8) return;

    const delayMs = demoStep === 7 ? 1300 : 1850;
    const timer = window.setTimeout(() => {
      executeDemoStep(demoStep + 1);
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [demoPhase, demoStep, executeDemoStep]);

  const handleResolveProblem = (
    problemId: string,
    decision: 'Approved' | 'Rejected',
    editedNotifications?: CustomerNotificationDraft[]
  ) => {
    const next = logisticsApi.resolveProblem(
      stateRef.current,
      problemId,
      decision,
      editedNotifications
    );
    setState(next);
    showToast(
      decision === 'Approved'
        ? 'Recovery proposal approved: routes, parcels, simulated notifications, and reports updated.'
        : 'Recovery proposal rejected.'
    );
    if (demoPhase === 'paused_confirm') {
      setDemoStep(9);
      setDemoPhase('completed');
      setActiveSection('reports');
    }
  };

  const handleSignUpAccount = (
    name: string,
    email: string,
    organization: string,
    role: 'manager' | 'courier'
  ) => {
    const created: DemoAccount = {
      id: `acc-${Date.now().toString(36)}`,
      role,
      name,
      email,
      organization,
      branchId: role === 'manager' ? state.branches[0]?.id : undefined,
      courierId: role === 'courier' ? state.couriers[0]?.id : undefined,
    };
    setDemoAccounts((prev) => [created, ...prev]);
    setActiveAccount(created);
    setActiveRole(role);
    setActiveSection('operations');
  };

  const handleBackendAuthenticated = (
    res: AuthResponse,
    hints: { fullName?: string; organization?: string }
  ): string | null => {
    const role = res.role?.toUpperCase();
    if (role !== 'MANAGER' && role !== 'COURIER') {
      return 'Customer accounts are not supported in this workspace yet. Sign in with a manager or courier account.';
    }
    const uiRole = role === 'MANAGER' ? 'manager' : 'courier';
    const account: DemoAccount = {
      id: `user-${res.userId}`,
      role: uiRole,
      name: hints.fullName || res.email.split('@')[0],
      email: res.email,
      organization:
        hints.organization ||
        (res.organizationId != null ? `Organization #${res.organizationId}` : 'DEE-Go'),
      // Operations data is still sample data, so link to the first sample branch/courier.
      branchId: uiRole === 'manager' ? state.branches[0]?.id : undefined,
      courierId: uiRole === 'courier' ? state.couriers[0]?.id : undefined,
    };
    setAuthSession({
      accessToken: res.accessToken,
      tokenType: res.tokenType,
      userId: res.userId,
      email: res.email,
      role: res.role,
      organizationId: res.organizationId,
      plan: res.plan,
    });
    setActiveAccount(account);
    setActiveRole(uiRole);
    setActiveSection('operations');
    return null;
  };

  const handleExitToRolePicker = () => {
    setAuthSession(null);
    setDemoPhase('idle');
    setDemoStep(0);
    setGuideSteps([]);
    setGuideIndex(0);
    setReceiverTrackParam('');
    setActiveRole(null);
    setActiveAccount(null);
  };

  // 1. Auth / Role Switcher Entry Screen
  if (!activeRole) {
    return (
      <AuthScreen
        demoAccounts={demoAccounts}
        onSelectAccount={(acc) => {
          setActiveAccount(acc);
          setActiveRole(acc.role);
          setActiveSection('operations');
        }}
        onEnterReceiverTracking={() => {
          setActiveAccount(null);
          setActiveRole('receiver');
        }}
        onSignUpAccount={handleSignUpAccount}
        onBackendAuthenticated={handleBackendAuthenticated}
      />
    );
  }

  // 2. Receiver Tracking Portal (Limited Access, supports ?track=...)
  if (activeRole === 'receiver') {
    return (
      <ReceiverPortal
        state={state}
        initialTrackingCode={receiverTrackParam}
        onRescheduleShipment={handleRescheduleShipment}
        onExitReceiver={handleExitToRolePicker}
      />
    );
  }

  // 3. Courier Installable Mobile PWA
  if (activeRole === 'courier' && activeAccount) {
    return (
      <CourierApp
        account={activeAccount}
        state={state}
        onAcceptCustodyScan={(courierId, codeOrQr) => {
          const res = logisticsApi.courierAcceptCustodyScan(
            stateRef.current,
            courierId,
            codeOrQr
          );
          setState(res.state);
          return {
            found: res.found,
            shipment: res.shipment,
            message: res.message,
          };
        }}
        onConfirmPlannedRoute={(courierId, orderedShipmentIds, optionLabel, bufferMinutes) => {
          const next = logisticsApi.confirmCourierPlannedRoute(
            stateRef.current,
            courierId,
            orderedShipmentIds,
            optionLabel,
            bufferMinutes
          );
          setState(next);
        }}
        onMarkDeliveryResult={(courierId, shipmentId, result, reasonNote, proofPhotoUrl) => {
          const next = logisticsApi.courierMarkDeliveryResult(
            stateRef.current,
            courierId,
            shipmentId,
            result,
            reasonNote,
            proofPhotoUrl
          );
          setState(next);
        }}
        onSwitchCourier={(courierId) => {
          const c = state.couriers.find((item) => item.id === courierId);
          if (!c) return;
          setActiveAccount({
            ...activeAccount,
            name: c.name,
            email: c.email,
            courierId: c.id,
          });
        }}
        onSwitchRole={handleExitToRolePicker}
      />
    );
  }

  // 4. Team Member / Operations Manager Desktop Console
  const pendingWarehouseCount = state.shipments.filter(
    (s) => s.status === 'Created' || s.status === 'At warehouse'
  ).length;
  const openProblemsCount = state.problems.filter((p) => p.status === 'Open').length;
  const activeHighlightId = guideSteps[guideIndex]?.highlightId || null;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <OfflineIndicator />

      <div className="flex flex-1">
        {/* Mobile Sidebar Backdrop */}
        {mobileNavOpen && (
          <div
            className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
        )}

        {/* Left Sidebar Navigation (248px desktop) */}
        <aside
          aria-label="Primary Sidebar"
          className={`fixed inset-y-0 left-0 z-50 w-[248px] bg-white border-r border-slate-200 flex flex-col justify-between transition-transform duration-200 lg:static lg:translate-x-0 ${
            mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div>
            {/* Wordmark */}
            <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between">
              <button
                type="button"
                onClick={() => navigateTo('operations')}
                className="text-left focus-visible:outline-2 focus-visible:outline-slate-900 rounded-sm"
              >
                <span className="font-display text-base font-bold tracking-tight text-slate-900 block leading-none">
                  DEE-Go
                </span>
                <span className="text-[11px] text-slate-500 mt-1 block truncate max-w-[180px]">
                  Sahara · {activeAccount?.name || 'Team Manager'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation menu"
                className="p-1 text-slate-400 hover:text-slate-700 lg:hidden"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Nav Links (NO Assistant Chat page — AI belongs in shared top bar) */}
            <nav className="p-3 space-y-1">
              {NAV_ITEMS.map(({ id, label, Icon }) => {
                const isActive = activeSection === id;
                const badgeCount =
                  id === 'warehouse' && pendingWarehouseCount > 0
                    ? pendingWarehouseCount
                    : id === 'problems' && openProblemsCount > 0
                      ? openProblemsCount
                      : null;
                const navTargetId =
                  id === 'branches'
                    ? 'nav-branches'
                    : id === 'routes'
                      ? 'nav-routes'
                      : undefined;

                return (
                  <button
                    key={id}
                    type="button"
                    data-guide-target={navTargetId}
                    onClick={() => navigateTo(id)}
                    className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-slate-900 ${
                      isActive
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                    } ${
                      navTargetId && activeHighlightId === navTargetId
                        ? 'guide-highlight-ring'
                        : ''
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{label}</span>
                    </span>
                    {badgeCount !== null && (
                      <span
                        className={`font-mono text-[11px] tabular-nums ${
                          isActive
                            ? 'text-amber-300'
                            : id === 'problems'
                              ? 'text-red-700 font-semibold'
                              : 'text-slate-400'
                        }`}
                      >
                        {badgeCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Demo Controls & Role Switcher Footer inside Sidebar */}
          <div className="p-3 border-t border-slate-200 space-y-2 bg-slate-50/70">
            <div className="px-2 text-[11px] font-semibold text-slate-500">
              Presentation Controls
            </div>
            <button
              type="button"
              disabled={demoPhase === 'running'}
              onClick={handleStartDemo}
              className="w-full inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:bg-slate-400 transition-colors whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
              <span>{demoPhase === 'running' ? 'Demo Running...' : 'Run Demo'}</span>
            </button>
            <button
              type="button"
              onClick={handleResetDemo}
              className="w-full inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Reset Demo Data</span>
            </button>
            <button
              type="button"
              onClick={handleExitToRolePicker}
              className="w-full inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Switch Role / Account</span>
            </button>
          </div>
        </aside>

        {/* Main Workspace Viewport */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Top Header Bar with Shared TopBarAssistant */}
          <header className="min-h-16 bg-white border-b border-slate-200 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-30">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open navigation menu"
                className="p-2 text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100 lg:hidden"
              >
                <Menu className="w-5 h-5" />
              </button>
              <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-500 truncate">
                <span className="font-medium text-slate-700 hidden md:inline">
                  DEE-Go · Sahara
                </span>
                <span className="hidden md:inline" aria-hidden="true">
                  /
                </span>
                <span className="font-semibold text-slate-900 truncate">
                  {SECTION_TITLES[activeSection]}
                </span>
              </nav>
            </div>

            {/* Shared Top-Bar Search & AI Assistant */}
            <TopBarAssistant
              role="manager"
              state={state}
              teamActorName={activeAccount?.name || 'Sahara Deliveries Team'}
              defaultBranchId={activeAccount?.branchId || state.branches[0]?.id}
              onStartGuide={(steps) => {
                setGuideSteps(steps);
                setGuideIndex(0);
              }}
              onCreateShipment={handleCreateShipment}
              onRescheduleShipment={handleRescheduleShipment}
            />

            <div className="flex items-center gap-2 shrink-0">
              <PWAInstallButton label="Install PWA" />
              <button
                type="button"
                data-guide-target="btn-new-shipment"
                onClick={() => {
                  setActiveSection('shipments');
                  setCreateModalTrigger((n) => n + 1);
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 ${
                  activeHighlightId === 'btn-new-shipment' ? 'guide-highlight-ring' : ''
                }`}
              >
                <PackagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>New Shipment</span>
              </button>
            </div>
          </header>

          {/* Interactive Guide Banner (if active) */}
          {guideSteps.length > 0 && (
            <div className="px-4 sm:px-6 pt-4">
              <GuideSpotlightBanner
                steps={guideSteps}
                currentIndex={guideIndex}
                onNext={() => setGuideIndex((i) => Math.min(guideSteps.length - 1, i + 1))}
                onClose={() => {
                  setGuideSteps([]);
                  setGuideIndex(0);
                }}
              />
            </div>
          )}

          {/* Automated 9-Step Demo Walkthrough Bar */}
          <DemoWalkthroughBar
            phase={demoPhase}
            currentStep={demoStep}
            onAdvanceStepNow={() => executeDemoStep(demoStep + 1)}
            onStopDemo={() => setDemoPhase('idle')}
            onResetDemo={handleResetDemo}
            onNavigate={navigateTo}
          />

          {/* Action Toast Feedback */}
          {toastMessage && (
            <div role="status" className="px-4 sm:px-6 pt-4">
              <div className="bg-slate-900 text-white text-xs px-4 py-2.5 rounded-lg flex items-center justify-between gap-4">
                <span>{toastMessage}</span>
                <button
                  type="button"
                  onClick={() => setToastMessage(null)}
                  className="text-slate-300 hover:text-white underline"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          {/* Main Content Area */}
          <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
            {activeSection === 'operations' && (
              <OperationsDashboard
                state={state}
                onRunDemo={handleStartDemo}
                isDemoRunning={demoPhase === 'running'}
                onNavigate={navigateTo}
                onSelectShipment={handleSelectShipment}
              />
            )}

            {activeSection === 'shipments' && (
              <ShipmentsView
                shipments={state.shipments}
                branches={state.branches}
                couriers={state.couriers}
                notificationsLog={state.notificationsLog}
                defaultBranchId={activeAccount?.branchId || state.branches[0]?.id}
                teamActorName={activeAccount?.name || 'Sahara Deliveries Team'}
                selectedShipmentId={selectedShipmentId}
                onSelectShipment={setSelectedShipmentId}
                onCreateShipment={handleCreateShipment}
                onEditShipment={handleEditShipment}
                openCreateModalTrigger={createModalTrigger}
                highlightId={activeHighlightId}
              />
            )}

            {activeSection === 'branches' && (
              <BranchesView
                branches={state.branches}
                shipments={state.shipments}
                onSaveBranch={(input, existingBranchId) => {
                  const res = logisticsApi.saveBranch(
                    stateRef.current,
                    input,
                    existingBranchId
                  );
                  setState(res.state);
                  showToast(
                    existingBranchId
                      ? `Updated branch ${res.branch.name}.`
                      : `Added branch ${res.branch.name}.`
                  );
                  return res.branch;
                }}
              />
            )}

            {activeSection === 'routes' && (
              <RoutesFleetView
                branches={state.branches}
                couriers={state.couriers}
                vehicles={state.vehicles}
                routes={state.routes}
                shipments={state.shipments}
                simulatedClock={state.simulatedClock}
                onAssignPlannedRoute={(courierId, orderedShipmentIds, bufferMinutes) => {
                  const next = logisticsApi.assignManagerPlannedRoute(
                    stateRef.current,
                    courierId,
                    orderedShipmentIds,
                    bufferMinutes,
                    activeAccount?.name || 'Team Manager'
                  );
                  setState(next);
                  showToast(
                    `Planned & assigned ${orderedShipmentIds.length} parcel(s) to courier route.`
                  );
                }}
                onSelectShipment={handleSelectShipment}
              />
            )}

            {activeSection === 'warehouse' && (
              <WarehouseView
                shipments={state.shipments}
                couriers={state.couriers}
                onScanParcel={(id, stage) => {
                  const next = logisticsApi.scanWarehouseItem(stateRef.current, id, stage);
                  setState(next);
                }}
                onAssignToRoute={(id, courierId) => {
                  const next = logisticsApi.assignWarehouseItemToRoute(
                    stateRef.current,
                    id,
                    courierId
                  );
                  setState(next);
                }}
                onSelectShipment={handleSelectShipment}
                highlightId={activeHighlightId}
              />
            )}

            {activeSection === 'problems' && (
              <ProblemsIncidentsView
                problems={state.problems}
                onTriggerScenario={(type) => {
                  const next = logisticsApi.triggerProblemScenario(
                    stateRef.current,
                    type,
                    'c-2',
                    'Team Manager (Simulated Test)'
                  );
                  setState(next);
                  showToast('Simulated incident logged with proposed recovery plan.');
                }}
                onRunScheduleCheck={() => {
                  const next = logisticsApi.saveState(
                    evaluateScheduleRisks(stateRef.current)
                  );
                  setState(next);
                  showToast('Completed estimated route schedule & buffer check.');
                }}
                onResolveProblem={handleResolveProblem}
                onSelectShipment={handleSelectShipment}
                awaitingDemoConfirmation={demoPhase === 'paused_confirm'}
              />
            )}

            {activeSection === 'reports' && (
              <ReportsView state={state} onSelectShipment={handleSelectShipment} />
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
