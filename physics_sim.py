#!/usr/bin/env python3
"""AetherVectra 3D — zero-dependency Python 6-DOF flight & orbital simulation engine.

Matches flight.ts SI equations across all 7 vehicles:
  0 Quadcopter   1 Helicopter   2 Rocket   3 Airplane
  4 Airship      5 Transport    6 Starship (+ Velocity Verlet LEO satellite)

World frame: +X east, +Y up, -Z north. Body-to-world quaternion (x, y, z, w).
"""
from __future__ import annotations

import argparse
import csv
import json
import math
import sys
from dataclasses import dataclass, field
from pathlib import Path

DT = 1.0 / 240.0
G0 = 9.80665
RAD = math.pi / 180.0
TAU = math.pi * 2.0
MU_EARTH = 3.986004418e14
R_EARTH = 6371000.0
WATER = -8.0
RUNWAY_X = 126.0
RUNWAY_START_Z = 350.0
STARSHIP_X = -118.0
STARSHIP_Z = -86.0

NAMES = (
    "Quadcopter",
    "Helicopter",
    "Rocket",
    "Airplane",
    "Airship",
    "Transport",
    "Starship",
)

LIMITS = (
    (2.0, 2.5, 16.0, 65.0),
    (2.2, 3.0, 12.0, 35.0),
    (7.0, 9.0, 23.0, 40.0),
    (5.2, 52.0, 18.0, 38.0),
    (3.4, 9.0, 18.0, 28.0),
    (5.8, 66.0, 15.0, 30.0),
    (6.0, 5.0, 15.0, 30.0),
)

ROTOR_MIX = (
    (-1.0, -1.0, 1.0),
    (1.0, -1.0, -1.0),
    (1.0, 1.0, 1.0),
    (-1.0, 1.0, -1.0),
)

STAGES = (
    {"dry": 4200.0, "prop": 12000.0, "thrust": 350000.0, "ve": 1450.0},
    {"dry": 1188.0, "prop": 3600.0, "thrust": 98000.0, "ve": 1600.0},
)

STAR_STAGES = (
    {"dry": 18000.0, "prop": 68000.0, "thrust": 2600000.0, "ve": 1900.0},
    {"dry": 14000.0, "prop": 28000.0, "thrust": 780000.0, "ve": 2100.0},
)

PLANE_SPEC = {
    "dry_mass": 680.0,
    "max_fuel": 80.0,
    "wing_area": 12.2,
    "aspect": 8.5,
    "max_thrust": 3450.0,
    "max_power": 145000.0,
    "cd0": 0.032,
    "cl0": 0.34,
    "stall_rad": 0.28,
    "cruise_speed": 48.0,
    "takeoff_speed": 22.0,
    "climb_alt": 90.0,
    "inertia": (980.0, 1450.0, 760.0),
    "ctrl_scale": (1800.0, 1150.0, 2100.0),
    "fuel_burn": 0.0085,
}

TRANSPORT_SPEC = {
    "dry_mass": 9400.0,
    "max_fuel": 420.0,
    "wing_area": 46.0,
    "aspect": 11.3,
    "max_thrust": 44000.0,
    "max_power": 2600000.0,
    "cd0": 0.028,
    "cl0": 0.38,
    "stall_rad": 0.27,
    "cruise_speed": 76.0,
    "takeoff_speed": 33.0,
    "climb_alt": 165.0,
    "inertia": (48000.0, 62000.0, 32000.0),
    "ctrl_scale": (44000.0, 34000.0, 58000.0),
    "fuel_burn": 0.048,
}

CSV_COLUMNS = (
    "time_s",
    "altitude_agl_m",
    "east_m",
    "up_m",
    "south_m",
    "vx_ms",
    "vy_ms",
    "vz_ms",
    "heading_deg",
    "tilt_deg",
    "omega_x",
    "omega_y",
    "omega_z",
    "quat_x",
    "quat_y",
    "quat_z",
    "quat_w",
    "throttle",
    "pitch",
    "roll",
    "yaw",
    "thrust_N",
    "drag_N",
    "mass_kg",
    "dynamic_Pa",
    "resource_fraction",
    "wind_x",
    "wind_z",
    "stage",
    "airspeed_ms",
    "pitch_deg",
    "bank_deg",
    "contact_down_ms",
    "contact_lateral_ms",
    "contact_tilt_deg",
    "contact_spin_dps",
)


def clamp(x: float, a: float = 0.0, b: float = 1.0) -> float:
    return a if x < a else b if x > b else x


def smooth(a: float, b: float, x: float) -> float:
    k = clamp((x - a) / (b - a))
    return k * k * (3.0 - 2.0 * k)


def density(h: float) -> float:
    return 1.225 * math.exp(-max(0.0, h) / 8500.0)


def gravity(h: float) -> float:
    return G0 * (R_EARTH / (R_EARTH + max(h, 0.0))) ** 2


def atmosphere(h: float) -> tuple[float, float, float]:
    """1976 U.S. Standard Atmosphere: (temperature_K, pressure_Pa, speed_of_sound_m_s)."""
    z = max(0.0, h)
    if z <= 11000.0:
        t = 288.15 - 0.0065 * z
        p = 101325.0 * (t / 288.15) ** 5.255877
    elif z <= 20000.0:
        t = 216.65
        p = 22632.06 * math.exp(-G0 * (z - 11000.0) / (287.05287 * t))
    elif z <= 32000.0:
        t = 216.65 + 0.001 * (z - 20000.0)
        p = 5474.889 * (t / 216.65) ** -34.163195
    elif z <= 47000.0:
        t = 228.65 + 0.0028 * (z - 32000.0)
        p = 868.0187 * (t / 228.65) ** -12.20114
    else:
        t = 270.65 - 0.0028 * min(z - 47000.0, 24000.0)
        p = max(0.01, 110.9063 * math.exp(-G0 * (z - 47000.0) / (287.05287 * 240.0)))
    a = math.sqrt(1.4 * 287.05287 * max(180.0, t))
    return t, p, a


def approach(a: float, b: float, r: float) -> float:
    return a + (b - a) * (1.0 - math.exp(-DT / r))


def _u32(val: int) -> int:
    return val & 0xFFFFFFFF


def _imul(a: int, b: int) -> int:
    return _u32(a * b)


def _hash(x: int, z: int) -> float:
    i = _u32(_imul(x, 1779033703) ^ _imul(z, 1597334677))
    i = _imul(i ^ (i >> 16), 2246822519)
    return _u32(i ^ (i >> 13)) / 4294967296.0


def noise(x: float, z: float) -> float:
    a = math.floor(x)
    b = math.floor(z)
    u = smooth(0.0, 1.0, x - a)
    v = smooth(0.0, 1.0, z - b)
    n00 = _hash(a, b)
    n10 = _hash(a + 1, b)
    n01 = _hash(a, b + 1)
    n11 = _hash(a + 1, b + 1)
    return (n00 * (1.0 - u) + n10 * u) * (1.0 - v) + (n01 * (1.0 - u) + n11 * u) * v


def terrain(x: float, z: float) -> float:
    d = math.hypot(x, z)
    if d < 170.0:
        return 0.0
    rx = abs(x - RUNWAY_X)
    rz = abs(z)
    if rx < 44.0 and rz < 515.0:
        return 0.0
    valley = smooth(170.0, 650.0, d)
    ridge = smooth(470.0, 2200.0, d)
    valley_floor = (noise(x / 360.0, z / 360.0) * 70.0 - 29.0) * valley
    peaks = (
        abs(noise(x / 1010.0 + 39.0, z / 1010.0) - 0.5) * 1420.0
        + noise(x / 497.0, z / 497.0) * 294.0
        + noise(x / 202.0, z / 202.0) * 152.0
        + noise(x / 87.0, z / 87.0) * 62.0
        + noise(x / 42.0, z / 42.0) * 28.0
    )
    raw = valley_floor + 0.426 * ridge * peaks
    rw_mask = max(smooth(44.0, 155.0, rx), smooth(515.0, 660.0, rz))
    return raw * rw_mask


def floor_height(x: float, z: float) -> float:
    return max(terrain(x, z), WATER)


def slope_normal(x: float, z: float) -> tuple[float, float, float]:
    nx = floor_height(x - 0.5, z) - floor_height(x + 0.5, z)
    ny = 1.0
    nz = floor_height(x, z - 0.5) - floor_height(x, z + 0.5)
    inv = 1.0 / math.sqrt(nx * nx + ny * ny + nz * nz)
    return nx * inv, ny * inv, nz * inv


# Lightweight 3D vector & quaternion helpers (zero external deps, fast in CPython 3.11)
Vec = tuple[float, float, float]
Quat = tuple[float, float, float, float]  # x, y, z, w


def vdot(a: Vec, b: Vec) -> float:
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def vcross(a: Vec, b: Vec) -> Vec:
    return (
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    )


def vlen(a: Vec) -> float:
    return math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2])


def vnorm(a: Vec) -> Vec:
    l = vlen(a)
    if l < 1e-12:
        return (0.0, 0.0, 0.0)
    return (a[0] / l, a[1] / l, a[2] / l)


def vclamp_len(a: Vec, max_len: float) -> Vec:
    l = vlen(a)
    if l > max_len and l > 1e-12:
        s = max_len / l
        return (a[0] * s, a[1] * s, a[2] * s)
    return a


def qnorm(q: Quat) -> Quat:
    l = math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3])
    if l < 1e-12:
        return (0.0, 0.0, 0.0, 1.0)
    return (q[0] / l, q[1] / l, q[2] / l, q[3] / l)


def qmul(a: Quat, b: Quat) -> Quat:
    ax, ay, az, aw = a
    bx, by, bz, bw = b
    return (
        ax * bw + aw * bx + ay * bz - az * by,
        ay * bw + aw * by + az * bx - ax * bz,
        az * bw + aw * bz + ax * by - ay * bx,
        aw * bw - ax * bx - ay * by - az * bz,
    )


def qinv(q: Quat) -> Quat:
    return (-q[0], -q[1], -q[2], q[3])


def qrot(v: Vec, q: Quat) -> Vec:
    vx, vy, vz = v
    qx, qy, qz, qw = q
    ix = qw * vx + qy * vz - qz * vy
    iy = qw * vy + qz * vx - qx * vz
    iz = qw * vz + qx * vy - qy * vx
    iw = -qx * vx - qy * vy - qz * vz
    return (
        ix * qw + iw * -qx + iy * -qz - iz * -qy,
        iy * qw + iw * -qy + iz * -qx - ix * -qz,
        iz * qw + iw * -qz + ix * -qy - iy * -qx,
    )


def q_axis_angle(axis: Vec, angle: float) -> Quat:
    half = angle * 0.5
    s = math.sin(half)
    return (axis[0] * s, axis[1] * s, axis[2] * s, math.cos(half))


def rot_y(v: Vec, angle: float) -> Vec:
    c = math.cos(angle)
    s = math.sin(angle)
    return (v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c)


@dataclass
class Impact:
    down: float
    lateral: float
    tilt: float
    rotation: float
    safe: bool
    water: bool
    reason: str


@dataclass
class SatelliteState:
    r: Vec
    rv: Vec
    alt: float
    speed: float
    apoapsis: float
    periapsis: float
    ecc: float
    period: float
    solar: float = 0.0


@dataclass
class Sim:
    craft: int
    wind_enabled: bool = False
    p: Vec = (0.0, 0.0, 0.0)
    v: Vec = (0.0, 0.0, 0.0)
    q: Quat = (0.0, 0.0, 0.0, 1.0)
    w: Vec = (0.0, 0.0, 0.0)
    wind: Vec = (0.0, 0.0, 0.0)
    air: Vec = (0.0, 0.0, 0.0)
    thrust: Vec = (0.0, 0.0, 0.0)
    drag: Vec = (0.0, 0.0, 0.0)
    moment: Vec = (0.0, 0.0, 0.0)
    inertia: Vec = (1.0, 1.0, 1.0)
    time: float = 0.0
    elapsed: float = 0.0
    peak: float = 0.0
    max_speed: float = 0.0
    max_q: float = 0.0
    max_mach: float = 0.0
    airborne: bool = False
    rolling: bool = False
    impact: Impact | None = None
    throttle: float = 0.0
    inputs: tuple[float, float, float] = (0.0, 0.0, 0.0)
    auto: str = "off"
    target: float = 0.0
    reference: Vec = (0.0, 0.0, 0.0)
    power: float = 0.0
    motors: list[float] = field(default_factory=lambda: [0.0, 0.0, 0.0, 0.0])
    battery: float = 28.0
    hold: float | None = None
    integral: float = 0.0
    engine: bool = True
    rpm: float = 0.0
    collective: float = 0.0
    fuel: float = 50.0
    disc: tuple[float, float, float] = (0.0, 0.0, 0.0)
    tail: float = 0.0
    stage: int = 0
    prop: list[float] = field(default_factory=lambda: [STAGES[0]["prop"], STAGES[1]["prop"]])
    gas: float = 12.0
    automatic: bool = False
    gimbal: Vec = (0.0, 0.0, 0.0)
    chute: bool = False
    drogue: float = 0.0
    main: float = 0.0
    flaps: bool = False
    flap_angle: float = 0.0
    brakes: bool = False
    aoa: float = 0.0
    lift_force: float = 0.0
    buoyancy: float = 0.0
    belly_flop: bool = False
    flipping: bool = False
    landing_burn: bool = False
    heating: float = 0.0
    satellite: SatelliteState | None = None
    events: list[tuple[float, str]] = field(default_factory=list)

    def __post_init__(self) -> None:
        if self.craft == 3:
            self.fuel = PLANE_SPEC["max_fuel"]
            self.p = (RUNWAY_X, 0.0, RUNWAY_START_Z)
        elif self.craft == 4:
            self.battery = 10000.0
        elif self.craft == 5:
            self.fuel = TRANSPORT_SPEC["max_fuel"]
            self.p = (RUNWAY_X, 0.0, RUNWAY_START_Z)
        elif self.craft == 6:
            self.prop = [STAR_STAGES[0]["prop"], STAR_STAGES[1]["prop"]]
            self.gas = 100.0
            self.p = (STARSHIP_X, 0.0, STARSHIP_Z)

    @property
    def is_fixed_wing(self) -> bool:
        return self.craft in (3, 5)

    @property
    def is_rocket(self) -> bool:
        return self.craft in (2, 6)

    @property
    def stage_specs(self):
        return STAR_STAGES if self.craft == 6 else STAGES

    @property
    def mass(self) -> float:
        if self.craft == 0:
            return 2.0
        if self.craft == 1:
            return 1150.0 + self.fuel
        if self.craft == 3:
            return PLANE_SPEC["dry_mass"] + self.fuel
        if self.craft == 4:
            return 1850.0
        if self.craft == 5:
            return TRANSPORT_SPEC["dry_mass"] + self.fuel
        sp = self.stage_specs
        return sp[1]["dry"] + self.prop[1] + self.gas + (sp[0]["dry"] + self.prop[0] if self.stage == 0 else 0.0)

    @property
    def altitude(self) -> float:
        return max(0.0, self.p[1] - floor_height(self.p[0], self.p[2]))

    @property
    def resource(self) -> float:
        if self.craft == 0:
            return self.battery / 28.0
        if self.craft == 4:
            return self.battery / 10000.0
        if self.craft == 1:
            return self.fuel / 50.0
        if self.craft == 3:
            return self.fuel / PLANE_SPEC["max_fuel"]
        if self.craft == 5:
            return self.fuel / TRANSPORT_SPEC["max_fuel"]
        return self.prop[self.stage] / self.stage_specs[self.stage]["prop"]

    @property
    def heading(self) -> float:
        f = qrot((0.0, 0.0, -1.0), self.q)
        return math.atan2(f[0], -f[2])

    @property
    def attitude(self) -> tuple[float, float]:
        lu = qrot((0.0, 1.0, 0.0), qinv(self.q))
        return math.asin(clamp(-lu[2], -1.0, 1.0)), math.atan2(-lu[0], lu[1])

    @property
    def tilt_deg(self) -> float:
        return math.acos(clamp(qrot((0.0, 1.0, 0.0), self.q)[1], -1.0, 1.0)) / RAD

    @property
    def pressure(self) -> float:
        return 0.5 * density(self.p[1]) * vdot(self.air, self.air)

    @property
    def airspeed(self) -> float:
        return vlen(self.air)

    @property
    def mach(self) -> float:
        return self.airspeed / max(1.0, atmosphere(self.p[1])[2])

    def note(self, text: str) -> None:
        self.events.append((round(self.time, 3), text))

    def action(self) -> None:
        if self.impact:
            return
        if self.is_rocket:
            if not self.airborne:
                self.throttle = 1.0
                self.automatic = True
                self.note("Orbital test launch" if self.craft == 6 else "Automatic launch")
            elif not self.chute:
                self.automatic = not self.automatic
            return
        if self.resource <= 0.0:
            return
        self.engine = True
        self.brakes = False
        self.integral = 0.0
        self.hold = None
        if self.auto in ("land", "climb"):
            self.auto = "off"
            return
        self.reference = self.p
        if not self.airborne:
            self.auto = "climb"
            if self.is_fixed_wing:
                spec = PLANE_SPEC if self.craft == 3 else TRANSPORT_SPEC
                self.target = self.p[1] + spec["climb_alt"]
                self.flaps = True
                self.note("Takeoff roll")
            else:
                self.target = self.p[1] + (5.0 if self.craft == 0 else 18.0 if self.craft == 4 else 12.0)
        elif self.auto == "hold":
            self.auto = "land"
            if self.is_fixed_wing:
                self.flaps = True
                self.note("Landing approach")
        else:
            self.auto = "hold"
            self.target = self.p[1]

    def ground_boost(self) -> float:
        t = clamp(1.0 - self.altitude / 8.0)
        return 1.0 + 0.14 * t * t

    def control(self, a: tuple[float, float, float], angle: float, kp: float, kd: float, yaw_rate: float) -> Vec:
        pitch, roll, yaw = a
        goal = vnorm((math.tan(roll * angle), 1.0, -math.tan(pitch * angle)))
        goal = rot_y(goal, -self.heading)
        goal = qrot(goal, qinv(self.q))
        err = vcross((0.0, 1.0, 0.0), goal)
        if goal[1] < -0.999 and vlen(err) < 0.001:
            err = (1.0, err[1], err[2])
        return (
            err[0] * kp - self.w[0] * kd,
            (-yaw * yaw_rate - self.w[1]) * kd,
            err[2] * kp - self.w[2] * kd,
        )

    def projected_area(self, axial: float, cross: float) -> float:
        sq = vdot(self.air, self.air)
        if sq < 1e-12:
            return axial
        y = vdot(qrot((0.0, 1.0, 0.0), self.q), self.air)
        return cross + (axial - cross) * clamp((y * y) / sq)

    def separate(self) -> bool:
        if not self.is_rocket or self.stage or self.impact:
            return False
        min_alt = 40.0 if self.craft == 6 else 20.0
        if not self.airborne or self.altitude < min_alt:
            return False
        sp = self.stage_specs
        mass = self.mass
        mb = sp[0]["dry"] + self.prop[0]
        axis = qrot((0.0, 1.0, 0.0), self.q)
        offset = 16.0 if self.craft == 6 else 7.0
        sep_speed = 4.2 if self.craft == 6 else 3.0
        self.p = (self.p[0] + axis[0] * offset * 2, self.p[1] + axis[1] * offset * 2, self.p[2] + axis[2] * offset * 2)
        dv = sep_speed * mb / mass
        self.v = (self.v[0] + axis[0] * dv, self.v[1] + axis[1] * dv, self.v[2] + axis[2] * dv)
        self.stage = 1
        self.gimbal = (0.0, 0.0, 0.0)
        self.throttle = 0.92 if self.craft == 6 else 1.0
        self.note("Hot-stage separation" if self.craft == 6 else "Booster released · stage 2 ignition")
        return True

    def deploy_satellite(self) -> bool:
        if not self.is_rocket or self.satellite or not self.stage or self.altitude < 2000.0:
            return False
        orbit_alt = max(self.p[1], 180000.0)
        r0 = R_EARTH + orbit_alt
        v_circ = math.sqrt(MU_EARTH / r0)
        r_vec = (0.0, r0, 0.0)
        rv_vec = (v_circ * 1.008, clamp(self.v[1] * 0.15, -40.0, 80.0), 0.0)
        sat = SatelliteState(r=r_vec, rv=rv_vec, alt=orbit_alt, speed=0.0, apoapsis=0.0, periapsis=0.0, ecc=0.0, period=0.0)
        self._update_sat_elements(sat)
        self.satellite = sat
        self.note(f"Satellite deployed · LEO {orbit_alt / 1000.0:.1f} km")
        return True

    def _update_sat_elements(self, sat: SatelliteState) -> None:
        r_mag = vlen(sat.r)
        sat.alt = max(0.0, r_mag - R_EARTH)
        sat.speed = vlen(sat.rv)
        eps = 0.5 * sat.speed * sat.speed - MU_EARTH / r_mag
        a_semi = -MU_EARTH / (2.0 * eps)
        h_vec = vcross(sat.r, sat.rv)
        sat.ecc = math.sqrt(max(0.0, 1.0 + (2.0 * eps * vdot(h_vec, h_vec)) / (MU_EARTH * MU_EARTH)))
        sat.periapsis = a_semi * (1.0 - sat.ecc) - R_EARTH
        sat.apoapsis = a_semi * (1.0 + sat.ecc) - R_EARTH
        sat.period = TAU * math.sqrt(max(1.0, (a_semi ** 3) / MU_EARTH))

    def recovery_block(self) -> str:
        if self.craft == 6:
            return "Starship uses propulsive landing"
        if not self.airborne or not self.stage or self.v[1] >= 0.0:
            return "wait"
        alt = self.altitude
        if alt < 100.0 or alt > 8000.0 or self.pressure > 16000.0:
            return "wait"
        return ""

    def deploy_chute(self) -> bool:
        if self.craft != 2 or self.impact or self.chute or self.recovery_block():
            return False
        self.throttle = 0.0
        self.automatic = False
        self.chute = True
        self.note("Drogue opening")
        return True

    def director(self, g: float, sigma: float) -> tuple[float, float, float]:
        if self.auto == "off":
            return (0.0, 0.0, 0.0)
        if self.is_fixed_wing:
            spec = PLANE_SPEC if self.craft == 3 else TRANSPORT_SPEC
            v_loc = qrot(self.air, qinv(self.q))
            fwd = max(0.0, -v_loc[2])
            pitch, bank = self.attitude
            sn = math.sin(self.heading)
            cs = math.cos(self.heading)
            ahead = max(
                floor_height(self.p[0], self.p[2]),
                floor_height(self.p[0] + sn * (fwd * 1.6 + 80.0), self.p[2] - cs * (fwd * 1.6 + 80.0)),
                floor_height(self.p[0] + sn * (fwd * 3.4 + 160.0), self.p[2] - cs * (fwd * 3.4 + 160.0)),
            )
            hdg_home = math.atan2(RUNWAY_X - self.p[0], self.p[2])
            err_home = math.atan2(math.sin(hdg_home - self.heading), math.cos(hdg_home - self.heading))
            dist_home = math.hypot(self.p[0] - RUNWAY_X, self.p[2])
            alt_err = max(self.target, ahead + 75.0) - self.p[1]
            if self.auto == "climb":
                self.throttle = 0.96
                self.brakes = False
                self.flaps = (not self.airborne) or self.altitude < 28.0 or fwd < spec["takeoff_speed"] * 1.45
                hdg_err = math.atan2(math.sin(-self.heading), math.cos(-self.heading))
                turn = clamp(err_home * 1.15, -0.7, 0.7) if (self.airborne and dist_home > 620.0) else 0.0
                roll_cmd = clamp((turn - bank) * 2.4 + self.w[2] * 0.6, -0.82, 0.82)
                yaw_cmd = clamp(turn * 0.35 + err_home * 0.3 if (self.airborne and dist_home > 620.0) else hdg_err * 1.4, -0.5, 0.5)
                if not self.airborne:
                    pg = 0.165 if fwd > spec["takeoff_speed"] * 0.8 else 0.0
                    return (clamp(-(pg - pitch) * 3.5, -0.8, 0.3), 0.0, yaw_cmd)
                if self.p[1] >= self.target - 3.0:
                    self.auto = "hold"
                    self.flaps = False
                pg = clamp(0.11 + alt_err * 0.0028, -0.05, 0.21)
                return (clamp(-(pg - pitch) * 2.8, -0.85, 0.85), roll_cmd, yaw_cmd)
            if self.auto == "hold":
                self.flaps = False
                turn = clamp(err_home * 1.05, -0.68, 0.68) if dist_home > 560.0 else 0.0
                roll_cmd = clamp((turn - bank) * 2.3 + self.w[2] * 0.6, -0.82, 0.82)
                yaw_cmd = clamp(turn * 0.35 + (err_home * 0.25 if dist_home > 560.0 else 0.0), -0.45, 0.45)
                self.throttle = clamp(0.56 + (spec["cruise_speed"] - fwd) * 0.025, 0.25, 0.98)
                vy_goal = clamp(alt_err * 0.18, -4.5, 7.5)
                pg = clamp(0.02 + (vy_goal - self.v[1]) * 0.048, -0.14, 0.22)
                return (clamp(-(pg - pitch) * 2.6, -0.75, 0.75), roll_cmd, yaw_cmd)
            # Approach / flare
            self.flaps = True
            x_err = self.p[0] - RUNWAY_X
            aim_x = RUNWAY_X
            aim_z = min(self.p[2] + 280.0, 120.0)
            hdg_loc = math.atan2(aim_x - self.p[0], -(aim_z - self.p[2]))
            hdg_err = math.atan2(math.sin(hdg_loc - self.heading), math.cos(hdg_loc - self.heading))
            target_bank = clamp(hdg_err * 1.1, -0.42, 0.42) * smooth(8.0, 22.0, self.altitude)
            roll_cmd = clamp((target_bank - bank) * 3.0 + self.w[2] * 0.72, -0.86, 0.86)
            yaw_cmd = clamp(hdg_err * 0.35 - self.w[1] * 0.35, -0.45, 0.45)
            flare = abs(x_err) < 85.0 and self.altitude < 10.0
            self.throttle = clamp((0.04 if flare else 0.22) + (spec["takeoff_speed"] * 1.05 - fwd) * 0.04, 0.0, 0.72)
            vy_goal = -0.9 if flare else -clamp(self.altitude * 0.14, 1.8, 3.8)
            pg = clamp((0.07 if flare else 0.01) + (vy_goal - self.v[1]) * 0.07, -0.1, 0.16)
            return (clamp(-(pg - pitch) * 3.2, -0.85, 0.85), roll_cmd, yaw_cmd)
        if self.craft == 4:
            if self.auto == "climb" and self.p[1] >= self.target - 0.35:
                self.auto = "hold"
            spd = -clamp(self.altitude * 0.42, 0.5, 2.2) if self.auto == "land" else clamp((self.target - self.p[1]) * 0.9, -2.2, 3.2)
            self.throttle = clamp(0.5 + spd * 0.14)
            cx = (self.reference[0] - self.p[0]) * 0.16 - self.v[0] * 0.58
            cz = (self.reference[2] - self.p[2]) * 0.16 - self.v[2] * 0.58
            loc = rot_y((cx, 0.0, cz), self.heading)
            return (clamp(-loc[2] * 0.12, -0.65, 0.65), clamp(loc[0] * 0.12, -0.5, 0.5), 0.0)
        heli = self.craft == 1
        if not self.airborne and heli and self.rpm < 0.95:
            self.throttle = 0.0
            return (0.0, 0.0, 0.0)
        if self.auto == "climb" and self.p[1] >= self.target - 0.18:
            self.auto = "hold"
        if self.auto == "land":
            spd = -clamp(self.altitude * 0.56, 0.48, 2.0 if heli else 1.55)
        else:
            spd = clamp((self.target - self.p[1]) * 1.4, -2.0, 3.2 if heli else 2.5)
        if heli:
            a_cmd = clamp(1.9 * (spd - self.v[1]), -4.0, 4.0)
            lift_axis = qrot(vnorm((self.disc[0], 1.0, self.disc[2])), self.q)
            self.throttle = clamp(
                (self.mass * (g + a_cmd))
                / (21500.0 * sigma * self.ground_boost() * max(0.5, self.rpm * self.rpm) * max(0.7, lift_axis[1]))
                - 0.017 * max(0.0, -self.v[1])
            )
        else:
            self.throttle = 0.5 if abs(spd) < 0.07 else (0.54 + 0.46 * spd / 6.0 if spd > 0 else 0.46 + 0.44 * spd / 3.5)
        m = self.mass
        kp_p, kd_p, div = (0.18, 0.86, 0.41) if heli else (0.58, 1.65, 0.6)
        corr = (
            (self.reference[0] - self.p[0]) * kp_p - self.v[0] * kd_p - self.drag[0] / m,
            0.0,
            (self.reference[2] - self.p[2]) * kp_p - self.v[2] * kd_p - self.drag[2] / m,
        )
        loc = rot_y(corr, self.heading)
        s = 1.0 / (g * div)
        return (clamp(-loc[2] * s, -0.62, 0.62), clamp(loc[0] * s, -0.62, 0.62), 0.0)

    def _quad(self, a: tuple[float, float, float], g: float, sigma: float) -> float:
        self.inertia = (0.048, 0.074, 0.048)
        total = 0.0
        if self.throttle > 0.02 and self.battery > 0.0:
            u = self.throttle
            center = 0.46 <= u <= 0.54
            if center:
                if self.hold is None:
                    self.hold = self.p[1]
            else:
                self.hold = None
                self.integral = 0.0
            e = (self.p[1] if self.hold is None else self.hold) - self.p[1]
            if center and self.airborne:
                self.integral = clamp(self.integral + e * DT, -1.0, 1.0)
            spd = 6.0 * (u - 0.54) / 0.46 if u > 0.54 else 3.5 * (u - 0.46) / 0.44
            acc = (5.0 * e + 0.72 * self.integral - 4.1 * self.v[1]) if center else 2.8 * (spd - self.v[1])
            up_y = max(0.55, qrot((0.0, 1.0, 0.0), self.q)[1])
            total = self.mass * max(0.0, g + acc) / up_y
            if not self.airborne and u <= 0.54:
                total = 0.0
        else:
            self.hold = None
            self.integral = 0.0
        req = self.control(a, 0.6, 106.0, 17.0, 2.3)
        rx = req[0] * self.inertia[0]
        ry = req[1] * self.inertia[1]
        rz = req[2] * self.inertia[2]
        cap = 11.5 * sigma
        arm = 0.18
        reaction = 0.028
        offsets = [((-z * rx) / arm + (x * rz) / arm + (d * ry) / reaction) * 0.25 for x, z, d in ROTOR_MIX]
        lo, hi = min(offsets), max(offsets)
        scale = min(1.0, cap / max(1e-9, hi - lo)) if total > 0.0 else 0.0
        base = clamp(total * 0.25, -lo * scale, cap - hi * scale)
        watts = 8.0
        tx = ty = tz = mx = my = mz = 0.0
        for i, (x, z, d) in enumerate(ROTOR_MIX):
            desired = math.sqrt(clamp((base + offsets[i] * scale) / max(1e-12, cap)))
            r = approach(self.motors[i], desired, 0.045)
            self.motors[i] = r
            f = cap * r * r
            ty += f
            mx -= arm * z * f
            mz += arm * x * f
            my += d * reaction * f
            watts += 185.0 * sigma * (r ** 3)
        self.power = watts if (self.battery > 0.0 and self.throttle > 0.02) else 0.0
        self.battery = max(0.0, self.battery - self.power * DT / 3600.0)
        if self.battery <= 0.0 and self.power > 0.0:
            self.throttle = 0.0
            self.auto = "off"
            self.note("Battery empty")
        self.thrust = (tx, ty, tz)
        damp = -0.18 * sigma
        self.moment = (
            mx + self.w[0] * self.inertia[0] * damp,
            my + self.w[1] * self.inertia[1] * damp,
            mz + self.w[2] * self.inertia[2] * damp,
        )
        return 0.11

    def _helicopter(self, a: tuple[float, float, float], sigma: float) -> float:
        self.inertia = (1850.0, 2300.0, 1230.0)
        r = self.rpm
        omega = 40.0 * r
        boost = self.ground_boost()
        self.collective = approach(self.collective, self.throttle, 0.16)
        axis = vnorm((self.disc[0], 1.0, self.disc[2]))
        axial = vdot(self.air, qrot(axis, self.q))
        lift = 21500.0 * sigma * r * r * (self.collective + clamp(-axial * 0.017, 0.0, 0.32)) * boost
        induced = (1.12 * lift * math.sqrt(lift / max(1e-9, 2.0 * 1.225 * sigma * 80.0))) / boost
        load = (28000.0 * sigma * (r ** 3) + induced + lift * axial * (0.85 if axial < 0 else 1.0)) / max(omega, 0.5)
        eng_t = clamp(load + 11800.0 * (1.0 - r), 0.0, min(7300.0, 280000.0 / max(1.0, omega))) if (self.engine and self.fuel > 0.0) else 0.0
        self.rpm = max(0.0, r + DT * (eng_t - load - max(0.0, r - 1.08) * 65000.0) / (40.0 * 550.0))
        self.power = eng_t * omega
        if self.engine:
            self.fuel = max(0.0, self.fuel - DT * (0.0012 + self.power * 8e-8))
            if self.fuel <= 0.0:
                self.engine = False
                self.auto = "off"
                self.note("Fuel empty · rotor coasting")
            if r < 0.95 and self.rpm >= 0.95:
                self.note("Rotor ready")
        acc = self.control(a, 0.41, 4.6, 3.05, 1.3)
        factor = max(lift * 1.45, 1000.0)
        dx = approach(self.disc[0], clamp(-acc[2] * 1230.0 / factor, -0.14, 0.14), 0.15)
        dz = approach(self.disc[2], clamp(acc[0] * 1850.0 / factor, -0.14, 0.14), 0.15)
        self.disc = (dx, 0.0, dz)
        tn = vnorm((dx, 1.0, dz))
        self.thrust = (tn[0] * lift, tn[1] * lift, tn[2] * lift)
        mx, _, mz = vcross((0.0, 1.45, 0.0), self.thrust)
        self.tail = clamp((eng_t + acc[1] * 2300.0) / 5.5, -1450.0 * r * r, 1450.0 * r * r)
        my = 5.5 * self.tail - eng_t
        damp = -0.12 * sigma
        self.moment = (
            mx + self.w[0] * self.inertia[0] * damp,
            my + self.w[1] * self.inertia[1] * damp,
            mz + self.w[2] * self.inertia[2] * damp,
        )
        return self.projected_area(2.3, 1.65)

    def _rocket(self, a: tuple[float, float, float], sigma: float) -> float:
        if self.chute or self.prop[self.stage] <= 0.0:
            self.throttle = 0.0
        k = self.stage
        spec = STAGES[k]
        used = min(self.prop[k], 0.0 if self.chute else (self.throttle * spec["thrust"] * DT) / spec["ve"])
        thrust_mag = (used * spec["ve"]) / DT
        self.prop[k] = max(0.0, self.prop[k] - used)
        if used > 0.0 and self.prop[k] <= 0.0:
            self.throttle = 0.0
            self.note("Upper burnout · coasting" if k else "Booster burnout")
        arm = 3.5 if k else 8.0
        j = self.mass * (6.0 if k else 31.0)
        self.inertia = (j, self.mass * (0.62 if k else 1.12), j)
        c = self.control(a, 0.38, 2.3, 2.65, 0.9)
        demand = (
            clamp(c[0], -0.65, 0.65) * self.inertia[0],
            clamp(c[1], -0.65, 0.65) * self.inertia[1],
            clamp(c[2], -0.65, 0.65) * self.inertia[2],
        )
        target = vclamp_len((demand[2] / (arm * thrust_mag), 0.0, -demand[0] / (arm * thrust_mag)), 0.11) if thrust_mag > 0 else (0.0, 0.0, 0.0)
        glerp = 1.0 - math.exp(-DT / 0.095)
        gx = self.gimbal[0] + (target[0] - self.gimbal[0]) * glerp
        gz = self.gimbal[2] + (target[2] - self.gimbal[2]) * glerp
        self.gimbal = (gx, 0.0, gz)
        gy = math.sqrt(max(0.0, 1.0 - gx * gx - gz * gz))
        self.thrust = (gx * thrust_mag, gy * thrust_mag, gz * thrust_mag)
        m = list(vcross((0.0, -arm, 0.0), self.thrust))
        if not self.chute and self.gas > 0.0:
            jets = demand if (k and thrust_mag <= 0.0) else (0.0, demand[1], 0.0)
            if vlen(jets) > 8.0:
                jets = vclamp_len(jets, min(3500.0, (self.gas * 1250.0) / DT))
                self.gas = max(0.0, self.gas - (vlen(jets) * DT) / 1250.0)
                m[0] += jets[0]
                m[1] += jets[1]
                m[2] += jets[2]
        damp = -0.4 * sigma
        m[0] += self.w[0] * self.inertia[0] * damp
        m[1] += self.w[1] * self.inertia[1] * damp
        m[2] += self.w[2] * self.inertia[2] * damp
        area = self.projected_area(2.1, 20.0) if k else self.projected_area(4.2, 42.0)
        if self.chute:
            self.drogue = min(1.0, self.drogue + DT / 2.0)
            if self.main > 0.0 or (self.drogue >= 1.0 and self.altitude <= 850.0 and self.pressure < 1800.0):
                if self.main == 0.0:
                    self.note("Main canopy opening")
                self.main = min(1.0, self.main + DT / 4.0)
            area += 14.0 * smooth(0.0, 1.0, self.drogue) + 584.0 * smooth(0.0, 1.0, self.main)
            rc = self.control((0.0, 0.0, 0.0), 0.0, 4.0, 3.4, 0.0)
            m[0] += rc[0] * self.inertia[0] * self.drogue
            m[1] += rc[1] * self.inertia[1] * self.drogue
            m[2] += rc[2] * self.inertia[2] * self.drogue
        self.moment = (m[0], m[1], m[2])
        return area

    def _fixed_wing(self, a: tuple[float, float, float], sigma: float, spec: dict) -> float:
        rho = 1.225 * sigma
        self.inertia = spec["inertia"]
        self.flap_angle = approach(self.flap_angle, 1.0 if self.flaps else 0.0, 0.45)
        vl = qrot(self.air, qinv(self.q))
        fwd = -vl[2]
        vy = vl[1]
        vx = vl[0]
        v_sq = fwd * fwd + vy * vy
        v_mag = math.sqrt(v_sq)
        alpha = math.atan2(-vy, max(1.0, abs(fwd)))
        self.aoa = alpha
        cl_lin = spec["cl0"] + 0.55 * self.flap_angle + 5.1 * alpha
        stall_fade = 1.0 - smooth(spec["stall_rad"], spec["stall_rad"] + 0.24, abs(alpha))
        cl_post = math.sin(2.0 * alpha) * 1.1
        cl = clamp(cl_lin * stall_fade + cl_post * (1.0 - stall_fade), -1.25, 1.95 + 0.35 * self.flap_angle)
        wingspan = math.sqrt(spec["wing_area"] * spec["aspect"])
        ge = clamp(1.0 - self.altitude / wingspan)
        ge_lift = 1.0 + 0.16 * ge * ge
        ge_drag = 1.0 - 0.38 * ge * ge
        cd = spec["cd0"] + 0.048 * self.flap_angle + ((cl * cl) / (math.pi * spec["aspect"] * 0.82)) * ge_drag + 0.45 * (1.0 - stall_fade)
        q_dyn = 0.5 * rho * v_sq
        lift_mag = q_dyn * spec["wing_area"] * cl * ge_lift if fwd > 0.5 else 0.0
        drag_mag = q_dyn * spec["wing_area"] * cd
        self.lift_force = lift_mag
        flow_dir = (0.0, vy / v_mag, -fwd / v_mag) if v_mag > 0.5 else (0.0, 0.0, -1.0)
        lift_dir = (0.0, -flow_dir[2], flow_dir[1])
        side_drag = -0.5 * rho * spec["wing_area"] * 0.42 * vx * abs(vx)
        speed_lapse = 1.0 / (1.0 + max(0.0, fwd) / (spec["cruise_speed"] * 2.1))
        prop_thrust = self.throttle * spec["max_thrust"] * sigma * speed_lapse if self.fuel > 0.0 else 0.0
        self.power = spec["max_power"] * (0.04 + 0.96 * (self.throttle ** 1.6)) * sigma if self.fuel > 0.0 else 0.0
        if self.fuel > 0.0:
            self.fuel = max(0.0, self.fuel - DT * spec["fuel_burn"] * (0.08 + 0.92 * (self.throttle ** 1.3)))
            if self.fuel <= 0.0:
                self.note("Fuel empty · gliding")
        self.thrust = (
            side_drag - flow_dir[0] * drag_mag + lift_dir[0] * lift_mag,
            lift_dir[1] * lift_mag - flow_dir[1] * drag_mag,
            -prop_thrust + lift_dir[2] * lift_mag - flow_dir[2] * drag_mag,
        )
        eff = clamp(q_dyn / (520.0 if spec["wing_area"] > 20.0 else 280.0) + 0.25 * self.throttle, 0.22, 2.2)
        cx, cy, cz = spec["ctrl_scale"]
        _, bank = self.attitude
        de = clamp(eff, 0.6, 2.2)
        self.moment = (
            -a[0] * cx * eff - alpha * cx * 0.68 * eff - self.w[0] * self.inertia[0] * 2.6 * de,
            -a[2] * cy * eff + (-vx / max(5.0, v_mag)) * cy * 1.15 * eff - self.w[1] * self.inertia[1] * 2.4 * de,
            -a[1] * cz * eff + bank * cz * 0.14 * eff - self.w[2] * self.inertia[2] * 3.1 * de,
        )
        return 0.0

    def _airship(self, a: tuple[float, float, float], g: float, sigma: float) -> float:
        self.inertia = (14500.0, 19000.0, 7200.0)
        buoy = self.mass * g * (0.985 + 0.025 * sigma)
        self.buoyancy = buoy
        vert_cmd = (self.throttle - 0.5) * 2.0 if (self.battery > 0.0 and self.throttle > 0.01) else 0.0
        vert_trim = vert_cmd * 3200.0 - self.v[1] * 420.0 if self.battery > 0.0 else 0.0
        fwd_t = a[0] * 4400.0 if self.battery > 0.0 else 0.0
        side_t = a[1] * 1600.0 if self.battery > 0.0 else 0.0
        watts = 120.0 + 2800.0 * (abs(vert_cmd) + abs(a[0]) * 0.8 + abs(a[1]) * 0.4 + abs(a[2]) * 0.5) if self.battery > 0.0 else 0.0
        self.power = watts
        self.battery = max(0.0, self.battery - watts * DT / 3600.0)
        inv_up = qrot((0.0, 1.0, 0.0), qinv(self.q))
        b_tot = buoy + vert_trim
        self.thrust = (side_t + inv_up[0] * b_tot, inv_up[1] * b_tot, -fwd_t + inv_up[2] * b_tot)
        pitch, bank = self.attitude
        goal = self.control(a, 0.28, 3.2, 3.6, 0.72)
        damp = -0.55 * sigma
        self.moment = (
            goal[0] * self.inertia[0] - pitch * 6800.0 + self.w[0] * self.inertia[0] * damp,
            goal[1] * self.inertia[1] + self.w[1] * self.inertia[1] * damp,
            goal[2] * self.inertia[2] + bank * 9400.0 + self.w[2] * self.inertia[2] * damp,
        )
        return self.projected_area(18.0, 92.0)

    def _starship(self, a: tuple[float, float, float], g: float, sigma: float) -> float:
        k = self.stage
        sp = STAR_STAGES[k]
        if self.automatic and not self.impact:
            if not k and self.prop[0] <= 0.0 and self.altitude >= 40.0:
                self.separate()
                k = self.stage
                sp = STAR_STAGES[k]
                self.air = (self.v[0] - self.wind[0], self.v[1] - self.wind[1], self.v[2] - self.wind[2])
            if k == 1:
                if not self.landing_burn and not self.flipping and self.v[1] >= 0.0:
                    self.throttle = 0.0 if (self.prop[1] <= 9500.0 or self.altitude >= 6800.0) else 0.92
                if self.v[1] < -4.0 and not self.landing_burn and not self.flipping:
                    if not self.belly_flop:
                        self.belly_flop = True
                        self.throttle = 0.0
                        self.note("Entering belly-flop glide")
                    if self.altitude <= 620.0:
                        self.belly_flop = False
                        self.flipping = True
                        self.note("Flip & landing burn ignition")
                if self.flipping and (self.tilt_deg < 24.0 or self.altitude <= 460.0):
                    self.flipping = False
                    self.landing_burn = True
        if self.prop[k] <= 0.0:
            self.throttle = 0.0
        target_a = a
        if self.automatic and k == 1 and (self.flipping or self.landing_burn):
            m = self.mass
            v_down = max(0.0, -self.v[1])
            h_rem = max(self.altitude - 1.5, 0.8)
            dc = rot_y((-self.v[0] * 0.06, 0.0, -self.v[2] * 0.06), self.heading)
            target_a = (clamp(-dc[2], -0.35, 0.35), clamp(dc[0], -0.35, 0.35), 0.0)
            if self.flipping:
                self.throttle = 0.65
            else:
                a_req = max(0.0, (v_down * v_down - 2.2) / (2.0 * h_rem))
                v_tgt = -clamp(self.altitude * 0.28 + 1.0, 1.4, 52.0)
                a_trim = (v_tgt - self.v[1]) * 1.45
                up_y = max(0.65, qrot((0.0, 1.0, 0.0), self.q)[1])
                f_need = m * (g + (max(a_req, a_trim) if self.altitude < 60.0 else a_req * 0.9 + a_trim * 0.25))
                self.throttle = clamp(f_need / (sp["thrust"] * up_y), 0.14, 1.0)
        used = min(self.prop[k], (self.throttle * sp["thrust"] * DT) / sp["ve"])
        thrust_mag = (used * sp["ve"]) / DT
        self.prop[k] = max(0.0, self.prop[k] - used)
        if used > 0.0 and self.prop[k] <= 0.0:
            self.throttle = 0.0
            self.note("Starship Raptors MECO" if k else "Super Heavy MECO")
        spd_sq = vdot(self.air, self.air)
        self.heating = clamp((math.sqrt(sigma) * spd_sq * math.sqrt(spd_sq)) / 1.4e7)
        arm = 11.5 if k else 18.0
        j = self.mass * (42.0 if k else 76.0)
        self.inertia = (j, self.mass * (4.5 if k else 8.5), j)
        mx = my = mz = 0.0
        if self.belly_flop and k == 1:
            bg = vnorm((math.sin(target_a[1] * 0.35), 0.1, 0.995 - target_a[0] * 0.12))
            bg = qrot(rot_y(bg, -self.heading), qinv(self.q))
            err = vcross((0.0, 1.0, 0.0), bg)
            demand = (
                (err[0] * 3.4 - self.w[0] * 3.2) * self.inertia[0],
                (-target_a[2] * 0.8 - self.w[1]) * 2.4 * self.inertia[1],
                (err[2] * 3.4 - self.w[2] * 3.2) * self.inertia[2],
            )
            flap_m = vclamp_len(demand, self.mass * 24.0 * clamp(sigma, 0.15, 1.0))
            mx, my, mz = flap_m
        else:
            kp = 5.6 if self.flipping else 4.8 if self.landing_burn else 2.5
            kd = 3.8 if self.flipping else 3.6 if self.landing_burn else 2.8
            c = self.control(target_a, 0.3 if self.landing_burn else 0.38, kp, kd, 0.9)
            demand = (
                clamp(c[0], -0.9, 0.9) * self.inertia[0],
                clamp(c[1], -0.9, 0.9) * self.inertia[1],
                clamp(c[2], -0.9, 0.9) * self.inertia[2],
            )
        target = vclamp_len((demand[2] / (arm * thrust_mag), 0.0, -demand[0] / (arm * thrust_mag)), 0.24) if thrust_mag > 0 else (0.0, 0.0, 0.0)
        glerp = 1.0 - math.exp(-DT / 0.08)
        gx = self.gimbal[0] + (target[0] - self.gimbal[0]) * glerp
        gz = self.gimbal[2] + (target[2] - self.gimbal[2]) * glerp
        self.gimbal = (gx, 0.0, gz)
        gy = math.sqrt(max(0.01, 1.0 - gx * gx - gz * gz))
        self.thrust = (gx * thrust_mag, gy * thrust_mag, gz * thrust_mag)
        tm = vcross((0.0, -arm, 0.0), self.thrust)
        mx += tm[0]
        my += tm[1]
        mz += tm[2]
        if self.gas > 0.0:
            jets = demand if (k and (thrust_mag <= 0.0 or self.belly_flop or self.flipping)) else (0.0, demand[1], 0.0)
            if vlen(jets) > 80.0:
                jets = vclamp_len(jets, min(650000.0 if k else 120000.0, (self.gas * 32000.0) / DT))
                self.gas = max(0.0, self.gas - (vlen(jets) * DT) / 32000.0)
                mx += jets[0]
                my += jets[1]
                mz += jets[2]
        damp = -0.42 * sigma
        self.moment = (
            mx + self.w[0] * self.inertia[0] * damp,
            my + self.w[1] * self.inertia[1] * damp,
            mz + self.w[2] * self.inertia[2] * damp,
        )
        if self.belly_flop and k == 1:
            return self.projected_area(22.0, 225.0)
        return self.projected_area(18.0, 130.0) if k else self.projected_area(32.0, 260.0)

    def _touch(self) -> None:
        n = slope_normal(self.p[0], self.p[2])
        vn = vdot(self.v, n)
        down = max(0.0, -vn)
        lat = vlen((self.v[0] - vn * n[0], self.v[1] - vn * n[1], self.v[2] - vn * n[2]))
        tilt = math.acos(clamp(vdot(qrot((0.0, 1.0, 0.0), self.q), n), -1.0, 1.0)) / RAD
        rot = vlen(self.w) / RAD
        wet = terrain(self.p[0], self.p[2]) <= WATER
        vals = (down, lat, tilt, rot)
        lim = LIMITS[self.craft]
        viol = next((i for i, (val, l) in enumerate(zip(vals, lim)) if val > l), -1)
        reason = "Water contact" if wet else (("Descent rate", "Side speed", "Tilt", "Spin rate")[viol] if viol >= 0 else "Within limits")
        self.impact = Impact(down=down, lateral=lat, tilt=tilt, rotation=rot, safe=(not wet and viol < 0), water=wet, reason=reason)
        self.airborne = False
        self.rolling = False
        self.throttle = 0.0
        self.auto = "off"
        self.automatic = False
        self.brakes = self.is_fixed_wing
        self.belly_flop = False
        self.flipping = False
        self.landing_burn = False
        self.v = (0.0, 0.0, 0.0)
        self.w = (0.0, 0.0, 0.0)
        self.thrust = (0.0, 0.0, 0.0)
        self.drag = (0.0, 0.0, 0.0)
        self.moment = (0.0, 0.0, 0.0)
        self.heating = 0.0
        self.note("Safe landing" if self.impact.safe else f"Impact · {reason}")

    def step(self) -> None:
        if self.impact:
            return
        self.time += DT
        wscale = math.sqrt(density(self.p[1]) / 1.225) if self.wind_enabled else 0.0
        tx = (3.8 * math.sin(0.45 * self.time) + 1.6 * math.cos(1.3 * self.time) + 1.4) * wscale
        tz = 2.7 * math.cos(0.31 * self.time) * wscale
        wl = 1.0 - math.exp(-DT / 0.65)
        self.wind = (self.wind[0] + (tx - self.wind[0]) * wl, 0.0, self.wind[2] + (tz - self.wind[2]) * wl)
        self.air = (self.v[0] - self.wind[0], self.v[1] - self.wind[1], self.v[2] - self.wind[2])
        if self.craft == 2 and self.automatic:
            if not self.stage and self.prop[0] <= 0.0 and self.altitude >= 20.0:
                self.separate()
                self.air = (self.v[0] - self.wind[0], self.v[1] - self.wind[1], self.v[2] - self.wind[2])
            if not self.recovery_block():
                self.deploy_chute()
        rho = density(self.p[1])
        sigma = rho / 1.225
        g = gravity(self.p[1])
        a = self.director(g, sigma) if not self.chute else (0.0, 0.0, 0.0)
        self.inputs = a
        if self.craft in (0, 4) and self.battery <= 0.0:
            self.throttle = 0.0
        else:
            self.throttle = clamp(self.throttle)
        before = self.mass
        self.moment = (0.0, 0.0, 0.0)
        self.thrust = (0.0, 0.0, 0.0)
        if self.craft == 0:
            area = self._quad(a, g, sigma)
        elif self.craft == 1:
            area = self._helicopter(a, sigma)
        elif self.craft == 2:
            area = self._rocket(a, sigma)
        elif self.craft == 3:
            area = self._fixed_wing(a, sigma, PLANE_SPEC)
        elif self.craft == 4:
            area = self._airship(a, g, sigma)
        elif self.craft == 5:
            area = self._fixed_wing(a, sigma, TRANSPORT_SPEC)
        else:
            area = self._starship(a, g, sigma)
        tw = qrot(self.thrust, self.q)
        self.thrust = tw
        ds = -0.5 * rho * area * vlen(self.air)
        self.drag = (self.air[0] * ds, self.air[1] * ds, self.air[2] * ds)
        inv_m = 2.0 / (before + self.mass)
        ax = (self.drag[0] + tw[0]) * inv_m
        ay = (self.drag[1] + tw[1]) * inv_m - g
        az = (self.drag[2] + tw[2]) * inv_m
        if self.is_fixed_wing and not self.airborne:
            spec = PLANE_SPEC if self.craft == 3 else TRANSPORT_SPEC
            h = floor_height(self.p[0], self.p[2])
            fwd_spd = math.hypot(self.v[0], self.v[2])
            if self.throttle > 0.02 or fwd_spd > 0.05:
                self.rolling = True
                self.elapsed += DT
                fric = (0.35 if (self.brakes and self.throttle < 0.05) else 0.022) * g
                if fwd_spd > 0.05:
                    bs = min(fric, fwd_spd / DT) / fwd_spd
                    ax -= self.v[0] * bs
                    az -= self.v[2] * bs
                ay = max(0.0, ay)
                self.w = (0.0, -a[2] * clamp(fwd_spd / 18.0, 0.2, 1.0) * 0.65, 0.0)
                rate = vlen(self.w)
                if rate > 1e-11:
                    self.q = qnorm(qmul(self.q, q_axis_angle((self.w[0] / rate, self.w[1] / rate, self.w[2] / rate), rate * DT)))
                pitch, _ = self.attitude
                if fwd_spd > spec["takeoff_speed"] * 0.85 and a[0] < -0.05 and pitch < 0.244:
                    self.q = qnorm(qmul(self.q, q_axis_angle((1.0, 0.0, 0.0), -a[0] * 0.85 * DT)))
                vx = self.v[0] + ax * DT
                vy = max(0.0, self.v[1] + ay * DT)
                vz = self.v[2] + az * DT
                self.v = (vx, vy, vz)
                self.p = (self.p[0] + vx * DT, max(h, self.p[1] + vy * DT), self.p[2] + vz * DT)
                spd = vlen(self.v)
                self.max_speed = max(self.max_speed, spd)
                self.max_mach = max(self.max_mach, self.mach)
                if ay > 0.25 and fwd_spd > spec["takeoff_speed"] * 0.78:
                    self.airborne = True
                    self.rolling = False
                    self.v = (vx, max(vy, 1.8), vz)
                    self.note("Liftoff")
            else:
                self.rolling = False
                self.v = (0.0, 0.0, 0.0)
        elif self.airborne or ay > 1e-6:
            if not self.airborne:
                self.airborne = True
                self.note("Liftoff")
            self.elapsed += DT
            ix, iy, iz = self.inertia
            iw = (self.w[0] * ix, self.w[1] * iy, self.w[2] * iz)
            spin = vcross(self.w, iw)
            self.w = (
                self.w[0] + ((self.moment[0] - spin[0]) / ix) * DT,
                self.w[1] + ((self.moment[1] - spin[1]) / iy) * DT,
                self.w[2] + ((self.moment[2] - spin[2]) / iz) * DT,
            )
            rate = vlen(self.w)
            if rate > 1e-11:
                self.q = qnorm(qmul(self.q, q_axis_angle((self.w[0] / rate, self.w[1] / rate, self.w[2] / rate), rate * DT)))
            self.v = (self.v[0] + ax * DT, self.v[1] + ay * DT, self.v[2] + az * DT)
            self.p = (self.p[0] + self.v[0] * DT, self.p[1] + self.v[1] * DT, self.p[2] + self.v[2] * DT)
            self.peak = max(self.peak, self.p[1])
            self.max_q = max(self.max_q, self.pressure)
            self.max_speed = max(self.max_speed, vlen(self.v))
            self.max_mach = max(self.max_mach, self.mach)
            h = floor_height(self.p[0], self.p[2])
            if self.p[1] <= h:
                self.p = (self.p[0], h, self.p[2])
                self._touch()
        sat = self.satellite
        if sat:
            sat.solar = min(1.0, sat.solar + DT / 4.5)
            r1 = vlen(sat.r)
            c1 = -MU_EARTH / (r1 * r1 * r1)
            a1 = (sat.r[0] * c1, sat.r[1] * c1, sat.r[2] * c1)
            sat.r = (
                sat.r[0] + sat.rv[0] * DT + 0.5 * a1[0] * DT * DT,
                sat.r[1] + sat.rv[1] * DT + 0.5 * a1[1] * DT * DT,
                sat.r[2] + sat.rv[2] * DT + 0.5 * a1[2] * DT * DT,
            )
            r2 = vlen(sat.r)
            c2 = -MU_EARTH / (r2 * r2 * r2)
            a2 = (sat.r[0] * c2, sat.r[1] * c2, sat.r[2] * c2)
            sat.rv = (
                sat.rv[0] + 0.5 * (a1[0] + a2[0]) * DT,
                sat.rv[1] + 0.5 * (a1[1] + a2[1]) * DT,
                sat.rv[2] + 0.5 * (a1[2] + a2[2]) * DT,
            )
            self._update_sat_elements(sat)

    def csv_row(self) -> list[float]:
        pitch, bank = self.attitude
        imp = self.impact
        return [
            round(self.time, 6),
            round(self.altitude, 6),
            round(self.p[0], 6),
            round(self.p[1], 6),
            round(self.p[2], 6),
            round(self.v[0], 6),
            round(self.v[1], 6),
            round(self.v[2], 6),
            round((self.heading / RAD + 360.0) % 360.0, 6),
            round(self.tilt_deg, 6),
            round(self.w[0], 6),
            round(self.w[1], 6),
            round(self.w[2], 6),
            round(self.q[0], 6),
            round(self.q[1], 6),
            round(self.q[2], 6),
            round(self.q[3], 6),
            round(self.throttle, 6),
            round(self.inputs[0], 6),
            round(self.inputs[1], 6),
            round(self.inputs[2], 6),
            round(vlen(self.thrust), 6),
            round(vlen(self.drag), 6),
            round(self.mass, 6),
            round(self.pressure, 6),
            round(self.resource, 6),
            round(self.wind[0], 6),
            round(self.wind[2], 6),
            (self.stage + 1) if self.is_rocket else 0,
            round(self.airspeed, 6),
            round(pitch / RAD, 6),
            round(bank / RAD, 6),
            round(imp.down, 6) if imp else 0.0,
            round(imp.lateral, 6) if imp else 0.0,
            round(imp.tilt, 6) if imp else 0.0,
            round(imp.rotation, 6) if imp else 0.0,
        ]


DEFAULT_DURATIONS = {
    0: 45.0,
    1: 60.0,
    2: 900.0,
    3: 40.0,
    4: 35.0,
    5: 45.0,
    6: 420.0,
}


def resolve_vehicle(value: str) -> int:
    s = value.strip().lower()
    if s.isdigit():
        idx = int(s)
        if 0 <= idx < len(NAMES):
            return idx
    for idx, name in enumerate(NAMES):
        if name.lower() == s:
            return idx
    raise ValueError(f"Unknown vehicle '{value}'. Expected 0..{len(NAMES) - 1} or one of {', '.join(NAMES)}.")


def run_simulation(vehicle_id: int, duration: float | None = None, wind: bool = False, csv_path: Path | None = None) -> dict:
    sim = Sim(craft=vehicle_id, wind_enabled=wind)
    sim.action()
    max_s = duration if duration is not None else DEFAULT_DURATIONS[vehicle_id]
    steps = int(round(max_s / DT))
    sample_every = 24  # 10 Hz matching simulator.ts
    samples = 0
    writer = None
    stream = None
    try:
        if csv_path is not None:
            csv_path.parent.mkdir(parents=True, exist_ok=True)
            stream = csv_path.open("w", encoding="utf-8", newline="")
            writer = csv.writer(stream)
            writer.writerow(CSV_COLUMNS)
        land_tick = int(round(18.0 / DT))
        for i in range(steps):
            if sim.impact:
                break
            if vehicle_id in (0, 1, 4) and i == land_tick and sim.auto == "hold":
                sim.action()
            if vehicle_id == 2 and sim.stage == 1 and not sim.satellite and sim.altitude >= 170000.0 and sim.v[1] < 0.0:
                sim.deploy_satellite()
            sim.step()
            if i % sample_every == 0 or sim.impact:
                samples += 1
                if writer is not None:
                    writer.writerow(sim.csv_row())
    finally:
        if stream is not None:
            stream.close()

    result: dict = {
        "vehicle_id": vehicle_id,
        "vehicle": NAMES[vehicle_id],
        "wind": wind,
        "samples": samples,
        "elapsed_s": round(sim.elapsed, 2),
        "peak_m": round(sim.peak, 2),
        "max_speed_m_s": round(sim.max_speed, 2),
        "max_q_kpa": round(sim.max_q / 1000.0, 2),
        "max_mach": round(sim.max_mach, 3),
        "final_resource": round(sim.resource, 4),
        "landing_safe": bool(sim.impact.safe) if sim.impact else None,
        "landing_reason": sim.impact.reason if sim.impact else "Airborne cruise" if sim.airborne else "On ground",
        "touchdown_down_m_s": round(sim.impact.down, 2) if sim.impact else None,
        "events": [{"time_s": t, "text": txt} for t, txt in sim.events[-12:]],
    }
    if sim.satellite is not None:
        sat = sim.satellite
        result["satellite"] = {
            "alt_km": round(sat.alt / 1000.0, 2),
            "speed_km_s": round(sat.speed / 1000.0, 3),
            "eccentricity": round(sat.ecc, 5),
            "period_min": round(sat.period / 60.0, 2),
        }
    return result


def main() -> int:
    parser = argparse.ArgumentParser(description="AetherVectra 3D Python 6-DOF Flight & Orbital Physics Engine")
    parser.add_argument("--vehicle", default="0", help="Vehicle ID (0..6) or name")
    parser.add_argument("--duration", type=float, default=None, help="Simulation duration in seconds")
    parser.add_argument("--wind", type=int, choices=(0, 1), default=0, help="Enable deterministic gusts (0/1)")
    parser.add_argument("--csv", type=Path, default=None, help="Optional output CSV path (36-column format)")
    parser.add_argument("--json", action="store_true", help="Print JSON summary")
    parser.add_argument("--all", action="store_true", help="Run verification suite for all 7 vehicles")
    args = parser.parse_args()

    if args.all:
        summaries = []
        failed = False
        for vid in range(len(NAMES)):
            res = run_simulation(vid, wind=bool(args.wind))
            summaries.append(res)
            # Rotorcraft, Rocket, Starship should land safely; Fixed-wing should achieve climb & high peak
            ok = (res["landing_safe"] is True) if vid in (0, 1, 2, 4, 6) else (res["peak_m"] > 20.0)
            if not ok:
                failed = True
            status = "PASS" if ok else "FAIL"
            print(
                f"{status} {res['vehicle']:10s} | peak={res['peak_m']:9.2f} m | "
                f"vmax={res['max_speed_m_s']:7.2f} m/s | M={res['max_mach']:5.2f} | "
                f"q={res['max_q_kpa']:6.2f} kPa | {res['landing_reason']}"
            )
        if args.json:
            print(json.dumps(summaries, indent=2))
        return 1 if failed else 0

    try:
        vid = resolve_vehicle(args.vehicle)
    except ValueError as exc:
        parser.error(str(exc))
    res = run_simulation(vid, duration=args.duration, wind=bool(args.wind), csv_path=args.csv)
    if args.json:
        print(json.dumps(res, indent=2))
    else:
        print(
            f"{res['vehicle']}: peak {res['peak_m']} m, top speed {res['max_speed_m_s']} m/s, "
            f"Mach {res['max_mach']}, max q {res['max_q_kpa']} kPa, "
            f"duration {res['elapsed_s']} s, result={res['landing_reason']}"
        )
    return 0


if __name__ == "__main__":
    sys.exit(main())
