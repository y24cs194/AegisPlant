import fs from 'fs';
import path from 'path';
import { db } from './db.ts';

const CURRENT_DATASET_PROFILE = 'automobile_oem_v3_50m_inr';
const DATASETS_DIR = path.resolve(process.cwd(), 'datasets');

function parseCsvFile(filename: string): Record<string, string>[] {
  const fullPath = path.join(DATASETS_DIR, filename);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Missing dataset CSV: ${fullPath}`);
  }
  const content = fs.readFileSync(fullPath, 'utf-8');
  const lines = content
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((l) => l.trim().length > 0);

  if (lines.length < 2) return [];

  const splitRow = (line: string): string[] => {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const headers = splitRow(lines[0]).map((h) => h.trim());
  const records: Record<string, string>[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cells = splitRow(lines[i]);
    const rec: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      rec[headers[c]] = cells[c] ?? '';
    }
    records.push(rec);
  }
  return records;
}

function mapMachineStatus(csvStatus: string): 'Operational' | 'Under Maintenance' | 'Standby' {
  if (csvStatus === 'Under Maintenance') return 'Under Maintenance';
  if (csvStatus === 'Inactive' || csvStatus === 'Standby') return 'Standby';
  return 'Operational';
}

function hourlyProdValueINR(machineType: string, crit: string): number {
  const baseByType: Record<string, number> = {
    'Hydraulic Presses': 480000,
    'Robotic Welding Arms': 410000,
    'CNC Machines': 390000,
    'Painting Robots': 345000,
    'Engine Assembly Machines': 430000,
    'Conveyor Systems': 460000,
    'Injection Molding Machines': 275000,
    'Laser Cutting Machines': 315000,
    'Industrial Compressors': 210000,
    'Industrial Pumps': 195000,
  };
  const base = baseByType[machineType] ?? 260000;
  const mult = crit === 'High' ? 1.15 : crit === 'Low' ? 0.8 : 1.0;
  return Math.round(base * mult);
}

export function seedDatabaseIfEmpty(): void {
  const meta = db
    .prepare("SELECT meta_value FROM plant_metadata WHERE meta_key = 'dataset_profile'")
    .get() as { meta_value: string } | undefined;

  if (meta?.meta_value === CURRENT_DATASET_PROFILE) {
    const countRow = db.prepare('SELECT COUNT(*) as cnt FROM machines').get() as { cnt: number };
    if (countRow.cnt >= 50) return;
  }

  const machinesRows = parseCsvFile('machines.csv');
  const partsRows = parseCsvFile('spare_parts.csv');
  const mspRows = parseCsvFile('machine_spare_parts.csv');
  const supplierRows = parseCsvFile('supplier_data.csv');
  const poRows = parseCsvFile('purchase_orders.csv');
  const scheduleRows = parseCsvFile('production_schedule.csv');
  const woRows = parseCsvFile('work_orders.csv');
  const historyRows = parseCsvFile('maintenance_history.csv');
  const noteRows = parseCsvFile('maintenance_notes.csv');
  const sensorRows = parseCsvFile('sensor_data.csv');
  const usageRows = parseCsvFile('spare_parts_usage.csv');
  const breakdownRows = parseCsvFile('breakdown_events.csv');

  // Build quick lookups from CSV relations
  const compatByPart = new Map<string, string[]>();
  for (const r of mspRows) {
    const arr = compatByPart.get(r.part_id) ?? [];
    if (!arr.includes(r.machine_id)) arr.push(r.machine_id);
    compatByPart.set(r.part_id, arr);
  }

  const supplierAgg = new Map<
    string,
    {
      id: string;
      name: string;
      location: string;
      avgLtSum: number;
      delaySum: number;
      otdSum: number;
      ratingSum: number;
      cnt: number;
    }
  >();
  const primarySupplierByPart = new Map<string, Record<string, string>>();
  for (const s of supplierRows) {
    if (!primarySupplierByPart.has(s.part_id)) {
      primarySupplierByPart.set(s.part_id, s);
    }
    const existing = supplierAgg.get(s.supplier_id) ?? {
      id: s.supplier_id,
      name: s.supplier_name,
      location: s.supplier_location,
      avgLtSum: 0,
      delaySum: 0,
      otdSum: 0,
      ratingSum: 0,
      cnt: 0,
    };
    existing.avgLtSum += Number(s.average_lead_time_days || 7);
    existing.delaySum += Number(s.delivery_delay_days || 1);
    existing.otdSum += Number(s.on_time_delivery_rate || 90);
    existing.ratingSum += Number(s.supplier_rating || 4);
    existing.cnt += 1;
    supplierAgg.set(s.supplier_id, existing);
  }

  // Group sensor_data per machine to extract latest vib/temp + last 14 readings
  const readingsByMachine = new Map<string, Record<string, string>[]>();
  for (const sr of sensorRows) {
    const arr = readingsByMachine.get(sr.machine_id) ?? [];
    arr.push(sr);
    readingsByMachine.set(sr.machine_id, arr);
  }

  const seedTx = db.transaction(() => {
    db.exec(`
      DELETE FROM acknowledged_alerts;
      DELETE FROM duplicate_cleanup_log;
      DELETE FROM work_orders;
      DELETE FROM maintenance_schedule;
      DELETE FROM breakdown_records;
      DELETE FROM maintenance_notes;
      DELETE FROM maintenance_history;
      DELETE FROM maintenance_logs;
      DELETE FROM equipment_readings;
      DELETE FROM sensor_data;
      DELETE FROM production_schedule;
      DELETE FROM purchase_orders;
      DELETE FROM supplier_parts;
      DELETE FROM machine_spare_parts;
      DELETE FROM part_consumption_history;
      DELETE FROM spare_parts;
      DELETE FROM machines;
      DELETE FROM suppliers;
    `);

    db.prepare("INSERT OR REPLACE INTO plant_metadata (meta_key, meta_value) VALUES ('dataset_profile', ?)").run(
      CURRENT_DATASET_PROFILE
    );

    const insSupplier = db.prepare(`
      INSERT INTO suppliers (
        id, name, specialty, promised_lead_time_days, avg_delay_days, on_time_delivery_pct, reliability_rating, region, supplier_rating
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const sup of supplierAgg.values()) {
      const avgLt = Math.round(sup.avgLtSum / sup.cnt);
      const avgDelay = Number((sup.delaySum / sup.cnt).toFixed(1));
      const otd = Number((sup.otdSum / sup.cnt).toFixed(1));
      const rating = Number((sup.ratingSum / sup.cnt).toFixed(1));
      const rel = otd >= 90 ? 'High' : otd >= 78 ? 'Medium' : 'Low';
      insSupplier.run(
        sup.id,
        sup.name,
        'Automotive OEM Precision Spares',
        avgLt,
        avgDelay,
        otd,
        rel,
        sup.location,
        rating
      );
    }

    const insMachine = db.prepare(`
      INSERT INTO machines (
        id, name, line, machine_type, manufacturer, location, rated_capacity, installation_date,
        status, condition_score, operating_hours, rated_life_hours, last_maintenance_date,
        next_scheduled_date, criticality, vibration_rms, temperature_c, hourly_production_value
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insEqReading = db.prepare(`
      INSERT INTO equipment_readings (machine_id, reading_date, vibration_rms, temperature_c, motor_load_pct)
      VALUES (?, ?, ?, ?, ?)
    `);

    for (const m of machinesRows) {
      const mReadings = readingsByMachine.get(m.machine_id) ?? [];
      const tail14 = mReadings.slice(-14);
      const latest = tail14[tail14.length - 1];
      const vib = latest ? Number(latest.vibration) : 2.5;
      const temp = latest ? Number(latest.temperature) : 58.0;
      const status = mapMachineStatus(m.machine_status);
      const crit = m.production_criticality === 'High' && vib > 5.0 ? 'Critical' : (m.production_criticality as 'High' | 'Medium' | 'Low');
      const condScore = Math.max(
        34,
        Math.min(
          96,
          Math.round(
            status === 'Under Maintenance'
              ? 46
              : 94 - Math.max(0, (vib - 2.4) * 7.5) - Math.max(0, (temp - 60) * 0.7)
          )
        )
      );
      const lastPm = new Date(`${m.last_maintenance_date}T00:00:00Z`);
      const nextPm = new Date(lastPm.getTime() + 90 * 86400000).toISOString().slice(0, 10);

      insMachine.run(
        m.machine_id,
        m.machine_name,
        m.production_line,
        m.machine_type,
        m.manufacturer,
        m.location,
        m.rated_capacity,
        m.installation_date,
        status,
        condScore,
        Number(m.operating_hours),
        14000,
        m.last_maintenance_date,
        nextPm,
        crit,
        vib,
        temp,
        hourlyProdValueINR(m.machine_type, m.production_criticality)
      );

      for (const r of tail14) {
        const load = Math.min(99, Math.max(45, Number((Number(r.motor_current) * 1.45).toFixed(1))));
        insEqReading.run(m.machine_id, r.timestamp.slice(0, 10), Number(r.vibration), Number(r.temperature), load);
      }
    }

    const insPart = db.prepare(`
      INSERT INTO spare_parts (
        id, name, category, unit_cost, current_stock, minimum_stock, reorder_point, max_stock,
        supplier_lead_time_days, supplier_name, supplier_id, part_criticality, shelf_life_days,
        storage_conditions, alternative_available, unit_of_measure, compatible_machines, last_restocked_date
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const p of partsRows) {
      const sup = primarySupplierByPart.get(p.part_id);
      const compat = (compatByPart.get(p.part_id) ?? []).join(',');
      const rop = Number(p.reorder_level);
      insPart.run(
        p.part_id,
        p.part_name,
        p.category,
        Number(p.unit_cost),
        Number(p.current_stock),
        Number(p.minimum_stock),
        rop,
        Math.max(rop * 3, 24),
        Number(sup?.average_lead_time_days || 8),
        sup?.supplier_name || 'SKF India Industrial Bearings',
        sup?.supplier_id || 'S004',
        p.criticality || 'Essential',
        Number(p.shelf_life || 1095),
        p.storage_conditions,
        p.alternative_available,
        p.unit_of_measure,
        compat,
        '2026-11-15'
      );
    }

    const insMsp = db.prepare(`
      INSERT INTO machine_spare_parts (machine_id, part_id, quantity_required, replacement_frequency_days, dependency_level, component_function)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    for (const r of mspRows) {
      insMsp.run(
        r.machine_id,
        r.part_id,
        Number(r.quantity_required),
        Number(r.replacement_frequency_days),
        r.dependency_level,
        r.component_function
      );
    }

    const insSupPart = db.prepare(`
      INSERT INTO supplier_parts (
        supplier_id, supplier_name, part_id, average_lead_time_days, actual_lead_time_days,
        delivery_delay_days, supplier_rating, on_time_delivery_rate, supplier_location
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const s of supplierRows) {
      insSupPart.run(
        s.supplier_id,
        s.supplier_name,
        s.part_id,
        Number(s.average_lead_time_days),
        Number(s.actual_lead_time_days),
        Number(s.delivery_delay_days),
        Number(s.supplier_rating),
        Number(s.on_time_delivery_rate),
        s.supplier_location
      );
    }

    const insPo = db.prepare(`
      INSERT INTO purchase_orders (
        purchase_order_id, supplier_id, part_id, order_date, expected_delivery_date,
        actual_delivery_date, quantity_ordered, quantity_received, order_status, unit_price
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const po of poRows) {
      insPo.run(
        po.purchase_order_id,
        po.supplier_id,
        po.part_id,
        po.order_date,
        po.expected_delivery_date,
        po.actual_delivery_date || '',
        Number(po.quantity_ordered),
        Number(po.quantity_received),
        po.order_status,
        Number(po.unit_price)
      );
    }

    const insUsage = db.prepare(`
      INSERT INTO part_consumption_history (part_id, month_date, quantity_used, machine_id, demand_pattern, notes)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    for (const u of usageRows) {
      insUsage.run(
        u.part_id,
        u.month_date,
        Number(u.quantity_used),
        u.machine_id || null,
        u.demand_pattern || 'Continuous',
        u.usage_reason || 'Line consumption'
      );
    }

    const insSensor = db.prepare(`
      INSERT INTO sensor_data (
        reading_id, timestamp, machine_id, temperature, vibration, pressure, motor_current, rotational_speed, operating_hours
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const sr of sensorRows) {
      insSensor.run(
        sr.reading_id,
        sr.timestamp,
        sr.machine_id,
        Number(sr.temperature),
        Number(sr.vibration),
        Number(sr.pressure),
        Number(sr.motor_current),
        Number(sr.rotational_speed),
        Number(sr.operating_hours)
      );
    }

    const insProdSch = db.prepare(`
      INSERT INTO production_schedule (
        schedule_id, date, production_line, machine_id, planned_production,
        actual_production, operating_hours, shift, machine_utilization_percentage
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const ps of scheduleRows) {
      insProdSch.run(
        ps.schedule_id,
        ps.date,
        ps.production_line,
        ps.machine_id,
        Number(ps.planned_production),
        Number(ps.actual_production),
        Number(ps.operating_hours),
        ps.shift,
        Number(ps.machine_utilization_percentage)
      );
    }

    const insMaintHist = db.prepare(`
      INSERT INTO maintenance_history (
        maintenance_id, machine_id, failure_date, failure_type, failure_severity,
        repair_action, replacement_part_id, repair_duration_hours, maintenance_cost, failure_cause
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const mh of historyRows) {
      insMaintHist.run(
        mh.maintenance_id,
        mh.machine_id,
        mh.failure_date,
        mh.failure_type,
        mh.failure_severity,
        mh.repair_action,
        mh.replacement_part_id,
        Number(mh.repair_duration_hours),
        Number(mh.maintenance_cost),
        mh.failure_cause
      );
    }

    // Seed maintenance_logs with recent 60 maintenance events for UI display
    const insLog = db.prepare(`
      INSERT INTO maintenance_logs (machine_id, maintenance_date, maintenance_type, activity_group, technician, duration_hours, parts_used, cost, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const groupByFailure: Record<string, string> = {
      'Bearing Failure': 'Mechanical',
      'Motor Failure': 'Electrical & Drives',
      'Hydraulic Leakage': 'Hydraulic',
      'Belt Damage': 'Mechanical',
      'Sensor Failure': 'Controls & Optics',
      'Overheating': 'Thermal',
      'Gearbox Failure': 'Mechanical',
    };
    for (const mh of historyRows.slice(-60).reverse()) {
      insLog.run(
        mh.machine_id,
        mh.failure_date,
        'Corrective',
        groupByFailure[mh.failure_type] || 'Mechanical',
        `Tech-${(Number(mh.maintenance_id.slice(2)) % 20) + 1}`,
        Number(mh.repair_duration_hours),
        mh.replacement_part_id,
        Number(mh.maintenance_cost),
        `${mh.failure_type}: ${mh.repair_action}`
      );
    }

    const insNotes = db.prepare(`
      INSERT INTO maintenance_notes (note_id, work_order_id, machine_id, technician_notes, issue_category, recommended_action)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    for (const n of noteRows) {
      insNotes.run(
        n.note_id,
        n.work_order_id,
        n.machine_id,
        n.technician_notes,
        n.issue_category,
        n.recommended_action
      );
    }

    const insBreakdown = db.prepare(`
      INSERT INTO breakdown_records (machine_id, incident_date, severity, downtime_hours, root_cause, part_id, resolved, estimated_loss)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const b of breakdownRows) {
      insBreakdown.run(
        b.machine_id,
        b.incident_date,
        b.severity,
        Number(b.downtime_hours),
        b.root_cause,
        b.part_id || null,
        Number(b.resolved),
        Number(b.estimated_loss_inr)
      );
    }

    const insWorkOrder = db.prepare(`
      INSERT INTO work_orders (id, machine_id, part_id, title, activity_group, priority, status, scheduled_shift, due_date, maintenance_cost, downtime_hours)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insSchedule = db.prepare(`
      INSERT INTO maintenance_schedule (machine_id, scheduled_date, task_title, priority, assigned_team, estimated_hours, status)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    for (const w of woRows) {
      const mParts = mspRows.find((r) => r.machine_id === w.machine_id);
      const grp = w.issue_description.includes('Hydraulic')
        ? 'Hydraulic'
        : w.issue_description.includes('Sensor')
        ? 'Controls & Optics'
        : w.issue_description.includes('Overheating')
        ? 'Thermal'
        : 'Mechanical';
      insWorkOrder.run(
        w.work_order_id,
        w.machine_id,
        mParts?.part_id ?? null,
        w.issue_description.slice(0, 155),
        grp,
        w.priority,
        w.status,
        `${w.technician_id} · Day/Evening`,
        w.end_date || w.start_date,
        Number(w.maintenance_cost),
        Number(w.downtime_hours)
      );
    }

    // Populate upcoming PM schedule from Pending/In Progress work orders
    const activeWos = woRows.filter((w) => w.status === 'Pending' || w.status === 'In Progress').slice(0, 20);
    for (const w of activeWos) {
      insSchedule.run(
        w.machine_id,
        w.start_date,
        w.issue_description.slice(0, 150),
        w.priority,
        `Reliability Team ${w.technician_id}`,
        Number(w.downtime_hours),
        w.status === 'In Progress' ? 'In Progress' : 'Scheduled'
      );
    }

    const insCleanup = db.prepare(`
      INSERT INTO duplicate_cleanup_log (raw_name, normalized_name, merged_into_id, status)
      VALUES (?, ?, ?, ?)
    `);
    const cleanups = [
      ['vibraton / high-freq vibraton (notes)', 'Vibration Anomaly (Standardized Tag)', 'N0001', 'Cleaned'],
      ['hyd oil leekage / rod seal weeping', 'Hydraulic Leakage (Standardized Tag)', 'N0003', 'Cleaned'],
      ['noisey gearbox / gear whine', 'Mechanical Wear / Gearbox (Standardized Tag)', 'N0005', 'Cleaned'],
      ['CuCrZr spot cap 16mm / kuka 16mm cap', 'CuCrZr Spot Weld Cap 16mm (Series-A6)', 'P076', 'Cleaned'],
      ['SKF 22226 bearing / spherical roller 22226', 'Spherical Press Roller Bearing 22226 (Series-A2)', 'P015', 'Cleaned'],
    ];
    for (const c of cleanups) insCleanup.run(...c);
  });

  seedTx();
}
