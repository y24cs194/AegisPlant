import Database from 'better-sqlite3';
import path from 'path';

const DB_PATH = path.resolve(process.cwd(), 'plant_operations.db');

export const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

function ensureColumn(table: string, column: string, definition: string): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

export function initSchema(): void {
  ensureColumn('maintenance_logs', 'activity_group', "VARCHAR(48) NOT NULL DEFAULT 'Mechanical'");
ensureColumn('maintenance_logs', 'duration_hours', 'REAL NOT NULL DEFAULT 2.0');
ensureColumn('maintenance_logs', 'parts_used', "TEXT NOT NULL DEFAULT ''");
ensureColumn('maintenance_logs', 'cost', 'REAL NOT NULL DEFAULT 0.0');
ensureColumn('maintenance_logs', 'notes', "TEXT NOT NULL DEFAULT ''");
  db.exec(`
    CREATE TABLE IF NOT EXISTS plant_metadata (
      meta_key VARCHAR(64) PRIMARY KEY,
      meta_value VARCHAR(255) NOT NULL
    );

    CREATE TABLE IF NOT EXISTS suppliers (
      id VARCHAR(32) PRIMARY KEY,
      name VARCHAR(120) NOT NULL,
      specialty VARCHAR(120) NOT NULL,
      promised_lead_time_days INTEGER NOT NULL DEFAULT 7,
      avg_delay_days REAL NOT NULL DEFAULT 0.0,
      on_time_delivery_pct REAL NOT NULL DEFAULT 95.0,
      reliability_rating VARCHAR(20) NOT NULL DEFAULT 'High',
      region VARCHAR(80) NOT NULL DEFAULT 'Pune, India',
      supplier_rating REAL NOT NULL DEFAULT 4.2
    );

    CREATE TABLE IF NOT EXISTS machines (
      id VARCHAR(32) PRIMARY KEY,
      name VARCHAR(120) NOT NULL,
      line VARCHAR(80) NOT NULL,
      machine_type VARCHAR(80) NOT NULL,
      manufacturer VARCHAR(80) NOT NULL DEFAULT 'OEM',
      location VARCHAR(120) NOT NULL DEFAULT 'Main Plant',
      rated_capacity VARCHAR(80) NOT NULL DEFAULT 'Standard',
      installation_date VARCHAR(20) NOT NULL DEFAULT '2021-01-01',
      status VARCHAR(32) NOT NULL DEFAULT 'Operational',
      condition_score INTEGER NOT NULL DEFAULT 85,
      operating_hours INTEGER NOT NULL DEFAULT 0,
      rated_life_hours INTEGER NOT NULL DEFAULT 15000,
      last_maintenance_date VARCHAR(20) NOT NULL,
      next_scheduled_date VARCHAR(20) NOT NULL,
      criticality VARCHAR(20) NOT NULL DEFAULT 'Medium',
      vibration_rms REAL NOT NULL DEFAULT 2.4,
      temperature_c REAL NOT NULL DEFAULT 58.0,
      hourly_production_value REAL NOT NULL DEFAULT 225000.0,
      created_at VARCHAR(32) NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS spare_parts (
      id VARCHAR(32) PRIMARY KEY,
      name VARCHAR(140) NOT NULL,
      category VARCHAR(80) NOT NULL,
      unit_cost REAL NOT NULL DEFAULT 0.0,
      current_stock INTEGER NOT NULL DEFAULT 0,
      minimum_stock INTEGER NOT NULL DEFAULT 5,
      reorder_point INTEGER NOT NULL DEFAULT 10,
      max_stock INTEGER NOT NULL DEFAULT 50,
      supplier_lead_time_days INTEGER NOT NULL DEFAULT 7,
      supplier_name VARCHAR(120) NOT NULL,
      supplier_id VARCHAR(32) DEFAULT 'S001',
      part_criticality VARCHAR(20) NOT NULL DEFAULT 'Essential',
      shelf_life_days INTEGER NOT NULL DEFAULT 1095,
      storage_conditions VARCHAR(120) NOT NULL DEFAULT 'Dry Ambient Shelf',
      alternative_available VARCHAR(10) NOT NULL DEFAULT 'Yes',
      unit_of_measure VARCHAR(24) NOT NULL DEFAULT 'Units',
      compatible_machines TEXT NOT NULL DEFAULT '',
      last_restocked_date VARCHAR(20) NOT NULL
    );

    CREATE TABLE IF NOT EXISTS machine_spare_parts (
      machine_id VARCHAR(32) NOT NULL,
      part_id VARCHAR(32) NOT NULL,
      quantity_required INTEGER NOT NULL DEFAULT 1,
      replacement_frequency_days INTEGER NOT NULL DEFAULT 90,
      dependency_level VARCHAR(24) NOT NULL DEFAULT 'Primary',
      component_function VARCHAR(160) NOT NULL DEFAULT '',
      PRIMARY KEY (machine_id, part_id),
      FOREIGN KEY (machine_id) REFERENCES machines(id) ON DELETE CASCADE,
      FOREIGN KEY (part_id) REFERENCES spare_parts(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS supplier_parts (
      supplier_id VARCHAR(32) NOT NULL,
      supplier_name VARCHAR(120) NOT NULL,
      part_id VARCHAR(32) NOT NULL,
      average_lead_time_days INTEGER NOT NULL DEFAULT 7,
      actual_lead_time_days REAL NOT NULL DEFAULT 8.0,
      delivery_delay_days REAL NOT NULL DEFAULT 1.0,
      supplier_rating REAL NOT NULL DEFAULT 4.0,
      on_time_delivery_rate REAL NOT NULL DEFAULT 90.0,
      supplier_location VARCHAR(120) NOT NULL DEFAULT 'Pune, Maharashtra',
      PRIMARY KEY (supplier_id, part_id)
    );

    CREATE TABLE IF NOT EXISTS purchase_orders (
      purchase_order_id VARCHAR(32) PRIMARY KEY,
      supplier_id VARCHAR(32) NOT NULL,
      part_id VARCHAR(32) NOT NULL,
      order_date VARCHAR(20) NOT NULL,
      expected_delivery_date VARCHAR(20) NOT NULL,
      actual_delivery_date VARCHAR(20) NOT NULL DEFAULT '',
      quantity_ordered INTEGER NOT NULL DEFAULT 0,
      quantity_received INTEGER NOT NULL DEFAULT 0,
      order_status VARCHAR(32) NOT NULL DEFAULT 'Pending',
      unit_price REAL NOT NULL DEFAULT 0.0
    );

    CREATE TABLE IF NOT EXISTS part_consumption_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      part_id VARCHAR(32) NOT NULL,
      month_date VARCHAR(20) NOT NULL,
      quantity_used INTEGER NOT NULL DEFAULT 0,
      machine_id VARCHAR(32),
      demand_pattern VARCHAR(24) DEFAULT 'Continuous',
      notes TEXT,
      FOREIGN KEY (part_id) REFERENCES spare_parts(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS equipment_readings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      machine_id VARCHAR(32) NOT NULL,
      reading_date VARCHAR(20) NOT NULL,
      vibration_rms REAL NOT NULL,
      temperature_c REAL NOT NULL,
      motor_load_pct REAL NOT NULL,
      FOREIGN KEY (machine_id) REFERENCES machines(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS sensor_data (
      reading_id VARCHAR(32) PRIMARY KEY,
      timestamp VARCHAR(32) NOT NULL,
      machine_id VARCHAR(32) NOT NULL,
      temperature REAL NOT NULL,
      vibration REAL NOT NULL,
      pressure REAL NOT NULL,
      motor_current REAL NOT NULL,
      rotational_speed INTEGER NOT NULL,
      operating_hours REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS production_schedule (
      schedule_id VARCHAR(32) PRIMARY KEY,
      date VARCHAR(20) NOT NULL,
      production_line VARCHAR(80) NOT NULL,
      machine_id VARCHAR(32) NOT NULL,
      planned_production INTEGER NOT NULL,
      actual_production INTEGER NOT NULL,
      operating_hours REAL NOT NULL,
      shift VARCHAR(20) NOT NULL,
      machine_utilization_percentage REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS maintenance_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      machine_id VARCHAR(32) NOT NULL,
      maintenance_date VARCHAR(20) NOT NULL,
      maintenance_type VARCHAR(32) NOT NULL,
      activity_group VARCHAR(48) NOT NULL DEFAULT 'Mechanical',
      technician VARCHAR(80) NOT NULL,
      duration_hours REAL NOT NULL DEFAULT 2.0,
      parts_used TEXT NOT NULL DEFAULT '',
      cost REAL NOT NULL DEFAULT 0.0,
      notes TEXT NOT NULL DEFAULT '',
      FOREIGN KEY (machine_id) REFERENCES machines(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS maintenance_history (
      maintenance_id VARCHAR(32) PRIMARY KEY,
      machine_id VARCHAR(32) NOT NULL,
      failure_date VARCHAR(20) NOT NULL,
      failure_type VARCHAR(60) NOT NULL,
      failure_severity VARCHAR(20) NOT NULL,
      repair_action TEXT NOT NULL,
      replacement_part_id VARCHAR(32),
      repair_duration_hours REAL NOT NULL,
      maintenance_cost REAL NOT NULL,
      failure_cause TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS maintenance_notes (
      note_id VARCHAR(32) PRIMARY KEY,
      work_order_id VARCHAR(32) NOT NULL,
      machine_id VARCHAR(32) NOT NULL,
      technician_notes TEXT NOT NULL,
      issue_category VARCHAR(60) NOT NULL,
      recommended_action TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS breakdown_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      machine_id VARCHAR(32) NOT NULL,
      incident_date VARCHAR(20) NOT NULL,
      severity VARCHAR(20) NOT NULL,
      downtime_hours REAL NOT NULL DEFAULT 4.0,
      root_cause TEXT NOT NULL,
      part_id VARCHAR(32),
      resolved INTEGER NOT NULL DEFAULT 1,
      estimated_loss REAL NOT NULL DEFAULT 0.0,
      FOREIGN KEY (machine_id) REFERENCES machines(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS maintenance_schedule (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      machine_id VARCHAR(32) NOT NULL,
      scheduled_date VARCHAR(20) NOT NULL,
      task_title VARCHAR(160) NOT NULL,
      priority VARCHAR(20) NOT NULL,
      assigned_team VARCHAR(80) NOT NULL,
      estimated_hours REAL NOT NULL DEFAULT 4.0,
      status VARCHAR(32) NOT NULL DEFAULT 'Scheduled',
      FOREIGN KEY (machine_id) REFERENCES machines(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS work_orders (
      id VARCHAR(32) PRIMARY KEY,
      machine_id VARCHAR(32) NOT NULL,
      part_id VARCHAR(32),
      title VARCHAR(160) NOT NULL,
      activity_group VARCHAR(48) NOT NULL,
      priority VARCHAR(20) NOT NULL,
      status VARCHAR(32) NOT NULL DEFAULT 'Open',
      scheduled_shift VARCHAR(60) NOT NULL,
      due_date VARCHAR(20) NOT NULL,
      maintenance_cost REAL NOT NULL DEFAULT 0.0,
      downtime_hours REAL NOT NULL DEFAULT 0.0,
      FOREIGN KEY (machine_id) REFERENCES machines(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS duplicate_cleanup_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      raw_name VARCHAR(160) NOT NULL,
      normalized_name VARCHAR(160) NOT NULL,
      merged_into_id VARCHAR(32) NOT NULL,
      status VARCHAR(32) NOT NULL DEFAULT 'Cleaned'
    );

    CREATE TABLE IF NOT EXISTS acknowledged_alerts (
      alert_id VARCHAR(80) PRIMARY KEY,
      acknowledged_at VARCHAR(32) NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_cons_part_month ON part_consumption_history(part_id, month_date);
    CREATE INDEX IF NOT EXISTS idx_sensor_machine_ts ON sensor_data(machine_id, timestamp);
    CREATE INDEX IF NOT EXISTS idx_po_part_status ON purchase_orders(part_id, order_status);
    CREATE INDEX IF NOT EXISTS idx_wo_machine_status ON work_orders(machine_id, status);
    CREATE INDEX IF NOT EXISTS idx_notes_machine ON maintenance_notes(machine_id);
  `);

 
ensureColumn('suppliers', 'supplier_rating', 'REAL NOT NULL DEFAULT 4.2');

ensureColumn('machines', 'manufacturer', "VARCHAR(80) NOT NULL DEFAULT 'OEM'");
ensureColumn('machines', 'location', "VARCHAR(120) NOT NULL DEFAULT 'Main Plant'");
ensureColumn('machines', 'rated_capacity', "VARCHAR(80) NOT NULL DEFAULT 'Standard'");
ensureColumn('machines', 'installation_date', "VARCHAR(20) NOT NULL DEFAULT '2021-01-01'");

// Spare parts migrations
ensureColumn('spare_parts', 'supplier_id', "VARCHAR(32) DEFAULT 'S001'");
ensureColumn('spare_parts', 'part_criticality', "VARCHAR(20) NOT NULL DEFAULT 'Essential'");
ensureColumn('spare_parts', 'max_stock', 'INTEGER NOT NULL DEFAULT 50');
ensureColumn('spare_parts', 'supplier_lead_time_days', 'INTEGER NOT NULL DEFAULT 7');
ensureColumn('spare_parts', 'minimum_stock', 'INTEGER NOT NULL DEFAULT 5');
ensureColumn('spare_parts', 'shelf_life_days', 'INTEGER NOT NULL DEFAULT 1095');
ensureColumn('spare_parts', 'storage_conditions', "VARCHAR(120) NOT NULL DEFAULT 'Dry Ambient Shelf'");
ensureColumn('spare_parts', 'alternative_available', "VARCHAR(10) NOT NULL DEFAULT 'Yes'");
ensureColumn('spare_parts', 'unit_of_measure', "VARCHAR(24) NOT NULL DEFAULT 'Units'");
ensureColumn('spare_parts', 'compatible_machines', "TEXT NOT NULL DEFAULT ''");

// Other migrations
ensureColumn('part_consumption_history', 'demand_pattern', "VARCHAR(24) DEFAULT 'Continuous'");
ensureColumn('work_orders', 'maintenance_cost', 'REAL NOT NULL DEFAULT 0.0');
ensureColumn('work_orders', 'downtime_hours', 'REAL NOT NULL DEFAULT 0.0');

  
}
