import { iconSvg } from "./icons.js";

/**
 * Live Hazard & Disaster Feeds Overlay for MapLibre GL
 * Zero-key public feeds:
 * - flood_gauges: NOAA NWPS River Flood Gauges (Action/Minor/Moderate/Major)
 * - wildfire_perimeters: NIFC WFIGS Active Wildfire Perimeters & Incident Locations
 * - live_earthquakes: USGS M2.5+ Earthquakes (Past 7 Days)
 * - spc_storm_reports: NOAA SPC Daily Storm Reports (48h Tornado / Wind / Hail)
 * - smoke_plumes: NOAA NDGD Surface Wildfire Smoke Forecast Plumes
 */

export function createLiveHazardsLayer({ maplibregl, getMap, isDarkMode, escapeHtml, isPickModeActive }) {
  const CACHE_TTL_MS = 3 * 60 * 1000;

  const FEED_CONFIG = {
    flood_gauges: {
      key: "flood_gauges",
      label: "Flood Gauges (NOAA)",
      url: "https://mapservices.weather.noaa.gov/eventdriven/rest/services/water/riv_gauges/MapServer/0/query?where=status%20IN%20(%27action%27,%27minor%27,%27moderate%27,%27major%27)&outFields=gaugelid,status,location,waterbody,state,obstime,observed,units,action,flood,moderate,major,url&f=geojson",
      sourceId: "live-flood-gauges-src",
      layerIds: ["live-flood-gauges-circle"],
    },
    wildfire_perimeters: {
      key: "wildfire_perimeters",
      label: "Active Wildfires (NIFC)",
      polyUrl: "https://services3.arcgis.com/T4QMspbfLg3qTGWY/arcgis/rest/services/WFIGS_Interagency_Perimeters_Current/FeatureServer/0/query?where=attr_FireOutDateTime%20IS%20NULL%20AND%20attr_ContainmentDateTime%20IS%20NULL%20AND%20(attr_PercentContained%20IS%20NULL%20OR%20attr_PercentContained%20%3C%20100)&orderByFields=poly_DateCurrent%20DESC&outFields=poly_IncidentName,poly_GISAcres,attr_PercentContained,attr_FireCause,attr_POOState,attr_POOCounty,poly_PolygonDateTime,poly_DateCurrent,attr_FireDiscoveryDateTime,attr_ContainmentDateTime,attr_ControlDateTime&maxAllowableOffset=0.002&f=geojson&resultRecordCount=500",
      polyFallbackUrl: "https://services3.arcgis.com/T4QMspbfLg3qTGWY/arcgis/rest/services/WFIGS_Interagency_Perimeters_Current/FeatureServer/0/query?where=1%3D1&outFields=poly_IncidentName,poly_GISAcres,attr_PercentContained,attr_FireCause,attr_POOState,attr_POOCounty,poly_PolygonDateTime,poly_DateCurrent,attr_FireDiscoveryDateTime,attr_ContainmentDateTime,attr_ControlDateTime&maxAllowableOffset=0.002&f=geojson&resultRecordCount=500",
      locUrl: "https://services3.arcgis.com/T4QMspbfLg3qTGWY/arcgis/rest/services/WFIGS_Incident_Locations_Current/FeatureServer/0/query?where=IncidentTypeCategory%3D%27WF%27%20AND%20FireOutDateTime%20IS%20NULL%20AND%20ContainmentDateTime%20IS%20NULL&orderByFields=FireDiscoveryDateTime%20DESC&outFields=*&f=geojson&resultRecordCount=1000",
      locFallbackUrl: "https://services3.arcgis.com/T4QMspbfLg3qTGWY/arcgis/rest/services/WFIGS_Incident_Locations_Current/FeatureServer/0/query?where=IncidentTypeCategory%3D%27WF%27&outFields=*&f=geojson&resultRecordCount=1000",
      sourceId: "live-wildfires-src",
      pinSourceId: "live-wildfire-pins-src",
      layerIds: ["live-wildfires-fill", "live-wildfires-outline", "live-wildfire-pins-circle"],
    },
    live_earthquakes: {
      key: "live_earthquakes",
      label: "Earthquakes M2.5+ (7 Days, USGS)",
      url: "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson",
      sourceId: "live-earthquakes-src",
      layerIds: ["live-earthquakes-circle"],
    },
    spc_storm_reports: {
      key: "spc_storm_reports",
      label: "SPC Storm Reports (48h)",
      todayUrl: "https://www.spc.noaa.gov/climo/reports/today_filtered.csv",
      yesterdayUrl: "https://www.spc.noaa.gov/climo/reports/yesterday_filtered.csv",
      sourceId: "live-spc-reports-src",
      layerIds: ["live-spc-reports-circle"],
    },
    smoke_plumes: {
      key: "smoke_plumes",
      label: "Smoke Plumes (NOAA)",
      url: "https://services9.arcgis.com/RHVPKKiFTONKtxq3/arcgis/rest/services/NDGD_SmokeForecast_v1/FeatureServer/0/query?where=smoke_classdesc%20NOT%20IN%20(%270%20-%203%27)&outFields=smoke_classdesc,referencedate,todate&maxAllowableOffset=0.02&f=geojson",
      sourceId: "live-smoke-plumes-src",
      layerIds: ["live-smoke-plumes-fill", "live-smoke-plumes-outline"],
    },
  };

  const activeFeeds = new Set();
  const cache = new Map();
  const boundMaps = new WeakSet();
  let activePopup = null;
  let lastClickTime = 0;

  function closePopup() {
    if (activePopup) {
      activePopup.remove();
      activePopup = null;
    }
  }

  function safeHttpUrl(raw) {
    const str = String(raw || "").trim();
    return /^https?:\/\//i.test(str) ? str : "";
  }

  function formatTimestamp(msOrIso) {
    if (msOrIso === null || msOrIso === undefined || msOrIso === "") return "-";
    const dt = new Date(msOrIso);
    if (Number.isNaN(dt.getTime())) return String(msOrIso);
    return dt.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  }

  function showPopup(map, lngLat, html) {
    closePopup();
    activePopup = new maplibregl.Popup({
      className: "interactive-detail-popup",
      closeButton: true,
      closeOnClick: true,
      maxWidth: "330px",
      offset: 8,
    })
      .setLngLat(lngLat)
      .setHTML(html)
      .addTo(map);
  }

  async function fetchWithTimeout(url, options = {}, timeoutMs = 15000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const resp = await fetch(url, { ...options, signal: controller.signal });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      return resp;
    } finally {
      clearTimeout(timer);
    }
  }

  function splitCsvLine(line) {
    const cells = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === "," && !inQuotes) {
        cells.push(cur.trim());
        cur = "";
      } else {
        cur += ch;
      }
    }
    cells.push(cur.trim());
    return cells;
  }

  function parseSpcCsv(csvText, dayLabel) {
    const features = [];
    const lines = String(csvText || "").split(/\r?\n/);
    let currentType = "";
    let metricCol = "";

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;
      if (line.startsWith("Time,F_Scale,")) {
        currentType = "tornado";
        metricCol = "F_Scale";
        continue;
      }
      if (line.startsWith("Time,Speed,")) {
        currentType = "wind";
        metricCol = "Speed";
        continue;
      }
      if (line.startsWith("Time,Size,")) {
        currentType = "hail";
        metricCol = "Size";
        continue;
      }
      if (!currentType) continue;

      const cols = splitCsvLine(line);
      if (cols.length < 7) continue;
      const [timeUtc, valRaw, location, county, st, latStr, lonStr, ...restComments] = cols;
      const lat = Number(latStr);
      const lon = Number(lonStr);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

      const color =
        currentType === "tornado" ? "#ef4444" : currentType === "wind" ? "#f97316" : "#06b6d4";
      const icon =
        currentType === "tornado" ? "tornado" : currentType === "wind" ? "wind" : "hail";
      const label =
        currentType === "tornado" ? "Tornado Report" : currentType === "wind" ? "Damaging Wind" : "Large Hail";

      let measureText = valRaw || "UNK";
      if (currentType === "wind" && /^\d+$/.test(measureText)) {
        measureText = `${measureText} mph`;
      } else if (currentType === "hail" && /^\d+$/.test(measureText)) {
        measureText = `${(Number(measureText) / 100).toFixed(2)} in`;
      }

      features.push({
        type: "Feature",
        geometry: { type: "Point", coordinates: [lon, lat] },
        properties: {
          feed: "spc_storm_reports",
          reportType: currentType,
          label,
          icon,
          color,
          metricLabel: metricCol === "F_Scale" ? "EF Scale" : metricCol === "Speed" ? "Gust / Speed" : "Hail Diameter",
          measureText,
          timeUtc,
          dayLabel,
          location,
          county,
          state: st,
          comments: restComments.join(", "),
        },
      });
    }
    return features;
  }

  async function fetchFeedData(key, { force = false } = {}) {
    const now = Date.now();
    const existing = cache.get(key);
    if (!force && existing && now - existing.fetchedAt < CACHE_TTL_MS) {
      return existing.data;
    }

    const cfg = FEED_CONFIG[key];
    if (!cfg) throw new Error(`Unknown live feed: ${key}`);

    let payload;
    if (key === "flood_gauges") {
      const resp = await fetchWithTimeout(cfg.url);
      const gj = await resp.json();
      const stageMeta = {
        major: { label: "Major Flood", color: "#c026d3", radius: 7.5 },
        moderate: { label: "Moderate Flood", color: "#ef4444", radius: 6.5 },
        minor: { label: "Minor Flood", color: "#f97316", radius: 5.8 },
        action: { label: "Action Stage", color: "#eab308", radius: 5.0 },
      };
      const feats = (gj.features || []).map((f) => {
        const p = f.properties || {};
        const st = String(p.status || "action").toLowerCase();
        const meta = stageMeta[st] || stageMeta.action;
        return {
          ...f,
          properties: {
            ...p,
            feed: "flood_gauges",
            stageLabel: meta.label,
            color: meta.color,
            radius: meta.radius,
          },
        };
      });
      payload = {
        geojson: { type: "FeatureCollection", features: feats },
        count: feats.length,
      };
    } else if (key === "wildfire_perimeters") {
      const fetchGeoJsonSafe = async (primaryUrl, fallbackUrl, timeoutMs) => {
        for (const url of [primaryUrl, fallbackUrl].filter(Boolean)) {
          try {
            const resp = await fetchWithTimeout(url, {}, timeoutMs);
            const json = await resp.json();
            if (json && !json.error && Array.isArray(json.features)) return json;
          } catch (_) {
            // Try fallback query
          }
        }
        return { type: "FeatureCollection", features: [] };
      };

      const geometryCenter = (geom) => {
        if (!geom || !geom.coordinates) return null;
        let minLon = Infinity;
        let maxLon = -Infinity;
        let minLat = Infinity;
        let maxLat = -Infinity;
        const walk = (coords) => {
          if (!Array.isArray(coords) || !coords.length) return;
          if (typeof coords[0] === "number" && typeof coords[1] === "number") {
            if (coords[0] < minLon) minLon = coords[0];
            if (coords[0] > maxLon) maxLon = coords[0];
            if (coords[1] < minLat) minLat = coords[1];
            if (coords[1] > maxLat) maxLat = coords[1];
            return;
          }
          for (const item of coords) walk(item);
        };
        walk(geom.coordinates);
        if (!Number.isFinite(minLon) || !Number.isFinite(minLat)) return null;
        return [(minLon + maxLon) / 2, (minLat + maxLat) / 2];
      };

      const [polyGj, locGj] = await Promise.all([
        fetchGeoJsonSafe(cfg.polyUrl, cfg.polyFallbackUrl, 20000),
        fetchGeoJsonSafe(cfg.locUrl, cfg.locFallbackUrl, 18000),
      ]);

      const nowMs = Date.now();
      const ONE_DAY_MS = 24 * 60 * 60 * 1000;
      const ACTIVE_UPDATE_MAX_AGE_MS = 7 * ONE_DAY_MS;
      const ACTIVE_DISCOVERY_MAX_AGE_MS = 21 * ONE_DAY_MS;
      const FAST_UPDATE_MS = 48 * 60 * 60 * 1000;

      const parsePct = (raw) => {
        if (raw === null || raw === undefined || raw === "") return null;
        const n = Number(raw);
        return Number.isFinite(n) ? n : null;
      };

      const parseTs = (val) => {
        if (val === null || val === undefined || val === "") return NaN;
        const ts = new Date(val).getTime();
        return Number.isFinite(ts) ? ts : NaN;
      };

      const isLiveBurningFire = ({ pct, updatedVal, discoveredVal, outVal, containedVal, controlVal }) => {
        if (outVal) return false;
        if (pct !== null && pct >= 100) return false;

        const containedTs = parseTs(containedVal);
        if (Number.isFinite(containedTs) && nowMs - containedTs > ONE_DAY_MS) return false;

        const controlTs = parseTs(controlVal);
        if (Number.isFinite(controlTs) && nowMs - controlTs > ONE_DAY_MS) return false;

        const updatedTs = parseTs(updatedVal);
        const discoveredTs = parseTs(discoveredVal);

        // Must have a recent update (<= 7 days) unless newly discovered (<= 7 days)
        const updatedRecent = Number.isFinite(updatedTs) && nowMs - updatedTs <= ACTIVE_UPDATE_MAX_AGE_MS;
        const discoveredRecent = Number.isFinite(discoveredTs) && nowMs - discoveredTs <= ACTIVE_DISCOVERY_MAX_AGE_MS;
        if (!updatedRecent && !(Number.isFinite(discoveredTs) && nowMs - discoveredTs <= ACTIVE_UPDATE_MAX_AGE_MS)) {
          return false;
        }

        // Guard against old summer fires receiving an administrative IRWIN audit edit months later
        if (Number.isFinite(discoveredTs) && !discoveredRecent) {
          const activelyUpdated = Number.isFinite(updatedTs) && nowMs - updatedTs <= FAST_UPDATE_MS;
          if (!(pct !== null && pct < 90 && activelyUpdated)) return false;
        }

        return true;
      };

      const polyFeats = (polyGj.features || [])
        .map((f) => {
          const p = f.properties || {};
          const pct = parsePct(p.attr_PercentContained);
          const updatedVal = p.poly_DateCurrent || p.poly_PolygonDateTime || p.attr_ModifiedOnDateTime_dt || null;
          const discoveredVal = p.attr_FireDiscoveryDateTime || null;
          if (
            !isLiveBurningFire({
              pct,
              updatedVal,
              discoveredVal,
              outVal: p.attr_FireOutDateTime,
              containedVal: p.attr_ContainmentDateTime,
              controlVal: p.attr_ControlDateTime,
            })
          ) {
            return null;
          }
          const isContained = pct !== null && pct >= 100;
          return {
            ...f,
            properties: {
              ...p,
              feed: "wildfire_perimeters",
              name: p.poly_IncidentName || "Wildfire Incident",
              acres: Number(p.poly_GISAcres) || 0,
              contained: pct !== null ? `${Math.round(pct)}%` : "Active / Unreported",
              color: isContained ? "#f97316" : "#ef4444",
              fillOpacity: isContained ? 0.28 : 0.5,
              iconImage: isContained ? "wildfire-flame-contained" : "wildfire-flame-active",
              sortKey: isContained ? 0 : 1,
              state: String(p.attr_POOState || "").replace(/^US-/, ""),
              county: p.attr_POOCounty || "",
              cause: p.attr_FireCause || "Unknown",
              updated: updatedVal,
              discovered: discoveredVal,
            },
          };
        })
        .filter(Boolean);

      const pinFeats = (locGj.features || [])
        .map((f) => {
          const p = f.properties || {};
          const pct = parsePct(p.PercentContained);
          const acres = Number(p.DailyAcres) || Number(p.IncidentSize) || 0;
          const updatedVal = p.ModifiedOnDateTime_dt || p.ModifiedOnDateTime || p.FireDiscoveryDateTime || null;
          const discoveredVal = p.FireDiscoveryDateTime || null;
          if (
            !isLiveBurningFire({
              pct,
              updatedVal,
              discoveredVal,
              outVal: p.FireOutDateTime,
              containedVal: p.ContainmentDateTime,
              controlVal: p.ControlDateTime,
            })
          ) {
            return null;
          }
          const isContained = pct !== null && pct >= 100;
          return {
            ...f,
            properties: {
              ...p,
              feed: "wildfire_perimeters",
              name: p.IncidentName || "Wildfire Incident",
              acres,
              contained: pct !== null ? `${Math.round(pct)}%` : "Active / Unreported",
              color: isContained ? "#f97316" : "#ef4444",
              iconImage: isContained ? "wildfire-flame-contained" : "wildfire-flame-active",
              sortKey: isContained ? 0 : 1,
              state: String(p.POOState || "").replace(/^US-/, ""),
              county: p.POOCounty || "",
              cause: p.FireCause || "Unknown",
              updated: updatedVal,
              discovered: discoveredVal,
            },
          };
        })
        .filter(Boolean);

      // Ensure every active perimeter polygon also gets a visible flame badge pin if its incident point is missing
      const existingPinKeys = new Set(
        pinFeats.map((f) => `${String(f.properties?.name || "").trim().toLowerCase()}|${String(f.properties?.state || "").trim().toUpperCase()}`)
      );
      for (const pf of polyFeats) {
        const keyStr = `${String(pf.properties?.name || "").trim().toLowerCase()}|${String(pf.properties?.state || "").trim().toUpperCase()}`;
        if (existingPinKeys.has(keyStr)) continue;
        const center = geometryCenter(pf.geometry);
        if (!center) continue;
        existingPinKeys.add(keyStr);
        pinFeats.push({
          type: "Feature",
          geometry: { type: "Point", coordinates: center },
          properties: { ...pf.properties },
        });
      }

      payload = {
        geojson: { type: "FeatureCollection", features: polyFeats },
        pinGeojson: { type: "FeatureCollection", features: pinFeats },
        count: Math.max(polyFeats.length, pinFeats.length),
      };
    } else if (key === "live_earthquakes") {
      const resp = await fetchWithTimeout(cfg.url);
      const gj = await resp.json();
      const feats = (gj.features || []).map((f) => {
        const p = f.properties || {};
        const mag = Number(p.mag) || 0;
        const depthKm = Array.isArray(f.geometry?.coordinates) ? Number(f.geometry.coordinates[2]) : null;
        const color =
          mag >= 6 ? "#dc2626" : mag >= 5 ? "#f97316" : mag >= 4 ? "#eab308" : "#38bdf8";
        const radius = Math.max(4.5, Math.min(13, 2.5 + (mag - 2) * 2.1));
        return {
          ...f,
          properties: {
            ...p,
            feed: "live_earthquakes",
            magFormatted: mag.toFixed(1),
            depthText: Number.isFinite(depthKm) ? `${depthKm.toFixed(1)} km` : "-",
            color,
            radius,
          },
        };
      });
      payload = {
        geojson: { type: "FeatureCollection", features: feats },
        count: feats.length,
      };
    } else if (key === "spc_storm_reports") {
      const [todayRes, yestRes] = await Promise.allSettled([
        fetchWithTimeout(cfg.todayUrl).then((r) => r.text()),
        fetchWithTimeout(cfg.yesterdayUrl).then((r) => r.text()),
      ]);
      const feats = [];
      if (todayRes.status === "fulfilled") {
        feats.push(...parseSpcCsv(todayRes.value, "Today"));
      }
      if (yestRes.status === "fulfilled") {
        feats.push(...parseSpcCsv(yestRes.value, "Yesterday"));
      }
      payload = {
        geojson: { type: "FeatureCollection", features: feats },
        count: feats.length,
      };
    } else if (key === "smoke_plumes") {
      const resp = await fetchWithTimeout(cfg.url, {}, 20000);
      const gj = await resp.json();
      const rawFeats = gj.features || [];
      const times = Array.from(
        new Set(rawFeats.map((f) => Number(f.properties?.todate)).filter(Number.isFinite))
      ).sort((a, b) => a - b);

      let chosenTime = null;
      if (times.length) {
        chosenTime = times.reduce((best, t) =>
          Math.abs(t - now) < Math.abs(best - now) ? t : best
        , times[0]);
      }

      const smokeStyle = {
        "3 - 25": { label: "Light Smoke", color: "#cbd5e1", opacity: 0.34 },
        "25 - 63": { label: "Moderate Smoke", color: "#94a3b8", opacity: 0.45 },
        "63 - 158": { label: "Heavy Smoke", color: "#64748b", opacity: 0.56 },
        "158 - 1000": { label: "Extreme Smoke", color: "#475569", opacity: 0.68 },
      };

      const filtered = rawFeats
        .filter((f) => chosenTime === null || Number(f.properties?.todate) === chosenTime)
        .map((f) => {
          const desc = String(f.properties?.smoke_classdesc || "3 - 25");
          const st = smokeStyle[desc] || smokeStyle["3 - 25"];
          return {
            ...f,
            properties: {
              ...f.properties,
              feed: "smoke_plumes",
              severityLabel: st.label,
              color: st.color,
              fillOpacity: st.opacity,
            },
          };
        });

      payload = {
        geojson: { type: "FeatureCollection", features: filtered },
        count: filtered.length,
      };
    }

    cache.set(key, { fetchedAt: now, data: payload });
    return payload;
  }

  function renderPopupForFeature(map, lngLat, props) {
    const p = props || {};
    const feed = p.feed;

    if (feed === "flood_gauges") {
      const url = safeHttpUrl(p.url);
      const unit = escapeHtml(p.units || "ft");
      const html = `
        <div class="nws-popup">
          <div class="nws-popup-header">
            <div class="nws-popup-badge" style="background: ${escapeHtml(p.color || "#eab308")};">
              ${iconSvg("waves", 14)}
              <span>${escapeHtml(p.stageLabel || "Flood Gauge")}</span>
            </div>
          </div>
          <div class="nws-popup-headline">${escapeHtml(p.waterbody || p.location || p.gaugelid)} (${escapeHtml(p.gaugelid || "")}${p.state ? `, ${escapeHtml(p.state)}` : ""})</div>
          <div class="nws-popup-grid">
            <div class="popup-kv"><span>Observed</span><strong>${escapeHtml(p.observed || "-")} ${unit}</strong></div>
            <div class="popup-kv"><span>Action Stage</span><strong>${escapeHtml(p.action || "-")} ${unit}</strong></div>
            <div class="popup-kv"><span>Flood Stage</span><strong>${escapeHtml(p.flood || "-")} ${unit}</strong></div>
          </div>
          <div class="nws-popup-area"><strong>Updated:</strong> ${escapeHtml(p.obstime || "-")} UTC</div>
          ${url ? `<div style="margin-top:6px;"><a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" style="color:#38bdf8;font-weight:700;text-decoration:none;">View NOAA Hydrograph →</a></div>` : ""}
        </div>`;
      showPopup(map, lngLat, html);
      return;
    }

    if (feed === "wildfire_perimeters") {
      const acresStr = Number(p.acres) > 0 ? `${Math.round(Number(p.acres)).toLocaleString()} ac` : "Unreported";
      const locStr = [p.county, p.state].filter(Boolean).join(", ");
      const html = `
        <div class="nws-popup">
          <div class="nws-popup-header">
            <div class="nws-popup-badge" style="background: ${escapeHtml(p.color || "#ef4444")};">
              ${iconSvg("fire", 14)}
              <span>${escapeHtml(p.name || "Wildfire Incident")}</span>
            </div>
          </div>
          ${locStr ? `<div class="nws-popup-headline">${escapeHtml(locStr)}</div>` : ""}
          <div class="nws-popup-grid">
            <div class="popup-kv"><span>Acres</span><strong>${escapeHtml(acresStr)}</strong></div>
            <div class="popup-kv"><span>Contained</span><strong>${escapeHtml(p.contained || "-")}</strong></div>
            <div class="popup-kv"><span>Cause</span><strong>${escapeHtml(p.cause || "Unknown")}</strong></div>
          </div>
          <div class="nws-popup-area"><strong>Updated:</strong> ${escapeHtml(formatTimestamp(p.updated))}</div>
          ${p.discovered ? `<div class="nws-popup-area"><strong>Discovered:</strong> ${escapeHtml(formatTimestamp(p.discovered))}</div>` : ""}
        </div>`;
      showPopup(map, lngLat, html);
      return;
    }

    if (feed === "live_earthquakes") {
      const url = safeHttpUrl(p.url);
      const html = `
        <div class="nws-popup">
          <div class="nws-popup-header">
            <div class="nws-popup-badge" style="background: ${escapeHtml(p.color || "#f97316")};">
              ${iconSvg("quake", 14)}
              <span>M${escapeHtml(p.magFormatted || "?")} Earthquake</span>
            </div>
          </div>
          <div class="nws-popup-headline">${escapeHtml(p.place || "Earthquake Epicenter")}</div>
          <div class="nws-popup-grid">
            <div class="popup-kv"><span>Depth</span><strong>${escapeHtml(p.depthText || "-")}</strong></div>
            <div class="popup-kv"><span>Time</span><strong>${escapeHtml(formatTimestamp(p.time))}</strong></div>
            <div class="popup-kv"><span>Tsunami</span><strong>${p.tsunami ? "Warning/Check" : "No"}</strong></div>
          </div>
          ${url ? `<div style="margin-top:6px;"><a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" style="color:#38bdf8;font-weight:700;text-decoration:none;">View USGS Event →</a></div>` : ""}
        </div>`;
      showPopup(map, lngLat, html);
      return;
    }

    if (feed === "spc_storm_reports") {
      const locStr = [p.location, p.county ? `${p.county} County` : "", p.state].filter(Boolean).join(", ");
      const html = `
        <div class="nws-popup">
          <div class="nws-popup-header">
            <div class="nws-popup-badge" style="background: ${escapeHtml(p.color || "#f97316")};">
              ${iconSvg(p.icon || "tornado", 14)}
              <span>${escapeHtml(p.label || "Storm Report")}</span>
            </div>
          </div>
          <div class="nws-popup-headline">${escapeHtml(locStr || "Storm Report")}</div>
          <div class="nws-popup-grid">
            <div class="popup-kv"><span>${escapeHtml(p.metricLabel || "Magnitude")}</span><strong>${escapeHtml(p.measureText || "-")}</strong></div>
            <div class="popup-kv"><span>Day</span><strong>${escapeHtml(p.dayLabel || "-")}</strong></div>
            <div class="popup-kv"><span>Time (UTC)</span><strong>${escapeHtml(p.timeUtc || "-")}</strong></div>
          </div>
          ${p.comments ? `<div class="nws-popup-desc">${escapeHtml(p.comments)}</div>` : ""}
        </div>`;
      showPopup(map, lngLat, html);
      return;
    }

    if (feed === "smoke_plumes") {
      const html = `
        <div class="nws-popup">
          <div class="nws-popup-header">
            <div class="nws-popup-badge" style="background: ${escapeHtml(p.color || "#64748b")};">
              ${iconSvg("wind", 14)}
              <span>${escapeHtml(p.severityLabel || "Smoke Plume")}</span>
            </div>
          </div>
          <div class="nws-popup-grid">
            <div class="popup-kv"><span>Surface Smoke</span><strong>${escapeHtml(p.smoke_classdesc || "-")} µg/m³</strong></div>
            <div class="popup-kv"><span>Valid Time</span><strong>${escapeHtml(formatTimestamp(p.todate))}</strong></div>
          </div>
        </div>`;
      showPopup(map, lngLat, html);
    }
  }

  function bindMapInteractions(map) {
    if (!map || boundMaps.has(map)) return;
    boundMaps.add(map);

    const interactiveLayerIds = [
      "live-flood-gauges-circle",
      "live-wildfires-fill",
      "live-wildfire-pins-circle",
      "live-earthquakes-circle",
      "live-spc-reports-circle",
      "live-smoke-plumes-fill",
    ];

    interactiveLayerIds.forEach((layerId) => {
      map.on("click", layerId, (e) => {
        if (typeof isPickModeActive === "function" && isPickModeActive()) return;
        const feat = e.features?.[0];
        if (!feat) return;
        lastClickTime = Date.now();
        e.originalEvent?.stopPropagation?.();
        renderPopupForFeature(map, e.lngLat, feat.properties);
      });
      map.on("mouseenter", layerId, () => {
        if (typeof isPickModeActive === "function" && isPickModeActive()) return;
        map.getCanvas().style.cursor = "pointer";
      });
      map.on("mouseleave", layerId, () => {
        if (typeof isPickModeActive === "function" && isPickModeActive()) return;
        map.getCanvas().style.cursor = "";
      });
    });

    map.on("styleimagemissing", (e) => {
      if (e?.id === "wildfire-flame-active") {
        map.addImage("wildfire-flame-active", createFireBadgeImageData(false), { pixelRatio: 2 });
      } else if (e?.id === "wildfire-flame-contained") {
        map.addImage("wildfire-flame-contained", createFireBadgeImageData(true), { pixelRatio: 2 });
      }
    });
  }

  function removeFeedFromMap(map, key) {
    const cfg = FEED_CONFIG[key];
    if (!map || !cfg) return;
    for (const lid of cfg.layerIds) {
      if (map.getLayer(lid)) map.removeLayer(lid);
    }
    if (cfg.pinSourceId && map.getSource(cfg.pinSourceId)) {
      map.removeSource(cfg.pinSourceId);
    }
    if (map.getSource(cfg.sourceId)) {
      map.removeSource(cfg.sourceId);
    }
  }

  function createFireBadgeImageData(isContained) {
    const size = 56;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    const cx = size / 2;
    const cy = size / 2;

    // Subtle dark drop shadow
    ctx.beginPath();
    ctx.arc(cx, cy + 1.5, 22, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(15, 23, 42, 0.52)";
    ctx.fill();

    // Crisp outer border ring
    ctx.beginPath();
    ctx.arc(cx, cy, 21, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();

    // Vibrant fire-status fill gradient
    const grad = ctx.createLinearGradient(cx, cy - 18, cx, cy + 18);
    if (isContained) {
      grad.addColorStop(0, "#fb923c");
      grad.addColorStop(1, "#c2410c");
    } else {
      grad.addColorStop(0, "#f97316");
      grad.addColorStop(1, "#dc2626");
    }
    ctx.beginPath();
    ctx.arc(cx, cy, 18, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    // Flame silhouette centered inside badge
    ctx.save();
    ctx.translate(cx, cy + 0.5);
    ctx.beginPath();
    ctx.moveTo(0, -11.5);
    ctx.bezierCurveTo(3.5, -7.2, 8.2, -3.5, 8.2, 2.5);
    ctx.bezierCurveTo(8.2, 7.6, 4.6, 11.2, 0, 11.2);
    ctx.bezierCurveTo(-4.8, 11.2, -8.2, 7.6, -8.2, 2.3);
    ctx.bezierCurveTo(-8.2, -1.6, -5.6, -4.6, -3.5, -6.5);
    ctx.bezierCurveTo(-3.2, -3.9, -1.7, -3.1, -1.0, -3.9);
    ctx.bezierCurveTo(-0.3, -5.2, -1.1, -8.8, 0, -11.5);
    ctx.closePath();
    ctx.fillStyle = "#ffffff";
    ctx.fill();

    // Warm inner flame core
    ctx.beginPath();
    ctx.moveTo(0.2, -2.2);
    ctx.bezierCurveTo(2.4, 0.2, 4.0, 2.2, 4.0, 5.2);
    ctx.bezierCurveTo(4.0, 7.8, 2.2, 9.4, 0, 9.4);
    ctx.bezierCurveTo(-2.2, 9.4, -3.8, 7.7, -3.8, 5.2);
    ctx.bezierCurveTo(-3.8, 2.8, -1.8, 0.4, 0.2, -2.2);
    ctx.closePath();
    ctx.fillStyle = "#fde047";
    ctx.fill();
    ctx.restore();

    const imgData = ctx.getImageData(0, 0, size, size);
    return { width: size, height: size, data: new Uint8Array(imgData.data.buffer) };
  }

  function ensureFireIcons(map) {
    if (!map) return;
    try {
      if (!map.hasImage("wildfire-flame-active")) {
        map.addImage("wildfire-flame-active", createFireBadgeImageData(false), { pixelRatio: 2 });
      }
      if (!map.hasImage("wildfire-flame-contained")) {
        map.addImage("wildfire-flame-contained", createFireBadgeImageData(true), { pixelRatio: 2 });
      }
    } catch (err) {
      console.warn("Could not register wildfire icons:", err);
    }
  }

  function addFeedToMap(map, key, data) {
    const cfg = FEED_CONFIG[key];
    if (!map || !cfg || !data) return;
    const style = map.getStyle();
    if (!style || !style.layers) return;

    bindMapInteractions(map);
    removeFeedFromMap(map, key);

    const symbolBeforeId = style.layers.find((l) => l.type === "symbol")?.id || undefined;
    const stroke = isDarkMode() ? "#0f172a" : "#ffffff";

    if (key === "smoke_plumes") {
      map.addSource(cfg.sourceId, { type: "geojson", data: data.geojson });
      map.addLayer(
        {
          id: "live-smoke-plumes-fill",
          type: "fill",
          source: cfg.sourceId,
          paint: {
            "fill-color": ["get", "color"],
            "fill-opacity": ["coalesce", ["get", "fillOpacity"], 0.4],
          },
        },
        symbolBeforeId
      );
      map.addLayer(
        {
          id: "live-smoke-plumes-outline",
          type: "line",
          source: cfg.sourceId,
          paint: {
            "line-color": ["get", "color"],
            "line-width": 1,
            "line-opacity": 0.65,
          },
        },
        symbolBeforeId
      );
      return;
    }

    if (key === "wildfire_perimeters") {
      ensureFireIcons(map);
      map.addSource(cfg.sourceId, { type: "geojson", data: data.geojson });
      map.addLayer(
        {
          id: "live-wildfires-fill",
          type: "fill",
          source: cfg.sourceId,
          paint: {
            "fill-color": ["get", "color"],
            "fill-opacity": ["coalesce", ["get", "fillOpacity"], 0.48],
          },
        },
        symbolBeforeId
      );
      map.addLayer(
        {
          id: "live-wildfires-outline",
          type: "line",
          source: cfg.sourceId,
          paint: {
            "line-color": ["get", "color"],
            "line-width": 2.4,
            "line-opacity": 0.96,
          },
        },
        symbolBeforeId
      );
      map.addSource(cfg.pinSourceId, {
        type: "geojson",
        data: data.pinGeojson || { type: "FeatureCollection", features: [] },
      });
      map.addLayer({
        id: "live-wildfire-pins-circle",
        type: "symbol",
        source: cfg.pinSourceId,
        layout: {
          "icon-image": ["coalesce", ["get", "iconImage"], "wildfire-flame-active"],
          "icon-size": [
            "interpolate",
            ["linear"],
            ["zoom"],
            3,
            0.84,
            6,
            1.0,
            10,
            1.22,
          ],
          "icon-allow-overlap": true,
          "icon-ignore-placement": true,
          "symbol-sort-key": ["coalesce", ["get", "sortKey"], 1],
        },
      });
      return;
    }

    if (key === "flood_gauges") {
      map.addSource(cfg.sourceId, { type: "geojson", data: data.geojson });
      map.addLayer({
        id: "live-flood-gauges-circle",
        type: "circle",
        source: cfg.sourceId,
        paint: {
          "circle-color": ["get", "color"],
          "circle-radius": ["coalesce", ["get", "radius"], 5.5],
          "circle-stroke-color": stroke,
          "circle-stroke-width": 1.5,
          "circle-opacity": 0.94,
        },
      });
      return;
    }

    if (key === "live_earthquakes") {
      map.addSource(cfg.sourceId, { type: "geojson", data: data.geojson });
      map.addLayer({
        id: "live-earthquakes-circle",
        type: "circle",
        source: cfg.sourceId,
        paint: {
          "circle-color": ["get", "color"],
          "circle-radius": ["coalesce", ["get", "radius"], 6],
          "circle-stroke-color": stroke,
          "circle-stroke-width": 1.4,
          "circle-opacity": 0.88,
        },
      });
      return;
    }

    if (key === "spc_storm_reports") {
      map.addSource(cfg.sourceId, { type: "geojson", data: data.geojson });
      map.addLayer({
        id: "live-spc-reports-circle",
        type: "circle",
        source: cfg.sourceId,
        paint: {
          "circle-color": ["get", "color"],
          "circle-radius": 6,
          "circle-stroke-color": stroke,
          "circle-stroke-width": 1.5,
          "circle-opacity": 0.94,
        },
      });
    }
  }

  async function setFeedEnabled(key, enabled, { forceRefresh = false } = {}) {
    if (!FEED_CONFIG[key]) throw new Error(`Unknown live feed: ${key}`);
    const map = getMap();

    if (!enabled) {
      activeFeeds.delete(key);
      closePopup();
      if (map) removeFeedFromMap(map, key);
      return { key, enabled: false, count: 0 };
    }

    activeFeeds.add(key);
    const data = await fetchFeedData(key, { force: forceRefresh });
    if (!activeFeeds.has(key)) return { key, enabled: false, count: 0 };
    if (map) addFeedToMap(map, key, data);
    return { key, enabled: true, count: data.count };
  }

  async function reapplyActiveFeeds() {
    const map = getMap();
    if (!map || !activeFeeds.size) return;
    for (const key of Array.from(activeFeeds)) {
      try {
        const data = await fetchFeedData(key, { force: false });
        if (activeFeeds.has(key)) addFeedToMap(map, key, data);
      } catch (err) {
        console.warn(`Failed to reapply live feed ${key}:`, err);
      }
    }
  }

  function clearAll() {
    closePopup();
    const map = getMap();
    for (const key of Object.keys(FEED_CONFIG)) {
      activeFeeds.delete(key);
      if (map) removeFeedFromMap(map, key);
    }
  }

  return {
    FEED_CONFIG,
    setFeedEnabled,
    reapplyActiveFeeds,
    clearAll,
    closePopup,
    getActiveKeys: () => Array.from(activeFeeds),
    getLastClickTime: () => lastClickTime,
  };
}
