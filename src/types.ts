export type MachineStatus = 'Operational' | 'Under Maintenance' | 'Standby';
export type CriticalityLevel = 'Critical' | 'High' | 'Medium' | 'Low';
export type PriorityLevel = 'Critical Priority' | 'High Priority' | 'Medium Priority' | 'Low Priority';
export type RiskLevel = 'Critical Risk' | 'High Risk' | 'Moderate Risk' | 'Low Risk';
export type StockStatus = 'Critical Shortage' | 'Low Stock' | 'Reorder Required' | 'Optimal' | 'Overstocked';
export type PartVED = 'Vital' | 'Essential' | 'Desirable';
export type PartABC = 'Class A' | 'Class B' | 'Class C';

export interface PriorityWeights {
  health: number;
  criticality: number;
  hours: number;
  breakdowns: number;
  pm_overdue: number;
}

export interface Machine {
  id: string;
  name: string;
  line: string;
  machine_type: string;
  manufacturer?: string;
  location?: string;
  rated_capacity?: string;
  installation_date?: string;
  status: MachineStatus;
  condition_score: number;
  operating_hours: number;
  rated_life_hours: number;
  last_maintenance_date: string;
  next_scheduled_date: string;
  criticality: CriticalityLevel;
  vibration_rms: number;
  temperature_c: number;
  hourly_production_value: number;
  created_at?: string;
}

export interface Supplier {
  id: string;
  name: string;
  specialty: string;
  promised_lead_time_days: number;
  avg_delay_days: number;
  on_time_delivery_pct: number;
  reliability_rating: 'High' | 'Medium' | 'Low';
  region: string;
  supplier_rating?: number;
}

export interface SupplierAnalysis extends Supplier {
  effective_lead_time_days: number;
  parts_supplied_count: number;
  shortage_parts_count: number;
  total_inventory_value: number;
  delay_risk_exposure: number;
  predicted_delay_probability: number;
  predicted_delay_days: number;
  open_pos_count: number;
}

export interface SparePart {
  id: string;
  name: string;
  category: string;
  unit_cost: number;
  current_stock: number;
  minimum_stock?: number;
  reorder_point: number;
  max_stock: number;
  supplier_lead_time_days: number;
  supplier_name: string;
  supplier_id?: string;
  part_criticality?: PartVED;
  shelf_life_days?: number;
  storage_conditions?: string;
  alternative_available?: string;
  unit_of_measure?: string;
  compatible_machines: string;
  last_restocked_date: string;
}

export interface ConsumptionRecord {
  id: number;
  part_id: string;
  month_date: string;
  quantity_used: number;
  machine_id: string | null;
  notes?: string;
}

export interface EquipmentReading {
  id: number;
  machine_id: string;
  reading_date: string;
  vibration_rms: number;
  temperature_c: number;
  motor_load_pct: number;
}

export interface MaintenanceLog {
  id: number;
  machine_id: string;
  maintenance_date: string;
  maintenance_type: 'Preventive' | 'Corrective' | 'Predictive' | 'Inspection';
  activity_group?: string;
  technician: string;
  duration_hours: number;
  parts_used: string;
  cost: number;
  notes: string;
}

export interface BreakdownRecord {
  id: number;
  machine_id: string;
  incident_date: string;
  severity: CriticalityLevel;
  downtime_hours: number;
  root_cause: string;
  part_id: string | null;
  resolved: number;
  estimated_loss: number;
}

export interface MaintenanceScheduleItem {
  id: number;
  machine_id: string;
  scheduled_date: string;
  task_title: string;
  priority: CriticalityLevel;
  assigned_team: string;
  estimated_hours: number;
  status: 'Scheduled' | 'In Progress' | 'Completed';
}

export interface WorkOrder {
  id: string;
  machine_id: string;
  part_id: string | null;
  title: string;
  activity_group: string;
  priority: CriticalityLevel;
  status: 'Open' | 'In Progress' | 'Scheduled' | 'Completed' | 'Pending';
  scheduled_shift: string;
  due_date: string;
  maintenance_cost?: number;
  downtime_hours?: number;
}

export interface MaintenanceNote {
  note_id: string;
  work_order_id: string;
  machine_id: string;
  technician_notes: string;
  issue_category: string;
  recommended_action: string;
}

export interface PartForecast extends SparePart {
  historical_monthly_avg: number;
  weighted_moving_avg: number;
  trend_slope_per_month: number;
  demand_pattern: 'Continuous' | 'Intermittent';
  forecast_method: string;
  predicted_7d: number;
  predicted_30d: number;
  predicted_90d: number;
  effective_lead_time_days: number;
  supplier_delay_days: number;
  supplier_on_time_pct: number;
  incoming_po_qty: number;
  next_po_date: string | null;
  net_available_stock: number;
  safety_stock: number;
  dynamic_reorder_point: number;
  recommended_reorder_qty: number;
  days_of_supply: number;
  stock_status: StockStatus;
  ved_criticality: PartVED;
  abc_class: PartABC;
  criticality_matrix: string;
  annual_consumption_value: number;
  model_confidence: number;
  mae: number;
  rmse: number;
  mape_percent: number;
  is_slow_moving: boolean;
  excess_qty: number;
  inventory_value: number;
  excess_value: number;
  potential_savings: number;
  shortage_risk: boolean;
  monthly_series: { month: string; actual: number; predicted: number }[];
}

export interface MachineAssessment extends Machine {
  health_score: number;
  priority_score: number;
  urgency_score: number;
  feasibility_score: number;
  feasibility_status: 'Ready Now' | 'Parts En-Route' | 'Blocked by Spares';
  technician_available: boolean;
  maintenance_priority: PriorityLevel;
  breakdown_count: number;
  total_downtime_hours: number;
  days_since_maintenance: number;
  hours_utilization_pct: number;
  vibration_trend_slope: number;
  temp_trend_slope: number;
  predicted_failure_window_days: number;
  priority_reasons: string[];
  priority_explanation: string;
  downtime_risk_level: RiskLevel;
  downtime_risk_score: number;
  estimated_downtime_hours_at_risk: number;
  estimated_cost_exposure: number;
  blocking_parts: {
    id: string;
    name: string;
    current_stock: number;
    incoming_po_qty: number;
    stock_status: StockStatus;
  }[];
  risk_reasons: string[];
  recent_readings: { date: string; vibration: number; temperature: number; load: number }[];
  recent_notes: MaintenanceNote[];
}

export interface AIRecommendation {
  id: string;
  use_case_id: string;
  title: string;
  category: 'Procurement' | 'Maintenance' | 'Inventory Cost' | 'Downtime Prevention' | 'Supplier Risk';
  priority: CriticalityLevel;
  reason: string;
  suggested_action: string;
  expected_benefit: string;
  target_type: 'part' | 'machine';
  target_id: string;
}

export interface PlantAlert {
  id: string;
  alert_type:
    | 'Low Stock Alert'
    | 'Spare Parts Shortage Alert'
    | 'Critical Machine Health Alert'
    | 'Preventive Maintenance Alert'
    | 'High Downtime Risk Alert'
    | 'Supplier Delay Alert';
  severity: CriticalityLevel;
  title: string;
  message: string;
  entity_type: 'part' | 'machine';
  entity_id: string;
  created_at: string;
  acknowledged: boolean;
}

export interface DataPreprocessingSummary {
  total_parts_mapped_to_assets: number;
  unmapped_parts: number;
  duplicate_candidates_found: number;
  duplicate_records_merged: number;
  total_sensor_readings: number;
  total_purchase_orders: number;
  total_work_orders: number;
  total_maintenance_notes: number;
  activity_groups: { group: string; count: number }[];
  duplicate_examples: { raw_name: string; normalized_name: string; merged_into_id: string; status: string }[];
}

export interface DatasetFileInfo {
  filename: string;
  label: string;
  description: string;
  rows: number;
  size_kb: number;
}

export interface DashboardKPIs {
  total_machines: number;
  operational_machines: number;
  under_maintenance_machines: number;
  standby_machines: number;
  critical_maintenance_alerts: number;
  total_spare_parts: number;
  low_stock_items: number;
  critical_shortage_items: number;
  overstocked_items: number;
  vital_parts_at_risk: number;
  delayed_suppliers_count: number;
  open_purchase_orders_count: number;
  incoming_po_units: number;
  predicted_30d_demand_units: number;
  estimated_inventory_cost: number;
  potential_annual_savings: number;
  avg_machine_health: number;
  total_downtime_exposure_cost: number;
}

export interface AnalyticsOverview {
  kpis: DashboardKPIs;
  priority_weights: PriorityWeights;
  part_forecasts: PartForecast[];
  machine_assessments: MachineAssessment[];
  supplier_analysis: SupplierAnalysis[];
  recommendations: AIRecommendation[];
  alerts: PlantAlert[];
  demand_timeline: { month: string; actual: number; predicted: number }[];
  category_cost_breakdown: { category: string; current_value: number; optimal_value: number; excess_value: number }[];
  priority_distribution: { name: string; count: number; color: string }[];
  stock_status_distribution: { name: string; count: number; color: string }[];
  criticality_distribution: { name: string; count: number; value: number }[];
  downtime_by_month: { month: string; hours: number; incidents: number; loss: number }[];
  maintenance_logs: MaintenanceLog[];
  breakdown_records: BreakdownRecord[];
  maintenance_schedule: MaintenanceScheduleItem[];
  work_orders: WorkOrder[];
  preprocessing_summary: DataPreprocessingSummary;
}
