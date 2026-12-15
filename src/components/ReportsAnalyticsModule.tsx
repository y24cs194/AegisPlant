import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { Download } from 'lucide-react';
import type { AnalyticsOverview } from '../types';
import { formatINR, formatINRCompact } from '../utils/currency';

interface ReportsAnalyticsModuleProps {
  data: AnalyticsOverview;
}

function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const escape = (cell: string | number) => {
    const str = String(cell ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export const ReportsAnalyticsModule: React.FC<ReportsAnalyticsModuleProps> = ({ data }) => {
  const [monthsRange, setMonthsRange] = useState<'3' | '6' | '12'>('12');

  const slicedDemandTimeline = useMemo(() => {
    const count = Number(monthsRange);
    return data.demand_timeline.slice(-count);
  }, [data.demand_timeline, monthsRange]);

  const slicedDowntime = useMemo(() => {
    const count = Number(monthsRange);
    return data.downtime_by_month.slice(-count);
  }, [data.downtime_by_month, monthsRange]);

  const machineHealthBars = useMemo(
    () =>
      data.machine_assessments.slice(0, 25).map((m) => ({
        id: m.id,
        name: m.name,
        health: m.health_score,
        priorityScore: m.priority_score,
      })),
    [data.machine_assessments]
  );

  const exportDemandReport = () => {
    downloadCsv(
      'aegisplant_demand_forecast_report.csv',
      [
        'Part ID',
        'Part Name',
        'Category',
        'Demand Pattern',
        'Current Stock',
        'Incoming PO Qty',
        'Hist Monthly Avg',
        'Predicted 7d',
        'Predicted 30d',
        'Predicted 90d',
        'MAE',
        'RMSE',
        'Lead Time Days',
        'Recommended Reorder Qty',
        'Stock Status',
        'Confidence %',
      ],
      data.part_forecasts.map((p) => [
        p.id,
        p.name,
        p.category,
        p.demand_pattern,
        p.current_stock,
        p.incoming_po_qty,
        p.historical_monthly_avg,
        p.predicted_7d,
        p.predicted_30d,
        p.predicted_90d,
        p.mae,
        p.rmse,
        p.supplier_lead_time_days,
        p.recommended_reorder_qty,
        p.stock_status,
        p.model_confidence,
      ])
    );
  };

  const exportMaintenanceReport = () => {
    downloadCsv(
      'aegisplant_maintenance_priority_report.csv',
      [
        'Machine ID',
        'Machine Name',
        'Line',
        'Status',
        'Health Score',
        'Urgency Score',
        'Feasibility Status',
        'Feasibility Score',
        'Operating Hours',
        'Last Maintenance Date',
        'Breakdowns',
        'Criticality',
        'Maintenance Priority',
        'Downtime Risk Level',
        'Est Cost Exposure (INR)',
        'Explanation',
      ],
      data.machine_assessments.map((m) => [
        m.id,
        m.name,
        m.line,
        m.status,
        m.health_score,
        m.urgency_score,
        m.feasibility_status,
        m.feasibility_score,
        m.operating_hours,
        m.last_maintenance_date,
        m.breakdown_count,
        m.criticality,
        m.maintenance_priority,
        m.downtime_risk_level,
        m.estimated_cost_exposure,
        m.priority_explanation,
      ])
    );
  };

  const exportInventoryCostReport = () => {
    downloadCsv(
      'aegisplant_inventory_optimization_report.csv',
      [
        'Part ID',
        'Part Name',
        'Category',
        'Unit Cost (INR)',
        'Current Stock',
        'Incoming PO Qty',
        'Inventory Value (INR)',
        'Excess Qty',
        'Excess Value (INR)',
        'Potential Annual Savings (INR)',
        'Slow Moving',
        'Stock Status',
      ],
      data.part_forecasts.map((p) => [
        p.id,
        p.name,
        p.category,
        p.unit_cost,
        p.current_stock,
        p.incoming_po_qty,
        p.inventory_value,
        p.excess_qty,
        p.excess_value,
        p.potential_savings,
        p.is_slow_moving ? 'Yes' : 'No',
        p.stock_status,
      ])
    );
  };

  const exportBreakdownReport = () => {
    downloadCsv(
      'aegisplant_breakdown_history_report.csv',
      ['Incident ID', 'Machine ID', 'Date', 'Severity', 'Downtime Hours', 'Root Cause', 'Part ID', 'Estimated Loss (INR)'],
      data.breakdown_records.map((b) => [
        b.id,
        b.machine_id,
        b.incident_date,
        b.severity,
        b.downtime_hours,
        b.root_cause,
        b.part_id || '',
        b.estimated_loss,
      ])
    );
  };

  return (
    <div className="space-y-6">
      {/* Toolbar: Date Range & CSV Exports */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-slate-500">Time Horizon:</span>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['3', '6', '12'] as const).map((r) => (
              <button
                key={r}
                onClick={() => setMonthsRange(r)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  monthsRange === r ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Last {r} Months
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={exportDemandReport}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:border-cyan-600 hover:text-cyan-700"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Demand Forecast CSV</span>
          </button>
          <button
            onClick={exportMaintenanceReport}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:border-cyan-600 hover:text-cyan-700"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Maintenance Priority CSV</span>
          </button>
          <button
            onClick={exportInventoryCostReport}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:border-cyan-600 hover:text-cyan-700"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Inventory Cost CSV</span>
          </button>
          <button
            onClick={exportBreakdownReport}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-cyan-700"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Breakdowns CSV</span>
          </button>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 1. Predicted vs Actual Demand */}
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-slate-900">Predicted vs Actual Spare Parts Demand</h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            Model backtest comparison across trailing {monthsRange} months
          </p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={slicedDemandTimeline} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0F172A', border: 'none', borderRadius: '6px', fontSize: '12px', color: '#F8FAFC' }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Line type="monotone" dataKey="actual" name="Actual Demand" stroke="#0F172A" strokeWidth={2.2} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="predicted" name="ML Predicted" stroke="#0891B2" strokeWidth={2.2} strokeDasharray="4 4" dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 2. Inventory Cost Analysis */}
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-slate-900">Inventory Cost Analysis by Category (INR ₹)</h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            Current tied-up capital vs optimal recommended inventory level
          </p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.category_cost_breakdown} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="category" tick={{ fontSize: 10, fill: '#64748B' }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} tickLine={false} axisLine={false} tickFormatter={(v) => formatINRCompact(Number(v))} />
                <Tooltip
                  formatter={(val) => formatINR(Number(val ?? 0))}
                  contentStyle={{ backgroundColor: '#0F172A', border: 'none', borderRadius: '6px', fontSize: '12px', color: '#F8FAFC' }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="current_value" name="Current Value (₹)" fill="#0F172A" radius={[3, 3, 0, 0]} />
                <Bar dataKey="optimal_value" name="Optimal Value (₹)" fill="#0891B2" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 3. Machine Health Analysis */}
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-slate-900">Machine Health Score Distribution</h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            Composite 0–100 score per machine ordered by priority urgency
          </p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={machineHealthBars} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="id" tick={{ fontSize: 10, fill: '#64748B' }} tickLine={false} axisLine={false} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0F172A', border: 'none', borderRadius: '6px', fontSize: '12px', color: '#F8FAFC' }}
                />
                <Bar dataKey="health" name="Health Score" radius={[3, 3, 0, 0]}>
                  {machineHealthBars.map((entry) => (
                    <Cell
                      key={entry.id}
                      fill={
                        entry.health < 45
                          ? '#DC2626'
                          : entry.health < 65
                          ? '#D97706'
                          : entry.health < 80
                          ? '#0891B2'
                          : '#16A34A'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 4. Maintenance Priority & Breakdown History */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <h3 className="text-sm font-semibold text-slate-900">Maintenance Priority Mix</h3>
            <p className="text-xs text-slate-500 mt-0.5 mb-2">Fleet share by priority tier</p>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.priority_distribution}
                    dataKey="count"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={44}
                    outerRadius={72}
                    paddingAngle={2}
                  >
                    {data.priority_distribution.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{ backgroundColor: '#0F172A', border: 'none', borderRadius: '6px', fontSize: '12px', color: '#F8FAFC' }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <h3 className="text-sm font-semibold text-slate-900">Breakdown Downtime Trend</h3>
            <p className="text-xs text-slate-500 mt-0.5 mb-2">Monthly unplanned downtime hours</p>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={slicedDowntime} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 10, fill: '#64748B' }} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: '#64748B' }} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#0F172A', border: 'none', borderRadius: '6px', fontSize: '12px', color: '#F8FAFC' }}
                  />
                  <Bar dataKey="hours" name="Downtime Hours" fill="#DC2626" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
