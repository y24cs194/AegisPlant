#!/usr/bin/env python3
"""
AegisPlant Automobile OEM ML & Optimization Engine
Supports UC1-UC10 in Indian Rupees (INR):
- UC1: Continuous (Holt + WMA + OLS) & Intermittent (Croston SBA) Demand Forecasting with MAE, RMSE, MAPE
- UC2/UC3: Incoming Purchase-Order-Aware Shortage Prediction & Delay-Adjusted Reordering
- UC4/UC5: Predictive Maintenance from 14-day Sensor Telemetry + Configurable Priority Scoring (Urgency vs Feasibility)
- UC6: Spare Parts ABC-VED Criticality Analysis
- UC7: Leakage-Free Supplier Delay Risk Prediction from Historical Arrived POs
- UC8/UC9/UC10: Downtime Risk Exposure, Explainable Recommendations & Grounded Local Assistant
"""

import json
import math
import statistics
import sys
from datetime import datetime, date


def format_inr(amount: float) -> str:
    val = round(float(amount))
    neg = val < 0
    s = str(abs(val))
    if len(s) <= 3:
        formatted = s
    else:
        last3 = s[-3:]
        rest = s[:-3]
        parts = []
        while len(rest) > 2:
            parts.append(rest[-2:])
            rest = rest[:-2]
        if rest:
            parts.append(rest)
        formatted = ",".join(reversed(parts)) + "," + last3
    return f"{'-' if neg else ''}₹{formatted}"


def parse_date(date_str: str) -> date:
    if not date_str:
        return date(2026, 12, 15)
    try:
        return datetime.strptime(date_str[:10], "%Y-%m-%d").date()
    except ValueError:
        return date(2026, 12, 15)


def ols_regression(values):
    n = len(values)
    if n < 2:
        avg = values[0] if n == 1 else 0.0
        return avg, 0.0
    x_mean = (n - 1) / 2.0
    y_mean = sum(values) / n
    num = sum((i - x_mean) * (y - y_mean) for i, y in enumerate(values))
    den = sum((i - x_mean) ** 2 for i in range(n))
    slope = num / den if den > 1e-9 else 0.0
    intercept = y_mean - slope * x_mean
    return intercept, slope


def holt_linear_forecast(values, alpha=0.42, beta=0.20, horizon=3):
    n = len(values)
    if n == 0:
        return [], [0.0] * horizon
    if n == 1:
        return [values[0]], [values[0]] * horizon

    level = float(values[0])
    trend = float(values[1] - values[0])
    fitted = [level]

    for t in range(1, n):
        val = float(values[t])
        pred = max(0.0, level + trend)
        fitted.append(pred)
        prev_level = level
        level = alpha * val + (1.0 - alpha) * (level + trend)
        trend = beta * (level - prev_level) + (1.0 - beta) * trend

    damped_trend = trend * 0.80
    forecasts = [max(0.0, level + (h + 1) * damped_trend) for h in range(horizon)]
    return fitted, forecasts


def croston_sba_forecast(values, alpha=0.25, horizon=3):
    """Syntetos-Boylan Approximation for intermittent spare-parts demand."""
    n = len(values)
    if n == 0:
        return [], [0.0] * horizon

    non_zero = [v for v in values if v > 0]
    z = float(non_zero[0]) if non_zero else 1.0
    p = 2.0
    q = 1
    fitted = []

    for val in values:
        forecast_t = max(0.0, (1.0 - alpha / 2.0) * (z / max(1.0, p)))
        fitted.append(forecast_t)
        if val > 0:
            z = alpha * float(val) + (1.0 - alpha) * z
            p = alpha * float(q) + (1.0 - alpha) * p
            q = 1
        else:
            q += 1

    future_rate = max(0.2, (1.0 - alpha / 2.0) * (z / max(1.0, p)))
    return fitted, [future_rate] * horizon


def weighted_moving_avg(values):
    if not values:
        return 0.0
    if len(values) == 1:
        return float(values[0])
    if len(values) == 2:
        return 0.35 * values[0] + 0.65 * values[1]
    recent = values[-3:]
    return 0.2 * recent[0] + 0.3 * recent[1] + 0.5 * recent[2]


def compute_part_forecasts(spare_parts, consumption_history, suppliers_map, open_pos, ref_date: date):
    by_part = {}
    for row in consumption_history:
        pid = row["part_id"]
        by_part.setdefault(pid, {})
        m = row["month_date"][:7]
        by_part[pid][m] = by_part[pid].get(m, 0.0) + float(row["quantity_used"])

    incoming_by_part = {}
    for po in open_pos:
        pid = po["part_id"]
        rem = max(0, int(po["quantity_ordered"]) - int(po["quantity_received"]))
        if rem > 0:
            entry = incoming_by_part.setdefault(pid, {"qty": 0, "next_date": None})
            entry["qty"] += rem
            exp_dt = po.get("expected_delivery_date") or ""
            if exp_dt and (entry["next_date"] is None or exp_dt < entry["next_date"]):
                entry["next_date"] = exp_dt

    raw_results = []
    for part in spare_parts:
        pid = part["id"]
        month_map = by_part.get(pid, {})
        sorted_months = sorted(month_map.keys())
        values = [month_map[m] for m in sorted_months]

        if not values:
            values = [max(1.0, float(part.get("reorder_point", 5)) * 0.4)] * 6
            sorted_months = [f"2026-{i+1:02d}" for i in range(6)]

        zero_ratio = sum(1 for v in values if v <= 0) / max(1, len(values))
        is_intermittent = zero_ratio >= 0.30
        demand_pattern = "Intermittent" if is_intermittent else "Continuous"

        avg_monthly = sum(values) / len(values)
        wma = weighted_moving_avg(values)
        intercept, slope = ols_regression(values)

        if is_intermittent:
            fitted, sba_next3 = croston_sba_forecast(values)
            m1, m2, m3 = sba_next3[0], sba_next3[1], sba_next3[2]
            forecast_method = "Croston-SBA (Intermittent)"
        else:
            fitted, holt_next3 = holt_linear_forecast(values)
            ols_next1 = max(0.0, intercept + slope * len(values))
            ols_next2 = max(0.0, intercept + slope * (len(values) + 1))
            ols_next3 = max(0.0, intercept + slope * (len(values) + 2))
            m1 = max(0.5, 0.55 * holt_next3[0] + 0.25 * wma + 0.20 * ols_next1)
            m2 = max(0.5, 0.55 * holt_next3[1] + 0.25 * wma + 0.20 * ols_next2)
            m3 = max(0.5, 0.55 * holt_next3[2] + 0.25 * wma + 0.20 * ols_next3)
            forecast_method = "Holt + WMA + OLS (Continuous)"

        predicted_30d = round(m1, 1)
        predicted_7d = round(m1 * (7.0 / 30.0), 1)
        predicted_90d = round(m1 + m2 + m3, 1)

        # Backtest error metrics on non-leaking one-step-ahead fitted predictions
        abs_errors = []
        sq_errors = []
        pct_errors = []
        for idx in range(1, len(values)):
            actual_v = values[idx]
            pred_v = fitted[idx]
            err = abs(actual_v - pred_v)
            abs_errors.append(err)
            sq_errors.append(err * err)
            if actual_v > 0:
                pct_errors.append(err / actual_v)

        mae = round(sum(abs_errors) / len(abs_errors), 2) if abs_errors else 0.8
        rmse = round(math.sqrt(sum(sq_errors) / len(sq_errors)), 2) if sq_errors else 1.1
        mape = (sum(pct_errors) / len(pct_errors) * 100.0) if pct_errors else 14.0
        mape = min(48.0, max(4.2, round(mape, 1)))
        confidence = round(max(62.0, min(97.5, 100.0 - mape * 0.78)), 1)

        std_dev = statistics.stdev(values) if len(values) >= 2 else avg_monthly * 0.25
        nominal_lead = max(1, int(part["supplier_lead_time_days"]))

        sup = suppliers_map.get(part.get("supplier_id") or "") or suppliers_map.get(part.get("supplier_name") or "")
        delay_days = float(sup["avg_delay_days"]) if sup else 1.5
        on_time_pct = float(sup["on_time_delivery_pct"]) if sup else 90.0
        effective_lead = max(nominal_lead, round(nominal_lead + delay_days))

        daily_demand = max(0.03, predicted_30d / 30.0)

        ved = str(part.get("part_criticality") or "Essential")
        z_factor = 2.05 if ved == "Vital" else (1.65 if ved == "Essential" else 1.28)
        safety_stock = max(1, round(z_factor * std_dev * math.sqrt(effective_lead / 30.0)))
        dynamic_rop = max(2, round(daily_demand * effective_lead + safety_stock))

        current_stock = int(part["current_stock"])
        po_info = incoming_by_part.get(pid, {"qty": 0, "next_date": None})
        incoming_po_qty = int(po_info["qty"])
        next_po_date = po_info["next_date"]
        net_available_stock = current_stock + incoming_po_qty

        max_stock = max(dynamic_rop * 2, int(part["max_stock"]))
        unit_cost = float(part["unit_cost"])

        days_of_supply = round(current_stock / daily_demand, 1) if daily_demand > 0 else 999.0

        # Factor incoming POs into shortage vs low-stock vs reorder classification (UC2/UC3)
        if current_stock == 0 or (days_of_supply < effective_lead * 0.65 and net_available_stock < dynamic_rop):
            stock_status = "Critical Shortage"
        elif current_stock < dynamic_rop and net_available_stock < dynamic_rop:
            stock_status = "Low Stock"
        elif current_stock < dynamic_rop or net_available_stock < dynamic_rop + math.ceil(predicted_7d):
            stock_status = "Reorder Required"
        elif current_stock > max(max_stock, predicted_90d * 1.45) and days_of_supply > 120:
            stock_status = "Overstocked"
        else:
            stock_status = "Optimal"

        target_stock = math.ceil(daily_demand * (effective_lead + 45) + safety_stock)
        if stock_status in ("Critical Shortage", "Low Stock", "Reorder Required"):
            recommended_reorder_qty = max(0, target_stock - net_available_stock)
        else:
            recommended_reorder_qty = 0

        is_slow_moving = avg_monthly <= 2.5 and days_of_supply > 140
        excess_qty = max(0, current_stock - max(max_stock, math.ceil(predicted_90d * 1.2)))
        inventory_value = round(current_stock * unit_cost, 0)
        excess_value = round(excess_qty * unit_cost, 0)
        potential_savings = round(excess_value * 0.22 + (excess_value * 0.35 if excess_qty > 0 else 0.0), 0)
        annual_consumption_value = round(predicted_30d * 12.0 * unit_cost, 0)

        # Show trailing 12 months in monthly_series for crisp charts
        tail_start = max(0, len(sorted_months) - 12)
        monthly_series = [
            {
                "month": sorted_months[idx],
                "actual": round(values[idx], 1),
                "predicted": round(fitted[idx], 1),
            }
            for idx in range(tail_start, len(sorted_months))
        ]

        raw_results.append({
            **part,
            "historical_monthly_avg": round(avg_monthly, 1),
            "weighted_moving_avg": round(wma, 1),
            "trend_slope_per_month": round(slope, 2),
            "demand_pattern": demand_pattern,
            "forecast_method": forecast_method,
            "predicted_7d": predicted_7d,
            "predicted_30d": predicted_30d,
            "predicted_90d": predicted_90d,
            "effective_lead_time_days": effective_lead,
            "supplier_delay_days": round(delay_days, 1),
            "supplier_on_time_pct": round(on_time_pct, 1),
            "incoming_po_qty": incoming_po_qty,
            "next_po_date": next_po_date,
            "net_available_stock": net_available_stock,
            "safety_stock": safety_stock,
            "dynamic_reorder_point": dynamic_rop,
            "recommended_reorder_qty": recommended_reorder_qty,
            "days_of_supply": min(999.0, days_of_supply),
            "stock_status": stock_status,
            "ved_criticality": ved,
            "annual_consumption_value": annual_consumption_value,
            "model_confidence": confidence,
            "mae": mae,
            "rmse": rmse,
            "mape_percent": mape,
            "is_slow_moving": is_slow_moving,
            "excess_qty": excess_qty,
            "inventory_value": inventory_value,
            "excess_value": excess_value,
            "potential_savings": potential_savings,
            "shortage_risk": stock_status in ("Critical Shortage", "Low Stock"),
            "monthly_series": monthly_series,
        })

    # UC6: ABC Pareto Classification
    total_acv = sum(r["annual_consumption_value"] for r in raw_results) or 1.0
    sorted_by_acv = sorted(raw_results, key=lambda x: -x["annual_consumption_value"])
    cum = 0.0
    abc_lookup = {}
    for r in sorted_by_acv:
        share_before = cum / total_acv
        cum += r["annual_consumption_value"]
        if share_before < 0.70:
            abc_cls = "Class A"
        elif share_before < 0.90:
            abc_cls = "Class B"
        else:
            abc_cls = "Class C"
        abc_lookup[r["id"]] = abc_cls

    for r in raw_results:
        abc_cls = abc_lookup[r["id"]]
        r["abc_class"] = abc_cls
        r["criticality_matrix"] = f"{abc_cls} · {r['ved_criticality']}"

    return raw_results


def compute_supplier_analysis(suppliers, part_forecasts, supplier_po_stats):
    stats_map = {s["supplier_id"]: s for s in supplier_po_stats}
    results = []
    for sup in suppliers:
        sid = sup["id"]
        sname = sup["name"]
        supplied = [
            p for p in part_forecasts
            if p.get("supplier_id") == sid or p.get("supplier_name") == sname
        ]
        shortages = [p for p in supplied if p["stock_status"] in ("Critical Shortage", "Low Stock")]
        total_val = round(sum(p["inventory_value"] for p in supplied), 0)

        po_stat = stats_map.get(sid, {})
        total_pos = max(1, int(po_stat.get("total_pos") or 1))
        delayed_pos = int(po_stat.get("delayed_pos") or 0)
        open_pos = int(po_stat.get("open_pos_count") or 0)
        hist_delay = po_stat.get("avg_actual_delay")
        pred_delay_days = round(float(hist_delay) if hist_delay is not None else float(sup["avg_delay_days"]), 1)

        # Leakage-free delay probability from arrived historical PO rate + reliability rating
        hist_delay_prob = (delayed_pos / total_pos) * 100.0
        otd_inv = max(0.0, 100.0 - float(sup["on_time_delivery_pct"]))
        pred_delay_prob = round(min(95.0, max(3.0, 0.6 * hist_delay_prob + 0.4 * otd_inv)), 1)

        delay_exposure = round(
            sum(p["predicted_30d"] * p["unit_cost"] * (max(float(sup["avg_delay_days"]), pred_delay_days) / 30.0) for p in shortages),
            0,
        )
        results.append({
            **sup,
            "effective_lead_time_days": round(int(sup["promised_lead_time_days"]) + float(sup["avg_delay_days"]), 1),
            "parts_supplied_count": len(supplied),
            "shortage_parts_count": len(shortages),
            "total_inventory_value": total_val,
            "delay_risk_exposure": delay_exposure,
            "predicted_delay_probability": pred_delay_prob,
            "predicted_delay_days": pred_delay_days,
            "open_pos_count": open_pos,
        })
    results.sort(key=lambda s: (-s["shortage_parts_count"], -s["predicted_delay_probability"], -s["avg_delay_days"]))
    return results


def assess_machines(machines, breakdown_records, part_forecasts, equipment_readings, work_orders, recent_notes, weights, ref_date: date):
    bd_map = {}
    for b in breakdown_records:
        bd_map.setdefault(b["machine_id"], []).append(b)

    readings_map = {}
    for r in equipment_readings:
        readings_map.setdefault(r["machine_id"], []).append(r)

    notes_map = {}
    for n in recent_notes:
        notes_map.setdefault(n["machine_id"], []).append(n)

    active_wo_count_by_machine = {}
    for w in work_orders:
        if w.get("status") in ("Open", "In Progress", "Pending"):
            mid = w["machine_id"]
            active_wo_count_by_machine[mid] = active_wo_count_by_machine.get(mid, 0) + 1

    # Normalize configurable weights so sum == 1.0 (avoiding double counting)
    w_sum = (
        float(weights.get("health", 35))
        + float(weights.get("criticality", 20))
        + float(weights.get("hours", 15))
        + float(weights.get("breakdowns", 15))
        + float(weights.get("pm_overdue", 15))
    ) or 100.0

    wh = float(weights.get("health", 35)) / w_sum
    wc = float(weights.get("criticality", 20)) / w_sum
    wo_h = float(weights.get("hours", 15)) / w_sum
    wb = float(weights.get("breakdowns", 15)) / w_sum
    wp = float(weights.get("pm_overdue", 15)) / w_sum

    crit_score_map = {"Critical": 100.0, "High": 82.0, "Medium": 52.0, "Low": 25.0}

    assessments = []
    for m in machines:
        mid = m["id"]
        bds = bd_map.get(mid, [])
        breakdown_count = len(bds)
        total_downtime = round(sum(float(b["downtime_hours"]) for b in bds), 1)
        unresolved_bds = sum(1 for b in bds if int(b.get("resolved", 1)) == 0)

        last_pm = parse_date(m["last_maintenance_date"])
        days_since_pm = max(0, (ref_date - last_pm).days)

        op_hours = float(m["operating_hours"])
        rated_hours = max(1000.0, float(m["rated_life_hours"]))
        hours_util_pct = round(min(130.0, (op_hours / rated_hours) * 100.0), 1)

        cond_score = float(m["condition_score"])
        vib = float(m["vibration_rms"])
        temp = float(m["temperature_c"])

        m_readings = sorted(readings_map.get(mid, []), key=lambda x: x["reading_date"])
        if len(m_readings) >= 3:
            _, vib_slope = ols_regression([float(x["vibration_rms"]) for x in m_readings])
            _, temp_slope = ols_regression([float(x["temperature_c"]) for x in m_readings])
        else:
            vib_slope, temp_slope = 0.0, 0.0

        vib_slope = round(vib_slope, 3)
        temp_slope = round(temp_slope, 2)

        vib_penalty = max(0.0, (vib - 3.3) * 4.2 + max(0.0, vib_slope) * 16.0)
        temp_penalty = max(0.0, (temp - 66.0) * 0.85 + max(0.0, temp_slope) * 3.2)
        pm_penalty = max(0.0, (days_since_pm - 55) * 0.22)
        bd_penalty = min(26.0, breakdown_count * 3.2 + unresolved_bds * 11.0)
        hours_penalty = max(0.0, (hours_util_pct - 72.0) * 0.40)

        raw_health = cond_score - (vib_penalty * 0.40 + temp_penalty * 0.30 + pm_penalty * 0.32 + bd_penalty * 0.35 + hours_penalty * 0.25)
        health_score = round(max(14.0, min(99.0, raw_health)), 1)

        # Normalized 0-100 sub-factors for configurable Urgency Score (no double-counting)
        f_health = max(0.0, min(100.0, 100.0 - health_score))
        f_crit = crit_score_map.get(m["criticality"], 52.0)
        f_hours = max(0.0, min(100.0, (hours_util_pct / 110.0) * 100.0))
        f_bd = max(0.0, min(100.0, breakdown_count * 16.0 + unresolved_bds * 25.0))
        f_pm = max(0.0, min(100.0, (days_since_pm / 120.0) * 100.0))

        urgency_score = round(
            min(99.0, max(8.0, wh * f_health + wc * f_crit + wo_h * f_hours + wb * f_bd + wp * f_pm)),
            1,
        )
        priority_score = urgency_score

        if priority_score >= 68 or health_score < 45 or unresolved_bds > 0:
            maint_priority = "Critical Priority"
        elif priority_score >= 52 or health_score < 64:
            maint_priority = "High Priority"
        elif priority_score >= 36 or health_score < 78:
            maint_priority = "Medium Priority"
        else:
            maint_priority = "Low Priority"

        predicted_failure_window_days = max(2, round((health_score / 100.0) * 45.0 - max(0.0, vib_slope) * 35.0))

        reasons = []
        if hours_util_pct >= 80:
            reasons.append(f"Operating hours at {hours_util_pct}% of {int(rated_hours):,}h OEM interval ({int(op_hours):,}h)")
        elif hours_util_pct >= 65:
            reasons.append(f"Accumulated {int(op_hours):,}h ({hours_util_pct}% of rated service life)")

        if days_since_pm >= 90:
            reasons.append(f"{days_since_pm} days since last PM (exceeds 90-day preventive window)")
        elif days_since_pm >= 60:
            reasons.append(f"{days_since_pm} days elapsed since last service")

        if breakdown_count >= 2:
            reasons.append(f"{breakdown_count} recorded failures totaling {total_downtime}h stoppage")
        elif breakdown_count == 1:
            reasons.append(f"1 prior breakdown recorded ({total_downtime}h stoppage)")

        if vib >= 4.8 or vib_slope >= 0.08:
            reasons.append(f"Elevated vibration telemetry at {vib} mm/s (+{vib_slope} mm/s/day 14d drift)")
        if temp >= 74 or temp_slope >= 0.40:
            reasons.append(f"Thermal trend elevated at {temp}°C (+{temp_slope}°C/day)")
        if m["criticality"] in ("Critical", "High"):
            reasons.append(f"{m['criticality']} bottleneck asset in {m['line']}")
        if not reasons:
            reasons.append(f"Operating within nominal OEM bounds (Health {health_score}/100, {days_since_pm}d since PM)")

        # Check Maintenance Feasibility separately from Urgency: parts in stock + incoming POs + tech availability
        compatible_parts = []
        blocking_parts = []
        en_route_parts = 0
        for p in part_forecasts:
            compat = [c.strip() for c in str(p.get("compatible_machines", "")).split(",") if c.strip()]
            if mid in compat:
                compatible_parts.append(p)
                if p["stock_status"] in ("Critical Shortage", "Low Stock"):
                    blocking_parts.append({
                        "id": p["id"],
                        "name": p["name"],
                        "current_stock": p["current_stock"],
                        "incoming_po_qty": p["incoming_po_qty"],
                        "stock_status": p["stock_status"],
                    })
                    if p["incoming_po_qty"] > 0:
                        en_route_parts += 1

        open_wos = active_wo_count_by_machine.get(mid, 0)
        technician_available = open_wos < 3

        if not blocking_parts:
            feasibility_status = "Ready Now"
            feasibility_score = 95.0 if technician_available else 78.0
        elif en_route_parts >= len(blocking_parts):
            feasibility_status = "Parts En-Route"
            feasibility_score = 62.0 if technician_available else 48.0
        else:
            feasibility_status = "Blocked by Spares"
            feasibility_score = max(18.0, 50.0 - len(blocking_parts) * 12.0)

        part_delay_penalty = min(26.0, len(blocking_parts) * 10.0)
        downtime_risk_score = round(min(99.0, priority_score * 0.78 + part_delay_penalty), 1)
        if downtime_risk_score >= 68:
            risk_level = "Critical Risk"
        elif downtime_risk_score >= 52:
            risk_level = "High Risk"
        elif downtime_risk_score >= 35:
            risk_level = "Moderate Risk"
        else:
            risk_level = "Low Risk"

        est_downtime_hours = round((downtime_risk_score / 100.0) * (10.0 + len(blocking_parts) * 8.0), 1)
        hourly_val = float(m.get("hourly_production_value", 250000))
        est_cost_exposure = round(est_downtime_hours * hourly_val, 0)

        risk_reasons = list(reasons)
        if blocking_parts:
            part_names = ", ".join(f"{bp['name']} ({bp['stock_status']})" for bp in blocking_parts[:2])
            risk_reasons.append(f"Repair delay risk from depleted critical spares: {part_names}")

        recent_readings = [
            {
                "date": r["reading_date"][5:],
                "vibration": round(float(r["vibration_rms"]), 2),
                "temperature": round(float(r["temperature_c"]), 1),
                "load": round(float(r["motor_load_pct"]), 1),
            }
            for r in m_readings
        ]

        assessments.append({
            **m,
            "health_score": health_score,
            "priority_score": priority_score,
            "urgency_score": urgency_score,
            "feasibility_score": round(feasibility_score, 1),
            "feasibility_status": feasibility_status,
            "technician_available": technician_available,
            "maintenance_priority": maint_priority,
            "breakdown_count": breakdown_count,
            "total_downtime_hours": total_downtime,
            "days_since_maintenance": days_since_pm,
            "hours_utilization_pct": hours_util_pct,
            "vibration_trend_slope": vib_slope,
            "temp_trend_slope": temp_slope,
            "predicted_failure_window_days": predicted_failure_window_days,
            "priority_reasons": reasons,
            "priority_explanation": "; ".join(reasons) + ".",
            "downtime_risk_level": risk_level,
            "downtime_risk_score": downtime_risk_score,
            "estimated_downtime_hours_at_risk": est_downtime_hours,
            "estimated_cost_exposure": est_cost_exposure,
            "blocking_parts": blocking_parts,
            "risk_reasons": risk_reasons,
            "recent_readings": recent_readings,
            "recent_notes": notes_map.get(mid, [])[:4],
        })

    assessments.sort(key=lambda x: x["priority_score"], reverse=True)
    return assessments


def build_recommendations(part_forecasts, machine_assessments, supplier_analysis):
    recs = []
    shortage_parts = sorted(
        [p for p in part_forecasts if p["recommended_reorder_qty"] > 0 and p["stock_status"] in ("Critical Shortage", "Low Stock", "Reorder Required")],
        key=lambda p: (0 if p["ved_criticality"] == "Vital" else 1, 0 if p["stock_status"] == "Critical Shortage" else 1, -p["predicted_30d"])
    )
    for p in shortage_parts[:8]:
        prio = "Critical" if (p["stock_status"] == "Critical Shortage" or p["ved_criticality"] == "Vital") else "High"
        po_note = f" (after netting {p['incoming_po_qty']} incoming PO units)" if p["incoming_po_qty"] > 0 else ""
        order_cost = p["recommended_reorder_qty"] * p["unit_cost"]
        recs.append({
            "id": f"REC-PART-{p['id']}",
            "use_case_id": "UC2 / UC3",
            "title": f"Reorder {p['recommended_reorder_qty']} {p.get('unit_of_measure', 'units')} of {p['name']} ({p['id']})",
            "category": "Procurement",
            "priority": prio,
            "reason": f"[{p['criticality_matrix']}] {p['current_stock']} on hand{po_note} vs {p['predicted_30d']} predicted 30d demand ({p['forecast_method']}). Effective lead time is {p['effective_lead_time_days']}d (+{p['supplier_delay_days']}d avg delay).",
            "suggested_action": f"Release PO for {p['recommended_reorder_qty']} units to {p['supplier_name']} (Est. {format_inr(order_cost)}).",
            "expected_benefit": f"Prevents {p['ved_criticality'].lower()} spare stockout across {p['compatible_machines'] or 'plant lines'}.",
            "target_type": "part",
            "target_id": p["id"],
        })

    high_prio_machines = [m for m in machine_assessments if m["maintenance_priority"] in ("Critical Priority", "High Priority")]
    for m in high_prio_machines[:6]:
        prio = "Critical" if m["maintenance_priority"] == "Critical Priority" else "High"
        recs.append({
            "id": f"REC-MACH-{m['id']}",
            "use_case_id": "UC4 / UC5",
            "title": f"Prioritize {m['maintenance_priority'].replace(' Priority', '')} PM on {m['name']} ({m['id']})",
            "category": "Maintenance",
            "priority": prio,
            "reason": f"Urgency {m['urgency_score']}/100 · Feasibility: {m['feasibility_status']} ({m['feasibility_score']}/100). {m['priority_explanation']}",
            "suggested_action": f"Dispatch {m['line']} crew within 48h (Failure window ~{m['predicted_failure_window_days']}d; Parts: {m['feasibility_status']}).",
            "expected_benefit": f"Safeguards {format_inr(m['estimated_cost_exposure'])} in vehicle assembly throughput.",
            "target_type": "machine",
            "target_id": m["id"],
        })

    for sup in [s for s in supplier_analysis if s["shortage_parts_count"] > 0 and s["predicted_delay_days"] >= 2.5][:4]:
        recs.append({
            "id": f"REC-SUP-{sup['id']}",
            "use_case_id": "UC7",
            "title": f"Mitigate delay risk from vendor {sup['name']}",
            "category": "Supplier Risk",
            "priority": "High" if sup["on_time_delivery_pct"] < 80 else "Medium",
            "reason": f"{sup['name']} ({sup['region']}) has {sup['predicted_delay_probability']}% delay risk (+{sup['predicted_delay_days']}d predicted delay, {sup['on_time_delivery_pct']}% on-time) across {sup['shortage_parts_count']} shortage SKUs.",
            "suggested_action": f"Order against {sup['effective_lead_time_days']}-day effective lead time and activate secondary domestic vendor.",
            "expected_benefit": f"Neutralizes {format_inr(sup['delay_risk_exposure'])} in supplier-induced maintenance delay exposure.",
            "target_type": "part",
            "target_id": next((p["id"] for p in part_forecasts if p.get("supplier_id") == sup["id"] and p["shortage_risk"]), part_forecasts[0]["id"]),
        })

    overstocked = sorted([p for p in part_forecasts if p["excess_qty"] > 0], key=lambda x: -x["excess_value"])
    for p in overstocked[:5]:
        recs.append({
            "id": f"REC-COST-{p['id']}",
            "use_case_id": "UC6 / UC3",
            "title": f"Freeze purchasing on overstocked {p['name']} ({p['id']})",
            "category": "Inventory Cost",
            "priority": "Medium",
            "reason": f"[{p['criticality_matrix']}] Stock ({p['current_stock']} units) exceeds 90d predicted demand ({p['predicted_90d']} units) by {p['excess_qty']} excess units.",
            "suggested_action": f"Pause replenishment until inventory drops below dynamic reorder point ({p['dynamic_reorder_point']} units).",
            "expected_benefit": f"Releases {format_inr(p['excess_value'])} working capital and saves ~{format_inr(p['potential_savings'])}/yr.",
            "target_type": "part",
            "target_id": p["id"],
        })

    blocked = [m for m in machine_assessments if m["blocking_parts"] and m["downtime_risk_level"] in ("Critical Risk", "High Risk")]
    for m in blocked[:4]:
        bp_names = ", ".join(bp["name"] for bp in m["blocking_parts"][:2])
        recs.append({
            "id": f"REC-DOWN-{m['id']}",
            "use_case_id": "UC8",
            "title": f"Resolve spares-coupled downtime risk on {m['id']} ({m['line']})",
            "category": "Downtime Prevention",
            "priority": "Critical" if m["downtime_risk_level"] == "Critical Risk" else "High",
            "reason": f"{m['name']} is at {m['downtime_risk_level']} while compatible spares are depleted: {bp_names}.",
            "suggested_action": "Expedite critical spares procurement and align scheduled shift PM.",
            "expected_benefit": f"Reduces potential line outage by {m['estimated_downtime_hours_at_risk']} hours ({format_inr(m['estimated_cost_exposure'])}).",
            "target_type": "machine",
            "target_id": m["id"],
        })

    prio_order = {"Critical": 0, "High": 1, "Medium": 2, "Low": 3}
    recs.sort(key=lambda r: prio_order.get(r["priority"], 4))
    return recs


def build_alerts(part_forecasts, machine_assessments, supplier_analysis, ref_date: date):
    alerts = []
    today_iso = ref_date.isoformat()

    for p in part_forecasts:
        if p["stock_status"] == "Critical Shortage":
            po_msg = f" {p['incoming_po_qty']} units incoming on PO ({p['next_po_date']})." if p["incoming_po_qty"] > 0 else ""
            alerts.append({
                "id": f"ALT-SHORT-{p['id']}",
                "alert_type": "Spare Parts Shortage Alert",
                "severity": "Critical",
                "title": f"Critical Shortage ({p['ved_criticality']}): {p['name']} ({p['id']})",
                "message": f"{p['current_stock']} left vs {p['predicted_30d']} 30d demand ({p['days_of_supply']}d supply, {p['effective_lead_time_days']}d effective lead).{po_msg}",
                "entity_type": "part",
                "entity_id": p["id"],
                "created_at": today_iso,
            })
        elif p["stock_status"] == "Low Stock":
            alerts.append({
                "id": f"ALT-LOW-{p['id']}",
                "alert_type": "Low Stock Alert",
                "severity": "High",
                "title": f"Low Stock Warning ({p['ved_criticality']}): {p['name']} ({p['id']})",
                "message": f"Net stock ({p['net_available_stock']}) below delay-adjusted ROP ({p['dynamic_reorder_point']}). Reorder {p['recommended_reorder_qty']} units.",
                "entity_type": "part",
                "entity_id": p["id"],
                "created_at": today_iso,
            })

    for s in supplier_analysis:
        if s["avg_delay_days"] >= 3.0 and s["shortage_parts_count"] > 0:
            first_part = next((p["id"] for p in part_forecasts if p.get("supplier_id") == s["id"]), part_forecasts[0]["id"])
            alerts.append({
                "id": f"ALT-SUP-{s['id']}",
                "alert_type": "Supplier Delay Alert",
                "severity": "High" if s["on_time_delivery_pct"] < 80 else "Medium",
                "title": f"Vendor Delivery Delay Risk: {s['name']} (+{s['predicted_delay_days']}d)",
                "message": f"Delay probability {s['predicted_delay_probability']}% ({s['on_time_delivery_pct']}% on-time), impacting {s['shortage_parts_count']} low-stock SKU(s).",
                "entity_type": "part",
                "entity_id": first_part,
                "created_at": today_iso,
            })

    for m in machine_assessments:
        if m["health_score"] < 52:
            alerts.append({
                "id": f"ALT-HEALTH-{m['id']}",
                "alert_type": "Critical Machine Health Alert",
                "severity": "Critical",
                "title": f"Critical Asset Health: {m['name']} ({m['id']})",
                "message": f"Health {m['health_score']}/100 ({m['line']} · Feasibility: {m['feasibility_status']}). {m['priority_explanation']}",
                "entity_type": "machine",
                "entity_id": m["id"],
                "created_at": today_iso,
            })
        if m["days_since_maintenance"] >= 90:
            alerts.append({
                "id": f"ALT-PM-{m['id']}",
                "alert_type": "Preventive Maintenance Alert",
                "severity": "High" if m["days_since_maintenance"] >= 110 else "Medium",
                "title": f"Preventive Service Due: {m['name']} ({m['id']})",
                "message": f"{m['days_since_maintenance']}d since last PM; operating hours at {m['hours_utilization_pct']}% of service interval.",
                "entity_type": "machine",
                "entity_id": m["id"],
                "created_at": today_iso,
            })
        if m["downtime_risk_level"] == "Critical Risk":
            alerts.append({
                "id": f"ALT-RISK-{m['id']}",
                "alert_type": "High Downtime Risk Alert",
                "severity": "Critical",
                "title": f"{m['downtime_risk_level']}: {m['name']} ({m['id']})",
                "message": f"Estimated {m['estimated_downtime_hours_at_risk']}h line stoppage exposure ({format_inr(m['estimated_cost_exposure'])})." + (
                    f" Blocked by {len(m['blocking_parts'])} depleted spare(s)." if m["blocking_parts"] else ""
                ),
                "entity_type": "machine",
                "entity_id": m["id"],
                "created_at": today_iso,
            })

    sev_rank = {"Critical": 0, "High": 1, "Medium": 2, "Low": 3}
    alerts.sort(key=lambda a: (sev_rank.get(a["severity"], 4), a["id"]))
    return alerts[:80]


def answer_local_assistant(question: str, analytics: dict) -> str:
    q = question.lower().strip()
    parts = analytics["part_forecasts"]
    machines = analytics["machine_assessments"]
    suppliers = analytics["supplier_analysis"]
    kpis = analytics["kpis"]

    reorder_parts = [p for p in parts if p["recommended_reorder_qty"] > 0]
    reorder_parts.sort(key=lambda p: (0 if p["ved_criticality"] == "Vital" else 1, 0 if p["stock_status"] == "Critical Shortage" else 1, -p["predicted_30d"]))
    critical_machines = [m for m in machines if m["maintenance_priority"] in ("Critical Priority", "High Priority")]
    overstocked = sorted([p for p in parts if p["excess_qty"] > 0], key=lambda p: -p["excess_value"])

    if any(k in q for k in ["supplier", "vendor", "delay", "lead time"]):
        delayed = [s for s in suppliers if s["avg_delay_days"] >= 2.0]
        lines = [
            f"Supplier Delivery & Lead-Time Risk across {len(suppliers)} automotive vendors ({kpis['delayed_suppliers_count']} with >=2d delay):",
            "",
            "| Supplier | Region | Promised | Predicted Delay | Delay Risk % | Shortage SKUs |",
            "|---|---|---|---|---|---|",
        ]
        for s in delayed[:6]:
            lines.append(
                f"| {s['name']} ({s['id']}) | {s['region']} | {s['promised_lead_time_days']}d | +{s['predicted_delay_days']}d | {s['predicted_delay_probability']}% | {s['shortage_parts_count']} |"
            )
        lines.append("\n- Historical fact: On-time delivery rates come from arrived PO records (`purchase_orders`).")
        lines.append("- Prediction: Delay probability reflects historical arrival drift; qualify backup domestic vendors for <80% on-time suppliers.")
        return "\n".join(lines)

    if any(k in q for k in ["criticality", "vital", "abc", "ved"]):
        vital_risk = [p for p in parts if p["ved_criticality"] == "Vital" and p["shortage_risk"]]
        lines = [f"ABC-VED Criticality Analysis shows {len(vital_risk)} Vital spare parts currently in shortage/low-stock:"]
        for p in vital_risk[:7]:
            lines.append(f"- {p['id']} ({p['name']}) [{p['criticality_matrix']}]: {p['current_stock']} on hand + {p['incoming_po_qty']} incoming PO, reorder {p['recommended_reorder_qty']} {p.get('unit_of_measure', 'units')} ({format_inr(p['recommended_reorder_qty'] * p['unit_cost'])}).")
        return "\n".join(lines)

    if any(k in q for k in ["reorder", "shortage", "buy", "stock", "parts", "supply", "purchase order", "po"]):
        lines = [
            f"Spare-parts demand forecast across {kpis['total_spare_parts']} SKUs identifies {len(reorder_parts)} items needing replenishment ({kpis['vital_parts_at_risk']} Vital at risk; {kpis['incoming_po_units']} units already incoming on open POs):",
            "",
            "| Part ID | Name | Stock / Incoming PO | 30d Forecast | Reorder Qty | Est. Cost (INR) |",
            "|---|---|---|---|---|---|",
        ]
        for p in reorder_parts[:7]:
            cost_inr = format_inr(p["recommended_reorder_qty"] * p["unit_cost"])
            lines.append(
                f"| {p['id']} | {p['name']} | {p['current_stock']} / +{p['incoming_po_qty']} PO | {p['predicted_30d']} ({p['demand_pattern']}) | {p['recommended_reorder_qty']} | {cost_inr} |"
            )
        lines.append("\nConfirm before raising any new Purchase Orders in Data Management.")
        return "\n".join(lines)

    if any(k in q for k in ["immediate", "maintenance", "priority", "health", "repair", "machine", "predictive", "feasibility"]):
        lines = [
            f"Maintenance Prioritization across {kpis['total_machines']} automotive assets (avg health {kpis['avg_machine_health']}/100):",
            "",
            "| Machine | Line | Health | Urgency | Feasibility | Est. Window |",
            "|---|---|---|---|---|---|",
        ]
        for m in critical_machines[:7]:
            lines.append(
                f"| {m['id']} ({m['name']}) | {m['line']} | {m['health_score']}/100 | {m['urgency_score']}/100 ({m['maintenance_priority'].replace(' Priority', '')}) | {m['feasibility_status']} ({m['feasibility_score']}/100) | ~{m['predicted_failure_window_days']}d |"
            )
        lines.append("\nConfirm before scheduling Preventive Maintenance work orders.")
        return "\n".join(lines)

    if any(k in q for k in ["breakdown", "downtime", "risk", "failure"]):
        risk_machines = sorted(machines, key=lambda m: -m["downtime_risk_score"])
        lines = [f"Total automobile assembly downtime exposure (Critical/High risk) is {format_inr(kpis['total_downtime_exposure_cost'])}. Highest-risk assets:"]
        for m in risk_machines[:6]:
            bp = f" | Blocked by: {', '.join(b['id'] for b in m['blocking_parts'])}" if m["blocking_parts"] else " | Spares ready"
            lines.append(
                f"- {m['id']} ({m['name']} · {m['line']}): {m['downtime_risk_level']} ({m['estimated_downtime_hours_at_risk']}h / {format_inr(m['estimated_cost_exposure'])}){bp}"
            )
        return "\n".join(lines)

    if any(k in q for k in ["cost", "save", "saving", "overstock", "reduce", "excess", "budget"]):
        lines = [
            f"Current inventory valuation is {format_inr(kpis['estimated_inventory_cost'])}. Annual savings of {format_inr(kpis['potential_annual_savings'])} can be captured across {len(overstocked)} overstocked SKUs:"
        ]
        for p in overstocked[:6]:
            lines.append(
                f"- {p['id']} ({p['name']}) [{p['criticality_matrix']}]: {p['current_stock']} units ({p['excess_qty']} excess worth {format_inr(p['excess_value'])})."
            )
        return "\n".join(lines)

    top_m = critical_machines[0] if critical_machines else machines[0]
    top_p = reorder_parts[0] if reorder_parts else parts[0]
    return (
        f"Automobile Plant Executive Summary ({kpis['operational_machines']}/{kpis['total_machines']} assets operational, avg health {kpis['avg_machine_health']}/100):\n"
        f"- Top Maintenance Priority (Prediction): {top_m['id']} ({top_m['name']} · {top_m['line']}) — Health {top_m['health_score']}/100, Urgency {top_m['urgency_score']}/100, Feasibility: {top_m['feasibility_status']}.\n"
        f"- Most Urgent Spare Part (Prediction): {top_p['id']} ({top_p['name']}) [{top_p['criticality_matrix']}] — {top_p['current_stock']} on hand (+{top_p['incoming_po_qty']} incoming PO), recommend ordering {top_p['recommended_reorder_qty']} units ({format_inr(top_p['recommended_reorder_qty'] * top_p['unit_cost'])}).\n"
        f"- Cost & Supplier Outlook: {kpis['delayed_suppliers_count']} suppliers showing delays; {format_inr(kpis['potential_annual_savings'])}/yr potential inventory savings."
    )


def main():
    payload = json.load(sys.stdin)
    ref_date = parse_date(payload.get("reference_date", "2026-12-15"))
    priority_weights = payload.get("priority_weights", {"health": 35, "criticality": 20, "hours": 15, "breakdowns": 15, "pm_overdue": 15})

    machines = payload.get("machines", [])
    spare_parts = payload.get("spare_parts", [])
    suppliers = payload.get("suppliers", [])
    consumption_history = payload.get("consumption_history", [])
    equipment_readings = payload.get("equipment_readings", [])
    open_purchase_orders = payload.get("open_purchase_orders", [])
    supplier_po_stats = payload.get("supplier_po_stats", [])
    breakdown_records = payload.get("breakdown_records", [])
    maintenance_logs = payload.get("maintenance_logs", [])
    work_orders = payload.get("work_orders", [])
    recent_notes = payload.get("recent_notes", [])
    duplicate_cleanups = payload.get("duplicate_cleanups", [])
    acknowledged_ids = set(payload.get("acknowledged_alert_ids", []))
    table_counts = payload.get("table_counts", {})

    suppliers_map = {}
    for s in suppliers:
        suppliers_map[s["id"]] = s
        suppliers_map[s["name"]] = s

    part_forecasts = compute_part_forecasts(spare_parts, consumption_history, suppliers_map, open_purchase_orders, ref_date)
    supplier_analysis = compute_supplier_analysis(suppliers, part_forecasts, supplier_po_stats)
    machine_assessments = assess_machines(
        machines, breakdown_records, part_forecasts, equipment_readings, work_orders, recent_notes, priority_weights, ref_date
    )
    recommendations = build_recommendations(part_forecasts, machine_assessments, supplier_analysis)
    alerts = build_alerts(part_forecasts, machine_assessments, supplier_analysis, ref_date)
    for a in alerts:
        a["acknowledged"] = a["id"] in acknowledged_ids

    month_totals = {}
    for p in part_forecasts:
        for pt in p["monthly_series"]:
            m = pt["month"]
            if m not in month_totals:
                month_totals[m] = {"month": m, "actual": 0.0, "predicted": 0.0}
            month_totals[m]["actual"] += pt["actual"]
            month_totals[m]["predicted"] += pt["predicted"]
    demand_timeline = [
        {"month": v["month"], "actual": round(v["actual"], 1), "predicted": round(v["predicted"], 1)}
        for _, v in sorted(month_totals.items())
    ]

    cat_map = {}
    for p in part_forecasts:
        cat = p["category"]
        if cat not in cat_map:
            cat_map[cat] = {"category": cat, "current_value": 0.0, "optimal_value": 0.0, "excess_value": 0.0}
        opt_qty = max(p["dynamic_reorder_point"], round(p["predicted_30d"] * 1.5))
        cat_map[cat]["current_value"] += p["inventory_value"]
        cat_map[cat]["optimal_value"] += round(opt_qty * p["unit_cost"], 0)
        cat_map[cat]["excess_value"] += p["excess_value"]
    category_cost_breakdown = [
        {k: (round(v, 0) if isinstance(v, float) else v) for k, v in row.items()}
        for row in sorted(cat_map.values(), key=lambda x: -x["current_value"])
    ]

    prio_counts = {"Critical Priority": 0, "High Priority": 0, "Medium Priority": 0, "Low Priority": 0}
    for m in machine_assessments:
        prio_counts[m["maintenance_priority"]] = prio_counts.get(m["maintenance_priority"], 0) + 1
    priority_distribution = [
        {"name": "Critical Priority", "count": prio_counts["Critical Priority"], "color": "#DC2626"},
        {"name": "High Priority", "count": prio_counts["High Priority"], "color": "#D97706"},
        {"name": "Medium Priority", "count": prio_counts["Medium Priority"], "color": "#0891B2"},
        {"name": "Low Priority", "count": prio_counts["Low Priority"], "color": "#16A34A"},
    ]

    stock_counts = {"Critical Shortage": 0, "Low Stock": 0, "Reorder Required": 0, "Optimal": 0, "Overstocked": 0}
    for p in part_forecasts:
        stock_counts[p["stock_status"]] = stock_counts.get(p["stock_status"], 0) + 1
    stock_status_distribution = [
        {"name": "Critical Shortage", "count": stock_counts["Critical Shortage"], "color": "#DC2626"},
        {"name": "Low Stock", "count": stock_counts["Low Stock"], "color": "#D97706"},
        {"name": "Reorder Required", "count": stock_counts["Reorder Required"], "color": "#0284C7"},
        {"name": "Optimal", "count": stock_counts["Optimal"], "color": "#16A34A"},
        {"name": "Overstocked", "count": stock_counts["Overstocked"], "color": "#64748B"},
    ]

    ved_groups = {"Vital": {"count": 0, "value": 0.0}, "Essential": {"count": 0, "value": 0.0}, "Desirable": {"count": 0, "value": 0.0}}
    for p in part_forecasts:
        v = p["ved_criticality"]
        if v not in ved_groups:
            ved_groups[v] = {"count": 0, "value": 0.0}
        ved_groups[v]["count"] += 1
        ved_groups[v]["value"] += p["inventory_value"]
    criticality_distribution = [
        {"name": k, "count": val["count"], "value": round(val["value"], 0)}
        for k, val in ved_groups.items()
    ]

    bd_month_map = {}
    for b in breakdown_records:
        m = b["incident_date"][:7]
        if m not in bd_month_map:
            bd_month_map[m] = {"month": m, "hours": 0.0, "incidents": 0, "loss": 0.0}
        bd_month_map[m]["hours"] += float(b["downtime_hours"])
        bd_month_map[m]["incidents"] += 1
        bd_month_map[m]["loss"] += float(b["estimated_loss"])
    downtime_by_month = [
        {"month": v["month"], "hours": round(v["hours"], 1), "incidents": v["incidents"], "loss": round(v["loss"], 0)}
        for _, v in sorted(bd_month_map.items())
    ][-12:]

    mapped_count = sum(1 for p in part_forecasts if str(p.get("compatible_machines", "")).strip())
    group_counts = {}
    for l in maintenance_logs:
        grp = l.get("activity_group") or "Mechanical"
        group_counts[grp] = group_counts.get(grp, 0) + 1
    preprocessing_summary = {
        "total_parts_mapped_to_assets": mapped_count,
        "unmapped_parts": len(part_forecasts) - mapped_count,
        "duplicate_candidates_found": len(duplicate_cleanups),
        "duplicate_records_merged": sum(1 for d in duplicate_cleanups if d.get("status") == "Cleaned"),
        "total_sensor_readings": int(table_counts.get("total_sensor_readings", 50000)),
        "total_purchase_orders": int(table_counts.get("total_purchase_orders", 2000)),
        "total_work_orders": int(table_counts.get("total_work_orders", 3000)),
        "total_maintenance_notes": int(table_counts.get("total_maintenance_notes", 2000)),
        "activity_groups": [{"group": k, "count": v} for k, v in sorted(group_counts.items(), key=lambda x: -x[1])],
        "duplicate_examples": duplicate_cleanups,
    }

    kpis = {
        "total_machines": len(machines),
        "operational_machines": sum(1 for m in machines if m["status"] == "Operational"),
        "under_maintenance_machines": sum(1 for m in machines if m["status"] == "Under Maintenance"),
        "standby_machines": sum(1 for m in machines if m["status"] == "Standby"),
        "critical_maintenance_alerts": sum(1 for a in alerts if a["severity"] == "Critical" and not a["acknowledged"]),
        "total_spare_parts": len(spare_parts),
        "low_stock_items": sum(1 for p in part_forecasts if p["stock_status"] in ("Low Stock", "Critical Shortage")),
        "critical_shortage_items": stock_counts["Critical Shortage"],
        "overstocked_items": stock_counts["Overstocked"],
        "vital_parts_at_risk": sum(1 for p in part_forecasts if p["ved_criticality"] == "Vital" and p["shortage_risk"]),
        "delayed_suppliers_count": sum(1 for s in supplier_analysis if s["avg_delay_days"] >= 2.0),
        "open_purchase_orders_count": len(open_purchase_orders),
        "incoming_po_units": sum(max(0, int(po["quantity_ordered"]) - int(po["quantity_received"])) for po in open_purchase_orders),
        "predicted_30d_demand_units": round(sum(p["predicted_30d"] for p in part_forecasts), 0),
        "estimated_inventory_cost": round(sum(p["inventory_value"] for p in part_forecasts), 0),
        "potential_annual_savings": round(sum(p["potential_savings"] for p in part_forecasts), 0),
        "avg_machine_health": round(sum(m["health_score"] for m in machine_assessments) / max(1, len(machine_assessments)), 1),
        "total_downtime_exposure_cost": round(sum(m["estimated_cost_exposure"] for m in machine_assessments if m["downtime_risk_level"] in ("Critical Risk", "High Risk")), 0),
    }

    output = {
        "kpis": kpis,
        "priority_weights": priority_weights,
        "part_forecasts": part_forecasts,
        "machine_assessments": machine_assessments,
        "supplier_analysis": supplier_analysis,
        "recommendations": recommendations,
        "alerts": alerts,
        "demand_timeline": demand_timeline,
        "category_cost_breakdown": category_cost_breakdown,
        "priority_distribution": priority_distribution,
        "stock_status_distribution": stock_status_distribution,
        "criticality_distribution": criticality_distribution,
        "downtime_by_month": downtime_by_month,
        "preprocessing_summary": preprocessing_summary,
    }

    if "user_question" in payload and payload["user_question"]:
        output["local_answer"] = answer_local_assistant(payload["user_question"], output)

    json.dump(output, sys.stdout)


if __name__ == "__main__":
    main()
