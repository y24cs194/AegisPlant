import React, { useEffect, useMemo, useState } from 'react';
import {
  Upload,
  Plus,
  CheckCircle2,
  AlertCircle,
  FileSpreadsheet,
  Sparkles,
  Download,
  Database,
  Search,
} from 'lucide-react';
import type { AnalyticsOverview, CriticalityLevel, DatasetFileInfo, MachineStatus, PartVED } from '../types';
import { formatINR } from '../utils/currency';

interface DataManagementModuleProps {
  data: AnalyticsOverview;
  onRefresh: () => Promise<void>;
}

type DataTab = 'datasets' | 'machines' | 'parts' | 'maintenance' | 'breakdowns' | 'csv' | 'preprocessing';

const SAMPLE_CSV_TEMPLATES: Record<'machines' | 'spare_parts' | 'consumption', string> = {
  machines:
    'id,name,line,machine_type,status,condition_score,operating_hours,rated_life_hours,last_maintenance_date,next_scheduled_date,criticality,vibration_rms,temperature_c,hourly_production_value\n' +
    'M051,BIW Underbody Laser Welding Cell 3,Body-in-White (BIW) Welding,Laser Cutting Machine,Operational,88,3400,10000,2026-11-10,2027-02-08,High,2.4,57.5,285000',
  spare_parts:
    'id,name,category,unit_cost,current_stock,reorder_point,max_stock,supplier_lead_time_days,supplier_name,compatible_machines,last_restocked_date\n' +
    'P201,KUKA Spot Weld Electrode Shank 20mm,Welding & Dressings,3650,18,16,45,10,Bosch Rexroth India,"M001,M004",2026-12-01',
  consumption:
    'part_id,month_date,quantity_used,machine_id,notes\n' +
    'P001,2026-12-01,28,M001,BIW shift weld cap consumption',
};

const PAGE_SIZE = 25;

export const DataManagementModule: React.FC<DataManagementModuleProps> = ({ data, onRefresh }) => {
  const [activeTab, setActiveTab] = useState<DataTab>('datasets');
  const [statusMessage, setStatusMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [datasetFiles, setDatasetFiles] = useState<DatasetFileInfo[]>([]);
  const [datasetsLoading, setDatasetsLoading] = useState(false);

  const [machineQuery, setMachineQuery] = useState('');
  const [machinePage, setMachinePage] = useState(1);
  const [partQuery, setPartQuery] = useState('');
  const [partPage, setPartPage] = useState(1);

  const [editingMachineId, setEditingMachineId] = useState<string | null>(null);
  const [machineForm, setMachineForm] = useState({
    id: 'M051',
    name: '',
    line: 'Body-in-White (BIW) Welding',
    machine_type: 'Robotic Welding Arm',
    status: 'Operational' as MachineStatus,
    condition_score: 85,
    operating_hours: 3200,
    rated_life_hours: 10000,
    last_maintenance_date: '2026-11-15',
    next_scheduled_date: '2027-02-15',
    criticality: 'High' as CriticalityLevel,
    vibration_rms: 2.5,
    temperature_c: 58,
    hourly_production_value: 250000,
  });

  const [editingPartId, setEditingPartId] = useState<string | null>(null);
  const [partForm, setPartForm] = useState({
    id: 'P201',
    name: '',
    category: 'Welding & Dressings',
    unit_cost: 4800,
    current_stock: 16,
    reorder_point: 12,
    max_stock: 40,
    supplier_lead_time_days: 10,
    supplier_name: data.supplier_analysis[0]?.name ?? 'Bosch Rexroth India',
    supplier_id: data.supplier_analysis[0]?.id ?? 'S001',
    part_criticality: 'Vital' as PartVED,
    compatible_machines: 'M001,M004',
  });

  const [maintForm, setMaintForm] = useState({
    machine_id: data.machine_assessments[0]?.id ?? 'M001',
    maintenance_date: '2026-12-14',
    maintenance_type: 'Preventive',
    activity_group: 'Hydraulic',
    technician: 'R. Deshmukh',
    duration_hours: 3.5,
    parts_used: 'P001',
    cost: 18500,
    notes: 'Completed scheduled automotive line inspection and calibration.',
  });

  const [bdForm, setBdForm] = useState({
    machine_id: data.machine_assessments[0]?.id ?? 'M001',
    incident_date: '2026-12-14',
    severity: 'High' as CriticalityLevel,
    downtime_hours: 4.5,
    root_cause: '',
    part_id: data.part_forecasts[0]?.id ?? 'P001',
    resolved: 1,
    estimated_loss: 250000,
  });

  const [csvDatasetType, setCsvDatasetType] = useState<'machines' | 'spare_parts' | 'consumption'>('machines');
  const [csvContent, setCsvContent] = useState(SAMPLE_CSV_TEMPLATES.machines);

  useEffect(() => {
    let active = true;
    const loadDatasets = async () => {
      setDatasetsLoading(true);
      try {
        const res = await fetch('/api/datasets');
        if (res.ok) {
          const items = (await res.json()) as DatasetFileInfo[];
          if (active) setDatasetFiles(items);
        }
      } catch {
        // silent fallback
      } finally {
        if (active) setDatasetsLoading(false);
      }
    };
    loadDatasets();
    return () => {
      active = false;
    };
  }, []);

  const filteredMachines = useMemo(() => {
    const q = machineQuery.trim().toLowerCase();
    if (!q) return data.machine_assessments;
    return data.machine_assessments.filter(
      (m) =>
        m.id.toLowerCase().includes(q) ||
        m.name.toLowerCase().includes(q) ||
        m.line.toLowerCase().includes(q)
    );
  }, [data.machine_assessments, machineQuery]);

  const machineTotalPages = Math.max(1, Math.ceil(filteredMachines.length / PAGE_SIZE));
  const pagedMachines = filteredMachines.slice((machinePage - 1) * PAGE_SIZE, machinePage * PAGE_SIZE);

  const filteredParts = useMemo(() => {
    const q = partQuery.trim().toLowerCase();
    if (!q) return data.part_forecasts;
    return data.part_forecasts.filter(
      (p) =>
        p.id.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }, [data.part_forecasts, partQuery]);

  const partTotalPages = Math.max(1, Math.ceil(filteredParts.length / PAGE_SIZE));
  const pagedParts = filteredParts.slice((partPage - 1) * PAGE_SIZE, partPage * PAGE_SIZE);

  const notify = (type: 'ok' | 'err', text: string) => setStatusMessage({ type, text });

  const handleSaveMachine = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setStatusMessage(null);
    try {
      const url = editingMachineId ? `/api/machines/${editingMachineId}` : '/api/machines';
      const method = editingMachineId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(machineForm),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Failed to save machine.');
      await onRefresh();
      notify('ok', editingMachineId ? `Updated machine ${editingMachineId}.` : `Added machine ${machineForm.id}.`);
      setEditingMachineId(null);
    } catch (err) {
      notify('err', (err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSavePart = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setStatusMessage(null);
    try {
      const url = editingPartId ? `/api/parts/${editingPartId}` : '/api/parts';
      const method = editingPartId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(partForm),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Failed to save spare part.');
      await onRefresh();
      notify('ok', editingPartId ? `Updated spare part ${editingPartId}.` : `Added spare part ${partForm.id}.`);
      setEditingPartId(null);
    } catch (err) {
      notify('err', (err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRecordMaintenance = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setStatusMessage(null);
    try {
      const res = await fetch('/api/maintenance-logs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(maintForm),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Failed to record maintenance log.');
      await onRefresh();
      notify('ok', `Recorded ${maintForm.activity_group} maintenance for ${maintForm.machine_id} and refreshed health score.`);
    } catch (err) {
      notify('err', (err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRecordBreakdown = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setStatusMessage(null);
    try {
      const res = await fetch('/api/breakdowns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bdForm),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Failed to record breakdown.');
      await onRefresh();
      notify('ok', `Recorded breakdown incident for ${bdForm.machine_id} and recalculated downtime risk.`);
    } catch (err) {
      notify('err', (err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCsvUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setStatusMessage(null);
    try {
      const res = await fetch('/api/upload-csv', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataset_type: csvDatasetType, csv_content: csvContent }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'CSV upload failed.');
      await onRefresh();
      notify('ok', `Successfully imported ${body.imported_count} record(s) into ${body.dataset_type}.`);
    } catch (err) {
      notify('err', (err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRunDeduplication = async () => {
    setSubmitting(true);
    setStatusMessage(null);
    try {
      const res = await fetch('/api/preprocess/deduplicate', { method: 'POST' });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Deduplication scan failed.');
      await onRefresh();
      notify(
        'ok',
        `Scanned ${body.scanned_parts} spare parts; ${body.cleaned_count} new duplicate or formatting issue(s) normalized.`
      );
    } catch (err) {
      notify('err', (err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCsvFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setCsvContent(reader.result);
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6">
      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
        {(
          [
            { id: 'datasets', label: 'CSV Datasets (12)' },
            { id: 'machines', label: 'Assembly Assets' },
            { id: 'parts', label: 'Spare Parts & Stock' },
            { id: 'maintenance', label: 'Log Maintenance' },
            { id: 'breakdowns', label: 'Record Breakdown' },
            { id: 'csv', label: 'Upload CSV Dataset' },
            { id: 'preprocessing', label: 'Preprocessing & Hygiene' },
          ] as { id: DataTab; label: string }[]
        ).map((t) => (
          <button
            key={t.id}
            onClick={() => {
              setActiveTab(t.id);
              setStatusMessage(null);
            }}
            className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === t.id ? 'bg-slate-900 text-white' : 'text-slate-700 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {statusMessage && (
        <div
          className={`px-4 py-3 rounded-lg border text-sm flex items-center gap-2 ${
            statusMessage.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          {statusMessage.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* Tab 0: Downloadable Automobile OEM CSV Datasets */}
      {activeTab === 'datasets' && (
        <div className="space-y-4">
          <div className="bg-slate-900 text-white rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-cyan-400 text-xs font-semibold uppercase tracking-wider">
                <Database className="w-4 h-4" />
                <span>Automobile OEM Relational Datasets (Jan 2024 – Dec 2026)</span>
              </div>
              <h3 className="text-base font-semibold mt-1">
                12 Coherent Synthetic Industrial CSV Datasets (INR Pricing)
              </h3>
              <p className="text-xs text-slate-300 mt-1">
                Every machine ID (M001–M050), part ID (P001–P200), supplier ID (S001–S020), and work order (W001–W3000) shares full referential integrity across SQLite and downloadable CSV exports.
              </p>
            </div>
            <div className="text-right shrink-0">
              <div className="text-2xl font-bold font-mono tabular-nums text-cyan-300">
                {datasetFiles.reduce((s, d) => s + d.rows, 0).toLocaleString('en-IN')}
              </div>
              <div className="text-[11px] text-slate-400">Total Relational Records</div>
            </div>
          </div>

          {datasetsLoading && datasetFiles.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-lg p-6 text-xs text-slate-500">
              Loading dataset catalog...
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {datasetFiles.map((file) => (
                <div
                  key={file.filename}
                  className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col justify-between gap-3 hover:border-cyan-300 transition-colors"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-cyan-700 bg-cyan-50 border border-cyan-200 px-2 py-0.5 rounded">
                        {file.filename}
                      </span>
                      <span className="font-mono text-[11px] tabular-nums text-slate-500">
                        {file.rows.toLocaleString('en-IN')} rows · {file.size_kb.toLocaleString('en-IN')} KB
                      </span>
                    </div>
                    <h4 className="text-sm font-semibold text-slate-900 mt-2">{file.label}</h4>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">{file.description}</p>
                  </div>
                  <a
                    href={`/api/datasets/${encodeURIComponent(file.filename)}/download`}
                    download={file.filename}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-cyan-700 rounded-md transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download {file.filename}</span>
                  </a>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 1: Add / Edit Machines */}
      {activeTab === 'machines' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleSaveMachine} className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {editingMachineId ? `Edit Asset ${editingMachineId}` : 'Add New Assembly Asset'}
              </h3>
              {editingMachineId && (
                <button type="button" onClick={() => setEditingMachineId(null)} className="text-xs text-cyan-700 underline">
                  Switch to Add New
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="block">
                <span className="text-slate-600 font-medium">Asset ID</span>
                <input
                  required
                  disabled={Boolean(editingMachineId)}
                  value={machineForm.id}
                  onChange={(e) => setMachineForm({ ...machineForm, id: e.target.value })}
                  className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-md font-mono disabled:bg-slate-100"
                />
              </label>
              <label className="block">
                <span className="text-slate-600 font-medium">Criticality</span>
                <select
                  value={machineForm.criticality}
                  onChange={(e) => setMachineForm({ ...machineForm, criticality: e.target.value as CriticalityLevel })}
                  className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-md bg-white"
                >
                  {['Critical', 'High', 'Medium', 'Low'].map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label className="col-span-2 block">
                <span className="text-slate-600 font-medium">Machine Name</span>
                <input
                  required
                  value={machineForm.name}
                  onChange={(e) => setMachineForm({ ...machineForm, name: e.target.value })}
                  placeholder="e.g. BIW Laser Framing Cell 3"
                  className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-md"
                />
              </label>
              <label className="block">
                <span className="text-slate-600 font-medium">Automotive Shop / Line</span>
                <select
                  value={machineForm.line}
                  onChange={(e) => setMachineForm({ ...machineForm, line: e.target.value })}
                  className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-md bg-white"
                >
                  {[
                    'Press Shop',
                    'Body-in-White (BIW) Welding',
                    'Paint & Coating Shop',
                    'Powertrain Machining',
                    'Engine Assembly Line',
                    'Final Trim & Assembly',
                    'Plastics & Molding',
                    'Plant Utilities',
                  ].map((shop) => (
                    <option key={shop} value={shop}>{shop}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-slate-600 font-medium">Machine Type</span>
                <input
                  required
                  value={machineForm.machine_type}
                  onChange={(e) => setMachineForm({ ...machineForm, machine_type: e.target.value })}
                  className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-md"
                />
              </label>
              <label className="block">
                <span className="text-slate-600 font-medium">Status</span>
                <select
                  value={machineForm.status}
                  onChange={(e) => setMachineForm({ ...machineForm, status: e.target.value as MachineStatus })}
                  className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-md bg-white"
                >
                  {['Operational', 'Under Maintenance', 'Standby'].map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-slate-600 font-medium">Condition Score (0-100)</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={machineForm.condition_score}
                  onChange={(e) => setMachineForm({ ...machineForm, condition_score: Number(e.target.value) })}
                  className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                />
              </label>
              <label className="block">
                <span className="text-slate-600 font-medium">Operating Hours</span>
                <input
                  type="number"
                  min={0}
                  value={machineForm.operating_hours}
                  onChange={(e) => setMachineForm({ ...machineForm, operating_hours: Number(e.target.value) })}
                  className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                />
              </label>
              <label className="block">
                <span className="text-slate-600 font-medium">Hourly Output Value (₹)</span>
                <input
                  type="number"
                  min={1000}
                  value={machineForm.hourly_production_value}
                  onChange={(e) => setMachineForm({ ...machineForm, hourly_production_value: Number(e.target.value) })}
                  className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                />
              </label>
              <label className="col-span-2 block">
                <span className="text-slate-600 font-medium">Last Maintenance</span>
                <input
                  type="date"
                  value={machineForm.last_maintenance_date}
                  onChange={(e) => setMachineForm({ ...machineForm, last_maintenance_date: e.target.value })}
                  className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                />
              </label>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-cyan-700 rounded-md transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>{editingMachineId ? 'Save Asset Changes' : 'Add Assembly Asset'}</span>
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden flex flex-col">
            <div className="px-4 py-3 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-700">
                Automobile Plant Assets ({filteredMachines.length}) — Click Edit to Update
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  value={machineQuery}
                  onChange={(e) => {
                    setMachineQuery(e.target.value);
                    setMachinePage(1);
                  }}
                  placeholder="Filter ID, machine, shop..."
                  className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-md w-52"
                />
              </div>
            </div>
            <div className="overflow-x-auto max-h-[460px]">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 sticky top-0">
                  <tr>
                    <th className="py-2.5 px-3">ID</th>
                    <th className="py-2.5 px-3">Asset & Shop</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Cond.</th>
                    <th className="py-2.5 px-3 text-right">Hours</th>
                    <th className="py-2.5 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedMachines.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50">
                      <td className="py-2 px-3 font-mono font-medium">{m.id}</td>
                      <td className="py-2 px-3">
                        <div className="font-medium text-slate-900">{m.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {m.line} · {formatINR(m.hourly_production_value)}/hr
                        </div>
                      </td>
                      <td className="py-2 px-3 text-slate-600">{m.status}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">{m.condition_score}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">{m.operating_hours.toLocaleString('en-IN')}</td>
                      <td className="py-2 px-3 text-right">
                        <button
                          onClick={() => {
                            setEditingMachineId(m.id);
                            setMachineForm({
                              id: m.id,
                              name: m.name,
                              line: m.line,
                              machine_type: m.machine_type,
                              status: m.status,
                              condition_score: m.condition_score,
                              operating_hours: m.operating_hours,
                              rated_life_hours: m.rated_life_hours,
                              last_maintenance_date: m.last_maintenance_date,
                              next_scheduled_date: m.next_scheduled_date,
                              criticality: m.criticality,
                              vibration_rms: m.vibration_rms,
                              temperature_c: m.temperature_c,
                              hourly_production_value: m.hourly_production_value,
                            });
                          }}
                          className="text-cyan-700 font-medium hover:underline"
                        >
                          Edit
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {machineTotalPages > 1 && (
              <div className="px-4 py-2.5 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600 bg-slate-50">
                <span>
                  Page {machinePage} of {machineTotalPages}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={machinePage <= 1}
                    onClick={() => setMachinePage((p) => Math.max(1, p - 1))}
                    className="px-2.5 py-1 border border-slate-200 rounded bg-white disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={machinePage >= machineTotalPages}
                    onClick={() => setMachinePage((p) => Math.min(machineTotalPages, p + 1))}
                    className="px-2.5 py-1 border border-slate-200 rounded bg-white disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 2: Add / Update Spare Parts */}
      {activeTab === 'parts' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleSavePart} className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {editingPartId ? `Update Part ${editingPartId}` : 'Add New Spare Part'}
              </h3>
              {editingPartId && (
                <button type="button" onClick={() => setEditingPartId(null)} className="text-xs text-cyan-700 underline">
                  Add New Instead
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="block">
                <span className="text-slate-600 font-medium">Part ID</span>
                <input
                  required
                  disabled={Boolean(editingPartId)}
                  value={partForm.id}
                  onChange={(e) => setPartForm({ ...partForm, id: e.target.value })}
                  className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-md font-mono disabled:bg-slate-100"
                />
              </label>
              <label className="block">
                <span className="text-slate-600 font-medium">VED Criticality (UC6)</span>
                <select
                  value={partForm.part_criticality}
                  onChange={(e) => setPartForm({ ...partForm, part_criticality: e.target.value as PartVED })}
                  className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-md bg-white"
                >
                  {['Vital', 'Essential', 'Desirable'].map((v) => (
                    <option key={v} value={v}>{v}</option>
                  ))}
                </select>
              </label>
              <label className="col-span-2 block">
                <span className="text-slate-600 font-medium">Part Name</span>
                <input
                  required
                  value={partForm.name}
                  onChange={(e) => setPartForm({ ...partForm, name: e.target.value })}
                  placeholder="e.g. KUKA Spot Weld Electrode Shank 20mm"
                  className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-md"
                />
              </label>
              <label className="block">
                <span className="text-slate-600 font-medium">Category</span>
                <select
                  value={partForm.category}
                  onChange={(e) => setPartForm({ ...partForm, category: e.target.value })}
                  className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-md bg-white"
                >
                  {[
                    'Bearings',
                    'Belts & Drives',
                    'Hydraulics',
                    'Sensors & Optics',
                    'Valves & Seals',
                    'Motors & Actuators',
                    'Filters & Lubrication',
                    'Welding & Dressings',
                    'Paint & Coating',
                  ].map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-slate-600 font-medium">Current Stock</span>
                <input
                  type="number"
                  min={0}
                  value={partForm.current_stock}
                  onChange={(e) => setPartForm({ ...partForm, current_stock: Number(e.target.value) })}
                  className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                />
              </label>
              <label className="block">
                <span className="text-slate-600 font-medium">Unit Cost (₹)</span>
                <input
                  type="number"
                  min={1}
                  step="1"
                  value={partForm.unit_cost}
                  onChange={(e) => setPartForm({ ...partForm, unit_cost: Number(e.target.value) })}
                  className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                />
              </label>
              <label className="block">
                <span className="text-slate-600 font-medium">Reorder Point</span>
                <input
                  type="number"
                  min={1}
                  value={partForm.reorder_point}
                  onChange={(e) => setPartForm({ ...partForm, reorder_point: Number(e.target.value) })}
                  className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                />
              </label>
              <label className="block">
                <span className="text-slate-600 font-medium">Tier-1 Supplier</span>
                <select
                  value={partForm.supplier_id}
                  onChange={(e) => {
                    const sup = data.supplier_analysis.find((s) => s.id === e.target.value);
                    setPartForm({
                      ...partForm,
                      supplier_id: e.target.value,
                      supplier_name: sup?.name ?? partForm.supplier_name,
                      supplier_lead_time_days: sup?.promised_lead_time_days ?? partForm.supplier_lead_time_days,
                    });
                  }}
                  className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-md bg-white"
                >
                  {data.supplier_analysis.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-slate-600 font-medium">Lead Time (Days)</span>
                <input
                  type="number"
                  min={1}
                  value={partForm.supplier_lead_time_days}
                  onChange={(e) => setPartForm({ ...partForm, supplier_lead_time_days: Number(e.target.value) })}
                  className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                />
              </label>
              <label className="col-span-2 block">
                <span className="text-slate-600 font-medium">Mapped Asset IDs (comma-separated)</span>
                <input
                  value={partForm.compatible_machines}
                  onChange={(e) => setPartForm({ ...partForm, compatible_machines: e.target.value })}
                  className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                />
              </label>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-cyan-700 rounded-md"
            >
              <Plus className="w-4 h-4" />
              <span>{editingPartId ? 'Update Spare Part & Stock' : 'Add Spare Part'}</span>
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden flex flex-col">
            <div className="px-4 py-3 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-700">
                Automotive Spare Parts Catalog ({filteredParts.length} SKUs)
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  value={partQuery}
                  onChange={(e) => {
                    setPartQuery(e.target.value);
                    setPartPage(1);
                  }}
                  placeholder="Filter part ID, name, category..."
                  className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-md w-56"
                />
              </div>
            </div>
            <div className="overflow-x-auto max-h-[460px]">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 sticky top-0">
                  <tr>
                    <th className="py-2.5 px-3">Part ID</th>
                    <th className="py-2.5 px-3">Name</th>
                    <th className="py-2.5 px-3">ABC-VED</th>
                    <th className="py-2.5 px-3 text-right">Unit Cost</th>
                    <th className="py-2.5 px-3 text-right">Stock</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedParts.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="py-2 px-3 font-mono font-medium">{p.id}</td>
                      <td className="py-2 px-3 font-medium text-slate-900">{p.name}</td>
                      <td className="py-2 px-3 text-slate-600 whitespace-nowrap">{p.criticality_matrix}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">{formatINR(p.unit_cost)}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">{p.current_stock}</td>
                      <td className="py-2 px-3 text-slate-600">{p.stock_status}</td>
                      <td className="py-2 px-3 text-right">
                        <button
                          onClick={() => {
                            setEditingPartId(p.id);
                            setPartForm({
                              id: p.id,
                              name: p.name,
                              category: p.category,
                              unit_cost: p.unit_cost,
                              current_stock: p.current_stock,
                              reorder_point: p.reorder_point,
                              max_stock: p.max_stock,
                              supplier_lead_time_days: p.supplier_lead_time_days,
                              supplier_name: p.supplier_name,
                              supplier_id: p.supplier_id || 'S001',
                              part_criticality: p.ved_criticality,
                              compatible_machines: p.compatible_machines,
                            });
                          }}
                          className="text-cyan-700 font-medium hover:underline"
                        >
                          Edit
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {partTotalPages > 1 && (
              <div className="px-4 py-2.5 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600 bg-slate-50">
                <span>
                  Page {partPage} of {partTotalPages}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={partPage <= 1}
                    onClick={() => setPartPage((p) => Math.max(1, p - 1))}
                    className="px-2.5 py-1 border border-slate-200 rounded bg-white disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={partPage >= partTotalPages}
                    onClick={() => setPartPage((p) => Math.min(partTotalPages, p + 1))}
                    className="px-2.5 py-1 border border-slate-200 rounded bg-white disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Record Maintenance */}
      {activeTab === 'maintenance' && (
        <form onSubmit={handleRecordMaintenance} className="bg-white border border-slate-200 rounded-lg p-6 max-w-2xl space-y-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Record Grouped Maintenance Activity</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Groups maintenance by discipline and updates asset health, vibration baseline, and service history.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <label className="block">
              <span className="text-slate-600 font-medium">Asset</span>
              <select
                value={maintForm.machine_id}
                onChange={(e) => setMaintForm({ ...maintForm, machine_id: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-md bg-white"
              >
                {data.machine_assessments.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.id} — {m.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-slate-600 font-medium">Maintenance Date</span>
              <input
                type="date"
                required
                value={maintForm.maintenance_date}
                onChange={(e) => setMaintForm({ ...maintForm, maintenance_date: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
              />
            </label>
            <label className="block">
              <span className="text-slate-600 font-medium">Maintenance Type</span>
              <select
                value={maintForm.maintenance_type}
                onChange={(e) => setMaintForm({ ...maintForm, maintenance_type: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-md bg-white"
              >
                {['Preventive', 'Corrective', 'Predictive', 'Inspection'].map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-slate-600 font-medium">Activity Group</span>
              <select
                value={maintForm.activity_group}
                onChange={(e) => setMaintForm({ ...maintForm, activity_group: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-md bg-white"
              >
                {['Hydraulic', 'Robotics', 'Mechanical', 'Controls & Optics', 'Paint & Process', 'Thermal'].map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-slate-600 font-medium">Technician</span>
              <input
                required
                value={maintForm.technician}
                onChange={(e) => setMaintForm({ ...maintForm, technician: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-md"
              />
            </label>
            <label className="block">
              <span className="text-slate-600 font-medium">Duration (Hours) & Cost (₹)</span>
              <div className="grid grid-cols-2 gap-2 mt-1">
                <input
                  type="number"
                  step="0.5"
                  min={0.5}
                  value={maintForm.duration_hours}
                  onChange={(e) => setMaintForm({ ...maintForm, duration_hours: Number(e.target.value) })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                />
                <input
                  type="number"
                  min={0}
                  value={maintForm.cost}
                  onChange={(e) => setMaintForm({ ...maintForm, cost: Number(e.target.value) })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                />
              </div>
            </label>
            <label className="sm:col-span-2 block">
              <span className="text-slate-600 font-medium">Spare Parts Used</span>
              <input
                value={maintForm.parts_used}
                onChange={(e) => setMaintForm({ ...maintForm, parts_used: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
              />
            </label>
            <label className="sm:col-span-2 block">
              <span className="text-slate-600 font-medium">Work Notes</span>
              <textarea
                rows={3}
                value={maintForm.notes}
                onChange={(e) => setMaintForm({ ...maintForm, notes: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-md"
              />
            </label>
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-cyan-700 rounded-md"
          >
            {submitting ? 'Saving...' : 'Save Maintenance Log'}
          </button>
        </form>
      )}

      {/* Tab 4: Record Breakdown Incident */}
      {activeTab === 'breakdowns' && (
        <form onSubmit={handleRecordBreakdown} className="bg-white border border-slate-200 rounded-lg p-6 max-w-2xl space-y-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Record Line Breakdown Incident</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Breakdown incidents feed directly into asset health scoring and downtime cost exposure in ₹.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <label className="block">
              <span className="text-slate-600 font-medium">Asset</span>
              <select
                value={bdForm.machine_id}
                onChange={(e) => setBdForm({ ...bdForm, machine_id: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-md bg-white"
              >
                {data.machine_assessments.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.id} — {m.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-slate-600 font-medium">Incident Date</span>
              <input
                type="date"
                required
                value={bdForm.incident_date}
                onChange={(e) => setBdForm({ ...bdForm, incident_date: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
              />
            </label>
            <label className="block">
              <span className="text-slate-600 font-medium">Severity</span>
              <select
                value={bdForm.severity}
                onChange={(e) => setBdForm({ ...bdForm, severity: e.target.value as CriticalityLevel })}
                className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-md bg-white"
              >
                {['Critical', 'High', 'Medium', 'Low'].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-slate-600 font-medium">Downtime (Hours)</span>
              <input
                type="number"
                step="0.5"
                min={0.5}
                value={bdForm.downtime_hours}
                onChange={(e) => setBdForm({ ...bdForm, downtime_hours: Number(e.target.value) })}
                className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
              />
            </label>
            <label className="block">
              <span className="text-slate-600 font-medium">Failed Spare Part</span>
              <select
                value={bdForm.part_id}
                onChange={(e) => setBdForm({ ...bdForm, part_id: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-md bg-white"
              >
                {data.part_forecasts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.id} — {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-slate-600 font-medium">Estimated Production Loss (₹)</span>
              <input
                type="number"
                min={0}
                value={bdForm.estimated_loss}
                onChange={(e) => setBdForm({ ...bdForm, estimated_loss: Number(e.target.value) })}
                className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
              />
            </label>
            <label className="sm:col-span-2 block">
              <span className="text-slate-600 font-medium">Root Cause Description</span>
              <textarea
                required
                rows={3}
                value={bdForm.root_cause}
                onChange={(e) => setBdForm({ ...bdForm, root_cause: e.target.value })}
                placeholder="Describe failure mode and root cause..."
                className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-md"
              />
            </label>
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 text-xs font-medium text-white bg-red-700 hover:bg-red-800 rounded-md"
          >
            {submitting ? 'Recording...' : 'Record Breakdown Incident'}
          </button>
        </form>
      )}

      {/* Tab 5: Upload CSV Dataset */}
      {activeTab === 'csv' && (
        <form onSubmit={handleCsvUpload} className="bg-white border border-slate-200 rounded-lg p-6 max-w-3xl space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Upload CSV Dataset</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Import custom automotive machines, spare parts inventory, or monthly consumption records into SQLite.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCsvContent(SAMPLE_CSV_TEMPLATES[csvDatasetType])}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-cyan-700 border border-cyan-200 bg-cyan-50 rounded-md hover:bg-cyan-100 whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Load Sample Template</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <label className="block">
              <span className="text-slate-600 font-medium">Target Dataset</span>
              <select
                value={csvDatasetType}
                onChange={(e) => {
                  const val = e.target.value as 'machines' | 'spare_parts' | 'consumption';
                  setCsvDatasetType(val);
                  setCsvContent(SAMPLE_CSV_TEMPLATES[val]);
                }}
                className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-md bg-white"
              >
                <option value="machines">Automobile Assets Dataset</option>
                <option value="spare_parts">Spare Parts Inventory Dataset</option>
                <option value="consumption">Monthly Consumption History Dataset</option>
              </select>
            </label>

            <label className="block">
              <span className="text-slate-600 font-medium">Upload .CSV File</span>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={handleCsvFileSelect}
                className="mt-1 w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border file:border-slate-200 file:text-xs file:font-medium file:bg-slate-50 file:text-slate-700 hover:file:bg-slate-100"
              />
            </label>
          </div>

          <label className="block text-xs">
            <span className="text-slate-600 font-medium">CSV Content Preview / Editor</span>
            <textarea
              rows={8}
              value={csvContent}
              onChange={(e) => setCsvContent(e.target.value)}
              className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-md font-mono text-xs leading-relaxed"
            />
          </label>

          <button
            type="submit"
            disabled={submitting || !csvContent.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-cyan-700 rounded-md disabled:opacity-50"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{submitting ? 'Validating & Importing...' : 'Validate & Import CSV'}</span>
          </button>
        </form>
      )}

      {/* Tab 6: Data Preprocessing & Hygiene */}
      {activeTab === 'preprocessing' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs font-medium text-slate-500">Spare Parts Mapped to Assets</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-1.5">
                {data.preprocessing_summary.total_parts_mapped_to_assets} / {data.part_forecasts.length}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                {data.preprocessing_summary.unmapped_parts} unmapped SKUs
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs font-medium text-slate-500">Sensor & Work Records</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1.5">
                {data.preprocessing_summary.total_sensor_readings.toLocaleString('en-IN')}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                {data.preprocessing_summary.total_work_orders.toLocaleString('en-IN')} WOs · {data.preprocessing_summary.total_purchase_orders.toLocaleString('en-IN')} POs · {data.preprocessing_summary.total_maintenance_notes.toLocaleString('en-IN')} notes
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs font-medium text-slate-500">Duplicate Item Names Cleaned</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-cyan-700 mt-1.5">
                {data.preprocessing_summary.duplicate_records_merged} merged
              </div>
              <div className="text-xs text-slate-500 mt-1">Standardized OEM catalog naming</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col justify-between">
              <div className="text-xs font-medium text-slate-500">Run Live Catalog Deduplication</div>
              <button
                onClick={handleRunDeduplication}
                disabled={submitting}
                className="mt-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-cyan-700 rounded-md disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{submitting ? 'Scanning...' : 'Scan & Clean Duplicates'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-lg p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">
                Normalized & Cleaned Duplicate Item Names
              </h3>
              <div className="divide-y divide-slate-100 text-xs">
                {data.preprocessing_summary.duplicate_examples.map((ex, i) => (
                  <div key={i} className="py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-slate-500 line-through">{ex.raw_name}</div>
                      <div className="font-medium text-slate-900 mt-0.5">{ex.normalized_name}</div>
                    </div>
                    <span className="font-mono text-cyan-700 font-medium shrink-0">
                      {ex.merged_into_id} · {ex.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">
                Grouped Maintenance Activities by Discipline
              </h3>
              <div className="divide-y divide-slate-100 text-xs">
                {data.preprocessing_summary.activity_groups.map((grp) => (
                  <div key={grp.group} className="py-2.5 flex items-center justify-between">
                    <span className="font-medium text-slate-800">{grp.group}</span>
                    <span className="font-mono tabular-nums text-slate-600">{grp.count.toLocaleString('en-IN')} work log(s)</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
