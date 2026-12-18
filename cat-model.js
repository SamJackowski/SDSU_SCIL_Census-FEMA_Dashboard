import { iconSvg } from "./icons.js";
import {
  SCENARIO_CATALOG,
  evaluateScenarioOnPortfolio,
  createScenarioFootprintMap,
  extractTemplateDraft,
  buildCustomScenarioFromDraft,
} from "./cat-scenarios.js";

/**
 * Catastrophe Model & Portfolio EP Curve Engine
 * - Step 1: Runs 10,000-year correlated Compound Poisson Monte Carlo simulations
 *   calibrated to 2023 FEMA National Risk Index EAL, Annualized Frequency, and Property Exposure
 * - Step 2: Deterministic Physical Scenario Replay (Parametric Hurricane Wind Swaths,
 *   Earthquake PGA Attenuation + Live USGS Quakes, WUI Wildfire Corridors, Hazus MDR Curves)
 */

export function createCatModelTab({
  getState,
  getPlotTheme,
  isDarkMode,
  escapeHtml,
  loadParquet,
  loadTractMetadata,
  tractStates,
  ensureCountyRows,
  getCountyLookup,
  getFilteredMapSelection,
}) {
  const CONTAINER_ID = "catModelRoot";
  let countyByGeoid = null;
  let countyCoordsByGeoid = new Map();
  let countyListSorted = [];
  let tractStateVarCache = new Map();
  let initialized = false;
  let pickerPopulated = false;
  let engineMode = "stochastic"; // "stochastic" | "scenario"
  let activePreset = "diversified";
  let currentPortfolio = [];
  let simYears = 10000;
  let deductiblePct = 0.02;
  let attachPct = 0.02;
  let exhaustPct = 0.15;
  let correlatedMode = true;
  let perilFilter = "all";
  let lastSimulation = null;

  // Step 2 Deterministic Scenario State
  const CUSTOM_STORAGE_KEY = "icharm_cat_custom_scenarios_v1";
  let customScenarios = loadSavedCustomScenarios();
  let usgsScenarios = [];
  let scenariosList = [...customScenarios, ...SCENARIO_CATALOG];
  let activeScenarioId = SCENARIO_CATALOG[0].id;
  let scenarioStressPct = 0;
  let scenarioRetrofits = false;
  let lastScenarioResult = null;
  let footprintMap = null;
  let statesGeoLoaded = false;

  // Custom Scenario Builder State
  let customBuilderOpen = false;
  let customDraft = extractTemplateDraft(SCENARIO_CATALOG[0]);
  let customPickMode = null; // null | "start" | "end"

  const SCENARIO_GROUPS = [
    { key: "custom", label: "Custom Scenarios (Saved)" },
    { key: "live_usgs", label: "Live USGS M4.5+ Earthquakes" },
    { key: "hurricane", label: "Hurricanes & Coastal Surge" },
    { key: "earthquake", label: "Earthquakes & Seismic Faults" },
    { key: "wildfire", label: "Wildfires (WUI Conflagrations)" },
    { key: "flood", label: "Floods & Atmospheric Rivers" },
    { key: "scs", label: "Tornado, Derecho & Hail Outbreaks" },
  ];

  function loadSavedCustomScenarios() {
    try {
      const raw = localStorage.getItem(CUSTOM_STORAGE_KEY);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return [];
      return arr
        .filter((item) => item && item.customDraft && item.id)
        .map((item) => buildCustomScenarioFromDraft(item.customDraft, String(item.id)));
    } catch (_) {
      return [];
    }
  }

  function saveCustomScenarios() {
    try {
      const payload = customScenarios.map((s) => ({ id: s.id, customDraft: s.customDraft }));
      localStorage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify(payload));
    } catch (_) {
      // Ignore storage quota / privacy mode errors
    }
  }

  function rebuildScenariosList() {
    scenariosList = [...customScenarios, ...SCENARIO_CATALOG, ...usgsScenarios];
    const sel = document.getElementById("catScenSelect");
    if (sel) {
      sel.innerHTML = buildScenarioOptionsHtml(scenariosList);
      if (!scenariosList.some((s) => s.id === activeScenarioId)) {
        activeScenarioId = SCENARIO_CATALOG[0].id;
      }
      sel.value = activeScenarioId;
    }
    updateCustomDelBtnVisibility();
  }

  function updateCustomDelBtnVisibility() {
    const delBtn = document.getElementById("catCustomDelBtn");
    if (!delBtn) return;
    const isCustom = customScenarios.some((s) => s.id === activeScenarioId);
    delBtn.classList.toggle("hidden", !isCustom || customBuilderOpen);
  }

  function buildScenarioOptionsHtml(list, excludeCustomAndLive = false) {
    return SCENARIO_GROUPS.map((grp) => {
      if (excludeCustomAndLive && (grp.key === "custom" || grp.key === "live_usgs")) return "";
      const items = list.filter((s) => {
        if (grp.key === "custom") return Boolean(s.isCustom);
        if (grp.key === "live_usgs") return String(s.id).startsWith("usgs_live_");
        return s.peril === grp.key && !s.isCustom && !String(s.id).startsWith("usgs_live_");
      });
      if (!items.length) return "";
      const opts = items.map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)}</option>`).join("");
      return `<optgroup label="${escapeHtml(grp.label)}">${opts}</optgroup>`;
    }).join("");
  }

  function perilSelectValueFromDraft(d) {
    if (d.peril === "scs") return `scs_${d.subType || "tornado"}`;
    return d.peril || "hurricane";
  }

  function setCustomPickMode(mode) {
    customPickMode = mode === "start" || mode === "end" ? mode : null;
    footprintMap?.setPickMode(customPickMode);
    document.getElementById("catCustPickStartBtn")?.classList.toggle("is-active", customPickMode === "start");
    document.getElementById("catCustPickEndBtn")?.classList.toggle("is-active", customPickMode === "end");
    const banner = document.getElementById("catMapPickBanner");
    if (banner) {
      if (customPickMode === "start") {
        banner.textContent = "Click anywhere on the map to set the Origin / Landfall / Epicenter (Esc to cancel)";
        banner.classList.remove("hidden");
      } else if (customPickMode === "end") {
        banner.textContent = "Click anywhere on the map to set the Track End / 2nd Core (Esc to cancel)";
        banner.classList.remove("hidden");
      } else {
        banner.classList.add("hidden");
      }
    }
  }

  function renderCustomParamsHtml(d) {
    const pKey = perilSelectValueFromDraft(d);
    if (pKey === "hurricane") {
      const catLbl = d.vmax >= 157 ? "Cat 5" : d.vmax >= 130 ? "Cat 4" : d.vmax >= 111 ? "Cat 3" : d.vmax >= 96 ? "Cat 2" : d.vmax >= 74 ? "Cat 1" : "TS";
      return `
        <div class="cat-cust-param">
          <div class="cat-treaty-head"><span>Peak Sustained Wind</span><strong id="catCustVmaxLbl">${Math.round(d.vmax)} mph (${catLbl})</strong></div>
          <input type="range" data-cust-field="vmax" min="65" max="190" step="5" value="${Math.round(d.vmax)}">
        </div>
        <div class="cat-cust-param">
          <div class="cat-treaty-head"><span>Radius of Max Wind (RMW)</span><strong id="catCustRmwLbl">${Math.round(d.rmw)} mi</strong></div>
          <input type="range" data-cust-field="rmw" min="12" max="85" step="2" value="${Math.round(d.rmw)}">
        </div>
        <div class="cat-cust-param">
          <div class="cat-treaty-head"><span>Coastal Surge Multiplier</span><strong id="catCustSurgeLbl">${Number(d.surgeBoost).toFixed(2)}x</strong></div>
          <input type="range" data-cust-field="surgeBoost" min="1.0" max="1.65" step="0.05" value="${Number(d.surgeBoost).toFixed(2)}">
        </div>`;
    }
    if (pKey === "earthquake") {
      return `
        <div class="cat-cust-param">
          <div class="cat-treaty-head"><span>Moment Magnitude (Mw)</span><strong id="catCustMagLbl">M${Number(d.mag).toFixed(1)}</strong></div>
          <input type="range" data-cust-field="mag" min="5.0" max="9.2" step="0.1" value="${Number(d.mag).toFixed(1)}">
        </div>
        <label class="cat-scen-retro cat-cust-check">
          <input type="checkbox" data-cust-field="subduction" ${d.subduction ? "checked" : ""}>
          <div><strong>Subduction Megathrust</strong><small>Broader regional attenuation (e.g., Cascadia / Alaska)</small></div>
        </label>`;
    }
    if (pKey === "wildfire") {
      return `
        <div class="cat-cust-param">
          <div class="cat-treaty-head"><span>Burn / Ember Radius</span><strong id="catCustWfRadLbl">${Math.round(d.wfRadiusMi)} mi</strong></div>
          <input type="range" data-cust-field="wfRadiusMi" min="15" max="95" step="2" value="${Math.round(d.wfRadiusMi)}">
        </div>
        <div class="cat-cust-param">
          <div class="cat-treaty-head"><span>Peak Firestorm Severity</span><strong id="catCustWfSevLbl">${Math.round(d.wfSeverity * 100)}%</strong></div>
          <input type="range" data-cust-field="wfSeverity" min="0.35" max="1.25" step="0.05" value="${Number(d.wfSeverity).toFixed(2)}">
        </div>`;
    }
    if (pKey === "flood") {
      return `
        <div class="cat-cust-param">
          <div class="cat-treaty-head"><span>Peak Inundation Depth</span><strong id="catCustFlDepthLbl">${Number(d.floodDepthFt).toFixed(1)} ft</strong></div>
          <input type="range" data-cust-field="floodDepthFt" min="1.5" max="16.0" step="0.5" value="${Number(d.floodDepthFt).toFixed(1)}">
        </div>
        <div class="cat-cust-param">
          <div class="cat-treaty-head"><span>Corridor / Basin Width</span><strong id="catCustFlWidthLbl">${Math.round(d.floodWidthMi)} mi</strong></div>
          <input type="range" data-cust-field="floodWidthMi" min="15" max="110" step="5" value="${Math.round(d.floodWidthMi)}">
        </div>`;
    }
    if (pKey === "scs_hail") {
      return `
        <div class="cat-cust-param">
          <div class="cat-treaty-head"><span>Peak Hail Diameter</span><strong id="catCustHailLbl">${Number(d.scsHailIn).toFixed(2)}"</strong></div>
          <input type="range" data-cust-field="scsHailIn" min="1.25" max="4.75" step="0.25" value="${Number(d.scsHailIn).toFixed(2)}">
        </div>
        <div class="cat-cust-param">
          <div class="cat-treaty-head"><span>Hail Core Radius</span><strong id="catCustScsWidthLbl">${Math.round(d.scsWidthMi)} mi</strong></div>
          <input type="range" data-cust-field="scsWidthMi" min="15" max="85" step="2" value="${Math.round(d.scsWidthMi)}">
        </div>
        <div class="cat-cust-param">
          <div class="cat-treaty-head"><span>Accompanying Wind Gust</span><strong id="catCustScsGustLbl">${Math.round(d.scsGustMph)} mph</strong></div>
          <input type="range" data-cust-field="scsGustMph" min="55" max="125" step="5" value="${Math.round(d.scsGustMph)}">
        </div>`;
    }
    const isTor = pKey === "scs_tornado";
    const ef = d.scsGustMph >= 200 ? "EF5" : d.scsGustMph >= 166 ? "EF4" : d.scsGustMph >= 136 ? "EF3" : d.scsGustMph >= 111 ? "EF2" : d.scsGustMph >= 86 ? "EF1" : "EF0";
    return `
      <div class="cat-cust-param">
        <div class="cat-treaty-head"><span>${isTor ? "Peak Tornado Gust" : "Peak Straight-Line Wind"}</span><strong id="catCustScsGustLbl">${Math.round(d.scsGustMph)} mph${isTor ? ` (${ef})` : ""}</strong></div>
        <input type="range" data-cust-field="scsGustMph" min="${isTor ? 85 : 75}" max="${isTor ? 220 : 155}" step="5" value="${Math.round(d.scsGustMph)}">
      </div>
      <div class="cat-cust-param">
        <div class="cat-treaty-head"><span>Swath Half-Width</span><strong id="catCustScsWidthLbl">${Math.round(d.scsWidthMi)} mi</strong></div>
        <input type="range" data-cust-field="scsWidthMi" min="${isTor ? 12 : 30}" max="${isTor ? 65 : 110}" step="2" value="${Math.round(d.scsWidthMi)}">
      </div>`;
  }

  function syncCustomBuilderReadouts() {
    const coordEl = document.getElementById("catCustCoordReadout");
    if (coordEl) {
      const s = `${Number(customDraft.startLat).toFixed(2)}, ${Number(customDraft.startLon).toFixed(2)}`;
      coordEl.textContent = customDraft.hasEnd
        ? `Origin: ${s} -> End: ${Number(customDraft.endLat).toFixed(2)}, ${Number(customDraft.endLon).toFixed(2)}`
        : `Origin: ${s} (single point / basin)`;
    }
    const endBtn = document.getElementById("catCustPickEndBtn");
    if (endBtn) endBtn.disabled = !customDraft.hasEnd;
  }

  function syncCustomBuilderDomFromDraft() {
    const baseSel = document.getElementById("catCustBaseSelect");
    if (baseSel && customDraft.baseId && SCENARIO_CATALOG.some((s) => s.id === customDraft.baseId)) {
      baseSel.value = customDraft.baseId;
    }
    const nameEl = document.getElementById("catCustName");
    if (nameEl) nameEl.value = customDraft.name || "";
    const perilEl = document.getElementById("catCustPeril");
    if (perilEl) perilEl.value = perilSelectValueFromDraft(customDraft);
    const hasEndEl = document.getElementById("catCustHasEnd");
    if (hasEndEl) hasEndEl.checked = Boolean(customDraft.hasEnd);
    const paramsEl = document.getElementById("catCustParams");
    if (paramsEl) paramsEl.innerHTML = renderCustomParamsHtml(customDraft);
    syncCustomBuilderReadouts();
  }

  const PERIL_DEFS = [
    {
      key: "hurricane",
      label: "Hurricane Wind & Surge",
      short: "Hurricane",
      color: "#38bdf8",
      ealField: "fema_hurricane_expected_annual_loss",
      freqField: "fema_hurricane_annual_frequency",
      expFields: [],
      sigma: 1.45,
      regionScope: "basin",
    },
    {
      key: "flood",
      label: "Inland & Coastal Flood",
      short: "Flood",
      color: "#2563eb",
      ealField: "fema_inland_flood_expected_annual_loss",
      extraEalField: "fema_coastal_flood_expected_annual_loss",
      freqField: "fema_inland_flood_annual_frequency",
      extraFreqField: "fema_coastal_flood_annual_frequency",
      expFields: ["fema_inland_flood_building_exposure", "fema_coastal_flood_building_exposure"],
      sigma: 1.15,
      regionScope: "state",
    },
    {
      key: "wildfire",
      label: "Wildfire",
      short: "Wildfire",
      color: "#ef4444",
      ealField: "fema_wildfire_expected_annual_loss",
      freqField: "fema_wildfire_annual_frequency",
      expFields: ["fema_wildfire_building_exposure"],
      sigma: 1.55,
      regionScope: "state",
    },
    {
      key: "earthquake",
      label: "Earthquake",
      short: "Earthquake",
      color: "#a855f7",
      ealField: "fema_earthquake_expected_annual_loss",
      freqField: "fema_earthquake_annual_frequency",
      expFields: [],
      sigma: 1.85,
      regionScope: "state",
    },
    {
      key: "tornado",
      label: "Tornado",
      short: "Tornado",
      color: "#f97316",
      ealField: "fema_tornado_expected_annual_loss",
      freqField: "fema_tornado_annual_frequency",
      expFields: [],
      sigma: 1.25,
      regionScope: "state",
    },
    {
      key: "hail_wind",
      label: "Severe Hail & Wind",
      short: "Hail / Wind",
      color: "#eab308",
      ealField: "fema_hail_expected_annual_loss",
      extraEalField: "fema_strong_wind_expected_annual_loss",
      freqField: "fema_hail_annual_frequency",
      extraFreqField: "fema_strong_wind_annual_frequency",
      expFields: [],
      sigma: 0.95,
      regionScope: "state",
    },
  ];

  const PRESETS = {
    diversified: {
      label: "Diversified National Carrier ($120M TIV)",
      items: [
        { geoid: "06037", tiv: 16000000, yearBuilt: 1974 },
        { geoid: "06073", tiv: 12000000, yearBuilt: 1986 },
        { geoid: "12086", tiv: 14000000, yearBuilt: 1995 },
        { geoid: "48201", tiv: 14000000, yearBuilt: 1998 },
        { geoid: "22071", tiv: 10000000, yearBuilt: 1978 },
        { geoid: "40109", tiv: 10000000, yearBuilt: 1990 },
        { geoid: "48113", tiv: 12000000, yearBuilt: 1992 },
        { geoid: "53033", tiv: 12000000, yearBuilt: 1989 },
        { geoid: "45019", tiv: 10000000, yearBuilt: 2004 },
        { geoid: "17031", tiv: 10000000, yearBuilt: 1968 },
      ],
    },
    coastal: {
      label: "Coastal Wind & Surge Portfolio ($100M TIV)",
      items: [
        { geoid: "12086", tiv: 22000000, yearBuilt: 1990 },
        { geoid: "12011", tiv: 16000000, yearBuilt: 1988 },
        { geoid: "12057", tiv: 18000000, yearBuilt: 1996 },
        { geoid: "22071", tiv: 14000000, yearBuilt: 1975 },
        { geoid: "48201", tiv: 16000000, yearBuilt: 1994 },
        { geoid: "45019", tiv: 14000000, yearBuilt: 2002 },
      ],
    },
    california: {
      label: "California WUI & Seismic Portfolio ($100M TIV)",
      items: [
        { geoid: "06037", tiv: 24000000, yearBuilt: 1970 },
        { geoid: "06073", tiv: 18000000, yearBuilt: 1988 },
        { geoid: "06059", tiv: 18000000, yearBuilt: 1985 },
        { geoid: "06085", tiv: 16000000, yearBuilt: 1982 },
        { geoid: "06097", tiv: 12000000, yearBuilt: 1979 },
        { geoid: "06007", tiv: 12000000, yearBuilt: 1984 },
      ],
    },
  };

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

  function standardNormal(rng) {
    const u1 = Math.max(1e-7, rng());
    const u2 = rng();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  }

  function samplePoisson(lambda, rng) {
    if (lambda <= 0) return 0;
    if (lambda > 25) {
      return Math.max(0, Math.round(lambda + Math.sqrt(lambda) * standardNormal(rng)));
    }
    const L = Math.exp(-lambda);
    let k = 0;
    let p = 1;
    do {
      k += 1;
      p *= rng();
    } while (p > L && k < 60);
    return k - 1;
  }

  function formatCompactMoney(val) {
    const n = Number(val) || 0;
    const abs = Math.abs(n);
    if (abs >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
    if (abs >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
    if (abs >= 1e3) return `$${Math.round(n / 1e3).toLocaleString()}K`;
    return `$${Math.round(n).toLocaleString()}`;
  }

  function parseDollarInput(raw) {
    const s = String(raw || "").trim().toUpperCase().replace(/[$,\s]/g, "");
    if (!s) return NaN;
    let mult = 1;
    let numStr = s;
    if (s.endsWith("B")) {
      mult = 1e9;
      numStr = s.slice(0, -1);
    } else if (s.endsWith("M")) {
      mult = 1e6;
      numStr = s.slice(0, -1);
    } else if (s.endsWith("K")) {
      mult = 1e3;
      numStr = s.slice(0, -1);
    }
    const val = Number(numStr);
    return Number.isFinite(val) && val > 0 ? Math.round(val * mult) : NaN;
  }

  function formatTractShort(geoid11) {
    const code = String(geoid11 || "").slice(5);
    if (code.length !== 6) return geoid11;
    const whole = Number(code.slice(0, 4));
    const dec = code.slice(4);
    return dec === "00" ? `Tract ${whole}` : `Tract ${whole}.${dec}`;
  }

  function buildCountyIndex(rows) {
    const map = new Map();
    for (const r of rows || []) {
      const geoid = String(r.GEOID || "").padStart(5, "0");
      if (!geoid || geoid.length !== 5) continue;
      const yr = Number(r.year) || 0;
      const existing = map.get(geoid);
      if (!existing || yr === 2023 || (Number(existing.year) !== 2023 && yr > Number(existing.year))) {
        map.set(geoid, r);
      }
    }
    return map;
  }

  async function ensureIndexReady() {
    if (!countyByGeoid || countyByGeoid.size === 0) {
      const [rows, lookup] = await Promise.all([
        ensureCountyRows(),
        typeof getCountyLookup === "function" ? getCountyLookup().catch(() => []) : Promise.resolve([]),
      ]);
      countyByGeoid = buildCountyIndex(rows);
      countyCoordsByGeoid = new Map();
      for (const c of lookup || []) {
        const gid = String(c.geoid || "").padStart(5, "0");
        if (Array.isArray(c.bounds) && c.bounds.length === 4) {
          const [w, s, e, n] = c.bounds;
          countyCoordsByGeoid.set(gid, [(s + n) / 2, (w + e) / 2]);
        }
      }
      countyListSorted = Array.from(countyByGeoid.values()).sort((a, b) => {
        const sCmp = String(a.state_name || "").localeCompare(String(b.state_name || ""));
        if (sCmp !== 0) return sCmp;
        return String(a.county_name || "").localeCompare(String(b.county_name || ""));
      });
    }
    return countyByGeoid;
  }

  async function ensureFootprintStatesLoaded() {
    if (statesGeoLoaded || !footprintMap) return;
    statesGeoLoaded = true;
    try {
      const resp = await fetch("data/us_states_geojson.json");
      if (resp.ok) {
        const gj = await resp.json();
        footprintMap.loadStates(gj);
      }
    } catch (_) {
      // Footprint map falls back to clean overlay without borders
    }
  }

  async function loadTractVarMap(stateFips, varName) {
    const key = `${stateFips}|${varName}`;
    if (tractStateVarCache.has(key)) return tractStateVarCache.get(key);
    const out = new Map();
    if (typeof loadParquet !== "function") {
      tractStateVarCache.set(key, out);
      return out;
    }
    try {
      const rows = await loadParquet(`data/tract_variables/${stateFips}/${varName}.parquet`);
      for (const r of rows || []) {
        const geoid = String(r.GEOID ?? "").padStart(11, "0");
        const yr = Number(r.year) || 0;
        const val = Number(r.value);
        if (!Number.isFinite(val)) continue;
        const prev = out.get(geoid);
        if (!prev || yr === 2023 || (prev.year !== 2023 && yr > prev.year)) {
          out.set(geoid, { year: yr, value: val });
        }
      }
    } catch (_) {
      // Optional peril file not present for this state (e.g. coastal flood inland)
    }
    tractStateVarCache.set(key, out);
    return out;
  }

  async function buildSyntheticTractRows(portfolio, index) {
    const tractItems = portfolio.filter((item) => String(item.geoid || "").length === 11);
    if (!tractItems.length) return new Map();

    const statesNeeded = Array.from(new Set(tractItems.map((it) => String(it.geoid).slice(0, 2))));
    const varNames = [
      "fema_hurricane_expected_annual_loss",
      "fema_hurricane_annual_frequency",
      "fema_inland_flood_expected_annual_loss",
      "fema_inland_flood_annual_frequency",
      "fema_coastal_flood_expected_annual_loss",
      "fema_coastal_flood_annual_frequency",
      "fema_wildfire_expected_annual_loss",
      "fema_wildfire_annual_frequency",
      "fema_wildfire_building_exposure",
      "fema_earthquake_expected_annual_loss",
      "fema_earthquake_annual_frequency",
      "fema_tornado_expected_annual_loss",
      "fema_tornado_annual_frequency",
      "fema_hail_expected_annual_loss",
      "fema_hail_annual_frequency",
      "fema_strong_wind_expected_annual_loss",
      "fema_strong_wind_annual_frequency",
      "total_population",
      "median_home_value",
      "median_year_built",
    ];

    await Promise.all(
      statesNeeded.flatMap((st) => varNames.map((vn) => loadTractVarMap(st, vn)))
    );

    const tractRowMap = new Map();
    for (const item of tractItems) {
      const geoid = String(item.geoid);
      if (tractRowMap.has(geoid)) continue;
      const st = geoid.slice(0, 2);
      const countyGeoid = geoid.slice(0, 5);
      const parent = index.get(countyGeoid) || {};

      const row = {
        ...parent,
        GEOID: geoid,
        isTract: true,
        parentCountyName: parent.county_name || `County ${countyGeoid}`,
        county_name: `${formatTractShort(geoid)} (${parent.county_name || countyGeoid})`,
      };

      for (const vn of varNames) {
        const vMap = tractStateVarCache.get(`${st}|${vn}`);
        const hit = vMap?.get(geoid);
        if (hit && Number.isFinite(hit.value)) {
          row[vn] = hit.value;
        }
      }

      // Estimate local tract property exposure relative to parent county stock
      const cPop = Math.max(1, Number(parent.total_population) || 1);
      const tPop = Number(row.total_population);
      const cHv = Math.max(10000, Number(parent.median_home_value) || 250000);
      const tHv = Number(row.median_home_value) || cHv;
      const cUnits = Number(parent.housing_units) || cPop / 2.6;
      const popShare = Number.isFinite(tPop) && tPop > 0 ? tPop / cPop : 0.015;
      const estTractUnits = Math.max(25, cUnits * popShare);
      row.housing_units = estTractUnits;
      row.median_home_value = tHv;
      row.estTractPropExposure = estTractUnits * tHv * 1.35;

      tractRowMap.set(geoid, row);
    }

    return tractRowMap;
  }

  function vintageMultiplier(yearBuilt) {
    const y = Number(yearBuilt);
    if (!Number.isFinite(y) || y <= 0) return 1.0;
    if (y < 1975) return 1.24;
    if (y < 1985) return 1.15;
    if (y < 2002) return 1.02;
    if (y < 2013) return 0.91;
    return 0.84;
  }

  function resolvePropertyExposure(row, peril) {
    if (row?.isTract) {
      if (peril.key === "wildfire") {
        const wfBldg = Number(row.fema_wildfire_building_exposure);
        if (Number.isFinite(wfBldg) && wfBldg > 5e4) return wfBldg;
      }
      if (Number.isFinite(row.estTractPropExposure) && row.estTractPropExposure > 5e4) {
        return row.estTractPropExposure;
      }
    }
    for (const f of peril.expFields) {
      const val = Number(row?.[f]);
      if (Number.isFinite(val) && val > 1e5) return val;
    }
    const units = Number(row?.housing_units);
    const hv = Number(row?.median_home_value);
    // Exclude ~45% land-value share from market home values so FEMA building EAL divides by structure replacement value
    const estPropExp = Number.isFinite(units) && Number.isFinite(hv) && units > 0 && hv > 0
      ? units * hv * 0.75
      : 0;
    const bldgFallback = Number(row?.fema_inland_flood_building_exposure) || 0;
    return Math.max(estPropExp, bldgFallback);
  }

  function computeSitePerilMetrics(row, item) {
    const tiv = Math.max(0, Number(item.tiv) || 0);
    const vMult = vintageMultiplier(item.yearBuilt || row?.median_year_built);
    const perilList = [];

    for (const p of PERIL_DEFS) {
      if (perilFilter !== "all" && perilFilter !== p.key) continue;
      const eal1 = Number(row?.[p.ealField]) || 0;
      const eal2 = p.extraEalField ? (Number(row?.[p.extraEalField]) || 0) : 0;
      const totalEal = Math.max(0, eal1 + eal2);
      const exp = resolvePropertyExposure(row, p);
      if (totalEal <= 0 || exp <= 0 || tiv <= 0) continue;

      const rawRate = Math.min(0.08, totalEal / exp);
      const propAal = tiv * rawRate * vMult;

      const f1 = Number(row?.[p.freqField]) || 0;
      const f2 = p.extraFreqField ? (Number(row?.[p.extraFreqField]) || 0) : 0;
      let lambda = f1 + f2;
      if (lambda <= 0) {
        lambda = p.key === "earthquake" ? 0.015 : p.key === "hurricane" ? 0.06 : 0.15;
      }
      lambda = Math.max(0.005, Math.min(3.5, lambda));

      perilList.push({
        peril: p,
        propAal,
        lambda,
        meanEventLoss: propAal / lambda,
      });
    }
    return perilList;
  }

  function basinGroupForState(stateName, geoid) {
    const fips2 = String(geoid || "").slice(0, 2);
    if (["12", "22", "48", "28", "01", "13", "45", "37", "51", "24", "10", "34", "36", "09", "44", "25"].includes(fips2)) {
      return "ATL_GULF";
    }
    if (["06", "41", "53"].includes(fips2)) return "WEST_COAST";
    return stateName || fips2 || "OTHER";
  }

  function runCatastropheSimulation(portfolio, index, tractRowMap) {
    const sites = [];
    for (let i = 0; i < portfolio.length; i++) {
      const item = portfolio[i];
      const geoid = String(item.geoid || "");
      const row = geoid.length === 11 ? tractRowMap.get(geoid) : index.get(geoid.padStart(5, "0"));
      if (!row) continue;
      const perils = computeSitePerilMetrics(row, item);
      const totalSiteAal = perils.reduce((s, x) => s + x.propAal, 0);
      const topPeril = perils.slice().sort((a, b) => b.propAal - a.propAal)[0]?.peril?.short || "-";
      sites.push({
        portfolioIdx: i,
        geoid,
        isTract: geoid.length === 11,
        name: row.county_name || geoid,
        state: row.state_name || "",
        basin: basinGroupForState(row.state_name, geoid),
        tiv: Number(item.tiv) || 0,
        yearBuilt: Number(item.yearBuilt || row.median_year_built) || 1985,
        perils,
        siteAal: totalSiteAal,
        topPeril,
      });
    }

    const totalTiv = sites.reduce((s, x) => s + x.tiv, 0);
    if (!sites.length || totalTiv <= 0) {
      return {
        sites: [],
        totalTiv: 0,
        grossAal: 0,
        primaryNetAal: 0,
        netAal: 0,
        cededAal: 0,
        returnPeriods: [],
        perilBreakdown: [],
        tvar99: 0,
        attachDollars: 0,
        exhaustDollars: 0,
      };
    }

    const rng = mulberry32(20261214);
    const nYears = simYears;
    const annualAggGross = new Float64Array(nYears);
    const annualMaxOccGross = new Float64Array(nYears);
    const annualAggPrimaryNet = new Float64Array(nYears);
    const annualMaxOccPrimaryNet = new Float64Array(nYears);
    const annualAggNet = new Float64Array(nYears);
    const annualMaxOccNet = new Float64Array(nYears);
    const annualMaxOccCeded = new Float64Array(nYears);

    const perilTotals = new Map();
    const perilTail99 = new Map();
    for (const p of PERIL_DEFS) {
      perilTotals.set(p.key, 0);
      perilTail99.set(p.key, new Float64Array(nYears));
    }

    const attachDollars = totalTiv * attachPct;
    const exhaustDollars = Math.max(attachDollars + 1, totalTiv * exhaustPct);
    const layerLimit = exhaustDollars - attachDollars;

    const clusters = new Map();
    sites.forEach((site, sIdx) => {
      for (const sp of site.perils) {
        const regKey = correlatedMode
          ? (sp.peril.regionScope === "basin" ? `${sp.peril.key}|${site.basin}` : `${sp.peril.key}|${site.state}`)
          : `${sp.peril.key}|${site.geoid}|${sIdx}`;
        if (!clusters.has(regKey)) {
          clusters.set(regKey, { peril: sp.peril, members: [], maxLambda: 0 });
        }
        const cl = clusters.get(regKey);
        cl.members.push({ sIdx, site, sp });
        if (sp.lambda > cl.maxLambda) cl.maxLambda = sp.lambda;
      }
    });

    const clusterList = Array.from(clusters.values());

    for (let y = 0; y < nYears; y++) {
      let yearGross = 0;
      let yearPrimaryNet = 0;
      let yearMaxOccGross = 0;
      let yearMaxOccPrimary = 0;

      for (let cIdx = 0; cIdx < clusterList.length; cIdx++) {
        const cl = clusterList[cIdx];
        const nEv = samplePoisson(cl.maxLambda, rng);
        if (nEv <= 0) continue;

        const sigma = cl.peril.sigma;
        const pTail = cl.peril.key === "earthquake" ? 0.07 : cl.peril.key === "hurricane" ? 0.065 : cl.peril.key === "wildfire" ? 0.055 : 0.025;
        const tailBoost = cl.peril.key === "earthquake" ? 28.0 : cl.peril.key === "hurricane" ? 26.0 : cl.peril.key === "wildfire" ? 22.0 : 8.0;
        const bodySigma = Math.max(0.6, sigma * 0.55);
        const tailSigma = Math.min(0.95, Math.max(0.7, sigma * 0.58));
        const bodyMeanCorr = Math.exp(0.5 * bodySigma * bodySigma);
        const tailMeanCorr = Math.exp(0.5 * tailSigma * tailSigma);
        const mixMean = (1 - pTail) + pTail * tailBoost;
        const pTailArr = perilTail99.get(cl.peril.key);

        for (let ev = 0; ev < nEv; ev++) {
          const commonZ = standardNormal(rng);
          const isTailEvent = rng() < pTail;
          let eventGross = 0;
          let eventPrimary = 0;

          for (let m = 0; m < cl.members.length; m++) {
            const { site, sp } = cl.members[m];
            const pHit = Math.min(1, sp.lambda / cl.maxLambda);
            if (rng() > pHit) continue;

            const idioZ = standardNormal(rng);
            const z = correlatedMode ? (0.78 * commonZ + 0.625 * idioZ) : idioZ;
            const mult = isTailEvent
              ? (tailBoost * Math.exp(tailSigma * z) / tailMeanCorr) / mixMean
              : (Math.exp(bodySigma * z) / bodyMeanCorr) / mixMean;
            const gross = Math.min(site.tiv, sp.meanEventLoss * mult);
            // Effective aggregate deductible scales with footprint overlap (avoids charging undamaged homes across an entire county)
            const ded = deductiblePct > 0
              ? Math.min(gross * 0.85, deductiblePct * Math.sqrt(gross * site.tiv))
              : 0;
            const netAfterDed = Math.max(0, gross - ded);

            eventGross += gross;
            eventPrimary += netAfterDed;
          }

          if (eventGross > 0) {
            yearGross += eventGross;
            yearPrimaryNet += eventPrimary;
            if (eventGross > yearMaxOccGross) yearMaxOccGross = eventGross;
            if (eventPrimary > yearMaxOccPrimary) yearMaxOccPrimary = eventPrimary;
            perilTotals.set(cl.peril.key, (perilTotals.get(cl.peril.key) || 0) + eventGross);
            if (pTailArr) pTailArr[y] += eventGross;
          }
        }
      }

      const cededOcc = Math.max(0, Math.min(layerLimit, yearMaxOccPrimary - attachDollars));
      const cededTotalApprox = Math.min(yearPrimaryNet, cededOcc);
      annualAggGross[y] = yearGross;
      annualMaxOccGross[y] = yearMaxOccGross;
      annualAggPrimaryNet[y] = yearPrimaryNet;
      annualMaxOccPrimaryNet[y] = yearMaxOccPrimary;
      annualMaxOccNet[y] = Math.max(0, yearMaxOccPrimary - cededOcc);
      annualMaxOccCeded[y] = cededOcc;
      annualAggNet[y] = Math.max(0, yearPrimaryNet - cededTotalApprox);
    }

    const sortedAggGross = Float64Array.from(annualAggGross).sort();
    const sortedOepGross = Float64Array.from(annualMaxOccGross).sort();
    const sortedOepNet = Float64Array.from(annualMaxOccNet).sort();
    const sortedOepCeded = Float64Array.from(annualMaxOccCeded).sort();
    const sortedAggNet = Float64Array.from(annualAggNet).sort();

    const meanOf = (arr) => {
      let s = 0;
      for (let i = 0; i < arr.length; i++) s += arr[i];
      return s / arr.length;
    };

    const qAtRp = (sortedArr, rp) => {
      const p = 1 - 1 / rp;
      const idx = Math.min(sortedArr.length - 1, Math.max(0, Math.floor(p * sortedArr.length)));
      return sortedArr[idx];
    };

    const tailStart = Math.max(0, Math.floor(0.99 * nYears));
    let tailSum = 0;
    for (let i = tailStart; i < nYears; i++) tailSum += sortedOepGross[i];
    const tvar99 = tailSum / Math.max(1, nYears - tailStart);

    const rps = [5, 10, 25, 50, 100, 250, 500];
    const returnPeriods = rps.map((rp) => ({
      rp,
      oepGross: qAtRp(sortedOepGross, rp),
      oepNet: qAtRp(sortedOepNet, rp),
      oepCeded: qAtRp(sortedOepCeded, rp),
      aepGross: qAtRp(sortedAggGross, rp),
      aepNet: qAtRp(sortedAggNet, rp),
    }));

    const grossAal = meanOf(annualAggGross);
    const primaryNetAal = meanOf(annualAggPrimaryNet);
    const netAal = meanOf(annualAggNet);
    const cededAal = Math.max(0, primaryNetAal - netAal);

    const perilBreakdown = PERIL_DEFS.filter((p) => perilFilter === "all" || perilFilter === p.key)
      .map((p) => {
        const pArr = perilTail99.get(p.key);
        const sortedP = Float64Array.from(pArr).sort();
        const aal = (perilTotals.get(p.key) || 0) / nYears;
        const pml100 = qAtRp(sortedP, 100);
        return { key: p.key, label: p.short, color: p.color, aal, pml100 };
      })
      .filter((x) => x.aal > 0 || x.pml100 > 0)
      .sort((a, b) => b.pml100 - a.pml100);

    sites.forEach((s) => {
      s.lossCostPer1k = s.tiv > 0 ? (s.siteAal / s.tiv) * 1000 : 0;
    });

    return {
      sites: sites.sort((a, b) => b.siteAal - a.siteAal),
      totalTiv,
      grossAal,
      primaryNetAal,
      netAal,
      cededAal,
      tvar99,
      attachDollars,
      exhaustDollars,
      returnPeriods,
      perilBreakdown,
    };
  }

  function buildFromMapSelection(index) {
    const filtered = typeof getFilteredMapSelection === "function" ? getFilteredMapSelection() : [];
    const seen = new Set();
    const picked = [];
    for (const r of filtered || []) {
      const rawId = String(r.GEOID || "");
      const geoid = rawId.length === 11 ? rawId : rawId.padStart(5, "0");
      if (!geoid || seen.has(geoid)) continue;
      if (geoid.length !== 5 && geoid.length !== 11) continue;
      if (Number(r.fema_expected_annual_loss) <= 0 && geoid.length === 5) continue;
      seen.add(geoid);
      picked.push({
        geoid,
        yearBuilt: Math.round(Number(r.median_year_built) || 1985),
      });
      if (picked.length >= 20) break;
    }

    if (!picked.length) return [...PRESETS.diversified.items];
    const perSiteTiv = Math.round(100000000 / picked.length);
    return picked.map((item) => ({
      geoid: item.geoid,
      tiv: perSiteTiv,
      yearBuilt: item.yearBuilt,
    }));
  }

  function parseCsvPortfolio(text) {
    const lines = String(text || "").trim().split(/\r?\n/).filter(Boolean);
    if (lines.length < 2) return [];
    const headers = lines[0].split(",").map((h) => h.trim().toLowerCase());
    const gIdx = headers.findIndex((h) => ["geoid", "fips", "county_fips", "tract_fips"].includes(h));
    const tIdx = headers.findIndex((h) => ["tiv", "exposure", "value"].includes(h));
    const yIdx = headers.findIndex((h) => ["year_built", "yearbuilt", "vintage"].includes(h));
    if (gIdx === -1 || tIdx === -1) return [];

    const out = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(",").map((c) => c.trim());
      const digits = String(cols[gIdx] || "").replace(/\D/g, "");
      const geoid = digits.length > 5 ? digits.padStart(11, "0") : digits.padStart(5, "0");
      const tiv = Number(String(cols[tIdx] || "").replace(/[$,]/g, ""));
      const yearBuilt = yIdx >= 0 ? (Number(cols[yIdx]) || 1985) : 1985;
      if ((geoid.length === 5 || geoid.length === 11) && Number.isFinite(tiv) && tiv > 0) {
        out.push({ geoid, tiv, yearBuilt });
      }
    }
    return out;
  }

  function renderCharts(sim) {
    const Plot = window.Plotly;
    if (!Plot) return;

    const epEl = document.getElementById("catEpChart");
    const perilEl = document.getElementById("catPerilChart");
    const theme = typeof getPlotTheme === "function" ? getPlotTheme() : {};
    const dark = isDarkMode();

    if (!sim || !sim.sites.length) {
      if (epEl) Plot.purge(epEl);
      if (perilEl) Plot.purge(perilEl);
      return;
    }

    if (epEl && sim.returnPeriods.length) {
      const xLabels = sim.returnPeriods.map((d) => `1-in-${d.rp} yr`);
      Plot.react(
        epEl,
        [
          {
            type: "scatter",
            mode: "lines+markers",
            name: "Gross OEP",
            x: xLabels,
            y: sim.returnPeriods.map((d) => d.oepGross),
            line: { color: "#ef4444", width: 3 },
            marker: { size: 7 },
            hovertemplate: "%{x}<br>Gross OEP: %{y:$,.0f}<extra></extra>",
          },
          {
            type: "scatter",
            mode: "lines+markers",
            name: "Net Retained OEP (Post-Ded & XoL)",
            x: xLabels,
            y: sim.returnPeriods.map((d) => d.oepNet),
            line: { color: "#38bdf8", width: 3 },
            marker: { size: 7 },
            hovertemplate: "%{x}<br>Net Retained OEP: %{y:$,.0f}<extra></extra>",
          },
          {
            type: "scatter",
            mode: "lines+markers",
            name: "Gross AEP (Annual Aggregate)",
            x: xLabels,
            y: sim.returnPeriods.map((d) => d.aepGross),
            line: { color: "#f59e0b", width: 2, dash: "dot" },
            marker: { size: 6 },
            hovertemplate: "%{x}<br>Gross AEP: %{y:$,.0f}<extra></extra>",
          },
        ],
        {
          ...theme,
          title: { text: "Exceedance Probability (EP) Return-Period Curve", x: 0.01, font: { size: 15 } },
          margin: { l: 64, r: 20, t: 48, b: 44 },
          xaxis: { title: "Return Period", gridcolor: dark ? "rgba(148,163,184,0.14)" : "rgba(15,23,42,0.08)" },
          yaxis: { title: "Portfolio Loss (USD)", tickprefix: "$", gridcolor: dark ? "rgba(148,163,184,0.14)" : "rgba(15,23,42,0.08)" },
          legend: { orientation: "h", y: -0.22 },
          hovermode: "x unified",
        },
        { responsive: true, displayModeBar: false, displaylogo: false }
      );
    }

    if (perilEl && sim.perilBreakdown.length) {
      Plot.react(
        perilEl,
        [
          {
            type: "bar",
            name: "Average Annual Loss (AAL)",
            x: sim.perilBreakdown.map((p) => p.label),
            y: sim.perilBreakdown.map((p) => p.aal),
            marker: { color: "#38bdf8" },
            hovertemplate: "%{x}<br>AAL: %{y:$,.0f}/yr<extra></extra>",
          },
          {
            type: "bar",
            name: "1-in-100 Yr Tail Loss",
            x: sim.perilBreakdown.map((p) => p.label),
            y: sim.perilBreakdown.map((p) => p.pml100),
            marker: { color: "#f97316" },
            hovertemplate: "%{x}<br>1-in-100 Loss: %{y:$,.0f}<extra></extra>",
          },
        ],
        {
          ...theme,
          barmode: "group",
          title: { text: "AAL vs. 1-in-100 Yr Tail Loss by Peril", x: 0.01, font: { size: 15 } },
          margin: { l: 64, r: 20, t: 48, b: 56 },
          xaxis: { gridcolor: dark ? "rgba(148,163,184,0.14)" : "rgba(15,23,42,0.08)" },
          yaxis: { title: "USD", tickprefix: "$", gridcolor: dark ? "rgba(148,163,184,0.14)" : "rgba(15,23,42,0.08)" },
          legend: { orientation: "h", y: -0.26 },
        },
        { responsive: true, displayModeBar: false, displaylogo: false }
      );
    }
  }

  function populateStateAndCountyPickers() {
    const stEl = document.getElementById("catAddState");
    const ctyEl = document.getElementById("catAddCounty");
    const tractEl = document.getElementById("catAddTract");
    const yrEl = document.getElementById("catAddYear");
    if (!stEl || !ctyEl || pickerPopulated || !countyListSorted.length) return;
    pickerPopulated = true;

    const states = Array.from(new Set(countyListSorted.map((c) => c.state_name).filter(Boolean)));
    stEl.innerHTML = states.map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join("");
    if (states.includes("California")) stEl.value = "California";

    const refreshTractDropdown = async () => {
      if (!tractEl) return;
      const countyGeoid = ctyEl.value;
      const cRow = countyByGeoid?.get(countyGeoid);
      if (yrEl && cRow?.median_year_built) {
        yrEl.value = String(Math.round(Number(cRow.median_year_built)));
      }
      tractEl.innerHTML = `<option value="">Entire County (Countywide)</option>`;
      if (!countyGeoid || typeof loadTractMetadata !== "function") return;

      const stateFips = countyGeoid.slice(0, 2);
      if (tractStates && !tractStates[stateFips]) return;
      try {
        tractEl.disabled = true;
        const metaMap = await loadTractMetadata(stateFips);
        const matching = [];
        metaMap.forEach((m, gid) => {
          if (gid.startsWith(countyGeoid)) matching.push(gid);
        });
        matching.sort();
        if (matching.length) {
          tractEl.innerHTML =
            `<option value="">Entire County (Countywide — ${matching.length} tracts)</option>` +
            matching
              .map((gid) => `<option value="${gid}">${escapeHtml(formatTractShort(gid))} (${gid})</option>`)
              .join("");
        }
      } catch (_) {
        // Keep countywide option cleanly
      } finally {
        tractEl.disabled = false;
      }
    };

    const refreshCounties = () => {
      const selState = stEl.value;
      const list = countyListSorted.filter((c) => c.state_name === selState);
      ctyEl.innerHTML = list
        .map((c) => {
          const gid = String(c.GEOID).padStart(5, "0");
          return `<option value="${gid}">${escapeHtml(c.county_name)}</option>`;
        })
        .join("");
      refreshTractDropdown();
    };

    stEl.addEventListener("change", refreshCounties);
    ctyEl.addEventListener("change", refreshTractDropdown);
    refreshCounties();

    // Also populate Custom Scenario Builder relocation state/county pickers
    const custStEl = document.getElementById("catCustState");
    const custCtyEl = document.getElementById("catCustCounty");
    if (custStEl && custCtyEl) {
      custStEl.innerHTML = states.map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join("");
      if (states.includes("Florida")) custStEl.value = "Florida";
      const refreshCustCounties = () => {
        const list = countyListSorted.filter((c) => c.state_name === custStEl.value);
        custCtyEl.innerHTML = list
          .map((c) => {
            const gid = String(c.GEOID).padStart(5, "0");
            return `<option value="${gid}">${escapeHtml(c.county_name)}</option>`;
          })
          .join("");
      };
      custStEl.addEventListener("change", refreshCustCounties);
      refreshCustCounties();
    }
  }

  function renderShellDom() {
    const root = document.getElementById(CONTAINER_ID);
    if (!root || initialized) return;
    initialized = true;

    root.innerHTML = `
      <div class="cat-shell">
        <div class="cat-top-banner">
          <div class="cat-banner-left">
            <span class="cat-badge">${iconSvg("calc", 14)}CATASTROPHE MODEL &amp; PORTFOLIO SOV STUDIO</span>
            <p class="cat-banner-sub">Assemble a County or Census Tract Schedule of Values (SOV), then run 10,000-year correlated Exceedance Probability curves or replay deterministic physical Hurricane, Earthquake, and Wildfire footprints.</p>
          </div>
          <div class="cat-banner-actions">
            <div class="cat-engine-tabs" role="tablist" aria-label="Catastrophe engine mode">
              <button type="button" class="cat-eng-tab is-active" data-eng-mode="stochastic">Stochastic EP (10k-Yr)</button>
              <button type="button" class="cat-eng-tab" data-eng-mode="scenario">Scenario Replay (Footprints)</button>
            </div>
            <button type="button" id="catUseMapBtn" class="cat-btn cat-btn-secondary">Import Map Selection</button>
            <label class="cat-btn cat-btn-secondary cat-upload-lbl" title="CSV columns: geoid,tiv,year_built">
              Upload SOV CSV
              <input type="file" id="catCsvInput" accept=".csv" hidden>
            </label>
            <button type="button" id="catDownloadSampleBtn" class="cat-btn cat-btn-ghost">Export CSV</button>
          </div>
        </div>

        <div class="cat-builder-card">
          <div class="cat-builder-head">
            <span class="cat-builder-title">Add County or Census Tract Exposure</span>
            <div class="cat-quick-tivs" id="catQuickTivs">
              <span>Quick TIV:</span>
              <button type="button" class="cat-chip-btn" data-tiv="1000000">$1M</button>
              <button type="button" class="cat-chip-btn" data-tiv="10000000">$10M</button>
              <button type="button" class="cat-chip-btn" data-tiv="25000000">$25M</button>
              <button type="button" class="cat-chip-btn" data-tiv="100000000">$100M</button>
              <button type="button" class="cat-chip-btn" data-tiv="500000000">$500M</button>
            </div>
          </div>
          <div class="cat-builder-grid">
            <label class="cat-ctrl">
              <span>State</span>
              <select id="catAddState"></select>
            </label>
            <label class="cat-ctrl">
              <span>County</span>
              <select id="catAddCounty"></select>
            </label>
            <label class="cat-ctrl">
              <span>Census Tract (Optional)</span>
              <select id="catAddTract"><option value="">Entire County (Countywide)</option></select>
            </label>
            <label class="cat-ctrl">
              <span>Property Value (TIV)</span>
              <input type="text" id="catAddTiv" value="$25,000,000" placeholder="e.g. 25M or 25000000">
            </label>
            <label class="cat-ctrl">
              <span>Year Built</span>
              <input type="number" id="catAddYear" value="1985" min="1900" max="2026">
            </label>
            <div class="cat-builder-submit">
              <button type="button" id="catAddBtn" class="cat-btn cat-btn-primary">+ Add Location</button>
            </div>
          </div>
        </div>

        <div class="cat-controls-grid">
          <label class="cat-ctrl">
            <span>Portfolio Preset</span>
            <select id="catPresetSelect">
              <option value="diversified">Diversified National Carrier ($120M)</option>
              <option value="coastal">Coastal Wind &amp; Surge ($100M)</option>
              <option value="california">California WUI &amp; Seismic ($100M)</option>
              <option value="custom">Custom SOV Portfolio</option>
            </select>
          </label>
          <label class="cat-ctrl">
            <span>Peril Scope</span>
            <select id="catPerilSelect">
              <option value="all">All Multi-Peril Hazards</option>
              <option value="hurricane">Hurricane Wind &amp; Surge</option>
              <option value="flood">Inland &amp; Coastal Flood</option>
              <option value="wildfire">Wildfire</option>
              <option value="earthquake">Earthquake</option>
              <option value="tornado">Tornado</option>
              <option value="hail_wind">Severe Hail &amp; Wind</option>
            </select>
          </label>
          <label class="cat-ctrl">
            <span>Policy Deductible</span>
            <select id="catDedSelect">
              <option value="0">0% (Ground-Up Loss)</option>
              <option value="0.01">1% TIV Deductible</option>
              <option value="0.02" selected>2% TIV Deductible</option>
              <option value="0.05">5% Catastrophe Deductible</option>
              <option value="0.10">10% High Cat Deductible</option>
            </select>
          </label>
          <label class="cat-ctrl">
            <span>Spatial Correlation</span>
            <select id="catCorrSelect">
              <option value="1" selected>Correlated Regional Events (Realistic)</option>
              <option value="0">Independent Locations (No Clustering)</option>
            </select>
          </label>
        </div>

        <div class="cat-treaty-bar">
          <div class="cat-treaty-item">
            <div class="cat-treaty-head">
              <span>Reinsurance XoL Attachment</span>
              <strong id="catAttachReadout">2% TIV</strong>
            </div>
            <input type="range" id="catAttachSlider" min="0.5" max="20" step="0.5" value="2">
          </div>
          <div class="cat-treaty-item">
            <div class="cat-treaty-head">
              <span>Reinsurance XoL Exhaustion</span>
              <strong id="catExhaustReadout">15% TIV</strong>
            </div>
            <input type="range" id="catExhaustSlider" min="2" max="50" step="1" value="15">
          </div>
          <div class="cat-treaty-summary" id="catTreatySummary">Treaty: --</div>
        </div>

        <div id="catStochPanel">
          <div class="cat-kpi-grid" id="catKpiGrid"></div>

          <div class="cat-charts-grid">
            <div class="cat-chart-card"><div id="catEpChart" class="chart cat-chart"></div></div>
            <div class="cat-chart-card"><div id="catPerilChart" class="chart cat-chart"></div></div>
          </div>

          <div class="cat-tables-grid">
            <div class="cat-table-card">
              <h3>Return Period Loss Summary (OEP / AEP)</h3>
              <div class="table-scroll" id="catEpTable"></div>
            </div>
            <div class="cat-table-card">
              <div class="cat-table-head-row">
                <h3>Portfolio Locations &amp; Concentration (Editable SOV)</h3>
                <button type="button" id="catClearAllBtn" class="cat-btn cat-btn-ghost cat-btn-xs">Clear Portfolio</button>
              </div>
              <div class="table-scroll" id="catSiteTable"></div>
            </div>
          </div>
        </div>

        <div id="catScenPanel" class="hidden">
          <div class="cat-scen-controls">
            <label class="cat-ctrl cat-scen-picker-lbl">
              <span class="cat-scen-lbl-row">
                <span>Physical Catastrophe Scenario</span>
                <span class="cat-scen-actions-inline">
                  <button type="button" id="catCustomOpenBtn" class="cat-btn cat-btn-secondary cat-btn-xs">+ Custom / Clone</button>
                  <button type="button" id="catCustomDelBtn" class="cat-btn cat-btn-ghost cat-btn-xs hidden" title="Delete saved custom scenario">Delete</button>
                  <button type="button" id="catLoadUsgsBtn" class="cat-btn cat-btn-ghost cat-btn-xs">+ Load Live USGS M4.5+ Quakes</button>
                </span>
              </span>
              <select id="catScenSelect">
                ${buildScenarioOptionsHtml(scenariosList)}
              </select>
            </label>
            <div class="cat-scen-stress-box">
              <div class="cat-treaty-head">
                <span>Severity / Climate Stress</span>
                <strong id="catScenStressReadout">0% (Baseline)</strong>
              </div>
              <input type="range" id="catScenStressSlider" min="-20" max="30" step="5" value="0">
            </div>
            <label class="cat-scen-retro">
              <input type="checkbox" id="catScenRetrofit">
              <div>
                <strong>Verified Structural Retrofits</strong>
                <small>Fortified wind/hail roof, seismic bracing, elevation &amp; WUI space</small>
              </div>
            </label>
          </div>

          <div id="catCustomBuilder" class="cat-custom-card hidden">
            <div class="cat-custom-head">
              <div class="cat-custom-title-row">
                <strong>Custom Disaster Simulator</strong>
                <span class="cat-scen-pill">LIVE PREVIEW</span>
                <small>Clone any real benchmark event, relocate its track/epicenter, and tune physical parameters.</small>
              </div>
              <button type="button" id="catCustomCloseBtn" class="cat-btn cat-btn-ghost cat-btn-xs" aria-label="Close custom scenario builder">Close</button>
            </div>

            <div class="cat-custom-grid">
              <label class="cat-ctrl">
                <span>Clone From Real Benchmark</span>
                <select id="catCustBaseSelect">
                  ${buildScenarioOptionsHtml(SCENARIO_CATALOG, true)}
                </select>
              </label>
              <label class="cat-ctrl">
                <span>Custom Event Name</span>
                <input type="text" id="catCustName" placeholder="e.g., Cat 5 Andrew Hitting Tampa Bay">
              </label>
              <label class="cat-ctrl">
                <span>Peril / Event Type</span>
                <select id="catCustPeril">
                  <option value="hurricane">Hurricane Wind &amp; Surge</option>
                  <option value="earthquake">Earthquake Fault / Epicenter</option>
                  <option value="wildfire">Wildfire (WUI Conflagration)</option>
                  <option value="flood">Flood / Atmospheric River</option>
                  <option value="scs_tornado">Tornado Corridor (EF-Swath)</option>
                  <option value="scs_derecho">Derecho Straight-Line Wind</option>
                  <option value="scs_hail">Mega-Hail Supercell Core</option>
                </select>
              </label>
            </div>

            <div class="cat-custom-relocate-row">
              <div class="cat-cust-reloc-group">
                <span class="cat-cust-mini-lbl">Relocate Origin / Landfall (preserves real track shape)</span>
                <div class="cat-cust-reloc-controls">
                  <select id="catCustState" aria-label="Relocate state"></select>
                  <select id="catCustCounty" aria-label="Relocate county"></select>
                  <button type="button" id="catCustMoveBtn" class="cat-btn cat-btn-secondary cat-btn-xs">Move Here</button>
                </div>
              </div>
              <div class="cat-cust-pick-group">
                <div class="cat-cust-pick-btns">
                  <button type="button" id="catCustPickStartBtn" class="cat-btn cat-btn-xs cat-pick-btn">Pick Origin on Map</button>
                  <label class="cat-cust-inline-chk">
                    <input type="checkbox" id="catCustHasEnd" checked>
                    <span>2nd Point / Track</span>
                  </label>
                  <button type="button" id="catCustPickEndBtn" class="cat-btn cat-btn-xs cat-pick-btn">Pick End on Map</button>
                </div>
                <small id="catCustCoordReadout" class="cat-cust-coords">Origin: --</small>
              </div>
            </div>

            <div class="cat-custom-params" id="catCustParams"></div>

            <div class="cat-custom-actions">
              <button type="button" id="catCustSaveBtn" class="cat-btn cat-btn-primary cat-btn-xs">Save Custom Scenario</button>
              <button type="button" id="catCustResetBtn" class="cat-btn cat-btn-ghost cat-btn-xs">Reset to Benchmark</button>
              <button type="button" id="catCustCancelBtn" class="cat-btn cat-btn-ghost cat-btn-xs">Exit Preview</button>
            </div>
          </div>

          <div class="cat-scen-info-bar" id="catScenInfoBar"></div>

          <div class="cat-kpi-grid" id="catScenKpiGrid"></div>

          <div class="cat-charts-grid">
            <div class="cat-chart-card cat-scen-map-card">
              <div class="cat-table-head-row">
                <h3>Hazard Footprint &amp; Damaged Exposure Map</h3>
                <div class="cat-map-toggle-grp">
                  <button type="button" id="catScenZoomInBtn" class="cat-btn cat-btn-xs" title="Zoom in">+</button>
                  <button type="button" id="catScenZoomOutBtn" class="cat-btn cat-btn-xs" title="Zoom out">-</button>
                  <button type="button" id="catScenFitBtn" class="cat-btn cat-btn-xs is-on">Fit Event</button>
                  <button type="button" id="catScenUsBtn" class="cat-btn cat-btn-xs">Full US</button>
                </div>
              </div>
              <div id="catMapPickBanner" class="cat-map-pick-banner hidden"></div>
              <div class="cat-scen-canvas-wrap">
                <canvas id="catScenMapCanvas" aria-label="Deterministic scenario hazard footprint map"></canvas>
              </div>
              <div class="cat-scen-legend">
                <span><i style="background:#ef4444"></i>Severe (25%+ MDR)</span>
                <span><i style="background:#f97316"></i>Heavy (8–25%)</span>
                <span><i style="background:#eab308"></i>Moderate (0.5–8%)</span>
                <span><i style="background:#10b981"></i>Low / Clear</span>
              </div>
            </div>
            <div class="cat-chart-card">
              <div id="catScenChart" class="chart cat-chart"></div>
            </div>
          </div>

          <div class="cat-table-card">
            <div class="cat-table-head-row">
              <h3>Scenario Damage Breakdown by Portfolio Location (Hazus MDR Curves)</h3>
            </div>
            <div class="table-scroll" id="catScenTable"></div>
          </div>
        </div>
      </div>
    `;

    footprintMap = createScenarioFootprintMap(
      () => document.getElementById("catScenMapCanvas"),
      isDarkMode
    );
    footprintMap.onMapPick(({ mode, lat, lon }) => {
      if (!customBuilderOpen) return;
      if (mode === "start") {
        const dLat = lat - customDraft.startLat;
        const dLon = lon - customDraft.startLon;
        customDraft.startLat = lat;
        customDraft.startLon = lon;
        // Shift end point along when user relocates origin of a multi-point track? Keep exact end if picking end separately.
        if (customDraft.hasEnd) {
          customDraft.endLat = Math.max(18.2, Math.min(71.0, Number((customDraft.endLat + dLat).toFixed(4))));
          customDraft.endLon = Math.max(-171.0, Math.min(-66.0, Number((customDraft.endLon + dLon).toFixed(4))));
        }
      } else if (mode === "end") {
        customDraft.endLat = lat;
        customDraft.endLon = lon;
      }
      syncCustomBuilderReadouts();
      setCustomPickMode(null);
      rerun();
    });
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && customPickMode) setCustomPickMode(null);
    });
    window.addEventListener("resize", () => {
      if (engineMode === "scenario") footprintMap?.redraw();
    });

    const rerun = () => runAndPaint();

    root.querySelectorAll("[data-eng-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        engineMode = btn.dataset.engMode === "scenario" ? "scenario" : "stochastic";
        root.querySelectorAll("[data-eng-mode]").forEach((b) =>
          b.classList.toggle("is-active", b.dataset.engMode === engineMode)
        );
        document.getElementById("catStochPanel")?.classList.toggle("hidden", engineMode !== "stochastic");
        document.getElementById("catScenPanel")?.classList.toggle("hidden", engineMode !== "scenario");
        const pSel = document.getElementById("catPerilSelect");
        const cSel = document.getElementById("catCorrSelect");
        if (pSel) pSel.disabled = engineMode === "scenario";
        if (cSel) cSel.disabled = engineMode === "scenario";
        rerun();
      });
    });

    document.getElementById("catScenSelect")?.addEventListener("change", (e) => {
      activeScenarioId = e.target.value;
      updateCustomDelBtnVisibility();
      if (customBuilderOpen) {
        const picked = scenariosList.find((s) => s.id === activeScenarioId);
        if (picked) {
          customDraft = picked.customDraft ? { ...picked.customDraft } : extractTemplateDraft(picked);
          syncCustomBuilderDomFromDraft();
        }
      }
      rerun();
    });

    const closeCustomBuilder = () => {
      customBuilderOpen = false;
      setCustomPickMode(null);
      document.getElementById("catCustomBuilder")?.classList.add("hidden");
      document.getElementById("catCustomOpenBtn")?.classList.remove("is-active");
      updateCustomDelBtnVisibility();
      rerun();
    };

    document.getElementById("catCustomOpenBtn")?.addEventListener("click", () => {
      if (customBuilderOpen) {
        closeCustomBuilder();
        return;
      }
      const cur = scenariosList.find((s) => s.id === activeScenarioId) || SCENARIO_CATALOG[0];
      customDraft = cur.customDraft ? { ...cur.customDraft } : extractTemplateDraft(cur);
      customBuilderOpen = true;
      document.getElementById("catCustomBuilder")?.classList.remove("hidden");
      document.getElementById("catCustomOpenBtn")?.classList.add("is-active");
      syncCustomBuilderDomFromDraft();
      updateCustomDelBtnVisibility();
      rerun();
    });

    document.getElementById("catCustomCloseBtn")?.addEventListener("click", closeCustomBuilder);
    document.getElementById("catCustCancelBtn")?.addEventListener("click", closeCustomBuilder);

    document.getElementById("catCustomDelBtn")?.addEventListener("click", () => {
      const idx = customScenarios.findIndex((s) => s.id === activeScenarioId);
      if (idx < 0) return;
      customScenarios.splice(idx, 1);
      saveCustomScenarios();
      activeScenarioId = SCENARIO_CATALOG[0].id;
      rebuildScenariosList();
      rerun();
    });

    document.getElementById("catCustBaseSelect")?.addEventListener("change", (e) => {
      const tmpl = SCENARIO_CATALOG.find((s) => s.id === e.target.value);
      if (!tmpl) return;
      customDraft = extractTemplateDraft(tmpl);
      syncCustomBuilderDomFromDraft();
      footprintMap?.setViewMode("fit");
      rerun();
    });

    document.getElementById("catCustName")?.addEventListener("input", (e) => {
      customDraft.name = e.target.value;
      rerun();
    });

    document.getElementById("catCustPeril")?.addEventListener("change", (e) => {
      const val = e.target.value;
      if (val.startsWith("scs_")) {
        customDraft.peril = "scs";
        customDraft.subType = val.slice(4);
        if (customDraft.subType === "tornado" && customDraft.scsGustMph < 130) {
          customDraft.scsGustMph = 190;
          customDraft.scsWidthMi = 32;
        } else if (customDraft.subType === "derecho" && customDraft.scsGustMph > 155) {
          customDraft.scsGustMph = 128;
          customDraft.scsWidthMi = 72;
        } else if (customDraft.subType === "hail") {
          customDraft.scsGustMph = Math.min(125, customDraft.scsGustMph);
          customDraft.scsWidthMi = Math.min(85, Math.max(25, customDraft.scsWidthMi));
        }
      } else {
        customDraft.peril = val;
      }
      const paramsEl = document.getElementById("catCustParams");
      if (paramsEl) paramsEl.innerHTML = renderCustomParamsHtml(customDraft);
      syncCustomBuilderReadouts();
      rerun();
    });

    document.getElementById("catCustHasEnd")?.addEventListener("change", (e) => {
      customDraft.hasEnd = Boolean(e.target.checked);
      if (!customDraft.hasEnd && customPickMode === "end") setCustomPickMode(null);
      syncCustomBuilderReadouts();
      rerun();
    });

    document.getElementById("catCustPickStartBtn")?.addEventListener("click", () => {
      setCustomPickMode(customPickMode === "start" ? null : "start");
    });

    document.getElementById("catCustPickEndBtn")?.addEventListener("click", () => {
      if (!customDraft.hasEnd) return;
      setCustomPickMode(customPickMode === "end" ? null : "end");
    });

    document.getElementById("catCustMoveBtn")?.addEventListener("click", () => {
      const gid = document.getElementById("catCustCounty")?.value;
      const coords = gid ? countyCoordsByGeoid.get(String(gid).padStart(5, "0")) : null;
      const row = gid ? countyByGeoid?.get(String(gid).padStart(5, "0")) : null;
      if (!coords) return;
      const [newLat, newLon] = coords;
      const dLat = newLat - customDraft.startLat;
      const dLon = newLon - customDraft.startLon;
      customDraft.startLat = Number(newLat.toFixed(4));
      customDraft.startLon = Number(newLon.toFixed(4));
      customDraft.endLat = Math.max(18.2, Math.min(71.0, Number((customDraft.endLat + dLat).toFixed(4))));
      customDraft.endLon = Math.max(-171.0, Math.min(-66.0, Number((customDraft.endLon + dLon).toFixed(4))));
      if (row?.county_name && customDraft.baseName) {
        const baseShort = String(customDraft.baseName).split(" (")[0];
        const ctyShort = String(row.county_name).replace(" County", "").replace(" Parish", "");
        customDraft.name = `${baseShort} -> ${ctyShort}, ${row.state_name || ""}`.trim().replace(/,$/, "");
        const nameEl = document.getElementById("catCustName");
        if (nameEl) nameEl.value = customDraft.name;
      }
      syncCustomBuilderReadouts();
      document.getElementById("catScenFitBtn")?.classList.add("is-on");
      document.getElementById("catScenUsBtn")?.classList.remove("is-on");
      footprintMap?.setViewMode("fit");
      rerun();
    });

    document.getElementById("catCustParams")?.addEventListener("input", (e) => {
      const field = e.target?.dataset?.custField;
      if (!field) return;
      if (e.target.type === "checkbox") {
        customDraft[field] = Boolean(e.target.checked);
      } else {
        customDraft[field] = Number(e.target.value);
      }
      // Update readout labels inline without destroying range focus
      const lbls = {
        catCustVmaxLbl: () => {
          const v = Math.round(customDraft.vmax);
          const c = v >= 157 ? "Cat 5" : v >= 130 ? "Cat 4" : v >= 111 ? "Cat 3" : v >= 96 ? "Cat 2" : v >= 74 ? "Cat 1" : "TS";
          return `${v} mph (${c})`;
        },
        catCustRmwLbl: () => `${Math.round(customDraft.rmw)} mi`,
        catCustSurgeLbl: () => `${Number(customDraft.surgeBoost).toFixed(2)}x`,
        catCustMagLbl: () => `M${Number(customDraft.mag).toFixed(1)}`,
        catCustWfRadLbl: () => `${Math.round(customDraft.wfRadiusMi)} mi`,
        catCustWfSevLbl: () => `${Math.round(customDraft.wfSeverity * 100)}%`,
        catCustFlDepthLbl: () => `${Number(customDraft.floodDepthFt).toFixed(1)} ft`,
        catCustFlWidthLbl: () => `${Math.round(customDraft.floodWidthMi)} mi`,
        catCustHailLbl: () => `${Number(customDraft.scsHailIn).toFixed(2)}"`,
        catCustScsWidthLbl: () => `${Math.round(customDraft.scsWidthMi)} mi`,
        catCustScsGustLbl: () => {
          const g = Math.round(customDraft.scsGustMph);
          if (customDraft.peril === "scs" && customDraft.subType === "tornado") {
            const ef = g >= 200 ? "EF5" : g >= 166 ? "EF4" : g >= 136 ? "EF3" : g >= 111 ? "EF2" : g >= 86 ? "EF1" : "EF0";
            return `${g} mph (${ef})`;
          }
          return `${g} mph`;
        },
      };
      for (const [id, fn] of Object.entries(lbls)) {
        const el = document.getElementById(id);
        if (el) el.textContent = fn();
      }
      rerun();
    });

    document.getElementById("catCustResetBtn")?.addEventListener("click", () => {
      const tmpl = SCENARIO_CATALOG.find((s) => s.id === customDraft.baseId) || SCENARIO_CATALOG[0];
      customDraft = extractTemplateDraft(tmpl);
      syncCustomBuilderDomFromDraft();
      rerun();
    });

    document.getElementById("catCustSaveBtn")?.addEventListener("click", () => {
      const built = buildCustomScenarioFromDraft(customDraft);
      customScenarios.unshift(built);
      saveCustomScenarios();
      activeScenarioId = built.id;
      customBuilderOpen = false;
      setCustomPickMode(null);
      document.getElementById("catCustomBuilder")?.classList.add("hidden");
      document.getElementById("catCustomOpenBtn")?.classList.remove("is-active");
      rebuildScenariosList();
      rerun();
    });

    document.getElementById("catScenStressSlider")?.addEventListener("input", (e) => {
      scenarioStressPct = Number(e.target.value) || 0;
      rerun();
    });

    document.getElementById("catScenRetrofit")?.addEventListener("change", (e) => {
      scenarioRetrofits = Boolean(e.target.checked);
      rerun();
    });

    document.getElementById("catScenZoomInBtn")?.addEventListener("click", () => {
      footprintMap?.zoomBy(1.4);
    });

    document.getElementById("catScenZoomOutBtn")?.addEventListener("click", () => {
      footprintMap?.zoomBy(1 / 1.4);
    });

    document.getElementById("catScenFitBtn")?.addEventListener("click", () => {
      document.getElementById("catScenFitBtn")?.classList.add("is-on");
      document.getElementById("catScenUsBtn")?.classList.remove("is-on");
      footprintMap?.setViewMode("fit");
    });

    document.getElementById("catScenUsBtn")?.addEventListener("click", () => {
      document.getElementById("catScenUsBtn")?.classList.add("is-on");
      document.getElementById("catScenFitBtn")?.classList.remove("is-on");
      footprintMap?.setViewMode("us");
    });

    document.getElementById("catLoadUsgsBtn")?.addEventListener("click", async () => {
      const btn = document.getElementById("catLoadUsgsBtn");
      if (btn) btn.textContent = "Loading USGS...";
      try {
        const resp = await fetch("https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_month.geojson");
        if (!resp.ok) throw new Error("USGS HTTP error");
        const gj = await resp.json();
        const usEvents = (gj.features || [])
          .filter((f) => {
            const c = f.geometry?.coordinates;
            return Array.isArray(c) && c[1] >= 18 && c[1] <= 72 && c[0] >= -172 && c[0] <= -65;
          })
          .sort((a, b) => (Number(b.properties?.mag) || 0) - (Number(a.properties?.mag) || 0))
          .slice(0, 8);

        if (usEvents.length) {
          const added = usEvents.map((f, idx) => {
            const c = f.geometry.coordinates;
            const mag = Number(f.properties?.mag || 4.5);
            const place = String(f.properties?.place || "US Earthquake");
            return {
              id: `usgs_live_${idx}`,
              peril: "earthquake",
              name: `LIVE USGS M${mag.toFixed(1)} — ${place}`,
              badge: `LIVE USGS • M${mag.toFixed(1)}`,
              summary: `Actual recorded USGS seismic event (${place}) replayed over your portfolio with crustal attenuation.`,
              mag,
              subduction: false,
              fault: [{ lat: c[1], lon: c[0] }],
            };
          });
          usgsScenarios = added;
          activeScenarioId = added[0].id;
          rebuildScenariosList();
          rerun();
          if (btn) btn.textContent = `Loaded ${added.length} Live Quakes`;
        } else if (btn) {
          btn.textContent = "No Recent US M4.5+";
        }
      } catch (_) {
        if (btn) btn.textContent = "USGS Unavailable";
      }
    });

    document.getElementById("catQuickTivs")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-tiv]");
      if (!btn) return;
      const input = document.getElementById("catAddTiv");
      if (input) input.value = `$${Number(btn.dataset.tiv).toLocaleString()}`;
    });

    document.getElementById("catAddBtn")?.addEventListener("click", () => {
      const countyGid = document.getElementById("catAddCounty")?.value;
      const tractGid = document.getElementById("catAddTract")?.value;
      const rawTiv = document.getElementById("catAddTiv")?.value;
      const rawYear = document.getElementById("catAddYear")?.value;
      const geoid = tractGid || countyGid;
      const tiv = parseDollarInput(rawTiv);
      const yearBuilt = Math.min(2026, Math.max(1900, Math.round(Number(rawYear) || 1985)));
      if (!geoid || !Number.isFinite(tiv)) return;

      const existing = currentPortfolio.find((it) => it.geoid === geoid);
      if (existing) {
        existing.tiv += tiv;
        existing.yearBuilt = yearBuilt;
      } else {
        currentPortfolio.push({ geoid, tiv, yearBuilt });
      }
      activePreset = "custom";
      const sel = document.getElementById("catPresetSelect");
      if (sel) sel.value = "custom";
      rerun();
    });

    document.getElementById("catClearAllBtn")?.addEventListener("click", () => {
      currentPortfolio = [];
      activePreset = "custom";
      const sel = document.getElementById("catPresetSelect");
      if (sel) sel.value = "custom";
      rerun();
    });

    document.getElementById("catPresetSelect")?.addEventListener("change", (e) => {
      const val = e.target.value;
      if (PRESETS[val]) {
        activePreset = val;
        currentPortfolio = PRESETS[val].items.map((x) => ({ ...x }));
        rerun();
      }
    });

    document.getElementById("catPerilSelect")?.addEventListener("change", (e) => {
      perilFilter = e.target.value;
      rerun();
    });

    document.getElementById("catDedSelect")?.addEventListener("change", (e) => {
      deductiblePct = Number(e.target.value) || 0;
      rerun();
    });

    document.getElementById("catCorrSelect")?.addEventListener("change", (e) => {
      correlatedMode = e.target.value === "1";
      rerun();
    });

    const attachEl = document.getElementById("catAttachSlider");
    const exhaustEl = document.getElementById("catExhaustSlider");
    const onTreatySlide = () => {
      let a = Number(attachEl?.value || 2);
      let x = Number(exhaustEl?.value || 15);
      if (x <= a + 1.5) {
        x = Math.min(50, Math.ceil(a + 2));
        if (exhaustEl) exhaustEl.value = String(x);
      }
      attachPct = a / 100;
      exhaustPct = x / 100;
      rerun();
    };
    attachEl?.addEventListener("input", onTreatySlide);
    exhaustEl?.addEventListener("input", onTreatySlide);

    document.getElementById("catUseMapBtn")?.addEventListener("click", async () => {
      const idx = await ensureIndexReady();
      currentPortfolio = buildFromMapSelection(idx);
      activePreset = "custom";
      const sel = document.getElementById("catPresetSelect");
      if (sel) sel.value = "custom";
      rerun();
    });

    document.getElementById("catCsvInput")?.addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const parsed = parseCsvPortfolio(reader.result);
        if (parsed.length) {
          currentPortfolio = parsed;
          activePreset = "custom";
          const sel = document.getElementById("catPresetSelect");
          if (sel) sel.value = "custom";
          rerun();
        }
      };
      reader.readAsText(file);
    });

    document.getElementById("catDownloadSampleBtn")?.addEventListener("click", () => {
      const rows = ["geoid,tiv,year_built", ...currentPortfolio.map((x) => `${x.geoid},${x.tiv},${x.yearBuilt || 1985}`)];
      const blob = new Blob([rows.join("\r\n")], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "portfolio_sov.csv";
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  async function runAndPaint() {
    renderShellDom();
    const index = await ensureIndexReady();
    populateStateAndCountyPickers();

    if (!currentPortfolio.length && activePreset !== "custom") {
      currentPortfolio = PRESETS[activePreset].items.map((x) => ({ ...x }));
    }

    const tractRowMap = await buildSyntheticTractRows(currentPortfolio, index);
    const sim = runCatastropheSimulation(currentPortfolio, index, tractRowMap);
    lastSimulation = sim;

    const attachReadout = document.getElementById("catAttachReadout");
    const exhaustReadout = document.getElementById("catExhaustReadout");
    const treatySummary = document.getElementById("catTreatySummary");
    if (attachReadout) attachReadout.textContent = `${(attachPct * 100).toFixed((attachPct * 100) % 1 ? 1 : 0)}% (${formatCompactMoney(sim.attachDollars)})`;
    if (exhaustReadout) exhaustReadout.textContent = `${Math.round(exhaustPct * 100)}% (${formatCompactMoney(sim.exhaustDollars)})`;
    if (treatySummary) {
      const limit = Math.max(0, sim.exhaustDollars - sim.attachDollars);
      treatySummary.innerHTML = `<strong>Layer:</strong> ${formatCompactMoney(limit)} xs ${formatCompactMoney(sim.attachDollars)}`;
    }

    const rp100 = sim.returnPeriods.find((x) => x.rp === 100) || { oepGross: 0, oepNet: 0, oepCeded: 0 };
    const rp250 = sim.returnPeriods.find((x) => x.rp === 250) || { oepGross: 0, oepNet: 0 };
    const kpiGrid = document.getElementById("catKpiGrid");
    if (kpiGrid) {
      kpiGrid.innerHTML = `
        <div class="cat-kpi-card">
          <span class="cat-kpi-lbl">Portfolio Exposure (TIV)</span>
          <strong class="cat-kpi-val">${formatCompactMoney(sim.totalTiv)}</strong>
          <span class="cat-kpi-sub">${sim.sites.length} locations in SOV</span>
        </div>
        <div class="cat-kpi-card">
          <span class="cat-kpi-lbl">Gross Average Annual Loss</span>
          <strong class="cat-kpi-val">${formatCompactMoney(sim.grossAal)}</strong>
          <span class="cat-kpi-sub">Net AAL: ${formatCompactMoney(sim.netAal)}</span>
        </div>
        <div class="cat-kpi-card">
          <span class="cat-kpi-lbl">1-in-100 Yr Gross PML</span>
          <strong class="cat-kpi-val cat-val-warn">${formatCompactMoney(rp100.oepGross)}</strong>
          <span class="cat-kpi-sub">Net Retained: ${formatCompactMoney(rp100.oepNet)}</span>
        </div>
        <div class="cat-kpi-card">
          <span class="cat-kpi-lbl">1-in-250 Yr Gross PML</span>
          <strong class="cat-kpi-val cat-val-bad">${formatCompactMoney(rp250.oepGross)}</strong>
          <span class="cat-kpi-sub">99% TVaR: ${formatCompactMoney(sim.tvar99)}</span>
        </div>
        <div class="cat-kpi-card">
          <span class="cat-kpi-lbl">1-in-100 Reinsurer Ceded</span>
          <strong class="cat-kpi-val cat-val-good">${formatCompactMoney(rp100.oepCeded)}</strong>
          <span class="cat-kpi-sub">Expected Ceded AAL: ${formatCompactMoney(sim.cededAal)}</span>
        </div>
      `;
    }

    const epTableEl = document.getElementById("catEpTable");
    if (epTableEl) {
      epTableEl.innerHTML = sim.returnPeriods.length
        ? `
          <table class="cat-table">
            <thead>
              <tr><th>Return Period</th><th>Exceed. Prob</th><th>Gross OEP</th><th>Net Retained</th><th>XoL Ceded</th><th>Gross AEP</th></tr>
            </thead>
            <tbody>
              ${sim.returnPeriods
                .map(
                  (r) => `
                <tr>
                  <td><strong>1-in-${r.rp} yr</strong></td>
                  <td>${(100 / r.rp).toFixed(1)}%</td>
                  <td>${formatCompactMoney(r.oepGross)}</td>
                  <td>${formatCompactMoney(r.oepNet)}</td>
                  <td class="cat-val-good">${formatCompactMoney(r.oepCeded)}</td>
                  <td>${formatCompactMoney(r.aepGross)}</td>
                </tr>`
                )
                .join("")}
            </tbody>
          </table>
        `
        : `<div class="cat-empty-note">Add at least one county or census tract above to generate Exceedance Probability curves.</div>`;
    }

    const siteTableEl = document.getElementById("catSiteTable");
    if (siteTableEl) {
      if (!sim.sites.length) {
        siteTableEl.innerHTML = `<div class="cat-empty-note">Portfolio is empty. Use the <strong>Add County or Census Tract Exposure</strong> panel above or choose a preset.</div>`;
      } else {
        siteTableEl.innerHTML = `
          <table class="cat-table">
            <thead>
              <tr><th>Location</th><th>TIV ($)</th><th>Vintage</th><th>Est. AAL</th><th>Rate / $1k</th><th>Top Peril</th><th></th></tr>
            </thead>
            <tbody>
              ${sim.sites
                .map(
                  (s) => `
                <tr>
                  <td>
                    <strong>${escapeHtml(s.name)}</strong>, ${escapeHtml(s.state)}
                    ${s.isTract ? '<span class="cat-geo-pill">Tract</span>' : ""}
                  </td>
                  <td><input type="text" class="cat-inline-input cat-inline-tiv" data-pidx="${s.portfolioIdx}" value="${s.tiv.toLocaleString()}" title="Edit property value (e.g. 25M or 25000000)"></td>
                  <td><input type="number" class="cat-inline-input cat-inline-yr" data-pidx="${s.portfolioIdx}" value="${s.yearBuilt}" min="1900" max="2026"></td>
                  <td>${formatCompactMoney(s.siteAal)}</td>
                  <td>$${s.lossCostPer1k.toFixed(2)}</td>
                  <td>${escapeHtml(s.topPeril)}</td>
                  <td><button type="button" class="cat-row-del" data-del-pidx="${s.portfolioIdx}" title="Remove location">✕</button></td>
                </tr>`
                )
                .join("")}
            </tbody>
          </table>
        `;

        siteTableEl.querySelectorAll(".cat-inline-tiv").forEach((inp) => {
          inp.addEventListener("change", () => {
            const pIdx = Number(inp.dataset.pidx);
            const parsed = parseDollarInput(inp.value);
            if (Number.isFinite(parsed) && currentPortfolio[pIdx]) {
              currentPortfolio[pIdx].tiv = parsed;
              activePreset = "custom";
              const sel = document.getElementById("catPresetSelect");
              if (sel) sel.value = "custom";
              runAndPaint();
            } else if (currentPortfolio[pIdx]) {
              inp.value = currentPortfolio[pIdx].tiv.toLocaleString();
            }
          });
        });

        siteTableEl.querySelectorAll(".cat-inline-yr").forEach((inp) => {
          inp.addEventListener("change", () => {
            const pIdx = Number(inp.dataset.pidx);
            const yr = Math.min(2026, Math.max(1900, Math.round(Number(inp.value) || 1985)));
            if (currentPortfolio[pIdx]) {
              currentPortfolio[pIdx].yearBuilt = yr;
              activePreset = "custom";
              const sel = document.getElementById("catPresetSelect");
              if (sel) sel.value = "custom";
              runAndPaint();
            }
          });
        });

        siteTableEl.querySelectorAll("[data-del-pidx]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const pIdx = Number(btn.dataset.delPidx);
            if (Number.isInteger(pIdx) && pIdx >= 0 && pIdx < currentPortfolio.length) {
              currentPortfolio.splice(pIdx, 1);
              activePreset = "custom";
              const sel = document.getElementById("catPresetSelect");
              if (sel) sel.value = "custom";
              runAndPaint();
            }
          });
        });
      }
    }

    renderCharts(sim);

    // Also render Step 2 Deterministic Scenario panel when active
    if (engineMode === "scenario") {
      await renderScenarioPanel(index, tractRowMap);
    }
  }

  async function renderScenarioPanel(index, tractRowMap) {
    await ensureFootprintStatesLoaded();
    const scenario = customBuilderOpen
      ? buildCustomScenarioFromDraft(customDraft, "custom_preview__draft")
      : (scenariosList.find((s) => s.id === activeScenarioId) || scenariosList[0]);
    updateCustomDelBtnVisibility();
    const stressEl = document.getElementById("catScenStressReadout");
    if (stressEl) {
      stressEl.textContent = scenarioStressPct === 0
        ? "0% (Baseline)"
        : `${scenarioStressPct > 0 ? "+" : ""}${scenarioStressPct}% Intensity Stress`;
    }

    const res = evaluateScenarioOnPortfolio({
      scenario,
      portfolio: currentPortfolio,
      countyIndex: index,
      tractRowMap,
      coordsByCounty: countyCoordsByGeoid,
      stressPct: scenarioStressPct,
      deductiblePct,
      attachPct,
      exhaustPct,
      retrofitsOn: scenarioRetrofits,
    });
    lastScenarioResult = res;

    const infoBar = document.getElementById("catScenInfoBar");
    if (infoBar) {
      infoBar.innerHTML = `
        <span class="cat-scen-pill">${escapeHtml(scenario.badge)}</span>
        <span>${escapeHtml(scenario.summary)}</span>
      `;
    }

    const kpiEl = document.getElementById("catScenKpiGrid");
    if (kpiEl) {
      kpiEl.innerHTML = `
        <div class="cat-kpi-card">
          <span class="cat-kpi-lbl">Portfolio Exposure (TIV)</span>
          <strong class="cat-kpi-val">${formatCompactMoney(res.totalTiv)}</strong>
          <span class="cat-kpi-sub">${res.hitCount} of ${res.results.length} locations impacted</span>
        </div>
        <div class="cat-kpi-card">
          <span class="cat-kpi-lbl">Scenario Gross Loss</span>
          <strong class="cat-kpi-val cat-val-bad">${formatCompactMoney(res.totalGross)}</strong>
          <span class="cat-kpi-sub">Portfolio MDR: ${(res.portfolioMdr * 100).toFixed(2)}%</span>
        </div>
        <div class="cat-kpi-card">
          <span class="cat-kpi-lbl">Deductible Absorbed</span>
          <strong class="cat-kpi-val">${formatCompactMoney(res.totalDed)}</strong>
          <span class="cat-kpi-sub">${Math.round(deductiblePct * 100)}% Footprint-Scaled</span>
        </div>
        <div class="cat-kpi-card">
          <span class="cat-kpi-lbl">Net Carrier Retained</span>
          <strong class="cat-kpi-val cat-val-warn">${formatCompactMoney(res.totalNetRetained)}</strong>
          <span class="cat-kpi-sub">Attachment: ${formatCompactMoney(res.attachDollars)}</span>
        </div>
        <div class="cat-kpi-card">
          <span class="cat-kpi-lbl">Reinsurer XoL Payout</span>
          <strong class="cat-kpi-val cat-val-good">${formatCompactMoney(res.totalCeded)}</strong>
          <span class="cat-kpi-sub">Layer Cap: ${formatCompactMoney(Math.max(0, res.exhaustDollars - res.attachDollars))}</span>
        </div>
      `;
    }

    requestAnimationFrame(() => {
      footprintMap?.setScenarioResult(res, scenarioStressPct);
    });

    const Plot = window.Plotly;
    const chartEl = document.getElementById("catScenChart");
    if (Plot && chartEl) {
      const hitLocations = res.results.filter((r) => r.grossLoss > 0).slice(0, 12);
      if (hitLocations.length) {
        const theme = typeof getPlotTheme === "function" ? getPlotTheme() : {};
        const dark = isDarkMode();
        const xNames = hitLocations.map((r) => String(r.name || "").split(" County")[0].split(" Parish")[0]);
        if (chartEl.querySelector(".cat-empty-note")) chartEl.innerHTML = "";
        Plot.react(
          chartEl,
          [
            {
              type: "bar",
              name: "Gross Scenario Loss",
              x: xNames,
              y: hitLocations.map((r) => r.grossLoss),
              marker: { color: "#ef4444" },
              hovertemplate: "%{x}<br>Gross Loss: %{y:$,.0f}<extra></extra>",
            },
            {
              type: "bar",
              name: "Net Retained",
              x: xNames,
              y: hitLocations.map((r) => r.netRetained),
              marker: { color: "#38bdf8" },
              hovertemplate: "%{x}<br>Net Retained: %{y:$,.0f}<extra></extra>",
            },
            {
              type: "bar",
              name: "XoL Reinsurer Ceded",
              x: xNames,
              y: hitLocations.map((r) => r.ceded),
              marker: { color: "#10b981" },
              hovertemplate: "%{x}<br>Ceded: %{y:$,.0f}<extra></extra>",
            },
          ],
          {
            ...theme,
            barmode: "group",
            title: { text: "Deterministic Scenario Loss by Location", x: 0.01, font: { size: 15 } },
            margin: { l: 64, r: 20, t: 48, b: 64 },
            xaxis: { gridcolor: dark ? "rgba(148,163,184,0.14)" : "rgba(15,23,42,0.08)" },
            yaxis: { title: "Loss (USD)", tickprefix: "$", gridcolor: dark ? "rgba(148,163,184,0.14)" : "rgba(15,23,42,0.08)" },
            legend: { orientation: "h", y: -0.28 },
          },
          { responsive: true, displayModeBar: false, displaylogo: false }
        );
      } else {
        Plot.purge(chartEl);
        chartEl.innerHTML = `<div class="cat-empty-note">None of the counties/tracts in your current SOV fell inside this physical hazard footprint. Switch Preset or add exposed locations above.</div>`;
      }
    }

    const tableEl = document.getElementById("catScenTable");
    if (tableEl) {
      tableEl.innerHTML = res.results.length
        ? `
          <table class="cat-table">
            <thead>
              <tr><th>Location</th><th>TIV</th><th>Vintage</th><th>Dist. to Track / Core</th><th>Local Intensity</th><th>Hazus MDR</th><th>Gross Loss</th><th>Net Retained</th><th>Ceded</th></tr>
            </thead>
            <tbody>
              ${res.results
                .map(
                  (r) => `
                <tr>
                  <td><strong>${escapeHtml(r.name)}</strong>, ${escapeHtml(r.state)} ${r.isTract ? '<span class="cat-geo-pill">Tract</span>' : ""}</td>
                  <td>${formatCompactMoney(r.tiv)}</td>
                  <td>${r.yearBuilt}</td>
                  <td>${r.distMi != null ? `${r.distMi.toLocaleString()} mi` : "-"}</td>
                  <td>${escapeHtml(r.intensityLabel)}</td>
                  <td><strong>${(r.mdr * 100).toFixed(2)}%</strong></td>
                  <td class="${r.grossLoss > 0 ? "cat-val-bad" : ""}">${formatCompactMoney(r.grossLoss)}</td>
                  <td>${formatCompactMoney(r.netRetained)}</td>
                  <td class="cat-val-good">${formatCompactMoney(r.ceded)}</td>
                </tr>`
                )
                .join("")}
            </tbody>
          </table>
        `
        : `<div class="cat-empty-note">Add at least one location above to replay scenarios.</div>`;
    }
  }

  return {
    render() {
      return runAndPaint();
    },
    redrawIfActive() {
      if (getState()?.activeTab === "catmodel") {
        if (lastSimulation) renderCharts(lastSimulation);
        if (engineMode === "scenario") {
          footprintMap?.redraw();
          if (countyByGeoid) {
            buildSyntheticTractRows(currentPortfolio, countyByGeoid).then((tMap) =>
              renderScenarioPanel(countyByGeoid, tMap)
            );
          }
        }
      }
    },
  };
}
