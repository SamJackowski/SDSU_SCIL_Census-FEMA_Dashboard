import { iconSvg } from "./icons.js";

/**
 * Peril Duel — Daily 5-Round FEMA Natural Hazard Risk Guessing Game
 * Deterministic daily seed by local YYYY-MM-DD using curated FEMA National Risk Index county data,
 * paired with an interactive Albers-projected US county locations map.
 */

const DATA_URL = "data/peril_duel_counties.json";
const STATES_URL = "data/us_states_geojson.json";
const STORAGE_KEY = "icharm_peril_duel_v1";
const EPOCH_DATE_STR = "2026-12-11";

const CHALLENGES = [
  {
    id: "wildfire_eal",
    icon: "fire",
    tag: "Wildfire Risk",
    question: "Which county has HIGHER Wildfire Expected Annual Loss?",
    hint: "Modeled average annual economic loss from wildfire ($/yr).",
    sourceNote: "FEMA National Risk Index (NRI) — Wildfire Expected Annual Loss ($/yr)",
    field: "wf",
    mapMode: "fema",
    mapVar: "fema_wildfire_expected_annual_loss",
    minVal: 10000,
    format: (v) => `$${Math.round(v).toLocaleString()}/yr`,
  },
  {
    id: "flood_eal",
    icon: "waves",
    tag: "Flood Risk",
    question: "Which county has HIGHER Flood Expected Annual Loss?",
    hint: "Combined inland & coastal flood modeled annual losses ($/yr).",
    sourceNote: "FEMA National Risk Index (NRI) — Inland + Coastal Flood EAL ($/yr)",
    field: "fl",
    mapMode: "fema",
    mapVar: "fema_flood_expected_annual_loss",
    minVal: 25000,
    format: (v) => `$${Math.round(v).toLocaleString()}/yr`,
  },
  {
    id: "total_eal",
    icon: "chart",
    tag: "Total Hazard Loss",
    question: "Which county has HIGHER Total Expected Annual Loss?",
    hint: "Combined FEMA NRI modeled annual economic loss across all 18 natural hazards ($/yr).",
    sourceNote: "FEMA National Risk Index (NRI) — Total Expected Annual Loss ($/yr)",
    field: "eal",
    mapMode: "fema",
    mapVar: "fema_expected_annual_loss",
    minVal: 500000,
    format: (v) => `$${Math.round(v).toLocaleString()}/yr`,
  },
  {
    id: "hurricane_eal",
    icon: "storm",
    tag: "Hurricane Risk",
    question: "Which county has HIGHER Hurricane Expected Annual Loss?",
    hint: "Modeled annual hurricane wind & surge losses ($/yr).",
    sourceNote: "FEMA National Risk Index (NRI) — Hurricane Expected Annual Loss ($/yr)",
    field: "hu",
    mapMode: "fema",
    mapVar: "fema_hurricane_expected_annual_loss",
    minVal: 5000,
    format: (v) => `$${Math.round(v).toLocaleString()}/yr`,
  },
  {
    id: "tornado_eal",
    icon: "tornado",
    tag: "Tornado Risk",
    question: "Which county has HIGHER Tornado Expected Annual Loss?",
    hint: "Modeled annual tornado economic losses ($/yr).",
    sourceNote: "FEMA National Risk Index (NRI) — Tornado Expected Annual Loss ($/yr)",
    field: "to",
    mapMode: "fema",
    mapVar: "fema_tornado_expected_annual_loss",
    minVal: 20000,
    format: (v) => `$${Math.round(v).toLocaleString()}/yr`,
  },
  {
    id: "earthquake_eal",
    icon: "quake",
    tag: "Earthquake Risk",
    question: "Which county has HIGHER Earthquake Expected Annual Loss?",
    hint: "Modeled annualized seismic structural & economic loss ($/yr).",
    sourceNote: "FEMA National Risk Index (NRI) — Earthquake Expected Annual Loss ($/yr)",
    field: "eq",
    mapMode: "fema",
    mapVar: "fema_earthquake_expected_annual_loss",
    minVal: 15000,
    format: (v) => `$${Math.round(v).toLocaleString()}/yr`,
  },
  {
    id: "hail_eal",
    icon: "hail",
    tag: "Severe Hail Risk",
    question: "Which county has HIGHER Hail Expected Annual Loss?",
    hint: "Modeled annual property & crop losses from severe hailstorms ($/yr).",
    sourceNote: "FEMA National Risk Index (NRI) — Hail Expected Annual Loss ($/yr)",
    field: "ha",
    mapMode: "fema",
    mapVar: "fema_hail_expected_annual_loss",
    minVal: 10000,
    format: (v) => `$${Math.round(v).toLocaleString()}/yr`,
  },
  {
    id: "heat_eal",
    icon: "sun",
    tag: "Heat Wave Risk",
    question: "Which county has HIGHER Heat Wave Expected Annual Loss?",
    hint: "FEMA NRI modeled annual losses associated with extreme heat waves ($/yr).",
    sourceNote: "FEMA National Risk Index (NRI) — Heat Wave Expected Annual Loss ($/yr)",
    field: "hw",
    mapMode: "fema",
    mapVar: "fema_heat_wave_expected_annual_loss",
    minVal: 10000,
    format: (v) => `$${Math.round(v).toLocaleString()}/yr`,
  },
  {
    id: "drought_freq",
    icon: "heat",
    tag: "Drought Exposure",
    question: "Which county experiences MORE Drought Days per Year?",
    hint: "FEMA NRI modeled annual drought event-days per year.",
    sourceNote: "FEMA National Risk Index (NRI) — Annualized Drought Frequency",
    field: "dr",
    mapMode: "fema",
    mapVar: "fema_drought_annual_frequency",
    minVal: 2,
    format: (v) => `${Number(v).toFixed(1)} days/yr`,
  },
  {
    id: "nri_score",
    icon: "chart",
    tag: "Composite Risk",
    question: "Which county has a HIGHER Overall FEMA Risk Score?",
    hint: "Composite National Risk Index score (0–100) combining EAL, vulnerability & resilience.",
    sourceNote: "FEMA National Risk Index (NRI) — Composite Risk Score (0–100)",
    field: "nri",
    mapMode: "fema",
    mapVar: "fema_risk_score",
    minVal: 10,
    format: (v) => `${Number(v).toFixed(1)} / 100`,
  },
  {
    id: "resilience_score",
    icon: "shield",
    tag: "Community Resilience",
    question: "Which county has a HIGHER FEMA Community Resilience Score?",
    hint: "FEMA NRI national percentile score (0–100) measuring local capacity to recover from disasters.",
    sourceNote: "FEMA National Risk Index (NRI) — Community Resilience Score (0–100)",
    field: "res",
    mapMode: "fema",
    mapVar: "fema_resilience_score",
    minVal: 5,
    format: (v) => `${Number(v).toFixed(1)} / 100`,
  },
];

function localDateKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function getDuelNumber(dateKey) {
  const [ey, em, ed] = EPOCH_DATE_STR.split("-").map(Number);
  const [y, m, d] = dateKey.split("-").map(Number);
  const t0 = Date.UTC(ey, em - 1, ed);
  const t1 = Date.UTC(y, m - 1, d);
  return Math.max(1, Math.floor((t1 - t0) / 86400000) + 1);
}

function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function loadStore() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") || {};
  } catch {
    return {};
  }
}

function saveStore(obj) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(obj));
  } catch {
    // ignore storage errors
  }
}

function haversineMiles(lat1, lon1, lat2, lon2) {
  if (![lat1, lon1, lat2, lon2].every(Number.isFinite)) return null;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 3958.8 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function pickFairPair(counties, challenge, rng) {
  const pool = counties.filter(
    (c) => Number.isFinite(c[challenge.field]) && c[challenge.field] >= challenge.minVal
  );
  const source = pool.length >= 20 ? pool : counties.filter((c) => Number.isFinite(c[challenge.field]));

  for (let attempt = 0; attempt < 80; attempt++) {
    const a = source[Math.floor(rng() * source.length)];
    const b = source[Math.floor(rng() * source.length)];
    if (!a || !b || a.g === b.g || a.s === b.s) continue;
    const va = Number(a[challenge.field]);
    const vb = Number(b[challenge.field]);
    if (!Number.isFinite(va) || !Number.isFinite(vb) || va === vb) continue;
    const hi = Math.max(va, vb);
    const lo = Math.max(0.01, Math.min(va, vb));
    const ratio = hi / lo;
    if (ratio >= 1.15 && (attempt > 45 || ratio <= 12)) {
      return { a, b };
    }
  }
  return { a: source[0], b: source[1] };
}

function buildRounds(counties, seedStr) {
  const rng = mulberry32(hashString(seedStr));
  const pool = [...CHALLENGES];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const selected = pool.slice(0, 5);
  return selected.map((challenge) => {
    const { a, b } = pickFairPair(counties, challenge, rng);
    return { challenge, a, b };
  });
}

/* ============================ Interactive Composite US Map ============================ */

function createAlbersProjector(phi1Deg, phi2Deg, lon0Deg, lat0Deg) {
  const rad = Math.PI / 180;
  const phi1 = phi1Deg * rad;
  const phi2 = phi2Deg * rad;
  const phi0 = lat0Deg * rad;
  const lambda0 = lon0Deg * rad;
  const n = 0.5 * (Math.sin(phi1) + Math.sin(phi2));
  const C = Math.cos(phi1) * Math.cos(phi1) + 2 * n * Math.sin(phi1);
  const rho0 = Math.sqrt(C - 2 * n * Math.sin(phi0)) / n;

  return (lonDeg, latDeg) => {
    const phi = latDeg * rad;
    const lambda = lonDeg * rad;
    const theta = n * (lambda - lambda0);
    const inner = Math.max(0.0001, C - 2 * n * Math.sin(phi));
    const rho = Math.sqrt(inner) / n;
    return [rho * Math.sin(theta), rho0 - rho * Math.cos(theta)];
  };
}

function createUsCompositeProjector() {
  const conus = createAlbersProjector(29.5, 45.5, -96, 37.5);
  const alaska = createAlbersProjector(55, 65, -154, 62);
  const hawaii = createAlbersProjector(18, 23, -157, 20.5);

  return (lonRaw, latRaw, stateAbbr = "") => {
    let lon = Number(lonRaw);
    const lat = Number(latRaw);
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null;
    if (lon > 0) lon -= 360; // keep western Aleutians contiguous

    if (stateAbbr === "AK" || (lat > 50.5 && lon < -128)) {
      const [ax, ay] = alaska(lon, lat);
      return [-0.34 + ax * 0.28, 0.175 - ay * 0.28];
    }
    if (stateAbbr === "HI" || (lat < 24 && lon < -150)) {
      const [hx, hy] = hawaii(lon, lat);
      return [-0.195 + hx * 0.85, 0.18 - hy * 0.85];
    }
    const [cx, cy] = conus(lon, lat);
    return [cx, -cy];
  };
}

function createUsMapWidget(canvas, getTheme) {
  const proj = createUsCompositeProjector();
  let projectedStates = []; // [{ abbr, name, rings: [[[x, y], ...]] }]
  let viewMode = "us"; // "us" | "focus"
  let camX = 0; // normalized map center offset
  let camY = 0;
  let camScale = 1;
  let baseBounds = { minX: -0.45, maxX: 0.45, minY: -0.28, maxY: 0.28 };
  let activeRoundState = null;
  let hoveredSide = null; // "a" | "b" | null
  let summaryModePins = null; // [{ roundIdx, lat, lon, state, name, won }]

  function loadStates(geojson) {
    projectedStates = [];
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (const feat of geojson?.features || []) {
      const p = feat.properties || {};
      const abbr = String(p.STUSPS || "").toUpperCase();
      if (abbr === "PR" || abbr === "VI" || abbr === "GU" || abbr === "AS" || abbr === "MP") continue;

      const geom = feat.geometry || {};
      const polys = geom.type === "Polygon" ? [geom.coordinates] : (geom.type === "MultiPolygon" ? geom.coordinates : []);
      const rings = [];

      for (const poly of polys) {
        for (const ring of poly) {
          if (abbr === "HI" && ring.length && ring[0][0] < -160.6) continue;
          const pts = [];
          for (const coord of ring) {
            const pt = proj(coord[0], coord[1], abbr);
            if (!pt) continue;
            pts.push(pt);
            if (pt[0] < minX) minX = pt[0];
            if (pt[0] > maxX) maxX = pt[0];
            if (pt[1] < minY) minY = pt[1];
            if (pt[1] > maxY) maxY = pt[1];
          }
          if (pts.length >= 3) rings.push(pts);
        }
      }
      if (rings.length) {
        projectedStates.push({ abbr, name: p.NAME || abbr, rings });
      }
    }

    if (Number.isFinite(minX)) {
      baseBounds = { minX, maxX, minY, maxY };
    }
    resetCamera();
  }

  function resetCamera() {
    const cx = (baseBounds.minX + baseBounds.maxX) / 2;
    const cy = (baseBounds.minY + baseBounds.maxY) / 2;

    if (viewMode === "focus" && activeRoundState) {
      const pa = proj(activeRoundState.a.lon, activeRoundState.a.lat, activeRoundState.a.s);
      const pb = proj(activeRoundState.b.lon, activeRoundState.b.lat, activeRoundState.b.s);
      if (pa && pb) {
        const spanW = Math.max(0.14, Math.abs(pa[0] - pb[0]) * 1.85);
        const spanH = Math.max(0.1, Math.abs(pa[1] - pb[1]) * 1.85);
        const baseW = Math.max(0.1, baseBounds.maxX - baseBounds.minX);
        const baseH = Math.max(0.1, baseBounds.maxY - baseBounds.minY);
        camScale = Math.max(1.25, Math.min(3.6, Math.min(baseW / spanW, baseH / spanH)));
        camX = (pa[0] + pb[0]) / 2;
        camY = (pa[1] + pb[1]) / 2;
        draw();
        return;
      }
    }

    camX = cx;
    camY = cy;
    camScale = 1;
    draw();
  }

  function toScreen(pt, width, height) {
    const pad = 22;
    const drawW = Math.max(40, width - pad * 2);
    const drawH = Math.max(40, height - pad * 2);
    const dataW = Math.max(0.01, baseBounds.maxX - baseBounds.minX);
    const dataH = Math.max(0.01, baseBounds.maxY - baseBounds.minY);
    const fitScale = Math.min(drawW / dataW, drawH / dataH) * camScale;
    const sx = width / 2 + (pt[0] - camX) * fitScale;
    const sy = height / 2 + (pt[1] - camY) * fitScale;
    return [sx, sy, fitScale];
  }

  function drawPin(ctx, x, y, label, fillColor, ringColor, highlighted, subLabel, width) {
    ctx.save();
    if (highlighted) {
      ctx.beginPath();
      ctx.arc(x, y, 16, 0, Math.PI * 2);
      ctx.fillStyle = fillColor === "#38bdf8" || fillColor === "#0284c7"
        ? "rgba(56, 189, 248, 0.25)"
        : "rgba(251, 146, 60, 0.28)";
      ctx.fill();
    }

    ctx.beginPath();
    ctx.arc(x, y, highlighted ? 11.5 : 10, 0, Math.PI * 2);
    ctx.fillStyle = fillColor;
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = ringColor;
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.font = "800 10.5px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, x, y + 0.5);

    if (subLabel) {
      ctx.font = "700 10.5px system-ui, -apple-system, sans-serif";
      const tw = ctx.measureText(subLabel).width;
      const boxW = tw + 12;
      const boxH = 19;
      let lx = x - boxW / 2;
      lx = Math.max(6, Math.min(width - boxW - 6, lx));
      const ly = y < 34 ? y + 15 : y - 33;

      ctx.fillStyle = getTheme() === "light" ? "rgba(255,255,255,0.92)" : "rgba(15, 18, 25, 0.9)";
      ctx.strokeStyle = fillColor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(lx, ly, boxW, boxH, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = getTheme() === "light" ? "#0f172a" : "#f4f4f5";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(subLabel, lx + boxW / 2, ly + boxH / 2 + 0.5);
    }
    ctx.restore();
  }

  function draw() {
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const targetW = Math.round(rect.width * dpr);
    const targetH = Math.round(rect.height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext("2d");
    ctx.save();
    ctx.scale(dpr, dpr);

    const w = rect.width;
    const h = rect.height;
    const light = getTheme() === "light";

    ctx.fillStyle = light ? "#f8fafc" : "#0b0d12";
    ctx.fillRect(0, 0, w, h);

    // Subtle dot grid like reference map canvas
    ctx.fillStyle = light ? "rgba(148,163,184,0.16)" : "rgba(148,163,184,0.06)";
    for (let gx = 20; gx < w; gx += 28) {
      for (let gy = 20; gy < h; gy += 28) {
        ctx.fillRect(gx, gy, 1.5, 1.5);
      }
    }

    const stateA = activeRoundState?.a?.s || "";
    const stateB = activeRoundState?.b?.s || "";

    // Draw all US states
    for (const st of projectedStates) {
      let fill = light ? "#e2e8f0" : "#1b1f29";
      let stroke = light ? "#94a3b8" : "#323746";
      let lineW = 0.85;

      if (!summaryModePins && activeRoundState) {
        if (st.abbr === stateA) {
          fill = light ? "rgba(2, 132, 199, 0.22)" : "rgba(56, 189, 248, 0.18)";
          stroke = light ? "#0284c7" : "#38bdf8";
          lineW = hoveredSide === "a" ? 1.8 : 1.2;
        } else if (st.abbr === stateB) {
          fill = light ? "rgba(234, 88, 12, 0.2)" : "rgba(251, 146, 60, 0.18)";
          stroke = light ? "#ea580c" : "#fb923c";
          lineW = hoveredSide === "b" ? 1.8 : 1.2;
        }
      }

      ctx.beginPath();
      for (const ring of st.rings) {
        ring.forEach((pt, idx) => {
          const [sx, sy] = toScreen(pt, w, h);
          if (idx === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        });
        ctx.closePath();
      }
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.lineWidth = lineW;
      ctx.strokeStyle = stroke;
      ctx.stroke();
    }

    const ringStroke = light ? "#ffffff" : "#090a0d";

    if (summaryModePins && summaryModePins.length) {
      // Draw summary pins numbered 1..5
      const pts = [];
      for (const item of summaryModePins) {
        const pt = proj(item.lon, item.lat, item.state);
        if (!pt) continue;
        const [sx, sy] = toScreen(pt, w, h);
        pts.push({ sx, sy, item });
      }
      if (pts.length >= 2) {
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = light ? "rgba(15, 23, 42, 0.35)" : "rgba(244, 244, 245, 0.28)";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
        ctx.stroke();
        ctx.restore();
      }
      for (const p of pts) {
        const col = p.item.won ? "#10b981" : "#ef4444";
        drawPin(ctx, p.sx, p.sy, String(p.item.roundIdx + 1), col, ringStroke, false, "", w);
      }
    } else if (activeRoundState) {
      const pa = proj(activeRoundState.a.lon, activeRoundState.a.lat, activeRoundState.a.s);
      const pb = proj(activeRoundState.b.lon, activeRoundState.b.lat, activeRoundState.b.s);

      if (pa && pb) {
        const [ax, ay] = toScreen(pa, w, h);
        const [bx, by] = toScreen(pb, w, h);

        // Dashed geodesic arc connecting A & B
        ctx.save();
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = light ? "rgba(15, 23, 42, 0.48)" : "rgba(244, 244, 245, 0.52)";
        ctx.lineWidth = 1.6;
        const mx = (ax + bx) / 2;
        const my = (ay + by) / 2 - Math.min(36, Math.hypot(bx - ax, by - ay) * 0.16);
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.quadraticCurveTo(mx, my, bx, by);
        ctx.stroke();
        ctx.restore();

        const shortA = `${activeRoundState.a.n.replace(/\s+(County|Parish|Borough|Census Area|Planning Region)$/i, "")}, ${activeRoundState.a.s}`;
        const shortB = `${activeRoundState.b.n.replace(/\s+(County|Parish|Borough|Census Area|Planning Region)$/i, "")}, ${activeRoundState.b.s}`;
        const colA = light ? "#0284c7" : "#38bdf8";
        const colB = light ? "#ea580c" : "#fb923c";

        drawPin(ctx, ax, ay, "A", colA, ringStroke, hoveredSide === "a" || !hoveredSide, shortA, w);
        drawPin(ctx, bx, by, "B", colB, ringStroke, hoveredSide === "b" || !hoveredSide, shortB, w);
      }
    }

    ctx.restore();
  }

  // Pan & Zoom interactions
  let dragging = false;
  let dragLastX = 0;
  let dragLastY = 0;

  canvas?.addEventListener("pointerdown", (e) => {
    dragging = true;
    dragLastX = e.clientX;
    dragLastY = e.clientY;
    canvas.setPointerCapture?.(e.pointerId);
  });

  window.addEventListener("pointermove", (e) => {
    if (!dragging || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    const pad = 22;
    const drawW = Math.max(40, rect.width - pad * 2);
    const drawH = Math.max(40, rect.height - pad * 2);
    const dataW = Math.max(0.01, baseBounds.maxX - baseBounds.minX);
    const dataH = Math.max(0.01, baseBounds.maxY - baseBounds.minY);
    const fitScale = Math.min(drawW / dataW, drawH / dataH) * camScale;

    camX -= (e.clientX - dragLastX) / fitScale;
    camY -= (e.clientY - dragLastY) / fitScale;
    dragLastX = e.clientX;
    dragLastY = e.clientY;
    draw();
  });

  window.addEventListener("pointerup", () => {
    dragging = false;
  });

  canvas?.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.16 : 0.86;
      camScale = Math.max(0.85, Math.min(7, camScale * factor));
      draw();
    },
    { passive: false }
  );

  window.addEventListener("resize", () => draw());

  return {
    loadStates,
    setRound(round) {
      summaryModePins = null;
      activeRoundState = round;
      resetCamera();
    },
    setSummaryPins(pins) {
      activeRoundState = null;
      summaryModePins = pins;
      viewMode = "us";
      resetCamera();
    },
    setViewMode(mode) {
      viewMode = mode === "focus" ? "focus" : "us";
      resetCamera();
    },
    setHover(side) {
      hoveredSide = side;
      draw();
    },
    recenter: resetCamera,
    redraw: draw,
  };
}

/* ============================ Main App ============================ */

(async function initPerilDuel() {
  const todayKey = localDateKey();
  const duelNum = getDuelNumber(todayKey);

  // Default to dark theme matching iCHARM Games unless user explicitly toggled light
  const savedTheme = localStorage.getItem("icharm_theme") || "dark";
  document.documentElement.setAttribute("data-theme", savedTheme);

  const themeBtn = document.getElementById("pdThemeBtn");
  const syncThemeIcon = () => {
    if (!themeBtn) return;
    themeBtn.innerHTML = iconSvg(document.documentElement.getAttribute("data-theme") === "light" ? "moon" : "sun", 15);
  };
  syncThemeIcon();

  const els = {
    duelNum: document.getElementById("pdDuelNumber"),
    roundLabel: document.getElementById("pdRoundLabel"),
    dailyModeBtn: document.getElementById("pdDailyModeBtn"),
    practiceModeBtn: document.getElementById("pdPracticeModeBtn"),
    howBtn: document.getElementById("pdHowBtn"),
    howModal: document.getElementById("pdHowModal"),
    howClose: document.getElementById("pdHowClose"),
    dots: document.getElementById("pdDots"),
    roundView: document.getElementById("pdRoundView"),
    catTag: document.getElementById("pdCategoryTag"),
    question: document.getElementById("pdQuestionTitle"),
    hint: document.getElementById("pdQuestionHint"),
    arena: document.getElementById("pdArena"),
    cardA: document.getElementById("pdCardA"),
    cardB: document.getElementById("pdCardB"),
    nameA: document.getElementById("pdNameA"),
    nameB: document.getElementById("pdNameB"),
    stateA: document.getElementById("pdStateA"),
    stateB: document.getElementById("pdStateB"),
    popA: document.getElementById("pdPopA"),
    popB: document.getElementById("pdPopB"),
    revealA: document.getElementById("pdRevealA"),
    revealB: document.getElementById("pdRevealB"),
    valA: document.getElementById("pdValA"),
    valB: document.getElementById("pdValB"),
    statusA: document.getElementById("pdStatusA"),
    statusB: document.getElementById("pdStatusB"),
    roundFooter: document.getElementById("pdRoundFooter"),
    resultBanner: document.getElementById("pdResultBanner"),
    exploreLink: document.getElementById("pdExploreLink"),
    nextBtn: document.getElementById("pdNextBtn"),
    contextText: document.getElementById("pdContextText"),
    summaryCard: document.getElementById("pdSummaryCard"),
    summaryScore: document.getElementById("pdSummaryScore"),
    summaryTitle: document.getElementById("pdSummaryTitle"),
    summarySub: document.getElementById("pdSummarySub"),
    summaryGrid: document.getElementById("pdSummaryGrid"),
    shareBtn: document.getElementById("pdShareBtn"),
    practiceBtn: document.getElementById("pdPracticeBtn"),
    countdown: document.getElementById("pdCountdown"),
    statsBtn: document.getElementById("pdStatsBtn"),
    statsModal: document.getElementById("pdStatsModal"),
    statsClose: document.getElementById("pdStatsClose"),
    mapCanvas: document.getElementById("pdUsMapCanvas"),
    mapUsBtn: document.getElementById("pdMapUsBtn"),
    mapFocusBtn: document.getElementById("pdMapFocusBtn"),
    mapRecenterBtn: document.getElementById("pdMapRecenterBtn"),
    mapLegA: document.getElementById("pdMapLegA"),
    mapLegB: document.getElementById("pdMapLegB"),
    mapLegend: document.getElementById("pdMapLegend"),
    mapHint: document.getElementById("pdMapHint"),
  };

  els.duelNum.textContent = `Daily #${duelNum}`;

  const usMap = createUsMapWidget(els.mapCanvas, () => document.documentElement.getAttribute("data-theme") || "dark");

  themeBtn?.addEventListener("click", () => {
    const cur = document.documentElement.getAttribute("data-theme") === "light" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", cur);
    localStorage.setItem("icharm_theme", cur);
    syncThemeIcon();
    usMap.redraw();
  });

  let counties = [];
  try {
    const [countyResp, statesResp] = await Promise.all([
      fetch(DATA_URL),
      fetch(STATES_URL).catch(() => null),
    ]);
    if (!countyResp.ok) throw new Error(`HTTP ${countyResp.status}`);
    counties = await countyResp.json();
    if (statesResp && statesResp.ok) {
      const statesGj = await statesResp.json();
      usMap.loadStates(statesGj);
    }
  } catch (err) {
    els.question.textContent = "Could not load Peril Duel county dataset.";
    console.error(err);
    return;
  }

  let isPractice = false;
  let practiceCounter = 0;
  let rounds = buildRounds(counties, `daily:${todayKey}`);
  let currentRound = 0;
  let results = [];
  let countdownTimer = null;

  const store = loadStore();
  if (!store.stats) {
    store.stats = { played: 0, streak: 0, best: 0, perfect: 0, lastDate: null };
  }

  function updateStatsModalUI() {
    const s = store.stats;
    document.getElementById("pdModalPlayed").textContent = s.played;
    document.getElementById("pdModalStreak").textContent = s.streak;
    document.getElementById("pdModalBest").textContent = s.best;
    document.getElementById("pdModalPerfect").textContent = s.perfect;
    document.getElementById("pdStatPlayed").textContent = s.played;
    document.getElementById("pdStatStreak").textContent = s.streak;
    document.getElementById("pdStatBest").textContent = s.best;
    document.getElementById("pdStatPerfect").textContent = s.perfect;
  }

  function syncModeButtons() {
    els.dailyModeBtn?.classList.toggle("is-active", !isPractice);
    els.practiceModeBtn?.classList.toggle("is-active", isPractice);
    els.duelNum.textContent = isPractice ? `Practice #${practiceCounter}` : `Daily #${duelNum}`;
  }

  els.statsBtn?.addEventListener("click", () => {
    updateStatsModalUI();
    els.statsModal?.classList.remove("hidden");
  });
  els.statsClose?.addEventListener("click", () => els.statsModal?.classList.add("hidden"));
  els.statsModal?.addEventListener("click", (e) => {
    if (e.target === els.statsModal) els.statsModal.classList.add("hidden");
  });

  els.howBtn?.addEventListener("click", () => els.howModal?.classList.remove("hidden"));
  els.howClose?.addEventListener("click", () => els.howModal?.classList.add("hidden"));
  els.howModal?.addEventListener("click", (e) => {
    if (e.target === els.howModal) els.howModal.classList.add("hidden");
  });

  els.mapUsBtn?.addEventListener("click", () => {
    els.mapUsBtn.classList.add("is-active");
    els.mapFocusBtn.classList.remove("is-active");
    usMap.setViewMode("us");
  });
  els.mapFocusBtn?.addEventListener("click", () => {
    els.mapFocusBtn.classList.add("is-active");
    els.mapUsBtn.classList.remove("is-active");
    usMap.setViewMode("focus");
  });
  els.mapRecenterBtn?.addEventListener("click", () => usMap.recenter());

  els.cardA?.addEventListener("mouseenter", () => usMap.setHover("a"));
  els.cardA?.addEventListener("mouseleave", () => usMap.setHover(null));
  els.cardB?.addEventListener("mouseenter", () => usMap.setHover("b"));
  els.cardB?.addEventListener("mouseleave", () => usMap.setHover(null));

  function renderDots() {
    els.dots.innerHTML = rounds
      .map((_, idx) => {
        const res = results[idx];
        let cls = "pd-dot";
        if (res) cls += res.won ? " is-win" : " is-loss";
        else if (idx === currentRound && !els.roundView.classList.contains("hidden")) cls += " is-current";
        return `<span class="${cls}"></span>`;
      })
      .join("");
  }

  function renderRound() {
    const r = rounds[currentRound];
    if (!r) return;

    syncModeButtons();
    els.roundView.classList.remove("hidden");
    els.summaryCard.classList.add("hidden");
    els.roundFooter.classList.add("hidden");

    els.roundLabel.textContent = `Round ${currentRound + 1} of ${rounds.length}`;
    els.catTag.innerHTML = `${iconSvg(r.challenge.icon, 13)}${r.challenge.tag}`;
    els.question.textContent = r.challenge.question;
    els.hint.textContent = r.challenge.hint;

    els.nameA.textContent = r.a.n;
    els.stateA.textContent = r.a.s;
    els.popA.textContent = `Pop: ${Number(r.a.pop || 0).toLocaleString()}`;

    els.nameB.textContent = r.b.n;
    els.stateB.textContent = r.b.s;
    els.popB.textContent = `Pop: ${Number(r.b.pop || 0).toLocaleString()}`;

    [els.cardA, els.cardB].forEach((c) => {
      c.disabled = false;
      c.classList.remove("is-winner", "is-loser-picked");
    });
    els.revealA.classList.add("hidden");
    els.revealB.classList.add("hidden");

    const dist = haversineMiles(r.a.lat, r.a.lon, r.b.lat, r.b.lon);
    const distTxt = Number.isFinite(dist) ? ` • ${Math.round(dist).toLocaleString()} miles apart` : "";
    els.contextText.textContent = `${r.challenge.sourceNote}${distTxt}`;

    if (els.mapLegA) els.mapLegA.textContent = `${r.a.n.replace(/\s+(County|Parish|Borough|Census Area|Planning Region)$/i, "")}, ${r.a.s}`;
    if (els.mapLegB) els.mapLegB.textContent = `${r.b.n.replace(/\s+(County|Parish|Borough|Census Area|Planning Region)$/i, "")}, ${r.b.s}`;
    if (els.mapLegend) els.mapLegend.classList.remove("hidden");
    if (els.mapHint) els.mapHint.textContent = "Drag to pan • Scroll to zoom";

    usMap.setRound(r);
    renderDots();

    if (results[currentRound]) {
      applyRevealUI(results[currentRound].pick, false);
    }
  }

  function applyRevealUI(pick, recordProgress) {
    const r = rounds[currentRound];
    const f = r.challenge.field;
    const va = Number(r.a[f]);
    const vb = Number(r.b[f]);
    const winner = va >= vb ? "a" : "b";
    const won = pick === winner;

    if (recordProgress) {
      results[currentRound] = { won, pick, va, vb };
      if (!isPractice) {
        store.daily = { date: todayKey, results };
        if (results.length === rounds.length) {
          const score = results.filter((x) => x.won).length;
          if (store.stats.lastDate !== todayKey) {
            const yesterday = new Date();
            yesterday.setDate(yesterday.getDate() - 1);
            const yKey = localDateKey(yesterday);
            store.stats.played += 1;
            store.stats.streak = store.stats.lastDate === yKey ? store.stats.streak + 1 : 1;
            store.stats.best = Math.max(store.stats.best, store.stats.streak);
            if (score === rounds.length) store.stats.perfect += 1;
            store.stats.lastDate = todayKey;
          }
        }
        saveStore(store);
      }
    }

    els.cardA.disabled = true;
    els.cardB.disabled = true;

    els.valA.textContent = r.challenge.format(va);
    els.valB.textContent = r.challenge.format(vb);
    els.statusA.textContent = winner === "a" ? "Higher ✓" : "";
    els.statusB.textContent = winner === "b" ? "Higher ✓" : "";
    els.revealA.classList.remove("hidden");
    els.revealB.classList.remove("hidden");

    if (winner === "a") {
      els.cardA.classList.add("is-winner");
      if (pick === "b") els.cardB.classList.add("is-loser-picked");
    } else {
      els.cardB.classList.add("is-winner");
      if (pick === "a") els.cardA.classList.add("is-loser-picked");
    }

    const winCounty = winner === "a" ? r.a : r.b;
    const loseCounty = winner === "a" ? r.b : r.a;
    const hi = Math.max(va, vb);
    const lo = Math.max(0.01, Math.min(va, vb));
    const pctMore = Math.round(((hi - lo) / lo) * 100);

    els.resultBanner.textContent = won
      ? `✓ Correct! ${winCounty.n}, ${winCounty.s} is ${pctMore.toLocaleString()}% higher than ${loseCounty.n}, ${loseCounty.s}.`
      : `✕ ${winCounty.n}, ${winCounty.s} is ${pctMore.toLocaleString()}% higher than ${loseCounty.n}, ${loseCounty.s}.`;
    els.resultBanner.style.color = won ? "var(--good)" : "var(--bad)";

    els.exploreLink.href = `index.html#mode=${encodeURIComponent(r.challenge.mapMode)}&geo=county&var=${encodeURIComponent(r.challenge.mapVar)}`;
    els.nextBtn.textContent = currentRound + 1 >= rounds.length ? "See Final Score →" : "Next Round →";
    els.roundFooter.classList.remove("hidden");
    renderDots();
  }

  function showSummary() {
    syncModeButtons();
    els.roundView.classList.add("hidden");
    els.summaryCard.classList.remove("hidden");
    els.roundLabel.textContent = "Complete";
    els.catTag.innerHTML = `${iconSvg("chart", 13)}Summary`;

    const score = results.filter((x) => x.won).length;
    els.summaryScore.textContent = `${score} / ${rounds.length}`;
    els.summaryTitle.textContent = isPractice
      ? "Practice Duel Complete!"
      : `Daily Peril Duel #${duelNum} Complete!`;
    els.summarySub.textContent =
      score === 5
        ? "Perfect 5/5! Elite catastrophe risk instincts."
        : score >= 3
          ? "Solid risk instincts! Compare another 5 counties or share your grid."
          : "Tough matchups today — explore the metrics on the map or try a practice round!";

    els.summaryGrid.innerHTML = rounds
      .map((r, i) => {
        const res = results[i];
        const winC = res.va >= res.vb ? r.a : r.b;
        const winVal = r.challenge.format(Math.max(res.va, res.vb));
        return `
          <div class="pd-summary-row">
            <span><span class="pd-result-dot ${res.won ? "win" : "loss"}"></span><strong>${iconSvg(r.challenge.icon, 12)}${r.challenge.tag}</strong>: ${r.a.n} (${r.a.s}) vs ${r.b.n} (${r.b.s})</span>
            <strong>${winC.n}: ${winVal}</strong>
          </div>
        `;
      })
      .join("");

    els.contextText.textContent = "Showing all 5 winning counties on the US map (green = correct pick, red = missed).";
    if (els.mapLegend) els.mapLegend.classList.add("hidden");
    if (els.mapHint) els.mapHint.textContent = "Rounds 1–5 winning counties • Drag to pan • Scroll to zoom";

    const summaryPins = rounds.map((r, i) => {
      const res = results[i];
      const winC = res.va >= res.vb ? r.a : r.b;
      return {
        roundIdx: i,
        lat: winC.lat,
        lon: winC.lon,
        state: winC.s,
        name: winC.n,
        won: res.won,
      };
    });
    usMap.setSummaryPins(summaryPins);

    updateStatsModalUI();
    renderDots();

    if (countdownTimer) clearInterval(countdownTimer);
    const updateClock = () => {
      const now = new Date();
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      const diff = Math.max(0, midnight - now);
      const hrs = String(Math.floor(diff / 3600000)).padStart(2, "0");
      const mins = String(Math.floor((diff % 3600000) / 60000)).padStart(2, "0");
      const secs = String(Math.floor((diff % 60000) / 1000)).padStart(2, "0");
      els.countdown.textContent = `Next Daily Peril Duel in ${hrs}:${mins}:${secs}`;
    };
    updateClock();
    countdownTimer = setInterval(updateClock, 1000);
  }

  function startPracticeRound() {
    isPractice = true;
    practiceCounter += 1;
    rounds = buildRounds(counties, `practice:${Date.now()}:${practiceCounter}`);
    currentRound = 0;
    results = [];
    renderRound();
  }

  function switchToDaily() {
    isPractice = false;
    rounds = buildRounds(counties, `daily:${todayKey}`);
    results = Array.isArray(store.daily?.date === todayKey ? store.daily.results : null)
      ? store.daily.results
      : [];
    if (results.length >= rounds.length) {
      showSummary();
      return;
    }
    currentRound = results.length;
    renderRound();
  }

  els.cardA.addEventListener("click", () => applyRevealUI("a", true));
  els.cardB.addEventListener("click", () => applyRevealUI("b", true));

  els.nextBtn.addEventListener("click", () => {
    if (currentRound + 1 >= rounds.length) {
      showSummary();
    } else {
      currentRound += 1;
      renderRound();
    }
  });

  els.shareBtn.addEventListener("click", () => {
    const score = results.filter((x) => x.won).length;
    const grid = results.map((r) => (r.won ? "🟩" : "🟥")).join("");
    const title = isPractice ? "iCHARM Risk Peril Duel (Practice)" : `iCHARM Risk Peril Duel #${duelNum}`;
    const txt = `${title} — ${score}/${rounds.length}\n${grid}\n${window.location.href}`;
    navigator.clipboard?.writeText(txt).then(() => {
      const orig = els.shareBtn.innerHTML;
      els.shareBtn.innerHTML = `${iconSvg("check", 14)}Copied!`;
      setTimeout(() => {
        els.shareBtn.innerHTML = orig;
      }, 2000);
    }).catch(() => {});
  });

  els.practiceBtn?.addEventListener("click", startPracticeRound);
  els.practiceModeBtn?.addEventListener("click", startPracticeRound);
  els.dailyModeBtn?.addEventListener("click", () => {
    if (isPractice) switchToDaily();
  });

  // Restore today's daily state if user refreshes tab
  if (store.daily?.date === todayKey && Array.isArray(store.daily.results)) {
    results = store.daily.results;
    if (results.length >= rounds.length) {
      showSummary();
      return;
    }
    currentRound = results.length;
  }

  renderRound();
})();
