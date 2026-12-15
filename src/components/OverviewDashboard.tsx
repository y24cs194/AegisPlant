import React from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';
import { ArrowRight, CalendarClock, AlertTriangle, ClipboardList, Truck } from 'lucide-react';
import type { AnalyticsOverview } from '../types';
import { StatusLabel, healthBarColor, healthTextColor } from './StatusText';
import { formatINR } from '../utils/currency';

interface OverviewDashboardProps {
  data: AnalyticsOverview;
  onNavigate: (tab: string) => void;
  onSelectMachine: (machineId: string) => void;
}

export const OverviewDashboard: React.FC<OverviewDashboardProps> = ({
  data,
  onNavigate,
  onSelectMachine,
}) => {
  const {
    kpis,
    demand_timeline,
    stock_status_distribution,
    priority_distribution,
    machine_assessments,
    alerts,
    maintenance_schedule,
    work_orders,
    supplier_analysis,
  } = data;

  const topRiskMachines = machine_assessments.slice(0, 6);
  const recentAlerts = alerts.filter((a) => !a.acknowledged).slice(0, 5);
  const upcomingSchedule = maintenance_schedule.filter((s) => s.status !== 'Completed').slice(0, 4);
  const activeWorkOrders = work_orders.filter((w) => w.status !== 'Completed').slice(0, 5);
  const delayedSuppliers = supplier_analysis.filter((s) => s.avg_delay_days >= 2.0).slice(0, 4);

  const primaryKpis = [
    {
      label: 'Total Assembly Assets',
      value: kpis.total_machines.toString(),
      sub: `${kpis.standby_machines} inactive/standby · Avg health ${kpis.avg_machine_health}/100`,
      accent: 'text-slate-900',
    },
    {
      label: 'Operational Machines',
      value: kpis.operational_machines.toString(),
      sub: `${Math.round((kpis.operational_machines / Math.max(1, kpis.total_machines)) * 100)}% OEM line readiness`,
      accent: 'text-emerald-700',
    },
    {
      label: 'Under Maintenance',
      value: kpis.under_maintenance_machines.toString(),
      sub: `${activeWorkOrders.length} active plant work orders`,
      accent: 'text-amber-700',
    },
    {
      label: 'Critical Maintenance Alerts',
      value: kpis.critical_maintenance_alerts.toString(),
      sub: `${formatINR(kpis.total_downtime_exposure_cost)} downtime risk`,
      accent: 'text-red-700',
    },
  ];

  const secondaryKpis = [
    {
      label: 'Total Spare Parts',
      value: kpis.total_spare_parts.toString(),
      sub: `${kpis.vital_parts_at_risk} Vital SKUs at shortage risk`,
    },
    {
      label: 'Low Stock & Shortages',
      value: kpis.low_stock_items.toString(),
      sub: `${kpis.critical_shortage_items} critical · ${kpis.incoming_po_units} units incoming PO`,
    },
    {
      label: 'Predicted Demand (30d)',
      value: `${kpis.predicted_30d_demand_units.toLocaleString('en-IN')} units`,
      sub: 'Holt-WMA-OLS & Croston-SBA forecast',
    },
    {
      label: 'Estimated Inventory Cost',
      value: formatINR(kpis.estimated_inventory_cost),
      sub: `${formatINR(kpis.potential_annual_savings)}/yr overstock savings`,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Row 1: Fleet & Maintenance KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {primaryKpis.map((item) => (
          <div
            key={item.label}
            className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col justify-between"
          >
            <div className="text-xs font-medium text-slate-500">{item.label}</div>
            <div className={`text-2xl font-bold font-mono tabular-nums mt-1.5 ${item.accent}`}>
              {item.value}
            </div>
            <div className="text-xs text-slate-500 mt-1.5">{item.sub}</div>
          </div>
        ))}
      </div>

      {/* Row 2: Spare Parts & Inventory Cost KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {secondaryKpis.map((item) => (
          <div
            key={item.label}
            className="bg-slate-900 border border-slate-800 rounded-lg p-4 flex flex-col justify-between text-white"
          >
            <div className="text-xs font-medium text-slate-400">{item.label}</div>
            <div className="text-2xl font-bold font-mono tabular-nums mt-1.5 text-cyan-400">
              {item.value}
            </div>
            <div className="text-xs text-slate-400 mt-1.5">{item.sub}</div>
          </div>
        ))}
      </div>

      {/* Main Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Automotive Spare Parts Demand Trajectory
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                12-month actual consumption vs time-series model fit across Press, BIW, Paint & Powertrain
              </p>
            </div>
            <button
              onClick={() => onNavigate('forecasting')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-700 hover:text-cyan-800 whitespace-nowrap shrink-0"
            >
              <span>Open Forecasting</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={demand_timeline} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="actualGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0891B2" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#0891B2" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0F172A',
                    border: '1px solid #1E293B',
                    borderRadius: '6px',
                    fontSize: '12px',
                    color: '#F8FAFC',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="actual"
                  name="Actual Units"
                  stroke="#0891B2"
                  strokeWidth={2}
                  fill="url(#actualGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="predicted"
                  name="Model Forecast"
                  stroke="#0F172A"
                  strokeWidth={1.75}
                  strokeDasharray="4 4"
                  fill="none"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 grid grid-cols-1 gap-6">
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="flex items-center justify-between gap-3 mb-3">
              <h2 className="text-base font-semibold text-slate-900">Inventory Availability</h2>
              <button
                onClick={() => onNavigate('optimization')}
                className="text-xs font-medium text-cyan-700 hover:text-cyan-800 whitespace-nowrap shrink-0"
              >
                Criticality & Cost
              </button>
            </div>
            <div className="h-32 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stock_status_distribution} layout="vertical" margin={{ top: 0, right: 18, left: 10, bottom: 0 }}>
                  <XAxis type="number" hide />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={118}
                    tick={{ fontSize: 11, fill: '#334155' }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0F172A',
                      border: 'none',
                      borderRadius: '6px',
                      fontSize: '12px',
                      color: '#F8FAFC',
                    }}
                  />
                  <Bar dataKey="count" name="SKUs" radius={[0, 4, 4, 0]} barSize={14}>
                    {stock_status_distribution.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="flex items-center justify-between gap-3 mb-3">
              <h2 className="text-base font-semibold text-slate-900">Maintenance Priority Mix</h2>
              <button
                onClick={() => onNavigate('maintenance')}
                className="text-xs font-medium text-cyan-700 hover:text-cyan-800 whitespace-nowrap shrink-0"
              >
                Prioritize Queue
              </button>
            </div>
            <div className="grid grid-cols-4 gap-2.5 pt-1">
              {priority_distribution.map((p) => (
                <div key={p.name} className="border border-slate-200 rounded-md p-2.5 text-center">
                  <div className="text-xl font-bold font-mono tabular-nums" style={{ color: p.color }}>
                    {p.count}
                  </div>
                  <div className="text-[11px] text-slate-600 mt-0.5 leading-tight">
                    {p.name.replace(' Priority', '')}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Operational Grids */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Machine Health Overview */}
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">OEM Line Asset Health</h2>
              <p className="text-xs text-slate-500">Predictive telemetry & priority assets</p>
            </div>
            <button
              onClick={() => onNavigate('maintenance')}
              className="text-xs font-medium text-cyan-700 hover:text-cyan-800 whitespace-nowrap shrink-0"
            >
              All {kpis.total_machines} Assets
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {topRiskMachines.map((m) => (
              <div
                key={m.id}
                className="py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors rounded px-1 -mx-1"
              >
                <div className="min-w-0">
                  <button
                    onClick={() => onSelectMachine(m.id)}
                    className="text-sm font-medium text-slate-900 hover:text-cyan-700 truncate block text-left"
                  >
                    <span className="font-mono text-xs text-slate-500 mr-1.5">{m.id}</span>
                    {m.name}
                  </button>
                  <div className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
                    <span>{m.line}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">Est. window ~{m.predicted_failure_window_days}d</span>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <div className="w-20">
                    <div className="flex items-center justify-between text-xs font-mono tabular-nums mb-1">
                      <span className={healthTextColor(m.health_score)}>{m.health_score}</span>
                      <span className="text-slate-400">/100</span>
                    </div>
                    <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full ${healthBarColor(m.health_score)}`}
                        style={{ width: `${m.health_score}%` }}
                      />
                    </div>
                  </div>
                  <StatusLabel value={m.maintenance_priority.replace(' Priority', '')} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Active Work Orders & Supplier Delays */}
        <div className="xl:col-span-4 space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="flex items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-cyan-700" />
                <h2 className="text-base font-semibold text-slate-900">Active Work Orders</h2>
              </div>
              <button
                onClick={() => onNavigate('downtime')}
                className="text-xs font-medium text-cyan-700 hover:text-cyan-800 whitespace-nowrap shrink-0"
              >
                Downtime View
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {activeWorkOrders.map((wo) => (
                <div key={wo.id} className="py-2 flex items-start justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 truncate">
                      <span className="font-mono text-slate-500 mr-1.5">{wo.id}</span>
                      {wo.title}
                    </div>
                    <div className="text-slate-500 mt-0.5">
                      {wo.machine_id} · {wo.activity_group} · {wo.scheduled_shift}
                    </div>
                  </div>
                  <StatusLabel value={wo.priority} />
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="flex items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-2">
                <Truck className="w-4 h-4 text-amber-600" />
                <h2 className="text-base font-semibold text-slate-900">Supplier Delivery Delays</h2>
              </div>
              <button
                onClick={() => onNavigate('optimization')}
                className="text-xs font-medium text-cyan-700 hover:text-cyan-800 whitespace-nowrap shrink-0"
              >
                Supplier Analysis
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {delayedSuppliers.map((sup) => (
                <div key={sup.id} className="py-2 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 truncate">{sup.name}</div>
                    <div className="text-slate-500">
                      {sup.on_time_delivery_pct}% on-time · {sup.shortage_parts_count} shortage SKUs
                    </div>
                  </div>
                  <span className="font-mono tabular-nums font-semibold text-amber-700 shrink-0">
                    +{sup.avg_delay_days}d delay
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Recent Alerts & Upcoming PM Schedule */}
        <div className="xl:col-span-3 space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="flex items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                <h2 className="text-base font-semibold text-slate-900">Recent Alerts</h2>
              </div>
              <button
                onClick={() => onNavigate('alerts')}
                className="text-xs font-medium text-cyan-700 hover:text-cyan-800 whitespace-nowrap shrink-0"
              >
                All ({alerts.filter((a) => !a.acknowledged).length})
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {recentAlerts.slice(0, 4).map((alert) => (
                <div key={alert.id} className="py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-slate-500 truncate">{alert.alert_type}</span>
                    <StatusLabel value={alert.severity} />
                  </div>
                  <div className="text-xs font-medium text-slate-900 mt-1 line-clamp-1">{alert.title}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="flex items-center gap-2 mb-3">
              <CalendarClock className="w-4 h-4 text-cyan-700" />
              <h2 className="text-base font-semibold text-slate-900">Production PM Windows</h2>
            </div>
            <div className="divide-y divide-slate-100">
              {upcomingSchedule.map((item) => (
                <div key={item.id} className="py-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-slate-500">{item.scheduled_date}</span>
                    <StatusLabel value={item.priority} />
                  </div>
                  <div className="font-medium text-slate-900 mt-1 line-clamp-1">{item.task_title}</div>
                  <div className="text-slate-500 mt-0.5 font-mono">
                    {item.machine_id} · {item.assigned_team}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
