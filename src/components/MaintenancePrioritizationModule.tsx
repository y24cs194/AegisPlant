import React, { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { Eye, Search, Wrench, X, Activity, Thermometer, Clock, AlertOctagon, Sliders, FileText } from 'lucide-react';
import type {
  BreakdownRecord,
  MachineAssessment,
  MaintenanceLog,
  PartForecast,
  PriorityLevel,
  PriorityWeights,
} from '../types';
import { StatusLabel, healthBarColor, healthTextColor } from './StatusText';
import { formatINR } from '../utils/currency';

interface MaintenancePrioritizationModuleProps {
  machines: MachineAssessment[];
  maintenanceLogs: MaintenanceLog[];
  breakdowns: BreakdownRecord[];
  parts: PartForecast[];
  priorityWeights: PriorityWeights;
  onUpdateWeights: (weights: PriorityWeights) => Promise<void>;
  selectedMachineId: string | null;
  onSelectMachine: (id: string | null) => void;
  onScheduleMaintenance: (machineId: string, taskTitle: string, priority: string) => Promise<void>;
}

export const MaintenancePrioritizationModule: React.FC<MaintenancePrioritizationModuleProps> = ({
  machines,
  maintenanceLogs,
  breakdowns,
  parts,
  priorityWeights,
  onUpdateWeights,
  selectedMachineId,
  onSelectMachine,
  onScheduleMaintenance,
}) => {
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<string>('All');
  const [criticalityFilter, setCriticalityFilter] = useState<string>('All');
  const [feasibilityFilter, setFeasibilityFilter] = useState<string>('All');
  const [showWeights, setShowWeights] = useState(false);
  const [draftWeights, setDraftWeights] = useState<PriorityWeights>(priorityWeights);
  const [applyingWeights, setApplyingWeights] = useState(false);
  const [schedulingId, setSchedulingId] = useState<string | null>(null);
  const [scheduleNotice, setScheduleNotice] = useState<string | null>(null);

  useEffect(() => {
    setDraftWeights(priorityWeights);
  }, [priorityWeights]);

  const filteredMachines = useMemo(() => {
    const q = search.trim().toLowerCase();
    return machines.filter((m) => {
      if (priorityFilter !== 'All' && m.maintenance_priority !== priorityFilter) return false;
      if (criticalityFilter !== 'All' && m.criticality !== criticalityFilter) return false;
      if (feasibilityFilter !== 'All' && m.feasibility_status !== feasibilityFilter) return false;
      if (q) {
        return (
          m.id.toLowerCase().includes(q) ||
          m.name.toLowerCase().includes(q) ||
          m.line.toLowerCase().includes(q) ||
          m.machine_type.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [machines, search, priorityFilter, criticalityFilter, feasibilityFilter]);

  const activeMachine = useMemo(
    () => machines.find((m) => m.id === selectedMachineId) ?? null,
    [machines, selectedMachineId]
  );

  const activeLogs = useMemo(
    () => (activeMachine ? maintenanceLogs.filter((l) => l.machine_id === activeMachine.id) : []),
    [activeMachine, maintenanceLogs]
  );

  const activeBreakdowns = useMemo(
    () => (activeMachine ? breakdowns.filter((b) => b.machine_id === activeMachine.id) : []),
    [activeMachine, breakdowns]
  );

  const activeCompatibleParts = useMemo(() => {
    if (!activeMachine) return [];
    return parts.filter((p) =>
      p.compatible_machines
        .split(',')
        .map((c) => c.trim())
        .includes(activeMachine.id)
    );
  }, [activeMachine, parts]);

  const priorityCounts = useMemo(() => {
    const counts: Record<PriorityLevel, number> = {
      'Critical Priority': 0,
      'High Priority': 0,
      'Medium Priority': 0,
      'Low Priority': 0,
    };
    machines.forEach((m) => {
      counts[m.maintenance_priority]++;
    });
    return counts;
  }, [machines]);

  const handleApplyWeights = async () => {
    setApplyingWeights(true);
    try {
      await onUpdateWeights(draftWeights);
    } finally {
      setApplyingWeights(false);
    }
  };

  const handleQuickSchedule = async (m: MachineAssessment) => {
    setSchedulingId(m.id);
    setScheduleNotice(null);
    try {
      await onScheduleMaintenance(
        m.id,
        `Preventive Inspection & Overhaul — ${m.name}`,
        m.maintenance_priority.replace(' Priority', '')
      );
      setScheduleNotice(`Preventive maintenance scheduled for ${m.id} (${m.name}).`);
    } finally {
      setSchedulingId(null);
    }
  };

  const totalWeight =
    draftWeights.health +
    draftWeights.criticality +
    draftWeights.hours +
    draftWeights.breakdowns +
    draftWeights.pm_overdue;

  return (
    <div className="space-y-6">
      {/* Priority Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {(['Critical Priority', 'High Priority', 'Medium Priority', 'Low Priority'] as PriorityLevel[]).map(
          (level) => (
            <button
              key={level}
              onClick={() => setPriorityFilter((prev) => (prev === level ? 'All' : level))}
              className={`text-left bg-white border rounded-lg p-4 transition-colors ${
                priorityFilter === level ? 'border-cyan-600 ring-1 ring-cyan-600/20' : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">{level}</span>
                <StatusLabel value={level.replace(' Priority', '')} />
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-2">
                {priorityCounts[level]} machines
              </div>
            </button>
          )
        )}
      </div>

      {/* Configurable Priority Weights Panel */}
      <div className="bg-white border border-slate-200 rounded-lg p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Urgency vs. Maintenance Feasibility Scoring ({machines.length} Assets)
            </h2>
            <p className="text-xs text-slate-500">
              Urgency weights normalized to 100% · Feasibility checks spare parts stock, incoming POs, and technician capacity separately
            </p>
          </div>
          <button
            onClick={() => setShowWeights((s) => !s)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-md hover:border-cyan-600 hover:text-cyan-700"
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>{showWeights ? 'Hide Weight Controls' : 'Configure Urgency Weights'}</span>
          </button>
        </div>

        {showWeights && (
          <div className="mt-4 pt-4 border-t border-slate-100 space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 text-xs">
              {(
                [
                  { key: 'health', label: 'Sensor Health' },
                  { key: 'criticality', label: 'Line Criticality' },
                  { key: 'hours', label: 'Operating Hours' },
                  { key: 'breakdowns', label: 'Breakdown History' },
                  { key: 'pm_overdue', label: 'PM Overdue' },
                ] as { key: keyof PriorityWeights; label: string }[]
              ).map((item) => (
                <label key={item.key} className="block">
                  <div className="flex items-center justify-between text-slate-600 font-medium mb-1">
                    <span>{item.label}</span>
                    <span className="font-mono text-slate-900">{draftWeights[item.key]}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={60}
                    step={5}
                    value={draftWeights[item.key]}
                    onChange={(e) =>
                      setDraftWeights({ ...draftWeights, [item.key]: Number(e.target.value) })
                    }
                    className="w-full accent-cyan-700"
                  />
                </label>
              ))}
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500">
                Raw sum: <span className="font-mono font-semibold text-slate-700">{totalWeight}%</span> (auto-normalized by ML engine)
              </span>
              <button
                onClick={handleApplyWeights}
                disabled={applyingWeights || totalWeight === 0}
                className="px-3.5 py-1.5 font-medium text-white bg-slate-900 hover:bg-cyan-700 rounded-md disabled:opacity-50"
              >
                {applyingWeights ? 'Recalculating Scores...' : 'Apply Weights & Recalculate'}
              </button>
            </div>
          </div>
        )}
      </div>

      {scheduleNotice && (
        <div className="bg-cyan-50 border border-cyan-200 text-cyan-900 px-4 py-3 rounded-lg text-sm flex items-center justify-between">
          <span>{scheduleNotice}</span>
          <button onClick={() => setScheduleNotice(null)} className="text-xs font-medium underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Search & Filter Toolbar + Table */}
      <div className="bg-white border border-slate-200 rounded-lg">
        <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search machine ID, name, line, or asset type..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-cyan-500/30 focus:border-cyan-600"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              aria-label="Filter by maintenance priority"
              className="px-3 py-2 text-xs border border-slate-200 rounded-md bg-white text-slate-700"
            >
              {['All', 'Critical Priority', 'High Priority', 'Medium Priority', 'Low Priority'].map((p) => (
                <option key={p} value={p}>
                  {p === 'All' ? 'All Priorities' : p}
                </option>
              ))}
            </select>
            <select
              value={feasibilityFilter}
              onChange={(e) => setFeasibilityFilter(e.target.value)}
              aria-label="Filter by execution feasibility"
              className="px-3 py-2 text-xs border border-slate-200 rounded-md bg-white text-slate-700"
            >
              {['All', 'Ready Now', 'Parts En-Route', 'Blocked by Spares'].map((f) => (
                <option key={f} value={f}>
                  {f === 'All' ? 'All Feasibility States' : f}
                </option>
              ))}
            </select>
            <select
              value={criticalityFilter}
              onChange={(e) => setCriticalityFilter(e.target.value)}
              aria-label="Filter by criticality"
              className="px-3 py-2 text-xs border border-slate-200 rounded-md bg-white text-slate-700"
            >
              {['All', 'Critical', 'High', 'Medium', 'Low'].map((c) => (
                <option key={c} value={c}>
                  {c === 'All' ? 'All Criticality Levels' : `${c} Criticality`}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Machine</th>
                <th className="py-3 px-4">Health</th>
                <th className="py-3 px-4 text-right">Urgency</th>
                <th className="py-3 px-4">Feasibility</th>
                <th className="py-3 px-4 text-right">Hrs / PM</th>
                <th className="py-3 px-4">Priority</th>
                <th className="py-3 px-4">Priority Explanation</th>
                <th className="py-3 px-4 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredMachines.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50 align-top">
                  <td className="py-3 px-4">
                    <div className="font-medium text-slate-900">
                      <span className="font-mono text-xs text-slate-500 mr-1.5">{m.id}</span>
                      {m.name}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {m.line} · {m.criticality} · {m.status}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="w-20">
                      <div className="flex items-center justify-between text-xs font-mono tabular-nums mb-1">
                        <span className={`font-semibold ${healthTextColor(m.health_score)}`}>
                          {m.health_score}
                        </span>
                        <span className="text-slate-400">/100</span>
                      </div>
                      <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full ${healthBarColor(m.health_score)}`}
                          style={{ width: `${m.health_score}%` }}
                        />
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-xs">
                    <span className="font-bold text-slate-900">{m.urgency_score}</span>
                    <span className="text-slate-400">/100</span>
                  </td>
                  <td className="py-3 px-4 text-xs whitespace-nowrap">
                    <StatusLabel
                      value={
                        m.feasibility_status === 'Ready Now'
                          ? 'Optimal'
                          : m.feasibility_status === 'Parts En-Route'
                          ? 'Medium'
                          : 'Critical'
                      }
                    />
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {m.feasibility_status} ({m.feasibility_score}%)
                    </div>
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                    <div>{m.operating_hours.toLocaleString('en-IN')}h</div>
                    <div className="text-slate-400">{m.days_since_maintenance}d since PM</div>
                  </td>
                  <td className="py-3 px-4">
                    <StatusLabel value={m.maintenance_priority} showIcon />
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600 max-w-xs">
                    {m.priority_explanation}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <button
                      onClick={() => onSelectMachine(m.id)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 hover:border-cyan-600 hover:text-cyan-700 transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Details</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Machine Details Modal */}
      {activeMachine && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between gap-4">
              <div>
                <div className="text-xs font-mono text-cyan-400">
                  {activeMachine.id} · {activeMachine.line} · {activeMachine.machine_type} ({activeMachine.manufacturer})
                </div>
                <h3 className="text-lg font-semibold mt-0.5">{activeMachine.name}</h3>
              </div>
              <button
                onClick={() => onSelectMachine(null)}
                aria-label="Close machine details"
                className="p-1.5 text-slate-400 hover:text-white rounded-md hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6">
              {/* Telemetry & Scoring Summary */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="border border-slate-200 rounded-md p-3">
                  <div className="text-xs text-slate-500 flex items-center gap-1">
                    <Activity className="w-3.5 h-3.5 text-cyan-600" />
                    <span>Health / Urgency</span>
                  </div>
                  <div className={`text-lg font-bold font-mono tabular-nums mt-1 ${healthTextColor(activeMachine.health_score)}`}>
                    {activeMachine.health_score} / {activeMachine.urgency_score}
                  </div>
                </div>
                <div className="border border-slate-200 rounded-md p-3">
                  <div className="text-xs text-slate-500 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-slate-500" />
                    <span>Feasibility</span>
                  </div>
                  <div className="text-sm font-bold text-slate-900 mt-1">
                    {activeMachine.feasibility_status} ({activeMachine.feasibility_score}%)
                  </div>
                </div>
                <div className="border border-slate-200 rounded-md p-3">
                  <div className="text-xs text-slate-500 flex items-center gap-1">
                    <Activity className="w-3.5 h-3.5 text-amber-600" />
                    <span>Vibration RMS</span>
                  </div>
                  <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-1">
                    {activeMachine.vibration_rms} mm/s
                  </div>
                </div>
                <div className="border border-slate-200 rounded-md p-3">
                  <div className="text-xs text-slate-500 flex items-center gap-1">
                    <Thermometer className="w-3.5 h-3.5 text-red-600" />
                    <span>Temperature</span>
                  </div>
                  <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-1">
                    {activeMachine.temperature_c}°C
                  </div>
                </div>
              </div>

              {/* 14-Day Equipment Sensor Time-Series */}
              {activeMachine.recent_readings && activeMachine.recent_readings.length > 0 && (
                <div className="border border-slate-200 rounded-md p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div>
                      <h4 className="text-xs font-semibold text-slate-900">
                        14-Day Equipment Telemetry Trend (UC4 Predictive Maintenance)
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        Vibration slope: {activeMachine.vibration_trend_slope > 0 ? '+' : ''}
                        {activeMachine.vibration_trend_slope} mm/s/day · Est. failure window ~
                        {activeMachine.predicted_failure_window_days} days
                      </p>
                    </div>
                  </div>
                  <div className="h-44 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={activeMachine.recent_readings} margin={{ top: 4, right: 12, left: -16, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                        <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#64748B' }} tickLine={false} axisLine={false} />
                        <YAxis yAxisId="left" tick={{ fontSize: 10, fill: '#0891B2' }} tickLine={false} axisLine={false} />
                        <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 10, fill: '#DC2626' }} tickLine={false} axisLine={false} />
                        <Tooltip
                          contentStyle={{ backgroundColor: '#0F172A', border: 'none', borderRadius: '6px', fontSize: '11px', color: '#F8FAFC' }}
                        />
                        <Legend wrapperStyle={{ fontSize: '11px' }} />
                        <Line yAxisId="left" type="monotone" dataKey="vibration" name="Vibration (mm/s)" stroke="#0891B2" strokeWidth={2} dot={false} />
                        <Line yAxisId="right" type="monotone" dataKey="temperature" name="Temp (°C)" stroke="#DC2626" strokeWidth={2} dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              {/* Priority Reasoning */}
              <div className="bg-slate-50 border border-slate-200 rounded-md p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-semibold text-slate-700">
                    Why {activeMachine.id} received {activeMachine.maintenance_priority}
                  </span>
                  <StatusLabel value={activeMachine.maintenance_priority} showIcon />
                </div>
                <ul className="space-y-1 text-xs text-slate-700 list-disc pl-4">
                  {activeMachine.priority_reasons.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>

              {/* Compatible Spare Parts Readiness */}
              <div>
                <h4 className="text-sm font-semibold text-slate-900 mb-2">
                  Compatible Spare Parts Readiness ({activeCompatibleParts.length})
                </h4>
                {activeCompatibleParts.length === 0 ? (
                  <p className="text-xs text-slate-500">No specific spare parts mapped to this asset.</p>
                ) : (
                  <div className="border border-slate-200 rounded-md divide-y divide-slate-100">
                    {activeCompatibleParts.map((part) => (
                      <div key={part.id} className="px-3 py-2 flex items-center justify-between gap-3 text-xs">
                        <div>
                          <span className="font-mono text-slate-500 mr-2">{part.id}</span>
                          <span className="font-medium text-slate-900">{part.name}</span>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="font-mono tabular-nums text-slate-600">
                            Stock: {part.current_stock}
                            {part.incoming_po_qty > 0 ? ` (+${part.incoming_po_qty} PO)` : ''} · 30d pred: {part.predicted_30d}
                          </span>
                          <StatusLabel value={part.stock_status} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Technician Field Notes */}
              {activeMachine.recent_notes && activeMachine.recent_notes.length > 0 && (
                <div>
                  <h4 className="text-sm font-semibold text-slate-900 mb-2 flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-cyan-700" />
                    <span>Technician Field Notes ({activeMachine.recent_notes.length})</span>
                  </h4>
                  <div className="border border-slate-200 rounded-md divide-y divide-slate-100">
                    {activeMachine.recent_notes.map((n) => (
                      <div key={n.note_id} className="p-3 text-xs">
                        <div className="flex items-center justify-between font-medium text-slate-900">
                          <span>{n.issue_category} · {n.work_order_id}</span>
                          <span className="font-mono text-slate-500">{n.note_id}</span>
                        </div>
                        <p className="text-slate-600 mt-1">{n.technician_notes}</p>
                        <div className="text-cyan-800 mt-1 font-medium">Action: {n.recommended_action}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Maintenance History & Breakdown Incidents */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <h4 className="text-sm font-semibold text-slate-900 mb-2 flex items-center gap-1.5">
                    <Wrench className="w-4 h-4 text-cyan-700" />
                    <span>Maintenance History ({activeLogs.length})</span>
                  </h4>
                  {activeLogs.length === 0 ? (
                    <p className="text-xs text-slate-500 border border-slate-200 rounded-md p-3">
                      No recent logs in trailing view.
                    </p>
                  ) : (
                    <div className="border border-slate-200 rounded-md divide-y divide-slate-100">
                      {activeLogs.slice(0, 6).map((log) => (
                        <div key={log.id} className="p-3 text-xs">
                          <div className="flex items-center justify-between font-medium text-slate-900">
                            <span>{log.maintenance_type} · {log.technician}</span>
                            <span className="font-mono text-slate-500">{log.maintenance_date}</span>
                          </div>
                          <p className="text-slate-600 mt-1">{log.notes}</p>
                          <div className="text-slate-500 mt-1 font-mono">
                            {log.duration_hours}h · Parts: {log.parts_used || 'None'} · {formatINR(log.cost)}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h4 className="text-sm font-semibold text-slate-900 mb-2 flex items-center gap-1.5">
                    <AlertOctagon className="w-4 h-4 text-red-600" />
                    <span>Breakdown Incidents ({activeBreakdowns.length})</span>
                  </h4>
                  {activeBreakdowns.length === 0 ? (
                    <p className="text-xs text-slate-500 border border-slate-200 rounded-md p-3">
                      Zero breakdown incidents recorded.
                    </p>
                  ) : (
                    <div className="border border-slate-200 rounded-md divide-y divide-slate-100">
                      {activeBreakdowns.slice(0, 6).map((bd) => (
                        <div key={bd.id} className="p-3 text-xs">
                          <div className="flex items-center justify-between">
                            <StatusLabel value={bd.severity} />
                            <span className="font-mono text-slate-500">{bd.incident_date}</span>
                          </div>
                          <p className="text-slate-800 font-medium mt-1">{bd.root_cause}</p>
                          <div className="text-slate-500 mt-1 font-mono">
                            Downtime: {bd.downtime_hours}h · Est. loss {formatINR(bd.estimated_loss)}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-3">
              <button
                onClick={() => handleQuickSchedule(activeMachine)}
                disabled={schedulingId === activeMachine.id}
                className="px-4 py-2 text-xs font-medium text-white bg-cyan-700 hover:bg-cyan-800 rounded-md transition-colors disabled:opacity-50"
              >
                {schedulingId === activeMachine.id ? 'Scheduling...' : 'Schedule Preventive Maintenance'}
              </button>
              <button
                onClick={() => onSelectMachine(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-100"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
