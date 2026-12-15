import { iconSvg } from "./icons.js";

/**
 * Live NWS Active Weather Alerts Overlay for MapLibre GL
 * Fetches active warnings/watches/advisories from api.weather.gov/alerts/active
 * and maps both polygon warnings and county-FIPS (SAME) alerts onto US counties.
 */

export function createWeatherAlertsLayer({ maplibregl, getMap, getCountiesGeoJson, isDarkMode, escapeHtml, isPickModeActive }) {
  const NWS_ALERTS_URL = "https://api.weather.gov/alerts/active?status=actual";
  const CACHE_TTL_MS = 3 * 60 * 1000;
  const SOURCE_ID = "nws-alerts-source";
  const FILL_LAYER_ID = "nws-alerts-fill";
  const OUTLINE_LAYER_ID = "nws-alerts-outline";

  let enabled = false;
  let cachedAlertsGeoJson = null;
  let cachedSummary = null;
  let lastFetchTime = 0;
  let countyGeomByFips = null;
  let activePopup = null;
  let lastAlertClickTime = 0;
  const boundMaps = new WeakSet();

  const MARINE_SKIP_RE = /(small craft|gale|heavy freezing spray|hazardous seas|special marine|marine weather|brisk wind|low water)/i;

  function classifyAlert(props) {
    const ev = String(props?.event || "");
    const sev = String(props?.severity || "");
    if (/tornado|tsunami|extreme wind/i.test(ev)) {
      return { color: "#ef4444", category: "Tornado / Extreme", icon: "tornado" };
    }
    if (/red flag|fire weather|wildfire/i.test(ev)) {
      return { color: "#dc2626", category: "Fire Weather", icon: "fire" };
    }
    if (/hurricane|tropical storm|typhoon|storm surge/i.test(ev)) {
      return { color: "#f97316", category: "Tropical / Surge", icon: "storm" };
    }
    if (/severe thunderstorm|high wind|wind/i.test(ev)) {
      return { color: "#f97316", category: "Severe / Wind", icon: "storm" };
    }
    if (/flood|flash flood|coastal flood|hydrologic/i.test(ev)) {
      return { color: "#0ea5e9", category: "Flood", icon: "waves" };
    }
    if (/heat|excessive heat/i.test(ev)) {
      return { color: "#f59e0b", category: "Extreme Heat", icon: "heat" };
    }
    if (/winter|blizzard|ice|freeze|frost|cold|snow|avalanche/i.test(ev)) {
      return { color: "#a855f7", category: "Winter / Freeze", icon: "snow" };
    }
    if (sev === "Extreme" || sev === "Severe") {
      return { color: "#f97316", category: "Severe Alert", icon: "alert" };
    }
    return { color: "#eab308", category: "Advisory", icon: "alert" };
  }

  async function ensureCountyIndex() {
    if (countyGeomByFips) return countyGeomByFips;
    let fc = typeof getCountiesGeoJson === "function" ? getCountiesGeoJson() : null;
    if (!fc?.features?.length || String(fc.features[0]?.id || "").length !== 5) {
      const res = await fetch("data/us_counties_geojson.json");
      if (!res.ok) throw new Error(`Failed to load county boundaries (${res.status})`);
      fc = await res.json();
    }
    const map = new Map();
    for (const f of fc.features || []) {
      const fips = String(f.id || "").padStart(5, "0");
      if (fips.length === 5 && f.geometry) {
        map.set(fips, f.geometry);
      }
    }
    countyGeomByFips = map;
    return countyGeomByFips;
  }

  function closePopup() {
    if (activePopup) {
      activePopup.remove();
      activePopup = null;
    }
  }

  function formatExpiry(isoStr) {
    if (!isoStr) return "Until further notice";
    const dt = new Date(isoStr);
    if (Number.isNaN(dt.getTime())) return String(isoStr);
    return dt.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  }

  function showAlertPopup(map, lngLat, props) {
    closePopup();
    const p = props || {};
    const rawDesc = String(p.description || "")
      .replace(/\r\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    const snippet = rawDesc.length > 360 ? `${rawDesc.slice(0, 357).trim()}...` : rawDesc;
    const rawArea = String(p.areaDesc || "").trim();
    const areaText = rawArea.length > 150 ? `${rawArea.slice(0, 147).trim()}...` : rawArea;

    const html = `
      <div class="nws-popup">
        <div class="nws-popup-header">
          <div class="nws-popup-badge" style="background: ${escapeHtml(p.color || "#f97316")};">
            ${iconSvg(p.icon || "alert", 14)}
            <span>${escapeHtml(p.event || "Weather Alert")}</span>
          </div>
        </div>
        ${p.headline ? `<div class="nws-popup-headline">${escapeHtml(p.headline)}</div>` : ""}
        <div class="nws-popup-grid">
          ${p.severity ? `<div class="popup-kv"><span>Severity</span><strong>${escapeHtml(p.severity)}</strong></div>` : ""}
          ${p.urgency ? `<div class="popup-kv"><span>Urgency</span><strong>${escapeHtml(p.urgency)}</strong></div>` : ""}
          <div class="popup-kv"><span>Expires</span><strong>${escapeHtml(formatExpiry(p.expires))}</strong></div>
        </div>
        ${areaText ? `<div class="nws-popup-area"><strong>Areas:</strong> ${escapeHtml(areaText)}</div>` : ""}
        ${snippet ? `<div class="nws-popup-desc">${escapeHtml(snippet)}</div>` : ""}
      </div>
    `;

    activePopup = new maplibregl.Popup({
      className: "interactive-detail-popup",
      closeButton: true,
      closeOnClick: true,
      maxWidth: "340px",
      offset: 8,
    })
      .setLngLat(lngLat)
      .setHTML(html)
      .addTo(map);
  }

  function bindMapInteractions(map) {
    if (!map || boundMaps.has(map)) return;
    boundMaps.add(map);

    map.on("click", FILL_LAYER_ID, (e) => {
      if (typeof isPickModeActive === "function" && isPickModeActive()) return;
      const feat = e.features?.[0];
      if (!feat) return;
      lastAlertClickTime = Date.now();
      e.originalEvent?.stopPropagation?.();
      showAlertPopup(map, e.lngLat, feat.properties);
    });

    map.on("mouseenter", FILL_LAYER_ID, () => {
      if (typeof isPickModeActive === "function" && isPickModeActive()) return;
      map.getCanvas().style.cursor = "pointer";
    });
    map.on("mouseleave", FILL_LAYER_ID, () => {
      if (typeof isPickModeActive === "function" && isPickModeActive()) return;
      map.getCanvas().style.cursor = "";
    });
  }

  async function fetchAlerts({ force = false } = {}) {
    const now = Date.now();
    if (!force && cachedAlertsGeoJson && now - lastFetchTime < CACHE_TTL_MS) {
      return { geojson: cachedAlertsGeoJson, summary: cachedSummary };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const [countyIndex, resp] = await Promise.all([
        ensureCountyIndex(),
        fetch(NWS_ALERTS_URL, {
          signal: controller.signal,
          headers: { Accept: "application/geo+json" },
        }),
      ]);
      if (!resp.ok) throw new Error(`NWS API HTTP ${resp.status}`);
      const data = await resp.json();
      const rawFeatures = Array.isArray(data?.features) ? data.features : [];

      const outFeatures = [];
      const eventCounts = new Map();
      let alertCount = 0;

      for (const f of rawFeatures) {
        const p = f?.properties || {};
        const eventName = String(p.event || "Weather Alert");
        if (MARINE_SKIP_RE.test(eventName)) continue;

        const cls = classifyAlert(p);
        const baseProps = {
          id: f.id || p.id || "",
          event: eventName,
          severity: p.severity || "",
          urgency: p.urgency || "",
          certainty: p.certainty || "",
          headline: p.headline || "",
          areaDesc: p.areaDesc || "",
          expires: p.expires || "",
          description: p.description || "",
          color: cls.color,
          category: cls.category,
          icon: cls.icon,
        };

        if (f.geometry) {
          outFeatures.push({
            type: "Feature",
            geometry: f.geometry,
            properties: baseProps,
          });
          alertCount++;
          eventCounts.set(cls.category, (eventCounts.get(cls.category) || 0) + 1);
          continue;
        }

        const sameList = Array.isArray(p.geocode?.SAME) ? p.geocode.SAME : [];
        let matchedAnyCounty = false;
        const seenFips = new Set();
        for (const same of sameList) {
          const s = String(same || "").trim();
          const fips = s.length === 6 ? s.slice(1) : (s.length === 5 ? s : "");
          if (!fips || seenFips.has(fips)) continue;
          const geom = countyIndex.get(fips);
          if (geom) {
            seenFips.add(fips);
            matchedAnyCounty = true;
            outFeatures.push({
              type: "Feature",
              geometry: geom,
              properties: baseProps,
            });
          }
        }
        if (matchedAnyCounty) {
          alertCount++;
          eventCounts.set(cls.category, (eventCounts.get(cls.category) || 0) + 1);
        }
      }

      cachedAlertsGeoJson = {
        type: "FeatureCollection",
        features: outFeatures,
      };
      cachedSummary = {
        alertCount,
        polygonCount: outFeatures.length,
        categories: Array.from(eventCounts.entries()).sort((a, b) => b[1] - a[1]),
        updatedAt: new Date(),
      };
      lastFetchTime = Date.now();
      return { geojson: cachedAlertsGeoJson, summary: cachedSummary };
    } finally {
      clearTimeout(timer);
    }
  }

  function removeLayersFromMap(map) {
    if (!map) return;
    if (map.getLayer(OUTLINE_LAYER_ID)) map.removeLayer(OUTLINE_LAYER_ID);
    if (map.getLayer(FILL_LAYER_ID)) map.removeLayer(FILL_LAYER_ID);
    if (map.getSource(SOURCE_ID)) map.removeSource(SOURCE_ID);
  }

  function addLayersToMap(map, geojson) {
    if (!map || !geojson) return;
    const style = map.getStyle();
    if (!style || !style.layers) return;

    bindMapInteractions(map);
    removeLayersFromMap(map);

    const beforeId =
      style.layers.find((l) => l.id.startsWith("infra-") && !l.id.startsWith("infra-roads-"))?.id ||
      style.layers.find((l) => l.type === "symbol")?.id ||
      undefined;

    map.addSource(SOURCE_ID, {
      type: "geojson",
      data: geojson,
    });

    map.addLayer(
      {
        id: FILL_LAYER_ID,
        type: "fill",
        source: SOURCE_ID,
        paint: {
          "fill-color": ["get", "color"],
          "fill-opacity": isDarkMode() ? 0.48 : 0.42,
        },
      },
      beforeId
    );

    map.addLayer(
      {
        id: OUTLINE_LAYER_ID,
        type: "line",
        source: SOURCE_ID,
        paint: {
          "line-color": ["get", "color"],
          "line-width": ["interpolate", ["linear"], ["zoom"], 3, 1.1, 8, 2.0, 12, 2.8],
          "line-opacity": 0.92,
        },
      },
      beforeId
    );
  }

  async function setEnabled(nextEnabled, { forceRefresh = false } = {}) {
    enabled = Boolean(nextEnabled);
    const map = getMap();

    if (!enabled) {
      closePopup();
      if (map) removeLayersFromMap(map);
      return { enabled: false, summary: cachedSummary };
    }

    const { geojson, summary } = await fetchAlerts({ force: forceRefresh });
    if (!enabled) return { enabled: false, summary };
    if (map) addLayersToMap(map, geojson);
    return { enabled: true, summary };
  }

  async function reapplyIfEnabled() {
    if (!enabled) return;
    const map = getMap();
    if (!map) return;
    const { geojson } = await fetchAlerts({ force: false });
    if (enabled && geojson) {
      addLayersToMap(map, geojson);
    }
  }

  function isEnabled() {
    return enabled;
  }

  function getLastAlertClickTime() {
    return lastAlertClickTime;
  }

  return {
    setEnabled,
    reapplyIfEnabled,
    isEnabled,
    closePopup,
    getLastAlertClickTime,
  };
}
