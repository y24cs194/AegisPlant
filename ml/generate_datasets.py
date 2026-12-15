#!/usr/bin/env python3
"""
Generate 12 coherent, referentially intact synthetic CSV datasets for an
Automobile Manufacturing OEM Factory (Jan 2024 - Dec 2026) in Indian Rupees (INR).

Datasets written to /datasets/:
  1. machines.csv (50 rows, M001-M050)
  2. spare_parts.csv (200 rows, P001-P200)
  3. machine_spare_parts.csv (~400 rows)
  4. supplier_data.csv (200 rows, S001-S020)
  5. purchase_orders.csv (2,000 rows, PO001-PO2000)
  6. production_schedule.csv (5,000 rows, SCH0001-SCH5000)
  7. work_orders.csv (3,000 rows, W001-W3000)
  8. maintenance_history.csv (2,000 rows, MH0001-MH2000)
  9. maintenance_notes.csv (2,000 rows, N0001-N2000)
 10. sensor_data.csv (50,000 rows, R00001-R50000)
 11. spare_parts_usage.csv (7,200 rows, U0001-U7200)
 12. breakdown_events.csv (180 rows, BD001-BD180)
"""

import csv
import math
import os
import random
from datetime import date, datetime, timedelta

SEED = 20261215
RNG = random.Random(SEED)

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT_DIR, "datasets")

START_DATE = date(2024, 1, 1)
END_DATE = date(2026, 12, 15)
TOTAL_DAYS = (END_DATE - START_DATE).days


def ensure_dir(path: str) -> None:
    os.makedirs(path, exist_ok=True)


def write_csv(filename: str, headers: list[str], rows: list[list]) -> str:
    filepath = os.path.join(OUT_DIR, filename)
    with open(filepath, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(headers)
        writer.writerows(rows)
    return filepath


def rand_date(start: date, end: date) -> date:
    delta = (end - start).days
    return start + timedelta(days=RNG.randint(0, max(0, delta)))


def generate_machines():
    machine_specs = [
        ("CNC Machines", "Powertrain Machining", ["FANUC", "Mazak", "DMG MORI", "Makino"], "420 parts/shift", ["5-Axis Engine Block CNC", "Cylinder Head Machining Center", "Crankshaft Turning CNC", "Transmission Case CNC", "Camshaft Milling Center"]),
        ("Robotic Welding Arms", "Body-in-White (BIW) Welding", ["KUKA", "ABB Robotics", "FANUC Robotics", "Kawasaki"], "380 welds/hr", ["BIW 6-Axis Spot-Weld Robot", "Underbody MIG Welding Cell", "Roof Laser Seam Robot", "Door Frame Weld Arm", "Subframe Arc Weld Robot"]),
        ("Hydraulic Presses", "Press Shop", ["Schuler", "Komatsu", "AIDA", "ISGEC"], "2,000 Ton / 18 spm", ["2000T Tandem Stamping Press", "1500T Body Panel Press", "1200T Fender Blanking Press", "800T Progressive Door Press", "1000T Chassis Rail Press"]),
        ("Conveyor Systems", "Final Trim & Assembly", ["Siemens Dematic", "Bosch Rexroth", "Daifuku", "Durr"], "65 vehicles/hr", ["Chassis Marriage Overhead Conveyor", "BIW Skid Transfer Line", "Trim Line Slat Conveyor", "Paint Shop Dip Chain", "Final EOL Rollout Track"]),
        ("Painting Robots", "Paint & Coating Shop", ["Durr", "ABB Paint", "Kawasaki Paint", "Yaskawa"], "52 bodies/hr", ["Basecoat Electrostatic Atomizer", "Clearcoat Rotary Bell Robot", "E-Coat Primer Spray Arm", "Underbody PVC Sealer Robot", "Interior Door Cut-In Robot"]),
        ("Engine Assembly Machines", "Powertrain Machining", ["Atlas Copco", "ThyssenKrupp", "Bosch Rexroth", "Comau"], "55 engines/hr", ["Piston-Ring Insertion Rig", "Cylinder Head Multi-Spindle Torquer", "Crankcase Sealant Cell", "Valve Lash & Timing Station", "EV Stator & Rotor Press"]),
        ("Industrial Compressors", "Plant Utilities", ["Atlas Copco", "Ingersoll Rand", "ELGi", "Kaeser"], "1,450 CFM @ 8.5 bar", ["Main Plant Screw Compressor", "BIW Air Supply Booster", "Paint Booth Dry-Air Unit", "VSD Centrifugal Air Station", "Press Cushion N2 Compressor"]),
        ("Injection Molding Machines", "Plastics & Molding", ["Engel", "KraussMaffei", "Milacron", "Arburg"], "1,600T / 95 cycles/hr", ["Bumper Fascia Molding Press", "Instrument Panel Twin-Shot", "Door Trim Injection Press", "Headlamp Housing Molder", "Under-Hood Shroud Press"]),
        ("Laser Cutting Machines", "Press Shop", ["TRUMPF", "Bystronic", "Amada", "Prima Power"], "12 kW Fiber / 110 m/min", ["3D Hydroform Laser Cutter", "High-Tensile Blank Trimmer", "Exhaust Manifold Fiber Cell", "EV Battery Tray Laser Cutter", "Roof-Bow Precision Laser"]),
        ("Industrial Pumps", "Plant Utilities", ["Grundfos", "KSB", "Bosch Rexroth", "Flowserve"], "420 L/min @ 280 bar", ["Central Coolant Filtration Pump", "E-Coat Circulation Transfer Pump", "Press Hydraulic Booster Pump", "Chilled Water Glycol Pump", "Paint Sludge Dewatering Pump"]),
    ]

    bays = {
        "Powertrain Machining": ["Bay C-01", "Bay C-02", "Bay C-03", "Bay C-04", "Bay C-05"],
        "Body-in-White (BIW) Welding": ["Bay B-01", "Bay B-02", "Bay B-03", "Bay B-04", "Bay B-05"],
        "Press Shop": ["Bay A-01", "Bay A-02", "Bay A-03", "Bay A-04", "Bay A-05"],
        "Final Trim & Assembly": ["Bay E-01", "Bay E-02", "Bay E-03", "Bay E-04", "Bay E-05"],
        "Paint & Coating Shop": ["Bay D-01", "Bay D-02", "Bay D-03", "Bay D-04", "Bay D-05"],
        "Plastics & Molding": ["Bay F-01", "Bay F-02", "Bay F-03", "Bay F-04", "Bay F-05"],
        "Plant Utilities": ["Utility Wing U1", "Utility Wing U2", "Utility Wing U3"],
    }

    rows = []
    meta = []
    idx = 1
    for m_type, prod_line, makers, cap, names in machine_specs:
        for j in range(5):
            mid = f"M{idx:03d}"
            m_name = f"{names[j]} #{j + 1}"
            maker = makers[j % len(makers)]
            inst_date = rand_date(date(2017, 3, 1), date(2024, 5, 15))
            # Make first ~10 machines higher criticality / higher wear for compelling insights
            if idx in (1, 2, 6, 11, 16, 21, 26, 31, 41, 46):
                crit = "High"
                op_hours = RNG.randint(8400, 14200)
                last_pm = END_DATE - timedelta(days=RNG.randint(88, 138))
                status = "Under Maintenance" if idx in (6, 11, 21) else "Active"
            elif j < 2:
                crit = "High" if idx % 2 == 0 else "Medium"
                op_hours = RNG.randint(5600, 10800)
                last_pm = END_DATE - timedelta(days=RNG.randint(45, 98))
                status = "Under Maintenance" if idx in (17, 37) else "Active"
            elif j == 4 and idx % 10 == 0:
                crit = "Low"
                op_hours = RNG.randint(2100, 4800)
                last_pm = END_DATE - timedelta(days=RNG.randint(12, 42))
                status = "Inactive"
            else:
                crit = RNG.choices(["High", "Medium", "Low"], weights=[0.35, 0.45, 0.20])[0]
                op_hours = RNG.randint(3100, 9600)
                last_pm = END_DATE - timedelta(days=RNG.randint(15, 92))
                status = "Inactive" if idx in (20, 35, 50) else "Active"

            loc = f"{prod_line} · {bays[prod_line][j % len(bays[prod_line])]}"
            rows.append([
                mid,
                m_name,
                m_type,
                prod_line,
                maker,
                inst_date.isoformat(),
                crit,
                op_hours,
                loc,
                status,
                cap,
                last_pm.isoformat(),
            ])
            meta.append({
                "machine_id": mid,
                "machine_name": m_name,
                "machine_type": m_type,
                "production_line": prod_line,
                "manufacturer": maker,
                "installation_date": inst_date.isoformat(),
                "production_criticality": crit,
                "operating_hours": op_hours,
                "location": loc,
                "machine_status": status,
                "rated_capacity": cap,
                "last_maintenance_date": last_pm.isoformat(),
            })
            idx += 1

    headers = [
        "machine_id", "machine_name", "machine_type", "production_line",
        "manufacturer", "installation_date", "production_criticality",
        "operating_hours", "location", "machine_status", "rated_capacity",
        "last_maintenance_date",
    ]
    write_csv("machines.csv", headers, rows)
    return meta


def generate_spare_parts():
    # 15 Categories covering 200 unique spare parts P001-P200 with INR costs
    categories = [
        ("Ball Bearings", "Units", (1450, 14500), "Dry Climate-Controlled Rack", 1825, ["Deep Groove Ball Bearing 6214-2RS", "Angular Contact Spindle Bearing 7016C", "Precision Ceramic Ball Bearing", "Self-Aligning Ball Bearing 2210", "Thrust Ball Bearing 51214"]),
        ("Roller Bearings", "Units", (3200, 28500), "Anti-Corrosion VCI Wrap", 1825, ["Spherical Press Roller Bearing 22226", "Tapered Roller Bearing 32218", "Cylindrical Roller Bearing NU314", "Needle Roller Cam Follower", "Crossed Roller Robot Joint Bearing"]),
        ("Conveyor Belts", "Meters", (2400, 19800), "Cool Dark Belt Rack", 1095, ["Heavy-Duty Steel-Cord Conveyor Belt", "Modular Polyacetal Skid Belt", "HTD Timing Conveyor Belt 14M", "Heat-Resistant Oven Mesh Belt", "Anti-Static Trim Track Belt"]),
        ("Hydraulic Seals", "Kits", (850, 8400), "UV-Shielded Seal Cabinet", 730, ["Viton High-Temp Ram Seal Kit", "Piston Rod U-Cup Seal 120mm", "PTFE Rotary Union Seal", "Press Cushion Chevron Packing", "High-Pressure Manifold O-Ring Kit"]),
        ("Electric Motors", "Units", (18500, 145000), "Dry Palletized Electrical Bay", 1825, ["AC Servo Axis Drive Motor 7.5kW", "IE4 Inverter-Duty Induction Motor 22kW", "Brushless DC Conveyor Gearmotor", "High-Torque Spindle Motor 15kW", "Explosion-Proof Paint Booth Motor"]),
        ("Welding Electrodes", "Boxes", (950, 6200), "Low-Humidity Welding Store", 540, ["CuCrZr Spot Weld Cap 16mm", "MIG Copper-Coated Wire Spool 1.2mm", "Tungsten TIG Electrode Pack", "Projection Weld Die Insert", "Robotic Electrode Shunt Strap"]),
        ("Industrial Sensors", "Units", (2200, 38500), "ESD-Safe Electronics Bin", 1460, ["Inductive Proximity Sensor M12", "24-Bit Absolute Spindle Encoder", "Optical Safety Light Curtain", "Type-K High-Temp Thermocouple", "Tri-Axial Piezo Vibration Accelerometer"]),
        ("Gearboxes", "Units", (24000, 185000), "Heavy Mechanical Bay", 1825, ["Harmonic Drive Robot Wrist Reducer", "Planetary Servo Gearbox 10:1", "Helical Bevel Conveyor Reducer", "Cycloidal Turntable Gearbox", "Right-Angle Worm Transfer Box"]),
        ("Hydraulic Pumps", "Units", (21000, 138000), "Sealed Oil-Free Crate", 1460, ["Axial Piston Variable Pump A10VSO", "High-Pressure Vane Booster Pump", "CNC High-Flow Coolant Pump", "Gear Lubrication Metering Pump", "E-Coat Diaphragm Transfer Pump"]),
        ("Cooling Fans", "Units", (1600, 16500), "Dry Dust-Free Shelf", 1095, ["VFD Cabinet Axial Cooling Fan 24V", "RTO Thermal Blower Impeller Fan", "Spindle Chiller Condenser Fan", "Servo Amplifier Blower Module", "Compressor Radiator Cooling Fan"]),
        ("Pressure Valves", "Units", (4800, 52000), "Clean Hydraulic Bin", 1460, ["Proportional Ram Valve 4WRE", "Pilot-Operated Relief Valve 350Bar", "Solenoid Directional Spool Valve", "Pneumatic Air-Prep Regulator Valve", "Hydraulic Check Cartridge Valve"]),
        ("Robot Nozzles", "Units", (1200, 18500), "ESD / Precision Tool Crib", 900, ["Electrostatic Paint Bell Atomizer", "Laser Brazing Ceramic Shield Nozzle", "MIG Torch Gas Diffuser & Nozzle", "PVC Underbody Sealant Spray Tip", "Compressed Air Blow-Off Venturi Nozzle"]),
        ("Motor Controllers", "Units", (26000, 168000), "ESD Climate-Controlled Vault", 1460, ["3-Phase VFD Drive Module 30kW", "Dual-Axis CNC Servo Amplifier", "Soft-Starter Contactor Controller", "Brushless Conveyor Drive Card", "Safety PLC I/O Control Module"]),
        ("Drive Belts", "Units", (680, 6900), "Dry Ambient Shelf", 730, ["Heavy-Duty Poly-V Belt 8PK", "Synchronous Toothed Timing Belt", "Variable-Speed Wedge Belt SPB", "Compressor Multi-Rib Drive Belt", "Spindle High-Speed Flat Belt"]),
        ("Pneumatic Cylinders", "Units", (3400, 29500), "Clean Mechanical Rack", 1460, ["BIW Hemming Clamp Cylinder 63mm", "Compact Guided Rod Cylinder", "ISO 15552 Tie-Rod Actuator", "Rotary Indexing Air Cylinder", "Weld-Gun Equalizing Air Cylinder"]),
    ]

    rows = []
    meta = []
    part_idx = 1
    for cat_name, uom, cost_rng, storage, shelf_days, base_names in categories:
        count_for_cat = 14 if part_idx <= 75 else 13
        if cat_name in ("Pneumatic Cylinders", "Drive Belts", "Motor Controllers", "Robot Nozzles", "Pressure Valves"):
            count_for_cat = 13
        # Ensure exact total 200 parts across 15 categories: 5*14 + 10*13 = 70 + 130 = 200
        for k in range(count_for_cat):
            if part_idx > 200:
                break
            pid = f"P{part_idx:03d}"
            base = base_names[k % len(base_names)]
            variant = f"Series-{chr(65 + (k // len(base_names)))}{(part_idx % 9) + 1}"
            pname = f"{base} ({variant})"
            unit_cost = round(RNG.uniform(cost_rng[0], cost_rng[1]), 0)

            # Determine VED criticality realistically
            if cat_name in ("Hydraulic Pumps", "Pressure Valves", "Motor Controllers", "Robot Nozzles", "Gearboxes", "Welding Electrodes", "Ball Bearings"):
                ved = RNG.choices(["Vital", "Essential", "Desirable"], weights=[0.50, 0.38, 0.12])[0]
            elif cat_name in ("Drive Belts", "Cooling Fans", "Conveyor Belts"):
                ved = RNG.choices(["Vital", "Essential", "Desirable"], weights=[0.12, 0.45, 0.43])[0]
            else:
                ved = RNG.choices(["Vital", "Essential", "Desirable"], weights=[0.28, 0.52, 0.20])[0]

            min_stock = RNG.randint(6, 22) if uom in ("Units", "Kits") else RNG.randint(15, 45)
            reorder_lvl = min_stock + RNG.randint(4, 12)

            # Craft intentional mix of critical shortages, low stock, optimal, and overstocked
            bucket = part_idx % 10
            if bucket in (1, 2):
                # Critical or Low Stock (even after incoming POs on some)
                curr_stock = RNG.randint(0, max(1, min_stock - 3))
            elif bucket == 3:
                curr_stock = RNG.randint(min_stock, reorder_lvl)
            elif bucket == 9:
                # Overstocked slow-moving/excess items
                curr_stock = reorder_lvl * RNG.randint(3, 5)
            else:
                curr_stock = RNG.randint(reorder_lvl + 2, reorder_lvl * 2 + 6)

            alt_avail = "Yes" if (ved != "Vital" or part_idx % 3 == 0) else "No"

            rows.append([
                pid,
                pname,
                cat_name,
                curr_stock,
                min_stock,
                int(unit_cost),
                ved,
                shelf_days,
                storage,
                alt_avail,
                reorder_lvl,
                uom,
            ])
            meta.append({
                "part_id": pid,
                "part_name": pname,
                "category": cat_name,
                "current_stock": curr_stock,
                "minimum_stock": min_stock,
                "unit_cost": float(unit_cost),
                "criticality": ved,
                "shelf_life": shelf_days,
                "storage_conditions": storage,
                "alternative_available": alt_avail,
                "reorder_level": reorder_lvl,
                "unit_of_measure": uom,
            })
            part_idx += 1

    # Top up if needed to hit exact 200
    while part_idx <= 200:
        cat_name, uom, cost_rng, storage, shelf_days, base_names = categories[(part_idx - 1) % len(categories)]
        pid = f"P{part_idx:03d}"
        pname = f"{base_names[part_idx % len(base_names)]} (OEM-Spec {part_idx})"
        unit_cost = int(RNG.uniform(cost_rng[0], cost_rng[1]))
        min_stock = RNG.randint(6, 18)
        reorder_lvl = min_stock + 6
        curr_stock = RNG.randint(min_stock, reorder_lvl * 2)
        ved = "Essential"
        rows.append([pid, pname, cat_name, curr_stock, min_stock, unit_cost, ved, shelf_days, storage, "Yes", reorder_lvl, uom])
        meta.append({
            "part_id": pid, "part_name": pname, "category": cat_name,
            "current_stock": curr_stock, "minimum_stock": min_stock, "unit_cost": float(unit_cost),
            "criticality": ved, "shelf_life": shelf_days, "storage_conditions": storage,
            "alternative_available": "Yes", "reorder_level": reorder_lvl, "unit_of_measure": uom,
        })
        part_idx += 1

    headers = [
        "part_id", "part_name", "category", "current_stock", "minimum_stock",
        "unit_cost", "criticality", "shelf_life", "storage_conditions",
        "alternative_available", "reorder_level", "unit_of_measure",
    ]
    write_csv("spare_parts.csv", headers, rows)
    return meta


def generate_machine_spare_parts(machines, parts):
    type_cat_map = {
        "CNC Machines": ["Ball Bearings", "Motor Controllers", "Industrial Sensors", "Hydraulic Pumps", "Cooling Fans"],
        "Robotic Welding Arms": ["Welding Electrodes", "Robot Nozzles", "Gearboxes", "Industrial Sensors", "Pneumatic Cylinders"],
        "Hydraulic Presses": ["Hydraulic Seals", "Hydraulic Pumps", "Pressure Valves", "Roller Bearings", "Industrial Sensors"],
        "Conveyor Systems": ["Conveyor Belts", "Gearboxes", "Electric Motors", "Drive Belts", "Roller Bearings"],
        "Painting Robots": ["Robot Nozzles", "Pressure Valves", "Electric Motors", "Hydraulic Seals", "Cooling Fans"],
        "Engine Assembly Machines": ["Motor Controllers", "Industrial Sensors", "Pneumatic Cylinders", "Ball Bearings", "Gearboxes"],
        "Industrial Compressors": ["Drive Belts", "Pressure Valves", "Cooling Fans", "Electric Motors", "Roller Bearings"],
        "Injection Molding Machines": ["Hydraulic Pumps", "Hydraulic Seals", "Pressure Valves", "Motor Controllers", "Cooling Fans"],
        "Laser Cutting Machines": ["Robot Nozzles", "Industrial Sensors", "Cooling Fans", "Motor Controllers", "Drive Belts"],
        "Industrial Pumps": ["Hydraulic Pumps", "Hydraulic Seals", "Electric Motors", "Ball Bearings", "Pressure Valves"],
    }
    func_map = {
        "Ball Bearings": "High-speed spindle & shaft radial support",
        "Roller Bearings": "Heavy load ram & journal load distribution",
        "Conveyor Belts": "Line transfer & indexed carrier transport",
        "Hydraulic Seals": "High-pressure fluid containment & cylinder wiping",
        "Electric Motors": "Primary electro-mechanical axis & drive actuation",
        "Welding Electrodes": "High-current BIW resistance & arc fusion contact",
        "Industrial Sensors": "Closed-loop position, thermal & vibration feedback",
        "Gearboxes": "Precision torque multiplication & backlash control",
        "Hydraulic Pumps": "Pressurized hydraulic & coolant circuit delivery",
        "Cooling Fans": "Drive cabinet & thermal oxidizer heat dissipation",
        "Pressure Valves": "Proportional flow & over-pressure safety regulation",
        "Robot Nozzles": "Precision spray atomization & shield gas delivery",
        "Motor Controllers": "Closed-loop VFD & servo amplifier power stage",
        "Drive Belts": "Synchronous pulley & auxiliary fan power transmission",
        "Pneumatic Cylinders": "Fixture clamping & linear actuator stroke",
    }

    parts_by_cat = {}
    for p in parts:
        parts_by_cat.setdefault(p["category"], []).append(p)

    rows = []
    machine_to_parts = {m["machine_id"]: [] for m in machines}
    part_to_machines = {p["part_id"]: [] for p in parts}
    seen_pairs = set()

    # Ensure 8 relationships per machine = 400 relationships, and cover all 200 parts
    for m in machines:
        mid = m["machine_id"]
        cats = type_cat_map.get(m["machine_type"], ["Ball Bearings", "Industrial Sensors"])
        chosen = []
        for c in cats:
            pool = parts_by_cat.get(c, [])
            if pool:
                chosen.append(RNG.choice(pool))
        while len(chosen) < 8:
            c = RNG.choice(cats)
            pool = parts_by_cat.get(c, parts)
            cand = RNG.choice(pool)
            if cand["part_id"] not in [x["part_id"] for x in chosen]:
                chosen.append(cand)

        for p in chosen:
            pid = p["part_id"]
            if (mid, pid) in seen_pairs:
                continue
            seen_pairs.add((mid, pid))
            qty_req = RNG.randint(1, 4) if p["unit_of_measure"] in ("Units", "Kits") else RNG.randint(2, 12)
            freq = RNG.choice([45, 60, 90, 120, 180, 270, 365])
            dep = "Primary" if p["criticality"] == "Vital" else ("Secondary" if p["criticality"] == "Essential" else "Auxiliary")
            func = func_map.get(p["category"], "Core subsystem assembly component")
            rows.append([mid, pid, qty_req, freq, dep, func])
            machine_to_parts[mid].append(pid)
            part_to_machines[pid].append(mid)

    # Guarantee every part is mapped to at least 1 machine
    for p in parts:
        pid = p["part_id"]
        if not part_to_machines[pid]:
            compatible_ms = [m for m in machines if p["category"] in type_cat_map.get(m["machine_type"], [])] or machines
            m = RNG.choice(compatible_ms)
            mid = m["machine_id"]
            seen_pairs.add((mid, pid))
            qty_req = RNG.randint(1, 3)
            freq = RNG.choice([60, 90, 120, 180])
            dep = "Primary" if p["criticality"] == "Vital" else "Secondary"
            func = func_map.get(p["category"], "Core subsystem assembly component")
            rows.append([mid, pid, qty_req, freq, dep, func])
            machine_to_parts[mid].append(pid)
            part_to_machines[pid].append(pid)
            part_to_machines[pid][-1] = mid

    headers = [
        "machine_id", "part_id", "quantity_required",
        "replacement_frequency_days", "dependency_level", "component_function",
    ]
    write_csv("machine_spare_parts.csv", headers, rows)
    return machine_to_parts, part_to_machines


def generate_suppliers(parts):
    suppliers_master = [
        ("S001", "Schuler Press Hydraulics India", "Pune, Maharashtra", 12, 4.8, 3.2, 74.5),
        ("S002", "KUKA Robotics India Pvt Ltd", "Pune, Maharashtra", 9, 1.8, 4.3, 89.2),
        ("S003", "Fanuc India Motion Systems", "Bengaluru, Karnataka", 14, 5.1, 3.1, 71.8),
        ("S004", "SKF India Industrial Bearings", "Pune, Maharashtra", 8, 1.1, 4.7, 94.5),
        ("S005", "Bosch Rexroth India", "Sanand, Gujarat", 10, 3.4, 3.7, 79.4),
        ("S006", "Durr Paint Systems India", "Chennai, Tamil Nadu", 11, 1.4, 4.5, 92.1),
        ("S007", "Denso Automation Sensors", "Manesar, Haryana", 6, 0.6, 4.8, 97.2),
        ("S008", "Parker Hannifin Fluid Connectors", "Chennai, Tamil Nadu", 5, 0.7, 4.7, 96.0),
        ("S009", "Bharat Gears & Drives Ltd", "Faridabad, Haryana", 11, 3.9, 3.4, 76.5),
        ("S010", "Schaeffler FAG Automotive", "Hosur, Tamil Nadu", 9, 1.2, 4.6, 93.8),
        ("S011", "ABB Motion & Drives India", "Faridabad, Haryana", 12, 2.6, 4.0, 84.0),
        ("S012", "Atlas Copco Compressor Spares", "Pune, Maharashtra", 7, 0.9, 4.6, 95.1),
        ("S013", "Festo Pneumatic Automation", "Bengaluru, Karnataka", 6, 0.8, 4.7, 95.8),
        ("S014", "ESAB Welding & Electrodes", "Jamshedpur, Jharkhand", 7, 1.5, 4.4, 91.0),
        ("S015", "Gates India Conveyor & Belts", "Pune, Maharashtra", 8, 1.9, 4.2, 88.5),
        ("S016", "TRUMPF Laser Optics GmbH", "Stuttgart, Germany", 18, 5.8, 3.3, 69.5),
        ("S017", "Grundfos Pumps Industrial", "Chennai, Tamil Nadu", 9, 1.7, 4.4, 90.4),
        ("S018", "Siemens Industrial Controls", "Kalwa, Maharashtra", 13, 3.6, 3.6, 78.2),
        ("S019", "ebm-papst Cooling Systems", "Chennai, Tamil Nadu", 8, 1.0, 4.6, 94.0),
        ("S020", "Timken Precision Bearings", "Jamshedpur, Jharkhand", 10, 2.3, 4.1, 86.2),
    ]

    cat_supplier_map = {
        "Ball Bearings": ["S004", "S010", "S020"],
        "Roller Bearings": ["S004", "S010", "S020"],
        "Conveyor Belts": ["S015", "S008"],
        "Hydraulic Seals": ["S008", "S001", "S005"],
        "Electric Motors": ["S011", "S018", "S003"],
        "Welding Electrodes": ["S014", "S002"],
        "Industrial Sensors": ["S007", "S018", "S003"],
        "Gearboxes": ["S009", "S002", "S005"],
        "Hydraulic Pumps": ["S005", "S001", "S017"],
        "Cooling Fans": ["S019", "S012"],
        "Pressure Valves": ["S001", "S005", "S008"],
        "Robot Nozzles": ["S006", "S002", "S016"],
        "Motor Controllers": ["S003", "S018", "S011"],
        "Drive Belts": ["S015", "S012"],
        "Pneumatic Cylinders": ["S013", "S005"],
    }
    sup_lookup = {s[0]: s for s in suppliers_master}

    rows = []
    part_supplier_map = {}
    for p in parts:
        pid = p["part_id"]
        cands = cat_supplier_map.get(p["category"], ["S004"])
        sid = cands[int(pid[1:]) % len(cands)]
        _, sname, loc, avg_lt, base_delay, rating, otd = sup_lookup[sid]
        actual_lt = max(avg_lt, round(avg_lt + base_delay + RNG.uniform(-0.6, 1.2), 1))
        delay = round(max(0.0, actual_lt - avg_lt), 1)
        p_rating = round(max(1.5, min(5.0, rating + RNG.uniform(-0.2, 0.2))), 1)
        p_otd = round(max(55.0, min(99.5, otd + RNG.uniform(-2.5, 2.5))), 1)

        rows.append([
            sid, sname, pid, avg_lt, actual_lt, delay, p_rating, p_otd, loc
        ])
        part_supplier_map[pid] = {
            "supplier_id": sid,
            "supplier_name": sname,
            "avg_lead_time_days": avg_lt,
            "actual_lead_time_days": actual_lt,
            "delivery_delay_days": delay,
            "supplier_rating": p_rating,
            "on_time_delivery_rate": p_otd,
            "supplier_location": loc,
        }

    headers = [
        "supplier_id", "supplier_name", "part_id", "average_lead_time_days",
        "actual_lead_time_days", "delivery_delay_days", "supplier_rating",
        "on_time_delivery_rate", "supplier_location",
    ]
    write_csv("supplier_data.csv", headers, rows)
    return suppliers_master, part_supplier_map


def generate_purchase_orders(parts, part_supplier_map):
    rows = []
    open_po_summary = {}  # part_id -> list of incoming orders

    for i in range(1, 2001):
        poid = f"PO{i:03d}" if i < 1000 else f"PO{i:04d}"
        part = parts[(i * 7 + RNG.randint(0, 13)) % len(parts)]
        pid = part["part_id"]
        sup = part_supplier_map[pid]
        sid = sup["supplier_id"]
        avg_lt = sup["avg_lead_time_days"]
        otd = sup["on_time_delivery_rate"]

        # Recent 95 POs are in late Nov/Dec 2026 to reflect active Pending/Partially Delivered incoming pipeline
        if i > 1905:
            order_dt = rand_date(date(2026, 11, 25), END_DATE)
        else:
            order_dt = rand_date(START_DATE, date(2026, 11, 24))

        expected_dt = order_dt + timedelta(days=avg_lt)
        qty_ordered = RNG.randint(6, 45) if part["unit_of_measure"] in ("Units", "Kits") else RNG.randint(15, 90)
        unit_price = round(part["unit_cost"] * RNG.uniform(0.95, 1.06), 0)

        if order_dt >= date(2026, 12, 1) and expected_dt > END_DATE:
            status = RNG.choices(["Pending", "Partially Delivered", "Delayed"], weights=[0.65, 0.25, 0.10])[0]
        elif i > 1905:
            status = RNG.choices(["Pending", "Partially Delivered", "Delivered", "Delayed"], weights=[0.45, 0.25, 0.20, 0.10])[0]
        else:
            # Historical orders
            is_delayed = RNG.random() * 100.0 > otd
            if is_delayed:
                status = RNG.choices(["Delayed", "Partially Delivered"], weights=[0.78, 0.22])[0]
            else:
                status = RNG.choices(["Delivered", "Partially Delivered"], weights=[0.90, 0.10])[0]

        if status == "Pending":
            actual_dt_str = ""
            qty_received = 0
        elif status == "Partially Delivered":
            actual_dt = expected_dt + timedelta(days=RNG.randint(0, 4))
            actual_dt_str = min(actual_dt, END_DATE).isoformat() if actual_dt <= END_DATE else ""
            qty_received = RNG.randint(max(1, qty_ordered // 4), max(1, qty_ordered - 2))
        elif status == "Delayed":
            delay_d = max(2, int(round(sup["delivery_delay_days"] + RNG.randint(1, 6))))
            actual_dt = expected_dt + timedelta(days=delay_d)
            if actual_dt > END_DATE:
                actual_dt_str = ""
                qty_received = 0
            else:
                actual_dt_str = actual_dt.isoformat()
                qty_received = qty_ordered
        else:  # Delivered
            actual_dt = expected_dt + timedelta(days=RNG.randint(-1, 1))
            actual_dt_str = min(actual_dt, END_DATE).isoformat()
            qty_received = qty_ordered

        rows.append([
            poid, sid, pid, order_dt.isoformat(), expected_dt.isoformat(),
            actual_dt_str, qty_ordered, qty_received, status, int(unit_price)
        ])

        remaining = max(0, qty_ordered - qty_received)
        if remaining > 0 and status in ("Pending", "Partially Delivered", "Delayed") and expected_dt >= END_DATE - timedelta(days=7):
            open_po_summary.setdefault(pid, []).append({
                "purchase_order_id": poid,
                "expected_delivery_date": expected_dt.isoformat(),
                "remaining_qty": remaining,
                "status": status,
            })

    headers = [
        "purchase_order_id", "supplier_id", "part_id", "order_date",
        "expected_delivery_date", "actual_delivery_date", "quantity_ordered",
        "quantity_received", "order_status", "unit_price",
    ]
    write_csv("purchase_orders.csv", headers, rows)
    return open_po_summary


def generate_production_schedule(machines):
    shifts = ["Day", "Evening", "Night"]
    rows = []
    # 5,000 schedule records across 50 machines (100 days sampled evenly across Jan 2024 - Dec 2026)
    step_days = max(1, TOTAL_DAYS // 100)
    sch_idx = 1
    for day_offset in range(0, TOTAL_DAYS + 1, step_days):
        if sch_idx > 5000:
            break
        dt = (START_DATE + timedelta(days=day_offset)).isoformat()
        for m in machines:
            if sch_idx > 5000:
                break
            shift = shifts[(sch_idx + int(m["machine_id"][1:])) % 3]
            planned = RNG.randint(180, 420)
            if m["machine_status"] == "Inactive":
                util = round(RNG.uniform(0.0, 12.0), 1)
                op_h = round(RNG.uniform(0.0, 1.5), 1)
            elif m["machine_status"] == "Under Maintenance" and day_offset > TOTAL_DAYS - 14:
                util = round(RNG.uniform(22.0, 48.0), 1)
                op_h = round(8.0 * (util / 100.0), 1)
            else:
                util = round(RNG.uniform(71.0, 97.5), 1)
                op_h = round(8.0 * (util / 100.0), 1)
            actual = max(0, round(planned * (util / 100.0) * RNG.uniform(0.95, 1.03)))
            rows.append([
                f"SCH{sch_idx:04d}",
                dt,
                m["production_line"],
                m["machine_id"],
                planned,
                actual,
                op_h,
                shift,
                util,
            ])
            sch_idx += 1

    headers = [
        "schedule_id", "date", "production_line", "machine_id",
        "planned_production", "actual_production", "operating_hours",
        "shift", "machine_utilization_percentage",
    ]
    write_csv("production_schedule.csv", headers, rows)


def generate_work_orders_history_notes_breakdowns(machines, machine_to_parts, parts_by_id):
    technicians = [f"T{i:02d}" for i in range(1, 21)]
    failure_types = [
        "Bearing Failure", "Motor Failure", "Hydraulic Leakage",
        "Belt Damage", "Sensor Failure", "Overheating", "Gearbox Failure",
    ]
    issue_descs = {
        "Bearing Failure": "Excessive radial bearing play and RMS vibration spike on main drive shaft",
        "Motor Failure": "Servo/induction motor stator winding over-current and phase imbalance fault",
        "Hydraulic Leakage": "High-pressure seal weeping and manifold pressure decay under ram load",
        "Belt Damage": "Timing/drive belt rib delamination and tensioner slippage alarm",
        "Sensor Failure": "Intermittent proximity/encoder signal dropout triggering safety PLC halt",
        "Overheating": "Thermal excursion above 82C threshold on drive housing and coolant return",
        "Gearbox Failure": "Backlash tolerance exceeded with metallic debris detected in gear oil",
    }
    pm_descs = [
        "Scheduled 500-hour preventive lubrication, alignment, and fastener torque audit",
        "Planned vibration baseline sweep, filter swap, and thermal camera inspection",
        "Quarterly hydraulic accumulator nitrogen pre-charge and seal integrity check",
        "Preventive servo encoder recalibration and dress-pack cable strain inspection",
    ]

    wo_rows = []
    wo_meta = []
    for i in range(1, 3001):
        wid = f"W{i:03d}" if i < 1000 else f"W{i:04d}"
        m = machines[(i * 3 + RNG.randint(0, 7)) % len(machines)]
        mid = m["machine_id"]
        mtype = "Preventive" if i % 10 < 6 else "Corrective"

        if i > 2915:
            start_dt = rand_date(date(2026, 11, 20), END_DATE)
            status = RNG.choices(["Pending", "In Progress", "Completed"], weights=[0.48, 0.34, 0.18])[0]
        else:
            start_dt = rand_date(START_DATE, date(2026, 11, 19))
            status = "Completed"

        if mtype == "Preventive":
            desc = RNG.choice(pm_descs)
            prio = RNG.choices(["Medium", "Low", "High"], weights=[0.55, 0.25, 0.20])[0]
            downtime = round(RNG.uniform(1.5, 4.5), 1)
            cost = round(RNG.uniform(4500, 28000), 0)
        else:
            ftype = RNG.choice(failure_types)
            desc = f"{ftype}: {issue_descs[ftype]}"
            prio = "Critical" if m["production_criticality"] == "High" and RNG.random() < 0.45 else RNG.choices(["High", "Medium", "Critical"], weights=[0.52, 0.30, 0.18])[0]
            downtime = round(RNG.uniform(3.0, 14.5), 1)
            cost = round(RNG.uniform(14000, 165000), 0)

        if status == "Pending":
            end_dt_str = ""
        else:
            end_dt = min(END_DATE, start_dt + timedelta(days=RNG.randint(0, 3)))
            end_dt_str = end_dt.isoformat()

        tech = RNG.choice(technicians)
        wo_rows.append([
            wid, mid, mtype, desc, start_dt.isoformat(), end_dt_str,
            tech, downtime, int(cost), status, prio
        ])
        wo_meta.append({
            "work_order_id": wid,
            "machine_id": mid,
            "maintenance_type": mtype,
            "issue_description": desc,
            "start_date": start_dt.isoformat(),
            "status": status,
            "priority": prio,
            "downtime_hours": downtime,
            "maintenance_cost": int(cost),
        })

    write_csv("work_orders.csv", [
        "work_order_id", "machine_id", "maintenance_type", "issue_description",
        "start_date", "end_date", "technician_id", "downtime_hours",
        "maintenance_cost", "status", "priority"
    ], wo_rows)

    # 2,000 maintenance_history.csv rows
    mh_rows = []
    bd_rows = []
    cause_map = {
        "Bearing Failure": ("Lubrication starvation and micro-spalling under cyclic load", "Replace bearing assembly and laser-align shaft"),
        "Motor Failure": ("Phase insulation fatigue and inverter voltage ripple", "Swap motor/drive unit and verify megger insulation"),
        "Hydraulic Leakage": ("Elastomer seal extrusion at 280-bar peak stroke", "Replace hydraulic seal kit and pressure-test manifold"),
        "Belt Damage": ("Misaligned pulley sheave causing sidewall fraying", "Install new drive belt and re-tension with sonic gauge"),
        "Sensor Failure": ("Coolant ingress and cable flex fatigue at connector", "Replace industrial sensor and route shielded conduit"),
        "Overheating": ("Blocked heat exchanger fins and elevated ambient shift load", "Flush cooling loop, replace fan, verify thermal cutout"),
        "Gearbox Failure": ("Pitting on helical tooth flanks after extended duty cycle", "Overhaul gearbox, flush synthetic ISO VG 220 oil"),
    }
    bd_idx = 1
    for i in range(1, 2001):
        mid_rec = f"MH{i:04d}"
        m = machines[(i * 5 + RNG.randint(0, 9)) % len(machines)]
        mid = m["machine_id"]
        f_date = rand_date(START_DATE, END_DATE)
        f_type = RNG.choice(failure_types)
        sev = RNG.choices(["Critical", "High", "Medium", "Low"], weights=[0.18, 0.34, 0.34, 0.14])[0]
        compat_parts = machine_to_parts.get(mid, ["P001"])
        rep_part = RNG.choice(compat_parts)
        part_cost = parts_by_id[rep_part]["unit_cost"]
        dur = round(RNG.uniform(1.5, 13.0), 1)
        m_cost = round(part_cost * RNG.uniform(1.0, 2.0) + dur * 1850, 0)
        cause, action = cause_map[f_type]

        mh_rows.append([
            mid_rec, mid, f_date.isoformat(), f_type, sev, action,
            rep_part, dur, int(m_cost), cause
        ])

        if i % 11 == 0 and bd_idx <= 180:
            est_loss = round(dur * RNG.uniform(120000, 380000), 0)
            resolved = 0 if (f_date >= date(2026, 12, 8) and sev == "Critical") else 1
            bd_rows.append([
                f"BD{bd_idx:03d}", mid, f_date.isoformat(), sev, dur,
                f"{f_type}: {cause}", rep_part, resolved, int(est_loss)
            ])
            bd_idx += 1

    write_csv("maintenance_history.csv", [
        "maintenance_id", "machine_id", "failure_date", "failure_type",
        "failure_severity", "repair_action", "replacement_part_id",
        "repair_duration_hours", "maintenance_cost", "failure_cause"
    ], mh_rows)

    write_csv("breakdown_events.csv", [
        "breakdown_id", "machine_id", "incident_date", "severity",
        "downtime_hours", "root_cause", "part_id", "resolved", "estimated_loss_inr"
    ], bd_rows)

    # 2,000 maintenance_notes.csv rows with realistic diverse writing styles & minor typos
    note_templates = [
        ("Vibration", "Replace bearing & re-align coupling", [
            "Observed heavy high-freq vibraton (~6.8 mm/s) near drive end bearing during Day shift ramp-up.",
            "Tech note: noticeable chatter + bearing rumble at full RPM. Checked shaft runout, needs replacement soon.",
            "Spindle bearing running rough; vibration monitor tripped twice. Temp rose 9C above baseline.",
        ]),
        ("Overheating", "Clean cooling fins & check coolant pump", [
            "Cabinet & motor housing overheeting to 84C after 4h continuous cycle. Airflow restricted.",
            "Thermal alarm triggered on Drive-B; coolant return line lukewarm, suspect clogged strainer or weak fan.",
            "Motor body too hot to touch during night shift, tripped thermal overload relay.",
        ]),
        ("Hydraulic Leakage", "Replace Viton seal kit & tighten JIC fittings", [
            "Hydraulic oil leekage noticed under main ram manifold. Pressure dropping 15 bar on hold.",
            "Minor weeping on rod seal wiper; topped up ISO 46 oil by 12L. Needs seal kit next PM.",
            "Hose crimping damp with oil mist at port B; pressure valve hunting slightly.",
        ]),
        ("Electrical / Sensor", "Swap proximity sensor & inspect harness", [
            "Encoder feedback dropping pulses intermittently during rapid traverse. Cable sheath pinched.",
            "Proximity switch M12 flickering on clamp confirm; cleaned metal swarf, still flaky.",
            "VFD threw over-current fault F004 mid-cycle; bus voltage stable, suspect motor insulation.",
        ]),
        ("Mechanical Wear", "Install new belt/gearbox assembly & torque check", [
            "Noisey gearbox whine at transition speed; slight metal sheen on magnetic drain plug.",
            "Drive belt showing frayed ribs & glazing, slipping under peak press tonnage.",
            "Clamp cylinder stroke sluggish on return; air pressure normal at 6.5 bar.",
        ]),
    ]

    note_rows = []
    for i in range(1, 2001):
        wo = wo_meta[(i * 3) % len(wo_meta)]
        cat, rec_act, styles = note_templates[i % len(note_templates)]
        raw_note = styles[(i // len(note_templates)) % len(styles)]
        if i % 7 == 0:
            raw_note = f"[{wo['machine_id']}] {raw_note} Logged on {wo['start_date']}."
        elif i % 11 == 0:
            raw_note = f"Shift handover: {raw_note.lower()} priority={wo['priority']}"
        note_rows.append([
            f"N{i:04d}",
            wo["work_order_id"],
            wo["machine_id"],
            raw_note,
            cat,
            rec_act,
        ])

    write_csv("maintenance_notes.csv", [
        "note_id", "work_order_id", "machine_id",
        "technician_notes", "issue_category", "recommended_action"
    ], note_rows)

    return bd_rows


def generate_sensor_data(machines, bd_rows):
    # 50,000 rows: 1,000 timestamps per machine across Jan 2024 - Dec 2026
    bd_dates_by_machine = {}
    for bd in bd_rows:
        bd_dates_by_machine.setdefault(bd[1], []).append(datetime.strptime(bd[2], "%Y-%m-%d").date())

    rows = []
    reading_idx = 1
    total_hours_span = TOTAL_DAYS * 24

    for m_idx, m in enumerate(machines):
        mid = m["machine_id"]
        is_degrading_now = m["machine_status"] == "Under Maintenance" or (m["production_criticality"] == "High" and m_idx % 3 == 0)
        base_temp = 54.0 + (m_idx % 7) * 1.6
        base_vib = 2.0 + (m_idx % 5) * 0.25
        base_press = 165.0 if "Press" in m["machine_type"] or "Hydraulic" in m["machine_type"] else 6.8
        base_curr = 32.0 + (m_idx % 6) * 4.5
        base_rpm = 1480 if "CNC" in m["machine_type"] or "Compressor" in m["machine_type"] else 920
        start_op = max(200.0, float(m["operating_hours"]) - 2800.0)
        bd_dates = bd_dates_by_machine.get(mid, [])

        for k in range(1000):
            frac = k / 999.0
            ts = datetime(2024, 1, 1, 6, 0, 0) + timedelta(hours=round(frac * total_hours_span))
            ts_date = ts.date()

            # Check proximity to historical breakdown event (ramp up 10 days before)
            near_bd = 0.0
            for bd_d in bd_dates:
                diff = (bd_d - ts_date).days
                if 0 <= diff <= 10:
                    near_bd = max(near_bd, (11 - diff) / 11.0)

            # Current tail degradation for high-risk machines in last 30 readings
            tail_deg = 0.0
            if is_degrading_now and k >= 965:
                tail_deg = (k - 965) / 35.0

            # Occasional anomaly without breakdown
            transient = 1.0 if (k in (240, 580, 815) and m_idx % 4 == 0) else 0.0

            temp = round(base_temp + near_bd * 18.0 + tail_deg * 21.0 + transient * 9.5 + RNG.uniform(-1.8, 1.8), 1)
            vib = round(base_vib + near_bd * 3.8 + tail_deg * 4.4 + transient * 1.9 + RNG.uniform(-0.22, 0.25), 2)
            press = round(max(1.0, base_press - near_bd * 14.0 - tail_deg * 12.0 + RNG.uniform(-2.5, 2.5)), 1)
            curr = round(base_curr + near_bd * 11.0 + tail_deg * 13.5 + RNG.uniform(-1.5, 1.6), 1)
            rpm = round(max(0.0, base_rpm - near_bd * 85.0 + RNG.uniform(-18.0, 18.0)), 0)
            op_hrs = round(start_op + frac * 2800.0, 1)

            rows.append([
                f"R{reading_idx:05d}",
                ts.strftime("%Y-%m-%d %H:%M:%S"),
                mid,
                temp,
                vib,
                press,
                curr,
                int(rpm),
                op_hrs,
            ])
            reading_idx += 1

    write_csv("sensor_data.csv", [
        "reading_id", "timestamp", "machine_id", "temperature",
        "vibration", "pressure", "motor_current", "rotational_speed", "operating_hours"
    ], rows)


def generate_spare_parts_usage(parts, part_to_machines):
    # 36 months Jan 2024 - Dec 2026 x 200 parts = 7,200 rows
    months = []
    for y in (2024, 2025, 2026):
        for m in range(1, 13):
            months.append(f"{y}-{m:02d}-01")

    rows = []
    u_idx = 1
    for p_idx, p in enumerate(parts):
        pid = p["part_id"]
        compat = part_to_machines.get(pid, ["M001"])
        is_intermittent = (p_idx % 4 == 0) or (p["criticality"] == "Desirable" and p_idx % 2 == 0)
        base_qty = max(1.5, p["reorder_level"] * 0.45)
        slope = 0.08 if p_idx % 3 == 0 else (0.03 if p_idx % 3 == 1 else -0.01)

        for m_idx, m_date in enumerate(months):
            mid = compat[m_idx % len(compat)]
            seasonal = 1.0 + 0.16 * math.sin((m_idx + p_idx * 0.3) * 0.6)
            if is_intermittent:
                # ~45% zero-demand months for Croston/SBA intermittent pattern validation
                if (m_idx * 5 + p_idx) % 9 in (0, 2, 5, 7):
                    qty = 0
                else:
                    qty = max(1, round(RNG.uniform(1, max(3, p["reorder_level"] * 0.35))))
                pattern = "Intermittent"
            else:
                val = (base_qty + slope * m_idx) * seasonal + RNG.uniform(-1.5, 2.0)
                qty = max(1, round(val))
                pattern = "Continuous"

            reason = "Scheduled PM swap" if m_idx % 2 == 0 else "Line wear & corrective replacement"
            rows.append([
                f"U{u_idx:04d}",
                pid,
                mid,
                m_date,
                qty,
                pattern,
                reason,
            ])
            u_idx += 1

    write_csv("spare_parts_usage.csv", [
        "usage_id", "part_id", "machine_id", "month_date",
        "quantity_used", "demand_pattern", "usage_reason"
    ], rows)


def main():
    ensure_dir(OUT_DIR)
    machines = generate_machines()
    parts = generate_spare_parts()
    parts_by_id = {p["part_id"]: p for p in parts}
    machine_to_parts, part_to_machines = generate_machine_spare_parts(machines, parts)
    _, part_supplier_map = generate_suppliers(parts)
    generate_purchase_orders(parts, part_supplier_map)
    generate_production_schedule(machines)
    bd_rows = generate_work_orders_history_notes_breakdowns(machines, machine_to_parts, parts_by_id)
    generate_sensor_data(machines, bd_rows)
    generate_spare_parts_usage(parts, part_to_machines)
    print(f"Generated 12 coherent automobile OEM CSV datasets in {OUT_DIR}")


if __name__ == "__main__":
    main()
