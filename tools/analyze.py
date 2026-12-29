"""Summarize an AetherVectra CSV using the Python standard library."""
import argparse
import csv
import json
import math
from pathlib import Path

NAMES = ("Quadcopter", "Helicopter", "Rocket", "Airplane", "Airship", "Transport", "Starship")
LEGACY_REQUIRED = {
    "vehicle_id",
    "flight_s",
    "x_m",
    "h_m",
    "vx_m_s",
    "vy_m_s",
    "q_Pa",
    "battery_Wh",
    "impact_down_m_s",
    "recovered_Wh",
    "zero_to_100_s",
}
MODERN_REQUIRED = {
    "time_s",
    "altitude_agl_m",
    "east_m",
    "up_m",
    "south_m",
    "vx_ms",
    "vy_ms",
    "vz_ms",
    "dynamic_Pa",
    "resource_fraction",
    "contact_down_ms",
}


def analyze_modern(reader, path):
    first = last = None
    count = 0
    peak = speed = pressure = 0.0
    for raw in reader:
        if None in raw or None in raw.values():
            raise ValueError(f"Wrong column count on row {reader.line_num}")
        row = {k: float(v) if v else 0.0 for k, v in raw.items()}
        if any(not math.isfinite(v) for v in row.values()):
            raise ValueError(f"Non-finite measurement on row {reader.line_num}")
        if first is None:
            first = row
        if last and row["time_s"] < last["time_s"]:
            raise ValueError(f"Decreasing clock on row {reader.line_num}")
        peak = max(peak, row["up_m"])
        speed = max(speed, math.sqrt(row["vx_ms"] ** 2 + row["vy_ms"] ** 2 + row["vz_ms"] ** 2))
        pressure = max(pressure, row["dynamic_Pa"])
        last = row
        count += 1
    if last is None:
        raise ValueError("No samples")
    stem = path.stem.lower()
    aliases = (
        ("quadcopter", "Quadcopter"), ("quad", "Quadcopter"),
        ("helicopter", "Helicopter"), ("heli", "Helicopter"),
        ("starship", "Starship"), ("star", "Starship"),
        ("rocket", "Rocket"),
        ("airplane", "Airplane"), ("plane", "Airplane"),
        ("airship", "Airship"), ("blimp", "Airship"),
        ("transport", "Transport"), ("cargo", "Transport"),
    )
    vehicle = next((label for key, label in aliases if key in stem), "Unknown")
    return dict(
        format="6dof-36col",
        vehicle=vehicle,
        samples=count,
        elapsed_s=round(last["time_s"], 4),
        sampled_peak_m=round(peak, 4),
        sampled_max_speed_m_s=round(speed, 4),
        sampled_max_q_kPa=round(pressure / 1000.0, 4),
        final_resource=round(last["resource_fraction"], 5),
        contact_down_ms=round(last["contact_down_ms"], 4),
        contact_lateral_ms=round(last.get("contact_lateral_ms", 0.0), 4),
        contact_tilt_deg=round(last.get("contact_tilt_deg", 0.0), 4),
        contact_spin_dps=round(last.get("contact_spin_dps", 0.0), 4),
    )


def analyze(path):
    with path.open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream)
        fields = reader.fieldnames or []
        if len(fields) != len(set(fields)):
            raise ValueError("Duplicate columns in CSV header")
        if MODERN_REQUIRED.issubset(fields):
            return analyze_modern(reader, path)
        if not LEGACY_REQUIRED.issubset(fields):
            raise ValueError("Expected an AetherVectra legacy or 36-column 6-DOF CSV header")
        first = last = None
        count = 0
        peak = speed = pressure = 0.0
        for raw in reader:
            if None in raw or None in raw.values():
                raise ValueError(f"Wrong column count on row {reader.line_num}")
            row = {k: float(v) if v else None for k, v in raw.items()}
            if any(v is not None and not math.isfinite(v) for v in row.values()):
                raise ValueError(f"Non-finite measurement on row {reader.line_num}")
            for k in ("flight_s", "x_m", "h_m", "vx_m_s", "vy_m_s", "q_Pa", "vehicle_id"):
                if row[k] is None:
                    raise ValueError(f"Missing {k} on row {reader.line_num}")
            if first is None:
                first = row
                if row["vehicle_id"] not in range(len(NAMES)):
                    raise ValueError("Unknown vehicle")
            if first["vehicle_id"] != row["vehicle_id"]:
                raise ValueError("Mixed vehicle identifiers")
            if last and row["flight_s"] <= last["flight_s"]:
                raise ValueError(f"Non-increasing clock on row {reader.line_num}")
            peak = max(peak, row["h_m"])
            speed = max(speed, math.hypot(row["vx_m_s"], row["vy_m_s"]))
            pressure = max(pressure, row["q_Pa"])
            last = row
            count += 1
    if last is None:
        raise ValueError("No samples")
    result = dict(
        format="legacy",
        vehicle=NAMES[int(first["vehicle_id"])],
        samples=count,
        elapsed_s=last["flight_s"],
        final_x_m=last["x_m"],
        sampled_peak_m=peak,
        sampled_max_speed_m_s=round(speed, 4),
        sampled_max_q_kPa=round(pressure / 1000, 4),
    )
    if first["battery_Wh"] is not None and last["battery_Wh"] is not None:
        result["net_battery_used_Wh"] = round(first["battery_Wh"] - last["battery_Wh"], 5)
    for k in (
        "impact_down_m_s",
        "impact_across_m_s",
        "impact_tilt_deg",
        "impact_rate_deg_s",
        "zero_to_100_s",
        "recovered_Wh",
    ):
        if last.get(k) is not None:
            result[k] = last[k]
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv", nargs="+", type=Path)
    args = parser.parse_args()
    try:
        print(json.dumps([analyze(path) for path in args.csv], indent=2, allow_nan=False))
    except (OSError, ValueError, csv.Error) as exc:
        parser.error(str(exc))

