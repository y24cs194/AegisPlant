import 'dotenv/config';
import express, { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { db, initSchema } from './server/db.ts';
import { seedDatabaseIfEmpty } from './server/seed.ts';
import { runPythonMLEngine } from './server/mlRunner.ts';
import type { PriorityWeights } from './src/types.ts';

initSchema();
seedDatabaseIfEmpty();

const app = express();
app.use(express.json({ limit: '5mb' }));

function parseCsvRows(csvText: string): string[][] {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  return lines.map((line) => {
    const cells: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        cells.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current.trim());
    return cells;
  });
}

const DATASETS_DIR = path.resolve(process.cwd(), 'datasets');

const DATASET_CATALOG: { filename: string; label: string; description: string }[] = [
  { filename: 'machines.csv', label: 'Machines Master (50 Assets)', description: '50 unique industrial machines M001-M050 across automobile lines' },
  { filename: 'spare_parts.csv', label: 'Spare Parts Inventory (200 SKUs)', description: '200 spare parts P001-P200 with INR costs, VED criticality, and stock thresholds' },
  { filename: 'machine_spare_parts.csv', label: 'Machine-to-Part BOM (~436 Links)', description: 'Compatibility, replacement intervals, and component dependencies' },
  { filename: 'supplier_data.csv', label: 'Tier-1 Supplier Performance (200 Links)', description: 'Lead times, delivery delays, on-time delivery %, and supplier ratings' },
  { filename: 'purchase_orders.csv', label: 'Purchase Orders (2,000 Records)', description: 'PO001-PO2000 from Jan 2024-Dec 2026 with INR pricing & pending deliveries' },
  { filename: 'production_schedule.csv', label: 'Production Schedule (5,000 Shifts)', description: 'Day/Evening/Night planned vs actual output and utilization %' },
  { filename: 'work_orders.csv', label: 'Maintenance Work Orders (3,000 Records)', description: 'Preventive & corrective work orders W001-W3000 with INR cost & priority' },
  { filename: 'maintenance_history.csv', label: 'Maintenance & Failure History (2,000 Records)', description: 'Failure types, root causes, repair actions, and replacement parts' },
  { filename: 'maintenance_notes.csv', label: 'Technician Notes (2,000 Notes)', description: 'Unstructured shift observations, issue categories, and recommended actions' },
  { filename: 'sensor_data.csv', label: 'Time-Series Sensor Telemetry (50,000 Rows)', description: 'Temperature, vibration, pressure, motor current, RPM, and operating hours' },
  { filename: 'spare_parts_usage.csv', label: 'Monthly Spare Parts Usage (7,200 Rows)', description: 'Continuous & intermittent monthly consumption Jan 2024-Dec 2026' },
  { filename: 'breakdown_events.csv', label: 'Breakdown Events (180 Incidents)', description: 'Major line stoppages with downtime hours and INR production loss' },
];

const ALLOWED_DATASET_FILES = new Set(DATASET_CATALOG.map((d) => d.filename));

app.get('/api/datasets', (_req: Request, res: Response) => {
  try {
    const items = DATASET_CATALOG.map((item) => {
      const fullPath = path.join(DATASETS_DIR, item.filename);
      if (!fs.existsSync(fullPath)) {
        return { ...item, rows: 0, size_kb: 0 };
      }
      const stat = fs.statSync(fullPath);
      const raw = fs.readFileSync(fullPath, 'utf-8');
      const lineCount = Math.max(0, raw.trimEnd().split('\n').length - 1);
      return {
        ...item,
        rows: lineCount,
        size_kb: Math.max(1, Math.round(stat.size / 1024)),
      };
    });
    res.json(items);
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

app.get('/api/datasets/:filename/download', (req: Request, res: Response) => {
  const filename = String(req.params.filename || '').trim();
  if (!ALLOWED_DATASET_FILES.has(filename)) {
    res.status(404).json({ error: 'Requested dataset CSV not found.' });
    return;
  }
  const resolved = path.resolve(DATASETS_DIR, filename);
  if (!resolved.startsWith(DATASETS_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'Dataset file missing on disk.' });
    return;
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  fs.createReadStream(resolved).pipe(res);
});

// Primary analytics + ML forecasts + machine assessments + recommendations + alerts
app.get('/api/analytics', async (req: Request, res: Response) => {
  try {
    const q = req.query;
    const customWeights: Partial<PriorityWeights> | undefined =
      q.w_health || q.w_criticality || q.w_hours || q.w_breakdowns || q.w_pm
        ? {
            health: q.w_health ? Number(q.w_health) : undefined,
            criticality: q.w_criticality ? Number(q.w_criticality) : undefined,
            hours: q.w_hours ? Number(q.w_hours) : undefined,
            breakdowns: q.w_breakdowns ? Number(q.w_breakdowns) : undefined,
            pm_overdue: q.w_pm ? Number(q.w_pm) : undefined,
          }
        : undefined;

    const { analytics } = await runPythonMLEngine(undefined, customWeights);
    res.json(analytics);
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

// Machine CRUD
app.get('/api/machines', (_req: Request, res: Response) => {
  const rows = db.prepare('SELECT * FROM machines ORDER BY id').all();
  res.json(rows);
});

app.post('/api/machines', (req: Request, res: Response) => {
  try {
    const {
      id,
      name,
      line,
      machine_type,
      status = 'Operational',
      condition_score = 85,
      operating_hours = 0,
      rated_life_hours = 10000,
      last_maintenance_date,
      next_scheduled_date,
      criticality = 'Medium',
      vibration_rms = 2.5,
      temperature_c = 58,
      hourly_production_value = 250000,
    } = req.body ?? {};

    if (!id || !name || !line || !machine_type || !last_maintenance_date || !next_scheduled_date) {
      res.status(400).json({ error: 'Missing required machine fields.' });
      return;
    }

    const cond = Math.max(0, Math.min(100, Number(condition_score)));
    const opHrs = Math.max(0, Number(operating_hours));
    const ratedHrs = Math.max(500, Number(rated_life_hours));

    db.prepare(`
      INSERT INTO machines (
        id, name, line, machine_type, status, condition_score, operating_hours,
        rated_life_hours, last_maintenance_date, next_scheduled_date, criticality,
        vibration_rms, temperature_c, hourly_production_value
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      String(id).trim(),
      String(name).trim(),
      String(line).trim(),
      String(machine_type).trim(),
      String(status),
      cond,
      opHrs,
      ratedHrs,
      String(last_maintenance_date).slice(0, 10),
      String(next_scheduled_date).slice(0, 10),
      String(criticality),
      Number(vibration_rms),
      Number(temperature_c),
      Math.max(100, Number(hourly_production_value))
    );

    res.status(201).json({ ok: true, id: String(id).trim() });
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

app.put('/api/machines/:id', (req: Request, res: Response) => {
  try {
    const machineId = req.params.id;
    const existing = db.prepare('SELECT * FROM machines WHERE id = ?').get(machineId) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: `Machine ${machineId} not found.` });
      return;
    }

    const b = req.body ?? {};
    db.prepare(`
      UPDATE machines SET
        name = ?, line = ?, machine_type = ?, status = ?,
        condition_score = ?, operating_hours = ?, rated_life_hours = ?,
        last_maintenance_date = ?, next_scheduled_date = ?, criticality = ?,
        vibration_rms = ?, temperature_c = ?, hourly_production_value = ?
      WHERE id = ?
    `).run(
      b.name ?? existing.name,
      b.line ?? existing.line,
      b.machine_type ?? existing.machine_type,
      b.status ?? existing.status,
      Math.max(0, Math.min(100, Number(b.condition_score ?? existing.condition_score))),
      Math.max(0, Number(b.operating_hours ?? existing.operating_hours)),
      Math.max(500, Number(b.rated_life_hours ?? existing.rated_life_hours)),
      String(b.last_maintenance_date ?? existing.last_maintenance_date).slice(0, 10),
      String(b.next_scheduled_date ?? existing.next_scheduled_date).slice(0, 10),
      b.criticality ?? existing.criticality,
      Number(b.vibration_rms ?? existing.vibration_rms),
      Number(b.temperature_c ?? existing.temperature_c),
      Math.max(100, Number(b.hourly_production_value ?? existing.hourly_production_value)),
      machineId
    );

    res.json({ ok: true, id: machineId });
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

// Spare Parts CRUD
app.get('/api/parts', (_req: Request, res: Response) => {
  const rows = db.prepare('SELECT * FROM spare_parts ORDER BY id').all();
  res.json(rows);
});

app.post('/api/parts', (req: Request, res: Response) => {
  try {
    const {
      id,
      name,
      category,
      unit_cost,
      current_stock,
      reorder_point = 10,
      max_stock = 50,
      supplier_lead_time_days = 7,
      supplier_name,
      supplier_id = 'S004',
      part_criticality = 'Essential',
      compatible_machines = '',
      last_restocked_date,
    } = req.body ?? {};

    if (!id || !name || !category || !supplier_name) {
      res.status(400).json({ error: 'Missing required spare part fields.' });
      return;
    }

    const today = new Date().toISOString().slice(0, 10);
    const tx = db.transaction(() => {
      db.prepare(`
        INSERT INTO spare_parts (
          id, name, category, unit_cost, current_stock, reorder_point, max_stock,
          supplier_lead_time_days, supplier_name, supplier_id, part_criticality, compatible_machines, last_restocked_date
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        String(id).trim(),
        String(name).trim(),
        String(category).trim(),
        Math.max(0.5, Number(unit_cost)),
        Math.max(0, Math.round(Number(current_stock))),
        Math.max(1, Math.round(Number(reorder_point))),
        Math.max(2, Math.round(Number(max_stock))),
        Math.max(1, Math.round(Number(supplier_lead_time_days))),
        String(supplier_name).trim(),
        String(supplier_id).trim(),
        ['Vital', 'Essential', 'Desirable'].includes(String(part_criticality)) ? String(part_criticality) : 'Essential',
        String(compatible_machines).trim(),
        String(last_restocked_date || today).slice(0, 10)
      );

      // Seed 6 baseline historical months so ML forecasting has immediate series data
      const baseline = Math.max(2, Math.round(Number(reorder_point) * 0.65));
      const insertCons = db.prepare(
        'INSERT INTO part_consumption_history (part_id, month_date, quantity_used, machine_id, notes) VALUES (?, ?, ?, ?, ?)'
      );
      const baseMonths = ['2026-07-01', '2026-08-01', '2026-09-01', '2026-10-01', '2026-11-01', '2026-12-01'];
      baseMonths.forEach((m, i) => {
        insertCons.run(String(id).trim(), m, Math.max(1, baseline + (i % 2)), null, 'Initial baseline consumption');
      });
    });

    tx();
    res.status(201).json({ ok: true, id: String(id).trim() });
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

app.put('/api/parts/:id', (req: Request, res: Response) => {
  try {
    const partId = req.params.id;
    const existing = db.prepare('SELECT * FROM spare_parts WHERE id = ?').get(partId) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: `Spare part ${partId} not found.` });
      return;
    }

    const b = req.body ?? {};
    db.prepare(`
      UPDATE spare_parts SET
        name = ?, category = ?, unit_cost = ?, current_stock = ?,
        reorder_point = ?, max_stock = ?, supplier_lead_time_days = ?,
        supplier_name = ?, part_criticality = ?, compatible_machines = ?, last_restocked_date = ?
      WHERE id = ?
    `).run(
      b.name ?? existing.name,
      b.category ?? existing.category,
      Math.max(0.5, Number(b.unit_cost ?? existing.unit_cost)),
      Math.max(0, Math.round(Number(b.current_stock ?? existing.current_stock))),
      Math.max(1, Math.round(Number(b.reorder_point ?? existing.reorder_point))),
      Math.max(2, Math.round(Number(b.max_stock ?? existing.max_stock))),
      Math.max(1, Math.round(Number(b.supplier_lead_time_days ?? existing.supplier_lead_time_days))),
      b.supplier_name ?? existing.supplier_name,
      b.part_criticality ?? existing.part_criticality ?? 'Essential',
      b.compatible_machines ?? existing.compatible_machines,
      String(b.last_restocked_date ?? existing.last_restocked_date).slice(0, 10),
      partId
    );

    res.json({ ok: true, id: partId });
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

// Purchase Order Creation (explicitly confirmed by user)
app.post('/api/purchase-orders', (req: Request, res: Response) => {
  try {
    const { part_id, supplier_id, quantity_ordered, expected_delivery_date, unit_price } = req.body ?? {};
    if (!part_id || !quantity_ordered || Number(quantity_ordered) <= 0) {
      res.status(400).json({ error: 'Valid part_id and positive quantity_ordered are required.' });
      return;
    }
    const part = db.prepare('SELECT * FROM spare_parts WHERE id = ?').get(part_id) as Record<string, unknown> | undefined;
    if (!part) {
      res.status(404).json({ error: `Spare part ${part_id} not found.` });
      return;
    }
    const supId = String(supplier_id || part.supplier_id || 'S001');
    const leadDays = Number(part.supplier_lead_time_days || 7);
    const today = new Date().toISOString().slice(0, 10);
    const expDate = expected_delivery_date || new Date(Date.now() + leadDays * 86400000).toISOString().slice(0, 10);
    const poCount = (db.prepare('SELECT COUNT(*) as cnt FROM purchase_orders').get() as { cnt: number }).cnt;
    const poId = `PO${String(poCount + 1).padStart(4, '0')}`;

    db.prepare(`
      INSERT INTO purchase_orders (
        purchase_order_id, supplier_id, part_id, order_date, expected_delivery_date,
        actual_delivery_date, quantity_ordered, quantity_received, order_status, unit_price
      ) VALUES (?, ?, ?, ?, ?, '', ?, 0, 'Pending', ?)
    `).run(
      poId,
      supId,
      String(part_id),
      today,
      String(expDate).slice(0, 10),
      Math.round(Number(quantity_ordered)),
      Number(unit_price ?? part.unit_cost)
    );

    res.status(201).json({ ok: true, purchase_order_id: poId });
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

// Maintenance Logs
app.post('/api/maintenance-logs', (req: Request, res: Response) => {
  try {
    const {
      machine_id,
      maintenance_date,
      maintenance_type = 'Preventive',
      activity_group = 'Mechanical',
      technician,
      duration_hours = 3,
      parts_used = '',
      cost = 18500,
      notes = '',
    } = req.body ?? {};

    if (!machine_id || !maintenance_date || !technician) {
      res.status(400).json({ error: 'Machine ID, date, and technician are required.' });
      return;
    }

    const machine = db.prepare('SELECT * FROM machines WHERE id = ?').get(machine_id) as Record<string, unknown> | undefined;
    if (!machine) {
      res.status(404).json({ error: `Machine ${machine_id} not found.` });
      return;
    }

    const tx = db.transaction(() => {
      db.prepare(`
        INSERT INTO maintenance_logs (machine_id, maintenance_date, maintenance_type, activity_group, technician, duration_hours, parts_used, cost, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        machine_id,
        String(maintenance_date).slice(0, 10),
        maintenance_type,
        String(activity_group).trim(),
        String(technician).trim(),
        Math.max(0.5, Number(duration_hours)),
        String(parts_used).trim(),
        Math.max(0, Number(cost)),
        String(notes).trim()
      );

      // Refresh machine condition & last maintenance date
      const newCondition = Math.min(96, Number(machine.condition_score) + 18);
      db.prepare(`
        UPDATE machines
        SET last_maintenance_date = ?, condition_score = ?, status = 'Operational', vibration_rms = MAX(1.8, vibration_rms - 1.4)
        WHERE id = ?
      `).run(String(maintenance_date).slice(0, 10), newCondition, machine_id);
    });

    tx();
    res.status(201).json({ ok: true });
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

// Breakdown Incidents
app.post('/api/breakdowns', (req: Request, res: Response) => {
  try {
    const {
      machine_id,
      incident_date,
      severity = 'High',
      downtime_hours = 4,
      root_cause,
      part_id = null,
      resolved = 1,
      estimated_loss = 150000,
    } = req.body ?? {};

    if (!machine_id || !incident_date || !root_cause) {
      res.status(400).json({ error: 'Machine ID, incident date, and root cause are required.' });
      return;
    }

    const machine = db.prepare('SELECT * FROM machines WHERE id = ?').get(machine_id) as Record<string, unknown> | undefined;
    if (!machine) {
      res.status(404).json({ error: `Machine ${machine_id} not found.` });
      return;
    }

    const tx = db.transaction(() => {
      db.prepare(`
        INSERT INTO breakdown_records (machine_id, incident_date, severity, downtime_hours, root_cause, part_id, resolved, estimated_loss)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        machine_id,
        String(incident_date).slice(0, 10),
        severity,
        Math.max(0.5, Number(downtime_hours)),
        String(root_cause).trim(),
        part_id ? String(part_id).trim() : null,
        resolved ? 1 : 0,
        Math.max(0, Number(estimated_loss))
      );

      const penalty = severity === 'Critical' ? 14 : severity === 'High' ? 9 : 5;
      const updatedCond = Math.max(20, Number(machine.condition_score) - penalty);
      const nextStatus = resolved ? machine.status : 'Under Maintenance';
      db.prepare('UPDATE machines SET condition_score = ?, status = ? WHERE id = ?').run(
        updatedCond,
        nextStatus,
        machine_id
      );
    });

    tx();
    res.status(201).json({ ok: true });
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

// Maintenance Schedule
app.post('/api/schedule', (req: Request, res: Response) => {
  try {
    const {
      machine_id,
      scheduled_date,
      task_title,
      priority = 'High',
      assigned_team = 'Preventive Crew A',
      estimated_hours = 4,
    } = req.body ?? {};

    if (!machine_id || !scheduled_date || !task_title) {
      res.status(400).json({ error: 'Machine ID, scheduled date, and task title are required.' });
      return;
    }

    db.prepare(`
      INSERT INTO maintenance_schedule (machine_id, scheduled_date, task_title, priority, assigned_team, estimated_hours, status)
      VALUES (?, ?, ?, ?, ?, ?, 'Scheduled')
    `).run(
      String(machine_id),
      String(scheduled_date).slice(0, 10),
      String(task_title).trim(),
      String(priority),
      String(assigned_team).trim(),
      Math.max(0.5, Number(estimated_hours))
    );

    res.status(201).json({ ok: true });
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

app.patch('/api/schedule/:id', (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    const { status } = req.body ?? {};
    if (!['Scheduled', 'In Progress', 'Completed'].includes(String(status))) {
      res.status(400).json({ error: 'Invalid schedule status.' });
      return;
    }
    db.prepare('UPDATE maintenance_schedule SET status = ? WHERE id = ?').run(status, id);
    res.json({ ok: true });
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

// Work Order Status Update
app.patch('/api/work-orders/:id', (req: Request, res: Response) => {
  try {
    const id = req.params.id;
    const { status } = req.body ?? {};
    if (!['Open', 'In Progress', 'Scheduled', 'Completed'].includes(String(status))) {
      res.status(400).json({ error: 'Invalid work order status.' });
      return;
    }
    db.prepare('UPDATE work_orders SET status = ? WHERE id = ?').run(status, id);
    res.json({ ok: true });
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

// Data Preprocessing: Scan & Clean Duplicate / Non-Standard Part Names
app.post('/api/preprocess/deduplicate', (_req: Request, res: Response) => {
  try {
    const parts = db.prepare('SELECT id, name FROM spare_parts ORDER BY id').all() as { id: string; name: string }[];
    const seen = new Map<string, { id: string; name: string }>();
    let normalizedCount = 0;

    const tx = db.transaction(() => {
      for (const p of parts) {
        const cleanName = p.name.replace(/\s+/g, ' ').trim();
        const key = cleanName.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (cleanName !== p.name) {
          db.prepare('UPDATE spare_parts SET name = ? WHERE id = ?').run(cleanName, p.id);
          db.prepare(
            'INSERT INTO duplicate_cleanup_log (raw_name, normalized_name, merged_into_id, status) VALUES (?, ?, ?, ?)'
          ).run(p.name, cleanName, p.id, 'Cleaned');
          normalizedCount++;
        } else if (seen.has(key)) {
          const primary = seen.get(key)!;
          db.prepare(
            'INSERT INTO duplicate_cleanup_log (raw_name, normalized_name, merged_into_id, status) VALUES (?, ?, ?, ?)'
          ).run(`${p.name} (${p.id})`, primary.name, primary.id, 'Cleaned');
          normalizedCount++;
        } else {
          seen.set(key, p);
        }
      }
    });

    tx();
    res.json({ ok: true, cleaned_count: normalizedCount, scanned_parts: parts.length });
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

// Alert Acknowledgement
app.post('/api/alerts/:id/acknowledge', (req: Request, res: Response) => {
  try {
    const alertId = req.params.id;
    const acknowledged = Boolean(req.body?.acknowledged ?? true);
    if (acknowledged) {
      db.prepare('INSERT OR IGNORE INTO acknowledged_alerts (alert_id) VALUES (?)').run(alertId);
    } else {
      db.prepare('DELETE FROM acknowledged_alerts WHERE alert_id = ?').run(alertId);
    }
    res.json({ ok: true, alert_id: alertId, acknowledged });
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

// CSV Upload & Validation
app.post('/api/upload-csv', (req: Request, res: Response) => {
  try {
    const { dataset_type, csv_content } = req.body ?? {};
    if (!dataset_type || !csv_content || typeof csv_content !== 'string') {
      res.status(400).json({ error: 'dataset_type and csv_content are required.' });
      return;
    }

    const rows = parseCsvRows(csv_content);
    if (rows.length < 2) {
      res.status(400).json({ error: 'CSV must include a header row and at least one data row.' });
      return;
    }

    const headers = rows[0].map((h) => h.toLowerCase().trim());
    const dataRows = rows.slice(1);
    let importedCount = 0;

    if (dataset_type === 'machines') {
      const required = ['id', 'name', 'line', 'machine_type', 'condition_score', 'operating_hours', 'last_maintenance_date', 'criticality'];
      const missing = required.filter((col) => !headers.includes(col));
      if (missing.length > 0) {
        res.status(400).json({ error: `Missing required CSV columns for machines: ${missing.join(', ')}` });
        return;
      }

      const stmt = db.prepare(`
        INSERT OR REPLACE INTO machines (
          id, name, line, machine_type, status, condition_score, operating_hours,
          rated_life_hours, last_maintenance_date, next_scheduled_date, criticality,
          vibration_rms, temperature_c, hourly_production_value
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const tx = db.transaction(() => {
        for (const r of dataRows) {
          const obj: Record<string, string> = {};
          headers.forEach((h, i) => {
            obj[h] = r[i] ?? '';
          });
          if (!obj.id || !obj.name) continue;
          stmt.run(
            obj.id,
            obj.name,
            obj.line || 'General Production',
            obj.machine_type || 'Industrial Asset',
            obj.status || 'Operational',
            Math.max(0, Math.min(100, Number(obj.condition_score || 80))),
            Math.max(0, Number(obj.operating_hours || 0)),
            Math.max(500, Number(obj.rated_life_hours || 10000)),
            (obj.last_maintenance_date || '2026-10-01').slice(0, 10),
            (obj.next_scheduled_date || '2027-01-15').slice(0, 10),
            obj.criticality || 'Medium',
            Number(obj.vibration_rms || 2.8),
            Number(obj.temperature_c || 60),
            Number(obj.hourly_production_value || 250000)
          );
          importedCount++;
        }
      });
      tx();
    } else if (dataset_type === 'spare_parts') {
      const required = ['id', 'name', 'category', 'unit_cost', 'current_stock', 'reorder_point', 'supplier_lead_time_days', 'supplier_name'];
      const missing = required.filter((col) => !headers.includes(col));
      if (missing.length > 0) {
        res.status(400).json({ error: `Missing required CSV columns for spare_parts: ${missing.join(', ')}` });
        return;
      }

      const stmt = db.prepare(`
        INSERT OR REPLACE INTO spare_parts (
          id, name, category, unit_cost, current_stock, reorder_point, max_stock,
          supplier_lead_time_days, supplier_name, compatible_machines, last_restocked_date
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const tx = db.transaction(() => {
        for (const r of dataRows) {
          const obj: Record<string, string> = {};
          headers.forEach((h, i) => {
            obj[h] = r[i] ?? '';
          });
          if (!obj.id || !obj.name) continue;
          stmt.run(
            obj.id,
            obj.name,
            obj.category || 'General Spares',
            Math.max(10, Number(obj.unit_cost || 2500)),
            Math.max(0, Math.round(Number(obj.current_stock || 0))),
            Math.max(1, Math.round(Number(obj.reorder_point || 10))),
            Math.max(2, Math.round(Number(obj.max_stock || 40))),
            Math.max(1, Math.round(Number(obj.supplier_lead_time_days || 7))),
            obj.supplier_name || 'Bharat Forge Components',
            obj.compatible_machines || '',
            (obj.last_restocked_date || '2026-11-01').slice(0, 10)
          );
          importedCount++;
        }
      });
      tx();
    } else if (dataset_type === 'consumption') {
      const required = ['part_id', 'month_date', 'quantity_used'];
      const missing = required.filter((col) => !headers.includes(col));
      if (missing.length > 0) {
        res.status(400).json({ error: `Missing required CSV columns for consumption: ${missing.join(', ')}` });
        return;
      }

      const stmt = db.prepare(`
        INSERT INTO part_consumption_history (part_id, month_date, quantity_used, machine_id, notes)
        VALUES (?, ?, ?, ?, ?)
      `);

      const tx = db.transaction(() => {
        for (const r of dataRows) {
          const obj: Record<string, string> = {};
          headers.forEach((h, i) => {
            obj[h] = r[i] ?? '';
          });
          if (!obj.part_id || !obj.month_date) continue;
          stmt.run(
            obj.part_id,
            obj.month_date.slice(0, 10),
            Math.max(0, Math.round(Number(obj.quantity_used || 0))),
            obj.machine_id || null,
            obj.notes || 'CSV Dataset Import'
          );
          importedCount++;
        }
      });
      tx();
    } else {
      res.status(400).json({ error: `Unsupported dataset_type: ${dataset_type}` });
      return;
    }

    res.json({ ok: true, imported_count: importedCount, dataset_type });
  } catch (error) {
    res.status(400).json({ error: `CSV ingestion failed: ${(error as Error).message}` });
  }
});

// Interactive AI Assistant (Server-side Gemini API + Explicit Local Python Rule Engine)
app.post('/api/assistant', async (req: Request, res: Response) => {
  try {
    const question = String(req.body?.question ?? '').trim();
    const mode = String(req.body?.mode ?? 'auto');
    if (!question) {
      res.status(400).json({ error: 'Please enter a question.' });
      return;
    }

    const { analytics, local_answer } = await runPythonMLEngine(question);
    const apiKey = process.env.GEMINI_API_KEY?.trim();

    if (mode === 'local' || !apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.json({
        answer: local_answer || 'Unable to compute local recommendation.',
        engine: 'python-local-rules',
        engine_label:
          mode === 'local'
            ? 'Local Python Rule-Based Engine (Grounded in Live SQLite & ML Forecasts)'
            : 'Local Python Rule-Based Engine (No Gemini API key configured)',
      });
      return;
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const compactContext = {
      currency: 'INR (₹)',
      kpis: analytics.kpis,
      urgent_parts: analytics.part_forecasts
        .filter((p) => p.recommended_reorder_qty > 0 || p.stock_status !== 'Optimal')
        .slice(0, 20)
        .map((p) => ({
          id: p.id,
          name: p.name,
          category: p.category,
          unit_cost_inr: p.unit_cost,
          current_stock: p.current_stock,
          incoming_po_qty: p.incoming_po_qty,
          next_po_date: p.next_po_date,
          demand_pattern: p.demand_pattern,
          predicted_7d: p.predicted_7d,
          predicted_30d: p.predicted_30d,
          predicted_90d: p.predicted_90d,
          mae: p.mae,
          rmse: p.rmse,
          nominal_lead_time: p.supplier_lead_time_days,
          effective_lead_time_days: p.effective_lead_time_days,
          supplier_delay_days: p.supplier_delay_days,
          criticality_matrix: p.criticality_matrix,
          recommended_reorder_qty: p.recommended_reorder_qty,
          stock_status: p.stock_status,
          excess_qty: p.excess_qty,
          excess_value_inr: p.excess_value,
          potential_savings_inr: p.potential_savings,
        })),
      suppliers_at_risk: analytics.supplier_analysis.slice(0, 10),
      machines: analytics.machine_assessments.slice(0, 20).map((m) => ({
        id: m.id,
        name: m.name,
        line: m.line,
        status: m.status,
        health_score: m.health_score,
        urgency_score: m.urgency_score,
        feasibility_status: m.feasibility_status,
        feasibility_score: m.feasibility_score,
        technician_available: m.technician_available,
        maintenance_priority: m.maintenance_priority,
        predicted_failure_window_days: m.predicted_failure_window_days,
        vibration_trend_slope: m.vibration_trend_slope,
        operating_hours: m.operating_hours,
        last_maintenance_date: m.last_maintenance_date,
        breakdown_count: m.breakdown_count,
        downtime_risk_level: m.downtime_risk_level,
        estimated_downtime_hours_at_risk: m.estimated_downtime_hours_at_risk,
        estimated_cost_exposure_inr: m.estimated_cost_exposure,
        blocking_parts: m.blocking_parts.map((b) => `${b.id} (${b.stock_status}, incoming PO: ${b.incoming_po_qty})`),
        priority_explanation: m.priority_explanation,
      })),
      top_recommendations: analytics.recommendations.slice(0, 8),
    };

    const callGemini = () =>
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Automobile Plant Live Data Context (all monetary values in Indian Rupees INR ₹):\n${JSON.stringify(compactContext)}\n\nUser Question: ${question}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            '# Role\n' +
            'You are an intelligent Maintenance and Spare Parts Planning Assistant for an Automobile Manufacturing OEM Plant (Press Shop, BIW Welding, Paint Shop, Powertrain Machining, Final Trim & Assembly, Plastics & Molding, Utilities). ' +
            'Help plant managers, maintenance engineers, and inventory planners understand spare parts forecasts, maintenance priorities, supplier risks, and downtime risks.\n\n' +
            '# Safety & Reliability Rules\n' +
            '- Never invent data, machine IDs, part IDs, stock numbers, or supplier metrics. Only use values present in the provided Live Data Context JSON.\n' +
            '- Always format all currency and cost amounts strictly in Indian Rupees (₹), never in dollars ($).\n' +
            '- Clearly distinguish historical facts (current stock, past breakdowns, arrived POs) from ML predictions (7d/30d/90d demand forecasts, failure windows, delay risk probabilities).\n' +
            '- Require explicit user confirmation before executing consequential actions such as raising Purchase Orders or scheduling Preventive Maintenance.\n' +
            '- Present multi-item comparisons in concise Markdown tables and bulleted action recommendations.',
        },
      });

    let response;
    try {
      response = await callGemini();
    } catch (firstErr) {
      const msg = (firstErr as Error).message || '';
      if (msg.includes('503') || msg.includes('UNAVAILABLE')) {
        await new Promise((r) => setTimeout(r, 900));
        response = await callGemini();
      } else {
        throw firstErr;
      }
    }

    res.json({
      answer: response.text ?? local_answer ?? 'No response generated.',
      engine: 'gemini-4-hydrogen',
      engine_label: 'Gemini AI Advisor (Grounded in Live SQLite & ML Forecasts)',
    });
  } catch (error) {
    const errMsg = (error as Error).message || 'Assistant request failed.';
    res.status(502).json({
      error: `Gemini API error: ${errMsg}`,
    });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`AegisPlant server running on http://0.0.0.0:${port}`);
  });
}

startServer();
