// Strongly-typed DOM layout builder converting raw HTML shell markup to TypeScript.
import { iconMarkup, type IconName } from "./icons";

export interface VehicleNavDef {
  id: number;
  label: string;
  title: string;
  icon: IconName;
}

const VEHICLES: VehicleNavDef[] = [
  { id: 0, label: "Quad", title: "Quadcopter (1)", icon: "quad" },
  { id: 1, label: "Heli", title: "Helicopter (2)", icon: "heli" },
  { id: 2, label: "Rocket", title: "Two-stage rocket (3)", icon: "rocket" },
  { id: 3, label: "Plane", title: "Airplane (4)", icon: "plane" },
  { id: 4, label: "Airship", title: "Airship (5)", icon: "airship" },
  { id: 5, label: "Transport", title: "Cargo transport (6)", icon: "transport" },
  { id: 6, label: "Starship", title: "Starship orbital stack (7)", icon: "starship" },
];

export interface UiRefs {
  app: HTMLDivElement;
  viewCanvas: HTMLCanvasElement;
  pilotCanvas: HTMLCanvasElement;
  modal: HTMLDialogElement;
  speed: HTMLSelectElement;
  tabs: HTMLButtonElement[];
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs?: Record<string, string>,
  children?: (Node | string)[],
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "class") node.className = v;
      else if (k === "text") node.textContent = v;
      else if (k === "html") node.innerHTML = v;
      else node.setAttribute(k, v);
    }
  }
  if (children) {
    for (const ch of children) {
      node.append(ch);
    }
  }
  return node;
}

function metricRow(label: string, valueId: string, extra = false): HTMLDivElement {
  return el("div", { class: extra ? "metric extra" : "metric" }, [
    label,
    el("b", { id: valueId }),
  ]);
}

function iconSlot(name: IconName, id?: string): HTMLElement {
  const i = el("i", { "data-i": name, html: iconMarkup(name) });
  if (id) i.id = id;
  return i;
}

export function mountAppLayout(): UiRefs {
  const brand = el("div", {
    class: "brand",
    html: '<svg viewBox="0 0 44 38"><path d="M0 34 19 3h7L8 34Zm13 0L28 9l15 25H32l-4-8h-2l-4 8Z"/><path fill="#fff" d="m0 22 7-11h6L6 22Z"/></svg><span>AetherVectra</span>',
  });

  const tabs: HTMLButtonElement[] = VEHICLES.map((v) =>
    el(
      "button",
      {
        "data-id": String(v.id),
        class: v.id === 0 ? "on" : "",
        title: v.title,
      },
      [iconSlot(v.icon), v.label],
    ),
  );
  const nav = el("nav", { "aria-label": "Aircraft" }, tabs);

  const headerGroup = el("div", { class: "group" }, [
    el("button", { id: "wind", class: "toggle", title: "Toggle wind (G)", "aria-label": "Wind" }, [
      iconSlot("wind"),
      el("span", { text: "Wind" }),
    ]),
    el(
      "button",
      { id: "audio", class: "toggle square", title: "Toggle sound (M)", "aria-label": "Sound" },
      [iconSlot("mute")],
    ),
    el("button", { id: "source", title: "Source code (C)", "aria-label": "Source code" }, [
      iconSlot("source"),
      el("span", { text: "Code" }),
    ]),
    el("button", { id: "help", title: "Flight guide (?)", "aria-label": "Flight guide" }, [
      iconSlot("book"),
      el("span", { text: "Guide" }),
    ]),
  ]);

  const header = el("header", {}, [brand, nav, headerGroup]);

  const pilotCanvas = el("canvas", { id: "pilot", "aria-hidden": "true" });
  pilotCanvas.hidden = true;
  const viewCanvas = el("canvas", {
    id: "view",
    "aria-label": "3D view of aircraft above an alpine airfield",
  });

  const dataPanel = el("section", { class: "panel", id: "data" }, [
    el("div", { class: "tag" }, [iconSlot("mount"), " Altitude AGL"]),
    el("div", { class: "big" }, [
      el("span", { id: "alt", text: "0.0" }),
      el("small", { id: "aunit", text: "m" }),
    ]),
    el("div", { class: "rule" }),
    metricRow("Vertical", "vy"),
    metricRow("Ground", "vx"),
    metricRow("Tilt", "pitch"),
    metricRow("Heading", "hdg"),
    el("div", { class: "rule" }),
    metricRow("Wind", "wx"),
    metricRow("Density", "rho", true),
  ]);

  const statusBar = el("div", { id: "status" }, [
    el("i", { id: "dot" }),
    el("span", { id: "statusText", text: "On pad" }),
    el("span", { id: "timer", text: "T+ 00:00" }),
  ]);

  const toast = el("div", { id: "toast", role: "status" });

  const sysRule = el("div", { class: "rule" });
  sysRule.style.margin = "0 0 11px";
  const systemPanel = el("section", { class: "panel", id: "system" }, [
    el("div", { class: "resource" }, [
      el("div", { class: "tag", id: "resLabel" }),
      el("b", { id: "res" }),
    ]),
    el("div", { class: "track" }, [el("i", { id: "bar" })]),
    el("div", { class: "resource" }, [
      el("div", { class: "tag", id: "powerLabel" }),
      el("b", { id: "power" }),
    ]),
    el("div", { class: "track" }, [el("i", { id: "tbar" })]),
    sysRule,
    el("div", { id: "mode" }),
    el("div", { id: "aux" }),
  ]);

  const speeds = [
    [".25", "¼×"],
    [".5", "½×"],
    ["1", "1×"],
    ["2", "2×"],
    ["4", "4×"],
    ["8", "8×"],
    ["16", "16×"],
    ["32", "32×"],
  ] as const;
  const speed = el(
    "select",
    { id: "speed", "aria-label": "Simulation speed", title: "Simulation speed" },
    speeds.map(([value, label]) => {
      const opt = el("option", { value, text: label });
      if (value === "1") opt.selected = true;
      return opt;
    }),
  );

  const timeTools = el("div", { id: "timeTools", class: "tools" }, [
    el("button", {
      id: "pause",
      class: "square",
      title: "Pause or resume (K)",
      "aria-label": "Pause or resume",
    }),
    speed,
    el("i", { class: "vline" }),
    el("button", { id: "reset", title: "Reset (R)", "aria-label": "Reset" }, [
      iconSlot("reset"),
      el("span", { text: "Reset" }),
    ]),
  ]);

  const headingBadge = el("div", { id: "heading" }, [
    iconSlot("needle", "needle"),
    el("b", { id: "course" }),
  ]);

  const viewTools = el("div", { id: "viewTools", class: "tools" }, [
    el("button", { id: "camera", title: "Change camera (V)", "aria-label": "Change camera" }, [
      iconSlot("camera"),
      el("span", { id: "camLabel", text: "Orbit" }),
    ]),
    el("i", { class: "vline" }),
    el(
      "button",
      { id: "forces", class: "toggle", title: "Show force vectors (F)", "aria-label": "Force vectors" },
      [iconSlot("force"), el("span", { text: "Forces" })],
    ),
    el("i", { class: "vline" }),
    el("button", { id: "zen", class: "toggle square", title: "Hide/Show HUD (H)", "aria-label": "Toggle HUD" }, [
      iconSlot("eye"),
    ]),
    el("i", { class: "vline" }),
    el("button", { id: "log", title: "Flight log (L)", "aria-label": "Flight log" }, [
      iconSlot("graph"),
      el("span", { text: "Flight log" }),
    ]),
  ]);

  const resultBox = el("div", { id: "result" });
  resultBox.hidden = true;

  const main = el("main", {}, [
    pilotCanvas,
    viewCanvas,
    dataPanel,
    statusBar,
    toast,
    systemPanel,
    timeTools,
    headingBadge,
    viewTools,
    resultBox,
  ]);

  const satBtn = el("button", {
    id: "sat",
    title: "Deploy satellite into orbit (O)",
  });
  satBtn.hidden = true;

  const leftStick = el("div", { class: "stickbox" }, [
    el(
      "div",
      {
        class: "stick",
        id: "lx",
        role: "slider",
        "aria-label": "Power",
        tabindex: "0",
        "aria-valuemin": "0",
        "aria-valuemax": "100",
      },
      [el("i", { class: "ticks" }), el("div", { class: "knob", id: "lk" })],
    ),
    el("div", { class: "stickinfo" }, [
      el("span", { class: "tag", id: "leftLabel", text: "Throttle" }),
      el("strong", { id: "leftNum", text: "0%" }),
      el("div", { class: "keys" }, [
        el("kbd", { text: "W" }),
        el("kbd", { text: "S" }),
        el("kbd", { text: "Q" }),
        el("kbd", { text: "E" }),
      ]),
    ]),
  ]);

  const controls = el("div", { class: "controls" }, [
    el("button", { id: "go" }),
    el("button", { id: "action" }),
    el("button", { id: "cut", title: "Zero power (X)", html: "Cut power <kbd>X</kbd>" }),
    satBtn,
  ]);

  const rightStick = el("div", { class: "stickbox", id: "rightBox" }, [
    el("div", { class: "stickinfo" }, [
      el("span", { class: "tag", id: "rightLabel", text: "Roll · Pitch" }),
      el("strong", { id: "rightNum", text: "0%" }),
      el("div", { class: "keys" }, [
        el("kbd", { text: "A" }),
        el("kbd", { text: "D" }),
        el("kbd", { text: "↑" }),
        el("kbd", { text: "↓" }),
      ]),
    ]),
    el(
      "div",
      {
        class: "stick",
        id: "rx",
        role: "slider",
        "aria-label": "Steering",
        tabindex: "0",
        "aria-valuemin": "-100",
        "aria-valuemax": "100",
      },
      [el("i", { class: "ticks" }), el("div", { class: "knob", id: "rk" })],
    ),
  ]);

  const footer = el("footer", {}, [leftStick, controls, rightStick]);
  const app = el("div", { id: "app" }, [header, main, footer]);

  const modal = el("dialog", { id: "modal" }, [
    el("div", { class: "dhead" }, [
      el("h2", { id: "title" }),
      el("button", { class: "square", id: "close", "aria-label": "Close" }, [iconSlot("close")]),
    ]),
    el("article", { id: "body" }),
  ]);

  document.body.append(app, modal);
  return { app, viewCanvas, pilotCanvas, modal, speed, tabs };
}
