/* ROOM OS — Phase 3B wireframe helper (static design artifact, no framework).
   Builds repeated chrome and the room compositor from data attributes so the
   board pages stay readable. NOT production code; Phase 4 re-implements this
   properly in React/TypeScript (docs/PHASE_4_IMPLEMENTATION_PLAN.md). */
(function () {
  "use strict";

  // ---------------------------------------------------------------- icons
  const ICONS = {
    home: '<path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z"/>',
    bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.1V17h5v-1.1c0-.8.4-1.6 1.1-2.1A6 6 0 0 0 12 3z"/>',
    scenes: '<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
    thermo: '<path d="M10 14.5V5a2 2 0 1 1 4 0v9.5a4 4 0 1 1-4 0z"/><path d="M12 11v6"/>',
    more: '<circle cx="6" cy="6" r="1.6"/><circle cx="12" cy="6" r="1.6"/><circle cx="18" cy="6" r="1.6"/><circle cx="6" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="18" cy="12" r="1.6"/><circle cx="6" cy="18" r="1.6"/><circle cx="12" cy="18" r="1.6"/><circle cx="18" cy="18" r="1.6"/>',
    chat: '<path d="M4 5h16v11H10l-5 4v-4H4z"/><path d="M8 9.5h8M8 12.5h5"/>',
    music: '<path d="M9 18V6l11-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
    sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    pulse: '<path d="M3 12h4l2.2-5.5L13 18l2.4-6H21"/>',
    power: '<path d="M12 3v8"/><path d="M7.4 6.6a7.5 7.5 0 1 0 9.2 0"/>',
    wifi: '<path d="M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.6 16a5 5 0 0 1 6.8 0"/><circle cx="12" cy="19" r=".8"/>',
    drop: '<path d="M12 3.5 6.6 11a6.2 6.2 0 1 0 10.8 0z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
    moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
    cloud: '<path d="M7 18h10a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 7 11a3.5 3.5 0 0 0 0 7z"/>',
    battery: '<rect x="2.5" y="7.5" width="17" height="9" rx="2"/><path d="M21.5 10.5v3"/><rect x="4.5" y="9.5" width="9" height="5" rx="1" fill="currentColor" stroke="none"/>',
    bolt: '<path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    chev: '<path d="M9 5l7 7-7 7"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
    star: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.8z"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    alert: '<path d="M12 3.5 2.5 20h19z"/><path d="M12 10v4.5M12 17.2v.3"/>',
    image: '<rect x="3" y="4.5" width="18" height="15" rx="2"/><circle cx="8.5" cy="9.5" r="1.8"/><path d="M21 16l-5-5-8 8.5"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>',
    send: '<path d="M4 12 20 4l-6 16-2.5-6.5z"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
    shield: '<path d="M12 3 4.5 6v5.5c0 4.5 3.2 8 7.5 9.5 4.3-1.5 7.5-5 7.5-9.5V6z"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14.6-4.5L4 8M4 4v4h4M4 13a8 8 0 0 0 14.6 4.5L20 16M20 20v-4h-4"/>',
    grip: '<circle cx="9" cy="6" r="1.3"/><circle cx="15" cy="6" r="1.3"/><circle cx="9" cy="12" r="1.3"/><circle cx="15" cy="12" r="1.3"/><circle cx="9" cy="18" r="1.3"/><circle cx="15" cy="18" r="1.3"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
    strip: '<path d="M3 15c4-6 14-6 18 0"/><circle cx="6" cy="12.4" r=".9"/><circle cx="10" cy="10.6" r=".9"/><circle cx="14" cy="10.6" r=".9"/><circle cx="18" cy="12.4" r=".9"/>',
    ceiling: '<path d="M4 6h16M12 6v3M7 9h10l-1.5 3h-7z"/><path d="M8.5 15l-1 2M12 15v2.5M15.5 15l1 2"/>',
  };
  const icon = (name, cls = "") => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ""}</svg>`;
  window.RO_icon = icon;

  // ---------------------------------------------------------------- devices (PLACEHOLDER names + positions)
  const DEVICES = {
    "L-04": { name: "Ceiling 1", x: 0.376, y: 0.115, kind: "ceiling", t: "RF" },
    "L-05": { name: "Ceiling 2", x: 0.624, y: 0.115, kind: "ceiling", t: "RF" },
    "L-06": { name: "Ceiling 3", x: 0.404, y: 0.184, kind: "ceiling", t: "RF" },
    "L-07": { name: "Ceiling 4", x: 0.596, y: 0.184, kind: "ceiling", t: "RF" },
    "L-01": { name: "Accent A", x: 0.677, y: 0.452, kind: "accent", t: "IR" },
    "L-02": { name: "Accent B", x: 0.314, y: 0.363, kind: "accent", t: "IR" },
    "L-03": { name: "LED Strip", x: 0.208, y: 0.51, kind: "strip", t: "BLE" },
  };
  window.RO_DEVICES = DEVICES;

  const K = { k2700: "255 167 87", k3000: "255 180 107", k4000: "255 209 163", k5000: "255 228 206" };
  // state: on|off|unknown|offline ; conf: assumed|confirmed ; c: "r g b" ; a: intensity 0..1
  const PRESETS = {
    off: {},
    mixed: {
      "L-04": { s: "on", conf: "assumed", c: K.k2700, a: 0.75 },
      "L-05": { s: "off", conf: "assumed" },
      "L-06": { s: "offline" },
      "L-07": { s: "on", conf: "assumed", c: K.k2700, a: 0.4 },
      "L-03": { s: "on", conf: "confirmed", c: "255 118 38", a: 0.95 },
      "L-01": { s: "on", conf: "assumed", c: "255 96 64", a: 0.55 },
      "L-02": { s: "unknown" },
    },
    warm: { "L-04": { s: "on", c: K.k3000, a: 0.8 }, "L-05": { s: "on", c: K.k3000, a: 0.8 }, "L-06": { s: "on", c: K.k3000, a: 0.8 }, "L-07": { s: "on", c: K.k3000, a: 0.8 } },
    study: { "L-04": { s: "on", c: K.k4000, a: 0.9 }, "L-05": { s: "on", c: K.k4000, a: 0.9 }, "L-06": { s: "on", c: K.k4000, a: 0.7 }, "L-07": { s: "on", c: K.k4000, a: 0.7 }, "L-01": { s: "on", c: K.k5000, a: 0.5 } },
    movie: { "L-03": { s: "on", conf: "confirmed", c: "40 90 255", a: 0.75 }, "L-02": { s: "on", c: "255 140 60", a: 0.28 } },
    gaming: { "L-03": { s: "on", conf: "confirmed", c: "30 205 195", a: 0.95 }, "L-01": { s: "on", c: "255 60 50", a: 0.65 }, "L-07": { s: "on", c: K.k2700, a: 0.22 } },
    sleep: { "L-03": { s: "on", conf: "confirmed", c: "255 60 20", a: 0.22 } },
    single: { "L-04": { s: "on", c: K.k2700, a: 0.85 } },
    day: {},
  };

  function overlaysFor(d, st) {
    if (!st || st.s !== "on") return "";
    const v = (x, y, w, h, cls = "", rot = 0, mul = 1) =>
      `<div class="light ${cls} ${st.conf === "assumed" ? "light--assumed" : ""}" style="--x:${x};--y:${y};--w:${w};--h:${h};--rot:${rot}deg;--c:${st.c};--a:${(st.a * mul).toFixed(3)}"></div>`;
    if (d.kind === "ceiling")
      return v(d.x, d.y + 0.3, 0.56, 0.66, "", 0, 0.55) + v(d.x, d.y, 0.3, 0.15, "", 0, 0.6) + v(d.x, d.y, 0.1, 0.05, "light--fixture", 0, 1);
    if (d.kind === "accent") return v(d.x, d.y, 0.3, 0.38, "", 0, 0.8) + v(d.x, d.y, 0.05, 0.06, "light--fixture", 0, 0.9);
    if (d.kind === "strip") return v(0.19, 0.53, 0.34, 0.4, "", 0, 0.55) + v(0.176, 0.52, 0.15, 0.05, "", -10, 1);
    return "";
  }

  function buildRoom(el) {
    const presetName = el.dataset.preset || "mixed";
    const preset = PRESETS[presetName] || {};
    const labels = (el.dataset.labels || "").split(",").filter(Boolean);
    const selected = el.dataset.selected || "";
    const day = presetName === "day" || el.hasAttribute("data-day");
    if (day) el.classList.add("is-day");
    // Hotspots closer than the minimum touch target merge into one cluster
    // (see ROOM_VISUALIZATION_PLAN §6). The wireframe takes the cluster list
    // from data-cluster; Phase 4 computes it from rendered positions.
    const cluster = (el.dataset.cluster || "").split(",").filter(Boolean);
    let lights = "", spots = "";
    for (const [id, d] of Object.entries(DEVICES)) {
      const st = preset[id] || { s: "off", conf: "assumed" };
      lights += overlaysFor(d, st);
      if (el.hasAttribute("data-no-hotspots") || cluster.includes(id)) continue;
      const cls = [`hotspot--${st.s}`, st.conf === "assumed" ? "hotspot--assumed" : "", id === selected ? "is-selected" : ""].join(" ");
      const glyph = st.s === "unknown" ? "?" : "";
      const showLabel = labels.includes("all") || labels.includes(id) || id === selected;
      const hit = el.hasAttribute("data-show-hit") ? '<span class="room__hit"></span>' : "";
      spots += `<button class="hotspot ${cls}" style="--x:${d.x};--y:${d.y};${st.c ? `--c:${st.c}` : ""}" aria-label="${d.name}">${hit}<span class="hotspot__dot">${glyph}</span>${showLabel ? `<span class="hotspot__label">${d.name}</span>` : ""}</button>`;
    }
    if (cluster.length && !el.hasAttribute("data-no-hotspots")) {
      const pts = cluster.map((id) => DEVICES[id]);
      const cx = pts.reduce((a, d) => a + d.x, 0) / pts.length;
      const cy = pts.reduce((a, d) => a + d.y, 0) / pts.length;
      const on = cluster.filter((id) => (preset[id] || {}).s === "on").length;
      spots += `<button class="hotspot hotspot--cluster" style="--x:${cx};--y:${cy};" aria-label="${cluster.length} lights"><span class="hotspot__dot">${cluster.length}</span><span class="hotspot__label">${el.dataset.clusterLabel || "Ceiling"} · ${on} on</span></button>`;
    }
    const base = el.dataset.art || "../assets/placeholder-room";
    el.insertAdjacentHTML(
      "afterbegin",
      `<div class="room__stage">
         <img class="room__bg" src="${base}-night.svg" alt="">
         <img class="room__bg room__bg--day" src="${base}-day.svg" alt="">
         <div class="room__lights">${lights}</div>
         <div class="room__hotspots">${spots}</div>
         ${el.hasAttribute("data-safe") ? '<div class="safe-area"></div>' : ""}
       </div>
       ${el.hasAttribute("data-no-tag") ? "" : '<span class="room__tag">PLACEHOLDER ART</span>'}`
    );
  }

  // ---------------------------------------------------------------- chrome
  function rail(active) {
    const items = [["home", "home", "Home"], ["devices", "bulb", "Devices"], ["scenes", "scenes", "Scenes"], ["routines", "clock", "Routines"], ["climate", "thermo", "Climate"]];
    const it = (k, ic, label) => `<div class="rail__item ${k === active ? "is-active" : ""}">${icon(ic)}<span>${label}</span></div>`;
    return `<div class="brand"><div class="brand__mark"></div><div class="brand__word">ROOM&nbsp;OS</div></div>
      ${items.map((x) => it(...x)).join("")}<div class="rail__spacer"></div>${it("more", "more", "More")}`;
  }

  function status(el) {
    const title = el.dataset.title || "Bedroom";
    const batt = el.dataset.battery;
    let battery = "";
    if (batt) {
      const charging = batt.endsWith("+");
      const pct = parseInt(batt, 10);
      const low = pct <= 20;
      battery = `<span class="status__item" style="color:${low ? "var(--c-warn)" : "inherit"}">${icon(charging ? "bolt" : "battery", "i--sm")}${pct}%</span>`;
    }
    const sim = el.hasAttribute("data-nosim") ? "" : '<span class="chip chip--sim">SIMULATION</span>';
    return `<span class="status__title">${title}</span>${el.dataset.sub ? `<span>${el.dataset.sub}</span>` : ""}<span class="status__fill"></span>
      ${sim}<span class="status__item">${icon("thermo", "i--sm")}71°F</span><span class="status__item">${icon("drop", "i--sm")}42%</span>
      <span class="status__item">${icon("wifi", "i--sm")}</span>${battery}<span class="status__time">${el.dataset.time || "9:41 PM"}</span>`;
  }

  function tabbar(active) {
    const items = [["home", "home", "Home"], ["devices", "bulb", "Devices"], ["scenes", "scenes", "Scenes"], ["routines", "clock", "Routines"], ["more", "more", "More"]];
    return items.map(([k, ic, l]) => `<div class="tabbar__item ${k === active ? "is-active" : ""}">${icon(ic)}<span>${l}</span></div>`).join("");
  }

  function iosBar() {
    return `<span>9:41</span><span class="ios-bar__dots">${icon("wifi", "i--sm")}${icon("battery", "i--sm")}</span>`;
  }

  // ---------------------------------------------------------------- boot
  document.querySelectorAll("[data-rail]").forEach((el) => (el.innerHTML = rail(el.dataset.rail)));
  document.querySelectorAll("[data-status]").forEach((el) => (el.innerHTML = status(el)));
  document.querySelectorAll("[data-tabbar]").forEach((el) => (el.innerHTML = tabbar(el.dataset.tabbar)));
  document.querySelectorAll("[data-ios]").forEach((el) => (el.innerHTML = iosBar()));
  document.querySelectorAll("[data-icon]").forEach((el) => el.insertAdjacentHTML("afterbegin", icon(el.dataset.icon, el.dataset.iconClass || "")));
  document.querySelectorAll(".room[data-preset]").forEach(buildRoom);
  document.querySelectorAll(".frame").forEach((f) => {
    if (!f.querySelector(".frame__tag")) f.insertAdjacentHTML("beforeend", '<span class="frame__tag">WIREFRAME · PLACEHOLDER DATA</span>');
  });
  document.documentElement.dataset.ready = "1";
})();
