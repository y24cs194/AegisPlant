import { spawn } from 'child_process';
import path from 'path';
import { db } from './db.ts';
import type { AnalyticsOverview, PriorityWeights } from '../src/types.ts';

const PYTHON_SCRIPT = path.resolve(process.cwd(), 'ml', 'forecast_engine.py');

export const DEFAULT_PRIORITY_WEIGHTS: PriorityWeights = {
  health: 35,
  criticality: 20,
  hours: 15,
  breakdowns: 15,
  pm_overdue: 15,
};

export interface EnginePayload {
  analytics: AnalyticsOverview;
  local_answer?: string;
}

export async function runPythonMLEngine(
  userQuestion?: string,
  priorityWeights?: Partial<PriorityWeights>
): Promise<EnginePayload> {
  const weights: PriorityWeights = {
    health: Math.max(0, Number(priorityWeights?.health ?? DEFAULT_PRIORITY_WEIGHTS.health)),
    criticality: Math.max(0, Number(priorityWeights?.criticality ?? DEFAULT_PRIORITY_WEIGHTS.criticality)),
    hours: Math.max(0, Number(priorityWeights?.hours ?? DEFAULT_PRIORITY_WEIGHTS.hours)),
    breakdowns: Math.max(0, Number(priorityWeights?.breakdowns ?? DEFAULT_PRIORITY_WEIGHTS.breakdowns)),
    pm_overdue: Math.max(0, Number(priorityWeights?.pm_overdue ?? DEFAULT_PRIORITY_WEIGHTS.pm_overdue)),
  };

  const machines = db.prepare('SELECT * FROM machines ORDER BY id').all();
  const spare_parts = db.prepare('SELECT * FROM spare_parts ORDER BY id').all();
  const suppliers = db.prepare('SELECT * FROM suppliers ORDER BY id').all();

  const consumption_history = db
    .prepare('SELECT part_id, month_date, quantity_used, machine_id, demand_pattern FROM part_consumption_history ORDER BY month_date ASC')
    .all();

  const equipment_readings = db
    .prepare('SELECT machine_id, reading_date, vibration_rms, temperature_c, motor_load_pct FROM equipment_readings ORDER BY reading_date ASC')
    .all();

  const open_purchase_orders = db
    .prepare(`
      SELECT purchase_order_id, supplier_id, part_id, order_date, expected_delivery_date,
             quantity_ordered, quantity_received, order_status, unit_price
      FROM purchase_orders
      WHERE order_status IN ('Pending', 'Partially Delivered', 'Delayed')
        AND quantity_ordered > quantity_received
      ORDER BY expected_delivery_date ASC
    `)
    .all();

  // Historical arrived PO delay stats per supplier (strictly excluding unarrived POs to avoid target leakage)
  const supplier_po_stats = db
    .prepare(`
      SELECT
        supplier_id,
        COUNT(*) AS total_pos,
        SUM(CASE WHEN order_status = 'Delayed' THEN 1 ELSE 0 END) AS delayed_pos,
        SUM(CASE WHEN order_status IN ('Pending', 'Partially Delivered', 'Delayed') AND quantity_ordered > quantity_received THEN 1 ELSE 0 END) AS open_pos_count,
        AVG(CASE WHEN actual_delivery_date != '' THEN MAX(0.0, julianday(actual_delivery_date) - julianday(expected_delivery_date)) END) AS avg_actual_delay
      FROM purchase_orders
      GROUP BY supplier_id
    `)
    .all();

  const maintenance_logs = db
    .prepare('SELECT * FROM maintenance_logs ORDER BY maintenance_date DESC, id DESC LIMIT 80')
    .all();

  const breakdown_records = db
    .prepare('SELECT * FROM breakdown_records ORDER BY incident_date DESC, id DESC')
    .all();

  const maintenance_schedule = db
    .prepare('SELECT * FROM maintenance_schedule ORDER BY scheduled_date ASC, id ASC LIMIT 30')
    .all();

  const work_orders = db
    .prepare(`
      SELECT * FROM work_orders
      ORDER BY CASE WHEN status IN ('Open', 'In Progress', 'Pending') THEN 0 ELSE 1 END, due_date DESC
      LIMIT 80
    `)
    .all();

  const recent_notes = db
    .prepare(`
      SELECT note_id, work_order_id, machine_id, technician_notes, issue_category, recommended_action
      FROM (
        SELECT *, ROW_NUMBER() OVER (PARTITION BY machine_id ORDER BY note_id DESC) AS rn
        FROM maintenance_notes
      )
      WHERE rn <= 4
    `)
    .all();

  const duplicate_cleanups = db
    .prepare('SELECT raw_name, normalized_name, merged_into_id, status FROM duplicate_cleanup_log ORDER BY id ASC')
    .all();

  const ackRows = db.prepare('SELECT alert_id FROM acknowledged_alerts').all() as { alert_id: string }[];

  const countsRow = {
    total_sensor_readings: (db.prepare('SELECT COUNT(*) as c FROM sensor_data').get() as { c: number }).c,
    total_purchase_orders: (db.prepare('SELECT COUNT(*) as c FROM purchase_orders').get() as { c: number }).c,
    total_work_orders: (db.prepare('SELECT COUNT(*) as c FROM work_orders').get() as { c: number }).c,
    total_maintenance_notes: (db.prepare('SELECT COUNT(*) as c FROM maintenance_notes').get() as { c: number }).c,
  };

  const inputPayload = {
    reference_date: '2026-12-15',
    priority_weights: weights,
    machines,
    spare_parts,
    suppliers,
    consumption_history,
    equipment_readings,
    open_purchase_orders,
    supplier_po_stats,
    maintenance_logs,
    breakdown_records,
    work_orders,
    recent_notes,
    duplicate_cleanups,
    acknowledged_alert_ids: ackRows.map((r) => r.alert_id),
    table_counts: countsRow,
    ...(userQuestion ? { user_question: userQuestion } : {}),
  };

  const result = await new Promise<Record<string, unknown>>((resolve, reject) => {
    const py = spawn('python3', [PYTHON_SCRIPT], { stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';

    py.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });
    py.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    py.on('error', (err) => {
      reject(new Error(`Failed to launch Python ML engine: ${err.message}`));
    });
    py.on('close', (code) => {
      if (code !== 0) {
        reject(new Error(`Python ML engine exited with code ${code}: ${stderr}`));
        return;
      }
      try {
        resolve(JSON.parse(stdout));
      } catch (err) {
        reject(new Error(`Invalid JSON from Python ML engine: ${(err as Error).message}`));
      }
    });

    py.stdin.write(JSON.stringify(inputPayload));
    py.stdin.end();
  });

  const analytics: AnalyticsOverview = {
    ...(result as Omit<
      AnalyticsOverview,
      'maintenance_logs' | 'breakdown_records' | 'maintenance_schedule' | 'work_orders'
    >),
    maintenance_logs: maintenance_logs as AnalyticsOverview['maintenance_logs'],
    breakdown_records: breakdown_records as AnalyticsOverview['breakdown_records'],
    maintenance_schedule: maintenance_schedule as AnalyticsOverview['maintenance_schedule'],
    work_orders: work_orders as AnalyticsOverview['work_orders'],
  };

  return {
    analytics,
    local_answer: typeof result.local_answer === 'string' ? result.local_answer : undefined,
  };
}
