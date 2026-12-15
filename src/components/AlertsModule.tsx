import React, { useMemo, useState } from 'react';
import { Check, RotateCcw, ArrowUpRight, Search } from 'lucide-react';
import type { PlantAlert } from '../types';
import { StatusLabel } from './StatusText';

interface AlertsModuleProps {
  alerts: PlantAlert[];
  onAcknowledge: (alertId: string, acknowledged: boolean) => Promise<void>;
  onInspectAsset: (type: 'part' | 'machine', id: string) => void;
}

const ALERT_CATEGORIES = [
  'All',
  'Spare Parts Shortage Alert',
  'Low Stock Alert',
  'Supplier Delay Alert',
  'Critical Machine Health Alert',
  'Preventive Maintenance Alert',
  'High Downtime Risk Alert',
];

export const AlertsModule: React.FC<AlertsModuleProps> = ({
  alerts,
  onAcknowledge,
  onInspectAsset,
}) => {
  const [category, setCategory] = useState('All');
  const [severity, setSeverity] = useState('All');
  const [showAcknowledged, setShowAcknowledged] = useState<'active' | 'acknowledged' | 'all'>('active');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return alerts.filter((a) => {
      if (category !== 'All' && a.alert_type !== category) return false;
      if (severity !== 'All' && a.severity !== severity) return false;
      if (showAcknowledged === 'active' && a.acknowledged) return false;
      if (showAcknowledged === 'acknowledged' && !a.acknowledged) return false;
      if (q) {
        return (
          a.title.toLowerCase().includes(q) ||
          a.message.toLowerCase().includes(q) ||
          a.entity_id.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [alerts, category, severity, showAcknowledged, search]);

  const counts = useMemo(() => {
    const active = alerts.filter((a) => !a.acknowledged);
    return {
      totalActive: active.length,
      critical: active.filter((a) => a.severity === 'Critical').length,
      high: active.filter((a) => a.severity === 'High').length,
      medium: active.filter((a) => a.severity === 'Medium').length,
      acknowledged: alerts.filter((a) => a.acknowledged).length,
    };
  }, [alerts]);

  const handleToggleAck = async (alert: PlantAlert) => {
    setBusyId(alert.id);
    try {
      await onAcknowledge(alert.id, !alert.acknowledged);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Alert Severity Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Active Alerts</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1.5">
            {counts.totalActive}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Critical Severity</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-red-700 mt-1.5">
            {counts.critical}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">High Severity</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-amber-700 mt-1.5">
            {counts.high}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Acknowledged</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-1.5">
            {counts.acknowledged}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'active', label: `Active (${counts.totalActive})` },
                { id: 'acknowledged', label: `Resolved (${counts.acknowledged})` },
                { id: 'all', label: `All (${alerts.length})` },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                onClick={() => setShowAcknowledged(t.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  showAcknowledged === t.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-label="Filter alert category"
            className="px-3 py-2 text-xs border border-slate-200 rounded-md bg-white text-slate-700"
          >
            {ALERT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c === 'All' ? 'All Alert Categories' : c}
              </option>
            ))}
          </select>

          <select
            value={severity}
            onChange={(e) => setSeverity(e.target.value)}
            aria-label="Filter alert severity"
            className="px-3 py-2 text-xs border border-slate-200 rounded-md bg-white text-slate-700"
          >
            {['All', 'Critical', 'High', 'Medium', 'Low'].map((s) => (
              <option key={s} value={s}>
                {s === 'All' ? 'All Severities' : s}
              </option>
            ))}
          </select>
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search alerts or asset ID..."
            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-md focus:outline-none focus:border-cyan-600"
          />
        </div>
      </div>

      {/* Alerts List */}
      <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No alerts match the current filter selection.
          </div>
        ) : (
          filtered.map((alert) => (
            <div
              key={alert.id}
              className={`p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                alert.acknowledged ? 'opacity-65 bg-slate-50/50' : ''
              }`}
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <StatusLabel value={alert.severity} showIcon />
                  <span className="font-medium text-slate-700">{alert.alert_type}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-slate-500">{alert.entity_id}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-slate-400">{alert.created_at}</span>
                </div>
                <div className="text-sm font-semibold text-slate-900">{alert.title}</div>
                <p className="text-xs text-slate-600">{alert.message}</p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => onInspectAsset(alert.entity_type, alert.entity_id)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-md hover:border-cyan-600 hover:text-cyan-700"
                >
                  <span>Inspect</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => handleToggleAck(alert)}
                  disabled={busyId === alert.id}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors disabled:opacity-50 ${
                    alert.acknowledged
                      ? 'text-slate-700 bg-white border-slate-200 hover:bg-slate-100'
                      : 'text-white bg-slate-900 border-slate-900 hover:bg-cyan-700 hover:border-cyan-700'
                  }`}
                >
                  {alert.acknowledged ? (
                    <>
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reopen</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Acknowledge</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
