import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  Bot,
  Cog,
  Database,
  IndianRupee,
  LayoutDashboard,
  Menu,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
  Wrench,
  X,
} from 'lucide-react';
import type { AnalyticsOverview, PriorityWeights } from './types';
import { OverviewDashboard } from './components/OverviewDashboard';
import { DemandForecastingModule } from './components/DemandForecastingModule';
import { MaintenancePrioritizationModule } from './components/MaintenancePrioritizationModule';
import { InventoryOptimizationModule } from './components/InventoryOptimizationModule';
import { DowntimePreventionModule } from './components/DowntimePreventionModule';
import { RecommendationsAssistantModule } from './components/RecommendationsAssistantModule';
import { AlertsModule } from './components/AlertsModule';
import { ReportsAnalyticsModule } from './components/ReportsAnalyticsModule';
import { DataManagementModule } from './components/DataManagementModule';

type NavId =
  | 'dashboard'
  | 'forecasting'
  | 'maintenance'
  | 'optimization'
  | 'downtime'
  | 'recommendations'
  | 'alerts'
  | 'analytics'
  | 'data';

const NAV_ITEMS: { id: NavId; label: string; subtitle: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Dashboard', subtitle: 'Plant-wide KPIs, 50-asset health, and INR inventory overview', icon: LayoutDashboard },
  { id: 'forecasting', label: 'Demand Forecasting', subtitle: 'Continuous & intermittent ML forecasts with incoming PO netting', icon: TrendingUp },
  { id: 'maintenance', label: 'Maintenance Priority', subtitle: 'Configurable urgency weights, feasibility readiness, and tech notes', icon: Wrench },
  { id: 'optimization', label: 'Inventory Optimization', subtitle: 'INR working capital reduction, ABC-VED criticality, and supplier delays', icon: IndianRupee },
  { id: 'downtime', label: 'Downtime Prevention', subtitle: 'Failure risk classification and spare-part readiness', icon: ShieldAlert },
  { id: 'recommendations', label: 'AI Recommendations', subtitle: 'Actionable decision feed and grounded INR planning assistant', icon: Bot },
  { id: 'alerts', label: 'Alerts', subtitle: 'Critical stock shortages, health warnings, and PM due dates', icon: Bell },
  { id: 'analytics', label: 'Reports & Analytics', subtitle: 'Historical trends, accuracy backtests, and CSV dataset exports', icon: BarChart3 },
  { id: 'data', label: 'Data Management', subtitle: 'Download all 12 CSV datasets, manage assets/parts, and clean data', icon: Database },
];

const DEFAULT_WEIGHTS: PriorityWeights = {
  health: 35,
  criticality: 20,
  hours: 15,
  breakdowns: 15,
  pm_overdue: 15,
};

export default function App() {
  const [activeNav, setActiveNav] = useState<NavId>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [data, setData] = useState<AnalyticsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedMachineId, setSelectedMachineId] = useState<string | null>(null);
  const [priorityWeights, setPriorityWeights] = useState<PriorityWeights>(DEFAULT_WEIGHTS);

  const fetchAnalytics = useCallback(
    async (isRefresh = false, weightsOverride?: PriorityWeights) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const w = weightsOverride ?? priorityWeights;
        const params = new URLSearchParams({
          w_health: String(w.health),
          w_criticality: String(w.criticality),
          w_hours: String(w.hours),
          w_breakdowns: String(w.breakdowns),
          w_pm: String(w.pm_overdue),
        });
        const res = await fetch(`/api/analytics?${params.toString()}`);
        const body = await res.json();
        if (!res.ok) throw new Error(body.error || 'Failed to load analytics data.');
        setData(body);
      } catch (err) {
        setError((err as Error).message || 'Network error loading plant data.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [priorityWeights]
  );

  useEffect(() => {
    fetchAnalytics(false, DEFAULT_WEIGHTS);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleUpdateWeights = async (nextWeights: PriorityWeights) => {
    setPriorityWeights(nextWeights);
    await fetchAnalytics(true, nextWeights);
  };

  const handleScheduleMaintenance = async (machineId: string, taskTitle: string, priority: string) => {
    const targetDate = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
    const res = await fetch('/api/schedule', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        machine_id: machineId,
        scheduled_date: targetDate,
        task_title: taskTitle,
        priority: ['Critical', 'High', 'Medium', 'Low'].includes(priority) ? priority : 'High',
        assigned_team: 'Preventive Reliability Crew',
        estimated_hours: 4.5,
      }),
    });
    if (!res.ok) {
      const body = await res.json();
      throw new Error(body.error || 'Failed to schedule maintenance.');
    }
    await fetchAnalytics(true);
  };

  const handleCreatePurchaseOrder = async (partId: string, supplierId: string | undefined, qty: number, unitPrice: number) => {
    const res = await fetch('/api/purchase-orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        part_id: partId,
        supplier_id: supplierId,
        quantity_ordered: qty,
        unit_price: unitPrice,
      }),
    });
    const body = await res.json();
    if (!res.ok) {
      throw new Error(body.error || 'Failed to create Purchase Order.');
    }
    await fetchAnalytics(true);
    return body.purchase_order_id as string;
  };

  const handleAcknowledgeAlert = async (alertId: string, acknowledged: boolean) => {
    const res = await fetch(`/api/alerts/${encodeURIComponent(alertId)}/acknowledge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ acknowledged }),
    });
    if (!res.ok) {
      const body = await res.json();
      throw new Error(body.error || 'Failed to update alert status.');
    }
    await fetchAnalytics(true);
  };

  const handleInspectAsset = (type: 'part' | 'machine', id: string) => {
    if (type === 'machine') {
      setSelectedMachineId(id);
      setActiveNav('maintenance');
    } else {
      setActiveNav('forecasting');
    }
  };

  const handleSelectMachineFromDashboard = (machineId: string) => {
    setSelectedMachineId(machineId);
    setActiveNav('maintenance');
  };

  const currentNavMeta = NAV_ITEMS.find((n) => n.id === activeNav) ?? NAV_ITEMS[0];
  const unacknowledgedCount = data ? data.alerts.filter((a) => !a.acknowledged).length : 0;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/60 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Dark Navy Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-[#0B1324] text-slate-200 flex flex-col border-r border-slate-800/80 transition-transform duration-200 lg:translate-x-0 lg:static lg:shrink-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-14 px-5 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-md bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center shrink-0">
              <Cog className="w-4 h-4 text-cyan-400" />
            </div>
            <span className="font-display font-bold text-base tracking-tight text-white whitespace-nowrap truncate">
              AegisPlant
            </span>
          </div>
          <button
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden p-1 text-slate-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveNav(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-cyan-500/15 text-cyan-300'
                    : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-cyan-400' : 'text-slate-400'}`} />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'alerts' && unacknowledgedCount > 0 && (
                  <span className="font-mono tabular-nums text-xs font-semibold text-amber-400 shrink-0">
                    {unacknowledgedCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 text-xs text-slate-400 space-y-1">
          <div className="font-medium text-slate-200">Vanguard Auto OEM · Pune Plant 04</div>
          <div className="flex items-center gap-1.5 text-slate-400">
            <Activity className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <span>50 Assets · 200 Spares · INR ₹</span>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-md"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0 truncate">
              <span className="text-slate-400 hidden sm:inline">Automotive Operations</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <h1 className="font-display font-semibold text-slate-900 truncate">
                {currentNavMeta.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              onClick={() => fetchAnalytics(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:border-cyan-600 hover:text-cyan-700 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>{refreshing ? 'Recalculating...' : 'Run ML Sync'}</span>
            </button>
            <button
              onClick={() => setActiveNav('data')}
              className="hidden sm:inline-flex items-center px-3.5 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-cyan-700 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              CSV Datasets & Records
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          <div className="mb-5">
            <p className="text-xs text-slate-500">{currentNavMeta.subtitle}</p>
          </div>

          {loading ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-24 bg-white border border-slate-200 rounded-lg animate-pulse" />
                ))}
              </div>
              <div className="h-80 bg-white border border-slate-200 rounded-lg animate-pulse" />
            </div>
          ) : error ? (
            <div className="bg-white border border-red-200 rounded-lg p-6 text-center space-y-3">
              <div className="text-sm font-semibold text-red-800">Unable to load plant analytics</div>
              <p className="text-xs text-red-600">{error}</p>
              <button
                onClick={() => fetchAnalytics(false)}
                className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-cyan-700"
              >
                Retry Connection
              </button>
            </div>
          ) : data ? (
            <>
              {activeNav === 'dashboard' && (
                <OverviewDashboard
                  data={data}
                  onNavigate={(tab) => setActiveNav(tab as NavId)}
                  onSelectMachine={handleSelectMachineFromDashboard}
                />
              )}
              {activeNav === 'forecasting' && (
                <DemandForecastingModule
                  parts={data.part_forecasts}
                  onCreatePurchaseOrder={handleCreatePurchaseOrder}
                />
              )}
              {activeNav === 'maintenance' && (
                <MaintenancePrioritizationModule
                  machines={data.machine_assessments}
                  maintenanceLogs={data.maintenance_logs}
                  breakdowns={data.breakdown_records}
                  parts={data.part_forecasts}
                  priorityWeights={priorityWeights}
                  onUpdateWeights={handleUpdateWeights}
                  selectedMachineId={selectedMachineId}
                  onSelectMachine={setSelectedMachineId}
                  onScheduleMaintenance={handleScheduleMaintenance}
                />
              )}
              {activeNav === 'optimization' && <InventoryOptimizationModule data={data} />}
              {activeNav === 'downtime' && (
                <DowntimePreventionModule
                  machines={data.machine_assessments}
                  onScheduleMaintenance={handleScheduleMaintenance}
                  onSelectMachine={handleSelectMachineFromDashboard}
                />
              )}
              {activeNav === 'recommendations' && (
                <RecommendationsAssistantModule
                  recommendations={data.recommendations}
                  parts={data.part_forecasts}
                  onInspectAsset={handleInspectAsset}
                  onScheduleMaintenance={handleScheduleMaintenance}
                  onCreatePurchaseOrder={handleCreatePurchaseOrder}
                />
              )}
              {activeNav === 'alerts' && (
                <AlertsModule
                  alerts={data.alerts}
                  onAcknowledge={handleAcknowledgeAlert}
                  onInspectAsset={handleInspectAsset}
                />
              )}
              {activeNav === 'analytics' && <ReportsAnalyticsModule data={data} />}
              {activeNav === 'data' && (
                <DataManagementModule data={data} onRefresh={() => fetchAnalytics(true)} />
              )}
            </>
          ) : null}
        </main>
      </div>
    </div>
  );
}
