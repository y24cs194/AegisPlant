import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { Search, Truck, ShieldCheck } from 'lucide-react';
import type { AnalyticsOverview, PartForecast } from '../types';
import { StatusLabel } from './StatusText';
import { formatINR, formatINRCompact } from '../utils/currency';

interface InventoryOptimizationModuleProps {
  data: AnalyticsOverview;
}

type OptFilter = 'all' | 'overstocked' | 'low_stock' | 'critical' | 'reorder' | 'slow_moving';
type ViewSection = 'optimization' | 'criticality' | 'suppliers';

const PAGE_SIZE = 25;

export const InventoryOptimizationModule: React.FC<InventoryOptimizationModuleProps> = ({ data }) => {
  const [section, setSection] = useState<ViewSection>('optimization');
  const [filter, setFilter] = useState<OptFilter>('all');
  const [vedFilter, setVedFilter] = useState<'All' | 'Vital' | 'Essential' | 'Desirable'>('All');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const { part_forecasts, category_cost_breakdown, kpis, supplier_analysis, criticality_distribution } = data;

  const counts = useMemo(() => {
    return {
      all: part_forecasts.length,
      overstocked: part_forecasts.filter((p) => p.stock_status === 'Overstocked').length,
      low_stock: part_forecasts.filter((p) => p.stock_status === 'Low Stock').length,
      critical: part_forecasts.filter((p) => p.stock_status === 'Critical Shortage').length,
      reorder: part_forecasts.filter((p) => p.recommended_reorder_qty > 0).length,
      slow_moving: part_forecasts.filter((p) => p.is_slow_moving).length,
    };
  }, [part_forecasts]);

  const excessCapital = useMemo(
    () => part_forecasts.reduce((acc, p) => acc + p.excess_value, 0),
    [part_forecasts]
  );

  const filteredParts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return part_forecasts.filter((p: PartForecast) => {
      if (filter === 'overstocked' && p.stock_status !== 'Overstocked') return false;
      if (filter === 'low_stock' && p.stock_status !== 'Low Stock') return false;
      if (filter === 'critical' && p.stock_status !== 'Critical Shortage') return false;
      if (filter === 'reorder' && p.recommended_reorder_qty <= 0) return false;
      if (filter === 'slow_moving' && !p.is_slow_moving) return false;
      if (vedFilter !== 'All' && p.ved_criticality !== vedFilter) return false;
      if (q) {
        return (
          p.id.toLowerCase().includes(q) ||
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.supplier_name.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [part_forecasts, filter, vedFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filteredParts.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedParts = useMemo(
    () => filteredParts.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredParts, safePage]
  );

  const filterTabs: { id: OptFilter; label: string; count: number }[] = [
    { id: 'all', label: 'All Parts', count: counts.all },
    { id: 'critical', label: 'Critical Shortages', count: counts.critical },
    { id: 'low_stock', label: 'Low Stock', count: counts.low_stock },
    { id: 'reorder', label: 'Reorder Required', count: counts.reorder },
    { id: 'overstocked', label: 'Overstocked', count: counts.overstocked },
    { id: 'slow_moving', label: 'Slow-Moving', count: counts.slow_moving },
  ];

  return (
    <div className="space-y-6">
      {/* Optimization & Criticality KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Current Inventory Valuation</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1.5">
            {formatINR(kpis.estimated_inventory_cost)}
          </div>
          <div className="text-xs text-slate-500 mt-1">Across {kpis.total_spare_parts} automotive SKUs</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Excess Capital Tied Up</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-amber-700 mt-1.5">
            {formatINR(excessCapital)}
          </div>
          <div className="text-xs text-slate-500 mt-1">{counts.overstocked} overstocked SKUs</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-lg p-4 text-white">
          <div className="text-xs font-medium text-slate-400">Potential Annual Cost Savings</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-cyan-400 mt-1.5">
            {formatINR(kpis.potential_annual_savings)}
          </div>
          <div className="text-xs text-slate-400 mt-1">Avoid over-ordering & carrying costs</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Vital Parts & Supplier Risk</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-red-700 mt-1.5">
            {kpis.vital_parts_at_risk} vital · {kpis.delayed_suppliers_count} delayed
          </div>
          <div className="text-xs text-slate-500 mt-1">{kpis.open_purchase_orders_count} open POs ({kpis.incoming_po_units} units)</div>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
        <button
          onClick={() => setSection('optimization')}
          className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
            section === 'optimization' ? 'bg-slate-900 text-white' : 'text-slate-700 hover:text-slate-900'
          }`}
        >
          Cost Optimization & Reordering (UC3)
        </button>
        <button
          onClick={() => setSection('criticality')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
            section === 'criticality' ? 'bg-slate-900 text-white' : 'text-slate-700 hover:text-slate-900'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>ABC-VED Criticality Analysis (UC6)</span>
        </button>
        <button
          onClick={() => setSection('suppliers')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
            section === 'suppliers' ? 'bg-slate-900 text-white' : 'text-slate-700 hover:text-slate-900'
          }`}
        >
          <Truck className="w-3.5 h-3.5" />
          <span>Supplier Delay Prediction (UC7)</span>
        </button>
      </div>

      {/* Section: Supplier Analysis (UC7) */}
      {section === 'suppliers' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="p-5 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">
              Tier-1 Supplier Lead-Time & Predicted Delivery Delay Risk ({supplier_analysis.length} Vendors)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Leakage-free delay probability trained on historical arrived Purchase Orders; reorder points adjust for expected delay
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Supplier</th>
                  <th className="py-3 px-4">Location</th>
                  <th className="py-3 px-4 text-right">Promised</th>
                  <th className="py-3 px-4 text-right">Pred. Delay</th>
                  <th className="py-3 px-4 text-right">Delay Risk %</th>
                  <th className="py-3 px-4 text-right">On-Time %</th>
                  <th className="py-3 px-4 text-right">SKUs / Short / Open POs</th>
                  <th className="py-3 px-4 text-right">Delay Exposure (INR)</th>
                  <th className="py-3 px-4">Reliability</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {supplier_analysis.map((sup) => (
                  <tr key={sup.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{sup.name}</div>
                      <div className="text-xs font-mono text-slate-500">{sup.id}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">{sup.region}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-700">
                      {sup.promised_lead_time_days}d
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs font-semibold text-amber-700">
                      +{sup.predicted_delay_days}d
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs font-semibold text-slate-900">
                      {sup.predicted_delay_probability}%
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs">
                      <span className={sup.on_time_delivery_pct < 80 ? 'text-red-700 font-semibold' : 'text-slate-700'}>
                        {sup.on_time_delivery_pct}%
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                      <span>{sup.parts_supplied_count}</span>
                      <span className="text-slate-400"> / </span>
                      <span className={sup.shortage_parts_count > 0 ? 'text-red-700 font-semibold' : 'text-emerald-700'}>
                        {sup.shortage_parts_count}
                      </span>
                      <span className="text-slate-400"> / </span>
                      <span className="text-cyan-700">{sup.open_pos_count}</span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs font-semibold text-slate-900">
                      {formatINR(sup.delay_risk_exposure)}
                    </td>
                    <td className="py-3 px-4">
                      <StatusLabel
                        value={
                          sup.reliability_rating === 'Low'
                            ? 'Critical'
                            : sup.reliability_rating === 'Medium'
                            ? 'Medium'
                            : 'Optimal'
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Section: ABC-VED Criticality Analysis (UC6) */}
      {section === 'criticality' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {criticality_distribution.map((c) => (
            <button
              key={c.name}
              onClick={() => {
                setVedFilter(c.name as 'Vital' | 'Essential' | 'Desirable');
                setSection('optimization');
                setPage(1);
              }}
              className="bg-white border border-slate-200 rounded-lg p-5 text-left hover:border-cyan-600 transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-900">{c.name} Spare Parts</span>
                <StatusLabel value={c.name === 'Vital' ? 'Critical' : c.name === 'Essential' ? 'Medium' : 'Optimal'} />
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-2">
                {c.count} SKUs
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Inventory value: {formatINR(c.value)} · Click to filter catalog
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Category Capital Allocation Chart */}
      {section === 'optimization' && (
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-slate-900">
              Inventory Capital vs Optimal Target by Category (INR ₹)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Compares current on-hand valuation against optimal delay-adjusted target stock
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={category_cost_breakdown} margin={{ top: 8, right: 16, left: 4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="category" tick={{ fontSize: 10, fill: '#475569' }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} tickLine={false} axisLine={false} tickFormatter={(v) => formatINRCompact(Number(v))} />
                <Tooltip
                  formatter={(val) => formatINR(Number(val ?? 0))}
                  contentStyle={{
                    backgroundColor: '#0F172A',
                    border: 'none',
                    borderRadius: '6px',
                    fontSize: '12px',
                    color: '#F8FAFC',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="current_value" name="Current Value (₹)" fill="#0F172A" radius={[3, 3, 0, 0]} />
                <Bar dataKey="optimal_value" name="Optimal Target (₹)" fill="#0891B2" radius={[3, 3, 0, 0]} />
                <Bar dataKey="excess_value" name="Excess Capital (₹)" fill="#D97706" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Full Parts Optimization + Criticality Table */}
      {section !== 'suppliers' && (
        <div className="bg-white border border-slate-200 rounded-lg">
          <div className="p-4 border-b border-slate-200 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {filterTabs.map((t) => (
                <button
                  key={t.id}
                  onClick={() => {
                    setFilter(t.id);
                    setPage(1);
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    filter === t.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.label} ({t.count})
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={vedFilter}
                onChange={(e) => {
                  setVedFilter(e.target.value as 'All' | 'Vital' | 'Essential' | 'Desirable');
                  setPage(1);
                }}
                aria-label="Filter by VED criticality"
                className="px-3 py-2 text-xs border border-slate-200 rounded-md bg-white text-slate-700"
              >
                {['All', 'Vital', 'Essential', 'Desirable'].map((v) => (
                  <option key={v} value={v}>
                    {v === 'All' ? 'All VED Tiers' : `${v} Criticality`}
                  </option>
                ))}
              </select>
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Filter parts or vendor..."
                  className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-md focus:outline-none focus:border-cyan-600"
                />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Part</th>
                  <th className="py-3 px-4">ABC-VED</th>
                  <th className="py-3 px-4 text-right">Stock / Incoming PO</th>
                  <th className="py-3 px-4 text-right">30d Pred.</th>
                  <th className="py-3 px-4 text-right">Days Supply</th>
                  <th className="py-3 px-4 text-right">Stock Value</th>
                  <th className="py-3 px-4 text-right">Excess Qty</th>
                  <th className="py-3 px-4 text-right">Net Reorder</th>
                  <th className="py-3 px-4 text-right">Est. Savings</th>
                  <th className="py-3 px-4">Classification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {pagedParts.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-slate-900">
                        <span className="font-mono text-xs text-slate-500 mr-1.5">{p.id}</span>
                        {p.name}
                      </div>
                      <div className="text-xs text-slate-500">
                        {p.supplier_name} · {formatINR(p.unit_cost)}/u · {p.effective_lead_time_days}d eff. lead
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-xs font-medium text-slate-700 whitespace-nowrap">
                      {p.criticality_matrix}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                      <span className="font-semibold text-slate-900">{p.current_stock}</span>
                      {p.incoming_po_qty > 0 && (
                        <span className="text-cyan-700 ml-1">+{p.incoming_po_qty} PO</span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-slate-700">
                      {p.predicted_30d}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-slate-700">
                      {p.days_of_supply >= 900 ? '900+' : `${p.days_of_supply}d`}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-slate-900 whitespace-nowrap">
                      {formatINR(p.inventory_value)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs">
                      {p.excess_qty > 0 ? (
                        <span className="text-amber-700 font-semibold">+{p.excess_qty}</span>
                      ) : (
                        <span className="text-slate-400">0</span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs font-semibold text-cyan-700 whitespace-nowrap">
                      {p.recommended_reorder_qty > 0 ? `${p.recommended_reorder_qty} units` : 'Hold'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-emerald-700 whitespace-nowrap">
                      {p.potential_savings > 0 ? formatINR(p.potential_savings) : '—'}
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="flex items-center gap-1.5">
                        <StatusLabel value={p.stock_status} />
                        {p.is_slow_moving && (
                          <span className="text-[11px] text-slate-500 font-medium">· Slow</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
            <span>
              Showing {(safePage - 1) * PAGE_SIZE + (pagedParts.length > 0 ? 1 : 0)}–
              {(safePage - 1) * PAGE_SIZE + pagedParts.length} of {filteredParts.length} SKUs
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={safePage <= 1}
                className="px-2.5 py-1 border border-slate-200 rounded bg-white hover:bg-slate-50 disabled:opacity-40"
              >
                Previous
              </button>
              <span className="font-mono tabular-nums">
                Page {safePage} / {totalPages}
              </span>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage >= totalPages}
                className="px-2.5 py-1 border border-slate-200 rounded bg-white hover:bg-slate-50 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
