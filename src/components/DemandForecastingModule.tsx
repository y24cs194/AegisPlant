import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import { Search, SlidersHorizontal, TrendingUp, ShoppingCart, CheckCircle2 } from 'lucide-react';
import type { PartForecast } from '../types';
import { StatusLabel } from './StatusText';
import { formatINR } from '../utils/currency';

interface DemandForecastingModuleProps {
  parts: PartForecast[];
  onCreatePurchaseOrder: (partId: string, supplierId: string | undefined, qty: number, unitPrice: number) => Promise<string>;
}

const PAGE_SIZE = 25;

export const DemandForecastingModule: React.FC<DemandForecastingModuleProps> = ({
  parts,
  onCreatePurchaseOrder,
}) => {
  const [horizon, setHorizon] = useState<'7' | '30' | '90'>('30');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [vedFilter, setVedFilter] = useState('All');
  const [patternFilter, setPatternFilter] = useState<'All' | 'Continuous' | 'Intermittent'>('All');
  const [page, setPage] = useState(1);
  const [selectedPartId, setSelectedPartId] = useState<string>(parts[0]?.id ?? '');
  const [confirmPoPart, setConfirmPoPart] = useState<PartForecast | null>(null);
  const [creatingPo, setCreatingPo] = useState(false);
  const [poNotice, setPoNotice] = useState<string | null>(null);

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(parts.map((p) => p.category))).sort()],
    [parts]
  );

  const filteredParts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return parts.filter((p) => {
      if (categoryFilter !== 'All' && p.category !== categoryFilter) return false;
      if (statusFilter !== 'All' && p.stock_status !== statusFilter) return false;
      if (vedFilter !== 'All' && p.ved_criticality !== vedFilter) return false;
      if (patternFilter !== 'All' && p.demand_pattern !== patternFilter) return false;
      if (q) {
        return (
          p.id.toLowerCase().includes(q) ||
          p.name.toLowerCase().includes(q) ||
          p.supplier_name.toLowerCase().includes(q) ||
          p.compatible_machines.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [parts, search, categoryFilter, statusFilter, vedFilter, patternFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredParts.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedParts = useMemo(
    () => filteredParts.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredParts, safePage]
  );

  const selectedPart = useMemo(
    () => parts.find((p) => p.id === selectedPartId) ?? filteredParts[0] ?? parts[0],
    [parts, filteredParts, selectedPartId]
  );

  const selectedChartData = useMemo(() => {
    if (!selectedPart) return [];
    const hist = selectedPart.monthly_series.map((pt) => ({
      month: pt.month,
      actual: pt.actual,
      forecast: pt.predicted,
    }));
    const m1 = selectedPart.predicted_30d;
    const m2 = Math.max(0.2, Number(((selectedPart.predicted_90d - m1) / 2).toFixed(1)));
    return [
      ...hist,
      { month: 'Next +30d', actual: null as number | null, forecast: m1 },
      { month: 'Next +60d', actual: null as number | null, forecast: m2 },
      { month: 'Next +90d', actual: null as number | null, forecast: m2 },
    ];
  }, [selectedPart]);

  const getHorizonDemand = (p: PartForecast) => {
    if (horizon === '7') return p.predicted_7d;
    if (horizon === '90') return p.predicted_90d;
    return p.predicted_30d;
  };

  const handleConfirmPo = async () => {
    if (!confirmPoPart) return;
    setCreatingPo(true);
    setPoNotice(null);
    try {
      const qty = Math.max(1, confirmPoPart.recommended_reorder_qty || confirmPoPart.dynamic_reorder_point);
      const poId = await onCreatePurchaseOrder(
        confirmPoPart.id,
        confirmPoPart.supplier_id,
        qty,
        confirmPoPart.unit_cost
      );
      setPoNotice(
        `Confirmed & created Purchase Order ${poId} for ${qty} ${confirmPoPart.unit_of_measure ?? 'units'} of ${confirmPoPart.id} (${formatINR(qty * confirmPoPart.unit_cost)}).`
      );
      setConfirmPoPart(null);
    } finally {
      setCreatingPo(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Time-Series Demand Forecast & Incoming PO-Netted Reordering
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Auto-selects Holt-WMA-OLS (Continuous) or Croston-SBA (Intermittent) · Netted against open Purchase Orders
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start lg:self-auto">
            {(['7', '30', '90'] as const).map((h) => (
              <button
                key={h}
                onClick={() => setHorizon(h)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  horizon === h ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {h}-Day Horizon
              </button>
            ))}
          </div>
        </div>

        {poNotice && (
          <div className="mt-4 bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-3 rounded-md text-xs flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 font-medium">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              {poNotice}
            </span>
            <button onClick={() => setPoNotice(null)} className="underline shrink-0">Dismiss</button>
          </div>
        )}

        {confirmPoPart && (
          <div className="mt-4 bg-amber-50 border border-amber-200 text-amber-950 px-4 py-3 rounded-md text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="font-semibold">Confirm Purchase Order Creation: </span>
              Order{' '}
              <span className="font-mono font-semibold">
                {Math.max(1, confirmPoPart.recommended_reorder_qty || confirmPoPart.dynamic_reorder_point)}
              </span>{' '}
              {confirmPoPart.unit_of_measure ?? 'units'} of{' '}
              <span className="font-mono font-semibold">{confirmPoPart.id}</span> ({confirmPoPart.name}) from{' '}
              {confirmPoPart.supplier_name} for{' '}
              <span className="font-mono font-semibold">
                {formatINR(
                  Math.max(1, confirmPoPart.recommended_reorder_qty || confirmPoPart.dynamic_reorder_point) *
                    confirmPoPart.unit_cost
                )}
              </span>
              ?
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={handleConfirmPo}
                disabled={creatingPo}
                className="px-3 py-1.5 font-medium text-white bg-slate-900 hover:bg-cyan-700 rounded-md disabled:opacity-50"
              >
                {creatingPo ? 'Creating PO...' : 'Confirm & Issue PO'}
              </button>
              <button
                onClick={() => setConfirmPoPart(null)}
                className="px-3 py-1.5 font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-100"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {selectedPart ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-5">
            <div className="lg:col-span-4 space-y-4">
              <div>
                <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                  <span className="font-mono font-medium text-slate-700">{selectedPart.id}</span>
                  <span aria-hidden="true">·</span>
                  <span>{selectedPart.category}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-slate-800">{selectedPart.criticality_matrix}</span>
                </div>
                <h3 className="text-lg font-semibold text-slate-900 mt-1">{selectedPart.name}</h3>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <StatusLabel value={selectedPart.stock_status} showIcon />
                  <span className="text-xs font-medium text-slate-600">
                    {selectedPart.forecast_method}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                <div>
                  <div className="text-xs text-slate-500">Current Stock / Incoming PO</div>
                  <div className="text-base font-bold font-mono tabular-nums text-slate-900">
                    {selectedPart.current_stock}
                    {selectedPart.incoming_po_qty > 0 && (
                      <span className="text-cyan-700 text-xs font-semibold ml-1.5">
                        (+{selectedPart.incoming_po_qty} PO)
                      </span>
                    )}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Predicted ({horizon}d)</div>
                  <div className="text-base font-bold font-mono tabular-nums text-cyan-700">
                    {getHorizonDemand(selectedPart)} {selectedPart.unit_of_measure ?? 'units'}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Delay-Adj. Reorder Pt</div>
                  <div className="text-sm font-semibold font-mono tabular-nums text-slate-800">
                    {selectedPart.dynamic_reorder_point} (SS: {selectedPart.safety_stock})
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Net Recommended Order</div>
                  <div className="text-sm font-semibold font-mono tabular-nums text-slate-900">
                    {selectedPart.recommended_reorder_qty > 0
                      ? `${selectedPart.recommended_reorder_qty} (${formatINR(selectedPart.recommended_reorder_qty * selectedPart.unit_cost)})`
                      : 'Covered by Stock / PO'}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Effective Lead Time</div>
                  <div className="text-sm font-mono tabular-nums text-slate-700">
                    {selectedPart.effective_lead_time_days}d ({selectedPart.supplier_lead_time_days}d + {selectedPart.supplier_delay_days}d)
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Model Error (MAE / RMSE)</div>
                  <div className="text-sm font-mono tabular-nums text-emerald-700">
                    {selectedPart.mae} / {selectedPart.rmse} ({selectedPart.model_confidence}%)
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                <div className="text-slate-600 truncate">
                  <span className="font-medium text-slate-700">Mapped Assets: </span>
                  <span className="font-mono">{selectedPart.compatible_machines || 'General Plant'}</span>
                </div>
                <button
                  onClick={() => setConfirmPoPart(selectedPart)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 font-medium text-white bg-slate-900 hover:bg-cyan-700 rounded-md shrink-0"
                >
                  <ShoppingCart className="w-3.5 h-3.5" />
                  <span>Raise PO</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-8 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={selectedChartData} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0F172A',
                      border: 'none',
                      borderRadius: '6px',
                      fontSize: '12px',
                      color: '#F8FAFC',
                    }}
                  />
                  <ReferenceLine
                    y={selectedPart.dynamic_reorder_point}
                    stroke="#D97706"
                    strokeDasharray="3 3"
                    label={{ value: 'Reorder Pt', position: 'insideTopRight', fill: '#D97706', fontSize: 11 }}
                  />
                  <Bar dataKey="actual" name="Historical Actual" fill="#CBD5E1" radius={[3, 3, 0, 0]} barSize={20} />
                  <Line
                    type="monotone"
                    dataKey="forecast"
                    name="ML Forecast"
                    stroke="#0891B2"
                    strokeWidth={2.5}
                    dot={{ r: 3, fill: '#0891B2' }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
        ) : null}
      </div>

      {/* Filter Toolbar & Full Forecast Table */}
      <div className="bg-white border border-slate-200 rounded-lg">
        <div className="p-4 border-b border-slate-200 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search part ID, name, OEM supplier, or asset ID..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-cyan-500/30 focus:border-cyan-600"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1.5 text-xs text-slate-500">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Filter:</span>
            </div>
            <select
              value={patternFilter}
              onChange={(e) => {
                setPatternFilter(e.target.value as 'All' | 'Continuous' | 'Intermittent');
                setPage(1);
              }}
              aria-label="Filter by demand pattern"
              className="px-2.5 py-2 text-xs border border-slate-200 rounded-md bg-white text-slate-700"
            >
              <option value="All">All Demand Patterns</option>
              <option value="Continuous">Continuous (Holt-WMA)</option>
              <option value="Intermittent">Intermittent (Croston-SBA)</option>
            </select>
            <select
              value={vedFilter}
              onChange={(e) => {
                setVedFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by VED criticality"
              className="px-2.5 py-2 text-xs border border-slate-200 rounded-md bg-white text-slate-700"
            >
              {['All', 'Vital', 'Essential', 'Desirable'].map((v) => (
                <option key={v} value={v}>
                  {v === 'All' ? 'All VED Tiers' : `${v} Parts`}
                </option>
              ))}
            </select>
            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by category"
              className="px-2.5 py-2 text-xs border border-slate-200 rounded-md bg-white text-slate-700"
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat === 'All' ? 'All Categories' : cat}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by stock status"
              className="px-2.5 py-2 text-xs border border-slate-200 rounded-md bg-white text-slate-700"
            >
              {['All', 'Critical Shortage', 'Low Stock', 'Reorder Required', 'Optimal', 'Overstocked'].map((st) => (
                <option key={st} value={st}>
                  {st === 'All' ? 'All Statuses' : st}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Part ID</th>
                <th className="py-3 px-4">Part Name & Supplier</th>
                <th className="py-3 px-4">ABC-VED · Pattern</th>
                <th className="py-3 px-4 text-right">Stock / PO</th>
                <th className="py-3 px-4 text-right">Unit Price</th>
                <th className="py-3 px-4 text-right">Pred ({horizon}d)</th>
                <th className="py-3 px-4 text-right">MAE / RMSE</th>
                <th className="py-3 px-4 text-right">Net Reorder</th>
                <th className="py-3 px-4">Stock Status</th>
                <th className="py-3 px-4 text-right">Trend</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {pagedParts.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-8 text-center text-sm text-slate-500">
                    No spare parts match your search and filter criteria.
                  </td>
                </tr>
              ) : (
                pagedParts.map((part) => {
                  const isSelected = selectedPart?.id === part.id;
                  return (
                    <tr
                      key={part.id}
                      onClick={() => setSelectedPartId(part.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-cyan-50/60' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-2.5 px-4 font-mono text-xs font-medium text-slate-700 whitespace-nowrap">
                        {part.id}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-slate-900">{part.name}</div>
                        <div className="text-xs text-slate-500">
                          {part.category} · {part.supplier_name} · {part.effective_lead_time_days}d eff. lead
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-xs font-medium text-slate-700 whitespace-nowrap">
                        <div>{part.criticality_matrix}</div>
                        <div className="text-[11px] text-slate-400">{part.demand_pattern}</div>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                        <span className="font-semibold text-slate-900">{part.current_stock}</span>
                        {part.incoming_po_qty > 0 && (
                          <span className="text-cyan-700 ml-1">(+{part.incoming_po_qty} PO)</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                        {formatINR(part.unit_cost)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-cyan-700">
                        {getHorizonDemand(part)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                        {part.mae} / {part.rmse}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                        {part.recommended_reorder_qty > 0 ? `+${part.recommended_reorder_qty}` : '—'}
                      </td>
                      <td className="py-2.5 px-4">
                        <StatusLabel value={part.stock_status} />
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 ${
                            part.trend_slope_per_month > 0.15
                              ? 'text-amber-700'
                              : part.trend_slope_per_month < -0.1
                              ? 'text-emerald-700'
                              : 'text-slate-500'
                          }`}
                        >
                          <TrendingUp className="w-3 h-3" />
                          {part.trend_slope_per_month > 0 ? '+' : ''}
                          {part.trend_slope_per_month}/mo
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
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
    </div>
  );
};
