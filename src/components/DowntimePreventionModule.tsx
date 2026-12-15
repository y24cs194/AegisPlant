import React, { useMemo, useState } from 'react';
import { CalendarPlus, PackageX, ShieldAlert } from 'lucide-react';
import type { MachineAssessment, RiskLevel } from '../types';
import { StatusLabel, healthBarColor, healthTextColor } from './StatusText';
import { formatINR } from '../utils/currency';

interface DowntimePreventionModuleProps {
  machines: MachineAssessment[];
  onScheduleMaintenance: (machineId: string, taskTitle: string, priority: string) => Promise<void>;
  onSelectMachine: (machineId: string) => void;
}

export const DowntimePreventionModule: React.FC<DowntimePreventionModuleProps> = ({
  machines,
  onScheduleMaintenance,
  onSelectMachine,
}) => {
  const [riskFilter, setRiskFilter] = useState<'All' | RiskLevel>('All');
  const [schedulingId, setSchedulingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const sortedByRisk = useMemo(() => {
    return [...machines]
      .sort((a, b) => b.downtime_risk_score - a.downtime_risk_score)
      .filter((m) => (riskFilter === 'All' ? true : m.downtime_risk_level === riskFilter));
  }, [machines, riskFilter]);

  const riskCounts = useMemo(() => {
    const map: Record<RiskLevel, number> = {
      'Critical Risk': 0,
      'High Risk': 0,
      'Moderate Risk': 0,
      'Low Risk': 0,
    };
    machines.forEach((m) => {
      map[m.downtime_risk_level]++;
    });
    return map;
  }, [machines]);

  const totalHoursAtRisk = useMemo(
    () =>
      machines
        .filter((m) => m.downtime_risk_level === 'Critical Risk' || m.downtime_risk_level === 'High Risk')
        .reduce((acc, m) => acc + m.estimated_downtime_hours_at_risk, 0),
    [machines]
  );

  const blockedByPartsCount = useMemo(
    () => machines.filter((m) => m.blocking_parts.length > 0).length,
    [machines]
  );

  const handleSchedule = async (m: MachineAssessment) => {
    setSchedulingId(m.id);
    setFeedback(null);
    try {
      await onScheduleMaintenance(
        m.id,
        `Downtime Prevention Service — ${m.name}`,
        m.downtime_risk_level.replace(' Risk', '')
      );
      setFeedback(`Preventive work order added to schedule for ${m.id}.`);
    } finally {
      setSchedulingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Risk KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-slate-900 border border-slate-800 rounded-lg p-4 text-white">
          <div className="text-xs font-medium text-slate-400">Critical & High Risk Assets</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-red-400 mt-1.5">
            {riskCounts['Critical Risk'] + riskCounts['High Risk']} machines
          </div>
          <div className="text-xs text-slate-400 mt-1">
            {riskCounts['Critical Risk']} critical · {riskCounts['High Risk']} high risk
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Est. Downtime Hours at Risk</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-amber-700 mt-1.5">
            {totalHoursAtRisk.toFixed(1)} hrs
          </div>
          <div className="text-xs text-slate-500 mt-1">Across high-risk equipment</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Spares-Coupled Delay Risk</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1.5">
            {blockedByPartsCount} machines
          </div>
          <div className="text-xs text-slate-500 mt-1">Have depleted compatible spare parts</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Production Cost Exposure (INR)</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-red-700 mt-1.5">
            {formatINR(
              machines
                .filter((m) => m.downtime_risk_level === 'Critical Risk' || m.downtime_risk_level === 'High Risk')
                .reduce((a, m) => a + m.estimated_cost_exposure, 0)
            )}
          </div>
          <div className="text-xs text-slate-500 mt-1">Avoidable with preventive scheduling</div>
        </div>
      </div>

      {feedback && (
        <div className="bg-cyan-50 border border-cyan-200 text-cyan-900 px-4 py-3 rounded-lg text-sm flex items-center justify-between">
          <span>{feedback}</span>
          <button onClick={() => setFeedback(null)} className="text-xs font-medium underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          {(['All', 'Critical Risk', 'High Risk', 'Moderate Risk', 'Low Risk'] as const).map((lvl) => (
            <button
              key={lvl}
              onClick={() => setRiskFilter(lvl)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                riskFilter === lvl ? 'bg-slate-900 text-white' : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              {lvl} {lvl !== 'All' ? `(${riskCounts[lvl]})` : `(${machines.length})`}
            </button>
          ))}
        </div>
      </div>

      {/* Risk Cards Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {sortedByRisk.map((m) => (
          <div
            key={m.id}
            className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs text-slate-500 flex items-center gap-1.5">
                    <span className="font-mono font-semibold text-slate-700">{m.id}</span>
                    <span aria-hidden="true">·</span>
                    <span>{m.line}</span>
                    <span aria-hidden="true">·</span>
                    <span>{m.criticality} Criticality</span>
                  </div>
                  <button
                    onClick={() => onSelectMachine(m.id)}
                    className="text-base font-semibold text-slate-900 hover:text-cyan-700 mt-1 text-left"
                  >
                    {m.name}
                  </button>
                </div>
                <StatusLabel value={m.downtime_risk_level} showIcon />
              </div>

              <div className="grid grid-cols-3 gap-3 mt-4 pt-3 border-t border-slate-100">
                <div>
                  <div className="text-xs text-slate-500">Health Score</div>
                  <div className={`text-sm font-bold font-mono tabular-nums mt-0.5 ${healthTextColor(m.health_score)}`}>
                    {m.health_score}/100
                  </div>
                  <div className="h-1 bg-slate-100 rounded-full overflow-hidden mt-1">
                    <div className={`h-full ${healthBarColor(m.health_score)}`} style={{ width: `${m.health_score}%` }} />
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Est. Downtime Risk</div>
                  <div className="text-sm font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                    {m.estimated_downtime_hours_at_risk} hours
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Cost Exposure</div>
                  <div className="text-sm font-bold font-mono tabular-nums text-red-700 mt-0.5">
                    {formatINR(m.estimated_cost_exposure)}
                  </div>
                </div>
              </div>

              <div className="mt-4 space-y-1.5">
                <div className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5 text-slate-500" />
                  <span>Risk Classification Factors</span>
                </div>
                <ul className="text-xs text-slate-600 space-y-1 list-disc pl-4">
                  {m.risk_reasons.map((reason, idx) => (
                    <li key={idx}>{reason}</li>
                  ))}
                </ul>
              </div>

              {m.blocking_parts.length > 0 && (
                <div className="mt-3 bg-amber-50 border border-amber-200 rounded-md p-3">
                  <div className="text-xs font-semibold text-amber-900 flex items-center gap-1.5">
                    <PackageX className="w-3.5 h-3.5 text-amber-700" />
                    <span>Spare Parts Shortage Delaying Repair ({m.feasibility_status})</span>
                  </div>
                  <div className="mt-1.5 space-y-1">
                    {m.blocking_parts.map((bp) => (
                      <div key={bp.id} className="text-xs text-amber-800 flex items-center justify-between gap-2">
                        <span className="truncate">
                          <span className="font-mono font-medium">{bp.id}</span> · {bp.name}
                        </span>
                        <span className="font-mono tabular-nums shrink-0">
                          {bp.current_stock} left
                          {bp.incoming_po_qty > 0 ? ` (+${bp.incoming_po_qty} PO)` : ''} ({bp.stock_status})
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
              <button
                onClick={() => onSelectMachine(m.id)}
                className="text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                Inspect Asset Telemetry
              </button>
              <button
                onClick={() => handleSchedule(m)}
                disabled={schedulingId === m.id}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-cyan-700 rounded-md transition-colors disabled:opacity-50"
              >
                <CalendarPlus className="w-3.5 h-3.5" />
                <span>{schedulingId === m.id ? 'Scheduling...' : 'Schedule Preventive PM'}</span>
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
