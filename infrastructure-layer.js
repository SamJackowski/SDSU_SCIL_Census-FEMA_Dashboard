import { iconSvg } from "./icons.js";

/**
 * Critical Infrastructure Overlay Manager for MapLibre GL
 * Supports nationwide HIFLD datasets: Hospitals, Fire Stations, Law Enforcement.
 */

export function createInfrastructureLayer({ maplibregl, getMap, isDarkMode, escapeHtml }) {
  const LAYER_CONFIG = {
    hospitals: {
      key: "hospitals",
      label: "Hospitals",
      shortLabel: "Hospital",
      icon: iconSvg("hospital", 13),
      url: "data/infrastructure/hospitals.json",
      color: "#ef4444",
      clusterColor: "#dc2626",
      strokeLight: "#ffffff",
      strokeDark: "#0f172a",
    },
    fire_stations: {
      key: "fire_stations",
      label: "Fire Stations",
      shortLabel: "Fire Station",
      icon: iconSvg("fire", 13),
      url: "data/infrastructure/fire_stations.json",
      color: "#f97316",
      clusterColor: "#ea580c",
      strokeLight: "#ffffff",
      strokeDark: "#0f172a",
    },
    police_stations: {
      key: "police_stations",
      label: "Law Enforcement",
      shortLabel: "Law Enforcement",
      icon: iconSvg("shield", 13),
      url: "data/infrastructure/police_stations.json",
      color: "#3b82f6",
      clusterColor: "#2563eb",
      strokeLight: "#ffffff",
      strokeDark: "#0f172a",
    },
    shelters: {
      key: "shelters",
      label: "Emergency Shelters",
      shortLabel: "Shelter",
      icon: iconSvg("shelter", 13),
      url: "data/infrastructure/shelters.json",
      color: "#10b981",
      clusterColor: "#059669",
      strokeLight: "#ffffff",
      strokeDark: "#0f172a",
    },
    nursing_homes: {
      key: "nursing_homes",
      label: "Nursing Homes",
      shortLabel: "Nursing Home",
      icon: iconSvg("nursing", 13),
      url: "data/infrastructure/nursing_homes.json",
      color: "#ec4899",
      clusterColor: "#db2777",
      strokeLight: "#ffffff",
      strokeDark: "#0f172a",
    },
    dams: {
      key: "dams",
      label: "Dams (High/Sig Hazard)",
      shortLabel: "Hazard Dam",
      icon: iconSvg("droplet", 13),
      url: "data/infrastructure/dams.json",
      color: "#06b6d4",
      clusterColor: "#0891b2",
      strokeLight: "#ffffff",
      strokeDark: "#0f172a",
    },
    power_plants: {
      key: "power_plants",
      label: "Power Plants",
      shortLabel: "Power Plant",
      icon: iconSvg("bolt", 13),
      url: "data/infrastructure/power_plants.json",
      color: "#eab308",
      clusterColor: "#ca8a04",
      strokeLight: "#ffffff",
      strokeDark: "#0f172a",
    },
    airports: {
      key: "airports",
      label: "Airports & Heliports",
      shortLabel: "Airport",
      icon: iconSvg("plane", 13),
      url: "data/infrastructure/airports.json",
      color: "#8b5cf6",
      clusterColor: "#7c3aed",
      strokeLight: "#ffffff",
      strokeDark: "#0f172a",
    },
  };

  const geojsonCache = new Map();
  const indexCache = new Map();
  const pendingFetches = new Map();
  const activeLayers = new Set();
  const boundMaps = new WeakSet();
  let activePopup = null;

  function buildGeoJson(payload) {
    const rows = Array.isArray(payload?.rows) ? payload.rows : [];
    const features = new Array(rows.length);
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      features[i] = {
        type: "Feature",
        geometry: {
          type: "Point",
          coordinates: [r[0], r[1]],
        },
        properties: {
          name: r[2] || "",
          address: r[3] || "",
          city: r[4] || "",
          state: r[5] || "",
          zip: r[6] || "",
          phone: r[7] || "",
          ftype: r[8] || "",
          status: r[9] || "",
          fips: r[10] || "",
          extra: r[11] || "",
        },
      };
    }
    return {
      type: "FeatureCollection",
      features,
    };
  }

  async function ensureData(key) {
    if (geojsonCache.has(key)) return geojsonCache.get(key);
    if (pendingFetches.has(key)) return pendingFetches.get(key);

    const cfg = LAYER_CONFIG[key];
    if (!cfg) return null;

    const promise = fetch(cfg.url)
      .then((res) => {
        if (!res.ok) throw new Error(`Failed to load ${cfg.url} (${res.status})`);
        return res.json();
      })
      .then((payload) => {
        const fc = buildGeoJson(payload);
        const byCounty = new Map();
        const byState = new Map();
        for (let i = 0; i < fc.features.length; i++) {
          const feat = fc.features[i];
          const fips = feat.properties?.fips || "";
          if (fips.length === 5) {
            let arr = byCounty.get(fips);
            if (!arr) {
              arr = [];
              byCounty.set(fips, arr);
            }
            arr.push(feat);
            const st = fips.slice(0, 2);
            let sArr = byState.get(st);
            if (!sArr) {
              sArr = [];
              byState.set(st, sArr);
            }
            sArr.push(feat);
          }
        }
        indexCache.set(key, { byCounty, byState });
        geojsonCache.set(key, fc);
        pendingFetches.delete(key);
        return fc;
      })
      .catch((err) => {
        pendingFetches.delete(key);
        throw err;
      });

    pendingFetches.set(key, promise);
    return promise;
  }

  function closePopup() {
    if (activePopup) {
      activePopup.remove();
      activePopup = null;
    }
  }

  function showFeaturePopup(map, cfg, feature) {
    closePopup();
    const p = feature.properties || {};
    const coords = feature.geometry?.coordinates;
    if (!coords) return;

    const locationParts = [p.city, p.state].filter(Boolean).join(", ");
    const fullLocation = [locationParts, p.zip].filter(Boolean).join(" ");
    const addressLine = [p.address, fullLocation].filter(Boolean).join("<br>");

    const metaItems = [];
    if (p.ftype && p.ftype.toUpperCase() !== cfg.label.toUpperCase()) {
      metaItems.push(`<div class="popup-kv"><span>Type</span><strong>${escapeHtml(p.ftype)}</strong></div>`);
    }
    if (p.status) {
      metaItems.push(`<div class="popup-kv"><span>Status</span><strong>${escapeHtml(p.status)}</strong></div>`);
    }
    if (p.extra) {
      metaItems.push(`<div class="popup-kv"><span>Details</span><strong>${escapeHtml(p.extra)}</strong></div>`);
    }
    if (p.phone) {
      metaItems.push(`<div class="popup-kv"><span>Phone</span><strong>${escapeHtml(p.phone)}</strong></div>`);
    }

    const html = `
      <div class="infra-popup">
        <div class="infra-popup-header">
          <div class="infra-popup-badge" style="background: ${cfg.color};">
            <span>${cfg.icon}</span>
            <span>${escapeHtml(cfg.shortLabel)}</span>
          </div>
        </div>
        <div class="infra-popup-title">${escapeHtml(p.name || cfg.shortLabel)}</div>
        ${addressLine ? `<div class="infra-popup-address">${addressLine}</div>` : ""}
        ${metaItems.length ? `<div class="infra-popup-meta">${metaItems.join("")}</div>` : ""}
      </div>
    `;

    activePopup = new maplibregl.Popup({
      className: "interactive-detail-popup",
      closeButton: true,
      closeOnClick: true,
      maxWidth: "300px",
      offset: 10,
    })
      .setLngLat(coords)
      .setHTML(html)
      .addTo(map);
  }

  function bindMapInteractions(map) {
    if (!map || boundMaps.has(map)) return;
    boundMaps.add(map);

    Object.values(LAYER_CONFIG).forEach((cfg) => {
      const sourceId = `infra-${cfg.key}`;
      const clusterLayerId = `${sourceId}-clusters`;
      const pointLayerId = `${sourceId}-points`;

      map.on("click", clusterLayerId, (e) => {
        const features = map.queryRenderedFeatures(e.point, { layers: [clusterLayerId] });
        if (!features.length) return;
        const clusterId = features[0].properties.cluster_id;
        const source = map.getSource(sourceId);
        if (!source || typeof source.getClusterExpansionZoom !== "function") return;
        source.getClusterExpansionZoom(clusterId, (err, zoom) => {
          if (err) return;
          map.easeTo({
            center: features[0].geometry.coordinates,
            zoom: Math.min((zoom || map.getZoom() + 2), 15),
            duration: 450,
          });
        });
      });

      map.on("click", pointLayerId, (e) => {
        if (!e.features?.length) return;
        e.originalEvent?.stopPropagation?.();
        showFeaturePopup(map, cfg, e.features[0]);
      });

      map.on("mouseenter", clusterLayerId, () => {
        map.getCanvas().style.cursor = "pointer";
      });
      map.on("mouseleave", clusterLayerId, () => {
        map.getCanvas().style.cursor = "";
      });
      map.on("mouseenter", pointLayerId, () => {
        map.getCanvas().style.cursor = "pointer";
      });
      map.on("mouseleave", pointLayerId, () => {
        map.getCanvas().style.cursor = "";
      });
    });
  }

  function addLayerToMap(map, key, geojson) {
    const cfg = LAYER_CONFIG[key];
    if (!map || !cfg || !geojson) return;

    bindMapInteractions(map);

    const sourceId = `infra-${key}`;
    const clusterLayerId = `${sourceId}-clusters`;
    const countLayerId = `${sourceId}-cluster-count`;
    const pointLayerId = `${sourceId}-points`;
    const labelLayerId = `${sourceId}-labels`;
    const dark = isDarkMode();
    const strokeColor = dark ? cfg.strokeDark : cfg.strokeLight;

    if (!map.getSource(sourceId)) {
      map.addSource(sourceId, {
        type: "geojson",
        data: geojson,
        cluster: true,
        clusterMaxZoom: 11,
        clusterRadius: 42,
      });
    }

    if (!map.getLayer(clusterLayerId)) {
      map.addLayer({
        id: clusterLayerId,
        type: "circle",
        source: sourceId,
        filter: ["has", "point_count"],
        paint: {
          "circle-color": cfg.clusterColor,
          "circle-radius": [
            "step",
            ["get", "point_count"],
            13,
            25, 17,
            100, 21,
            500, 26,
          ],
          "circle-opacity": 0.9,
          "circle-stroke-width": 2,
          "circle-stroke-color": strokeColor,
        },
      });
    }

    if (!map.getLayer(countLayerId)) {
      map.addLayer({
        id: countLayerId,
        type: "symbol",
        source: sourceId,
        filter: ["has", "point_count"],
        layout: {
          "text-field": ["get", "point_count_abbreviated"],
          "text-size": 11,
          "text-font": ["Open Sans Bold", "Arial Unicode MS Bold"],
          "text-allow-overlap": true,
        },
        paint: {
          "text-color": "#ffffff",
        },
      });
    }

    if (!map.getLayer(pointLayerId)) {
      map.addLayer({
        id: pointLayerId,
        type: "circle",
        source: sourceId,
        filter: ["!", ["has", "point_count"]],
        paint: {
          "circle-color": cfg.color,
          "circle-radius": [
            "interpolate",
            ["linear"],
            ["zoom"],
            4, 3.5,
            10, 5.5,
            14, 7.5,
          ],
          "circle-stroke-width": 1.6,
          "circle-stroke-color": strokeColor,
        },
      });
    }

    if (!map.getLayer(labelLayerId)) {
      map.addLayer({
        id: labelLayerId,
        type: "symbol",
        source: sourceId,
        filter: ["!", ["has", "point_count"]],
        minzoom: 12,
        layout: {
          "text-field": ["get", "name"],
          "text-size": 11,
          "text-offset": [0, 1.1],
          "text-anchor": "top",
          "text-max-width": 12,
        },
        paint: {
          "text-color": dark ? "#f8fafc" : "#0f172a",
          "text-halo-color": dark ? "#0f172a" : "#ffffff",
          "text-halo-width": 1.5,
        },
      });
    }
  }

  function removeLayerFromMap(map, key) {
    if (!map) return;
    const sourceId = `infra-${key}`;
    const layerIds = [
      `${sourceId}-labels`,
      `${sourceId}-points`,
      `${sourceId}-cluster-count`,
      `${sourceId}-clusters`,
    ];
    layerIds.forEach((id) => {
      if (map.getLayer(id)) map.removeLayer(id);
    });
    if (map.getSource(sourceId)) map.removeSource(sourceId);
  }

  async function setLayerEnabled(key, enabled) {
    if (!LAYER_CONFIG[key]) return { count: 0, enabled: false };
    const map = getMap();

    if (!enabled) {
      activeLayers.delete(key);
      closePopup();
      if (map) removeLayerFromMap(map, key);
      return { count: geojsonCache.get(key)?.features?.length || 0, enabled: false };
    }

    activeLayers.add(key);
    const geojson = await ensureData(key);
    if (!activeLayers.has(key)) {
      return { count: geojson?.features?.length || 0, enabled: false };
    }
    if (map && map.isStyleLoaded()) {
      addLayerToMap(map, key, geojson);
    }
    return { count: geojson?.features?.length || 0, enabled: true };
  }

  // ---- Nearest Facility & Road-Network Routing (OSRM + Straight-Line Fallback) ----
  let activeRouteState = null;

  function haversineMiles(lon1, lat1, lon2, lat2) {
    const toRad = (deg) => (deg * Math.PI) / 180;
    const R = 3958.7613; // Earth radius in miles
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  async function fetchOsrmRoute(originLon, originLat, destLon, destLat) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const url = `https://router.project-osrm.org/route/v1/driving/${originLon.toFixed(5)},${originLat.toFixed(5)};${destLon.toFixed(5)},${destLat.toFixed(5)}?overview=full&geometries=geojson`;
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`);
      const data = await res.json();
      const route = data?.routes?.[0];
      if (!route || !route.geometry) throw new Error("No OSRM route geometry");
      return {
        geometry: route.geometry,
        distanceMiles: route.distance / 1609.344,
        durationMin: route.duration / 60,
        isRoadRoute: true,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  function removeRouteLayersFromMap(map) {
    if (!map) return;
    const layers = [
      "infra-route-origin-layer",
      "infra-route-target-labels",
      "infra-route-targets-layer",
      "infra-route-lines-road",
      "infra-route-lines-fallback",
    ];
    layers.forEach((id) => {
      if (map.getLayer(id)) map.removeLayer(id);
    });
    ["infra-route-origin", "infra-route-targets", "infra-route-lines"].forEach((src) => {
      if (map.getSource(src)) map.removeSource(src);
    });
  }

  function renderRoutesOnMap(map, state) {
    if (!map || !state || !map.isStyleLoaded()) return;
    removeRouteLayersFromMap(map);

    const dark = isDarkMode();
    const strokeColor = dark ? "#0f172a" : "#ffffff";

    map.addSource("infra-route-lines", {
      type: "geojson",
      data: state.linesGeoJson,
    });
    map.addSource("infra-route-targets", {
      type: "geojson",
      data: state.targetsGeoJson,
    });
    map.addSource("infra-route-origin", {
      type: "geojson",
      data: state.originGeoJson,
    });

    map.addLayer({
      id: "infra-route-lines-fallback",
      type: "line",
      source: "infra-route-lines",
      filter: ["==", ["get", "isRoadRoute"], false],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": ["get", "color"],
        "line-width": 2.8,
        "line-dasharray": [2.2, 2],
        "line-opacity": 0.9,
      },
    });

    map.addLayer({
      id: "infra-route-lines-road",
      type: "line",
      source: "infra-route-lines",
      filter: ["==", ["get", "isRoadRoute"], true],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": ["get", "color"],
        "line-width": 3.5,
        "line-opacity": 0.92,
      },
    });

    map.addLayer({
      id: "infra-route-targets-layer",
      type: "circle",
      source: "infra-route-targets",
      paint: {
        "circle-color": ["get", "color"],
        "circle-radius": 8,
        "circle-stroke-width": 2.2,
        "circle-stroke-color": strokeColor,
      },
    });

    map.addLayer({
      id: "infra-route-target-labels",
      type: "symbol",
      source: "infra-route-targets",
      layout: {
        "text-field": ["get", "badgeText"],
        "text-size": 11,
        "text-font": ["Open Sans Bold", "Arial Unicode MS Bold"],
        "text-offset": [0, -1.4],
        "text-anchor": "bottom",
        "text-allow-overlap": true,
      },
      paint: {
        "text-color": dark ? "#f8fafc" : "#0f172a",
        "text-halo-color": dark ? "#0f172a" : "#ffffff",
        "text-halo-width": 1.8,
      },
    });

    map.addLayer({
      id: "infra-route-origin-layer",
      type: "circle",
      source: "infra-route-origin",
      paint: {
        "circle-color": "#10b981",
        "circle-radius": 8.5,
        "circle-stroke-width": 3,
        "circle-stroke-color": "#ffffff",
      },
    });
  }

  function clearRoutes() {
    activeRouteState = null;
    closePopup();
    const map = getMap();
    if (map) removeRouteLayersFromMap(map);
  }

  async function routeToNearest(originLon, originLat, { types = ["hospitals", "fire_stations"], count = 3, useRoadRouting = true } = {}) {
    const validTypes = types.filter((t) => LAYER_CONFIG[t]);
    if (!validTypes.length) return { origin: [originLon, originLat], routes: [] };

    const datasets = await Promise.all(
      validTypes.map(async (key) => ({
        key,
        cfg: LAYER_CONFIG[key],
        fc: await ensureData(key),
      }))
    );

    const candidates = [];
    for (const { key, cfg, fc } of datasets) {
      const features = fc?.features || [];
      for (let i = 0; i < features.length; i++) {
        const f = features[i];
        const [lon, lat] = f.geometry.coordinates;
        const dist = haversineMiles(originLon, originLat, lon, lat);
        candidates.push({
          key,
          cfg,
          feature: f,
          lon,
          lat,
          straightMiles: dist,
        });
      }
    }

    candidates.sort((a, b) => a.straightMiles - b.straightMiles);
    const topN = candidates.slice(0, Math.max(1, Math.min(10, Number(count) || 3)));

    const resolvedRoutes = await Promise.all(
      topN.map(async (item, idx) => {
        const rank = idx + 1;
        let geometry = {
          type: "LineString",
          coordinates: [
            [originLon, originLat],
            [item.lon, item.lat],
          ],
        };
        let distanceMiles = item.straightMiles;
        let durationMin = null;
        let isRoadRoute = false;

        if (useRoadRouting) {
          try {
            const osrm = await fetchOsrmRoute(originLon, originLat, item.lon, item.lat);
            geometry = osrm.geometry;
            distanceMiles = osrm.distanceMiles;
            durationMin = osrm.durationMin;
            isRoadRoute = true;
          } catch {
            // Automatic fallback to straight-line dashed path
          }
        }

        const p = item.feature.properties || {};
        return {
          rank,
          key: item.key,
          label: item.cfg.shortLabel,
          icon: item.cfg.icon,
          color: item.cfg.color,
          name: p.name || item.cfg.shortLabel,
          address: p.address || "",
          city: p.city || "",
          state: p.state || "",
          zip: p.zip || "",
          phone: p.phone || "",
          ftype: p.ftype || "",
          status: p.status || "",
          extra: p.extra || "",
          lon: item.lon,
          lat: item.lat,
          straightMiles: item.straightMiles,
          distanceMiles,
          durationMin,
          isRoadRoute,
          geometry,
          feature: item.feature,
        };
      })
    );

    const linesGeoJson = {
      type: "FeatureCollection",
      features: resolvedRoutes.map((r) => ({
        type: "Feature",
        geometry: r.geometry,
        properties: {
          rank: r.rank,
          color: r.color,
          isRoadRoute: r.isRoadRoute,
        },
      })),
    };

    const targetsGeoJson = {
      type: "FeatureCollection",
      features: resolvedRoutes.map((r) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [r.lon, r.lat] },
        properties: {
          rank: r.rank,
          color: r.color,
          badgeText: `#${r.rank}`,
          name: r.name,
        },
      })),
    };

    const originGeoJson = {
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          geometry: { type: "Point", coordinates: [originLon, originLat] },
          properties: { label: "Origin" },
        },
      ],
    };

    activeRouteState = {
      origin: [originLon, originLat],
      linesGeoJson,
      targetsGeoJson,
      originGeoJson,
      routes: resolvedRoutes,
    };

    const map = getMap();
    if (map) {
      renderRoutesOnMap(map, activeRouteState);
      if (resolvedRoutes.length) {
        const bounds = new maplibregl.LngLatBounds([originLon, originLat], [originLon, originLat]);
        resolvedRoutes.forEach((r) => bounds.extend([r.lon, r.lat]));
        map.fitBounds(bounds, { padding: 90, maxZoom: 13.5, duration: 500 });
      }
    }

    return {
      origin: [originLon, originLat],
      routes: resolvedRoutes,
    };
  }

  function focusRouteTarget(routeItem) {
    const map = getMap();
    if (!map || !routeItem) return;
    const cfg = LAYER_CONFIG[routeItem.key];
    map.easeTo({
      center: [routeItem.lon, routeItem.lat],
      zoom: Math.max(map.getZoom(), 12.5),
      duration: 450,
    });
    if (cfg && routeItem.feature) {
      showFeaturePopup(map, cfg, routeItem.feature);
    }
  }

  // ---- FEMA National Flood Hazard Layer (NFHL) Raster Overlay (z >= 11) ----
  let floodZonesEnabled = false;
  const NFHL_SOURCE_ID = "infra-nfhl-source";
  const NFHL_LAYER_ID = "infra-nfhl-layer";

  function removeFloodZonesFromMap(map) {
    if (!map) return;
    if (map.getLayer(NFHL_LAYER_ID)) map.removeLayer(NFHL_LAYER_ID);
    if (map.getSource(NFHL_SOURCE_ID)) map.removeSource(NFHL_SOURCE_ID);
  }

  function addFloodZonesToMap(map) {
    if (!map) return;
    const style = map.getStyle();
    if (!style || !style.layers) return;

    removeFloodZonesFromMap(map);

    const beforeId =
      style.layers.find((l) => l.id.startsWith("infra-rivers-"))?.id ||
      style.layers.find((l) => l.id.startsWith("infra-roads-"))?.id ||
      style.layers.find((l) => l.id.startsWith("nws-alerts-"))?.id ||
      style.layers.find((l) => l.id.startsWith("infra-"))?.id ||
      style.layers.find((l) => l.type === "symbol")?.id ||
      undefined;

    map.addSource(NFHL_SOURCE_ID, {
      type: "raster",
      tiles: [
        "https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer/export?bbox={bbox-epsg-3857}&bboxSR=3857&imageSR=3857&size=256,256&format=png32&transparent=true&layers=show:28&f=image",
      ],
      tileSize: 256,
      minzoom: 11,
      maxzoom: 18,
    });

    map.addLayer(
      {
        id: NFHL_LAYER_ID,
        type: "raster",
        source: NFHL_SOURCE_ID,
        minzoom: 11,
        paint: {
          "raster-opacity": 0.62,
        },
      },
      beforeId
    );
  }

  function setFloodZonesEnabled(enabled) {
    floodZonesEnabled = Boolean(enabled);
    const map = getMap();
    if (!map) return;
    if (floodZonesEnabled) {
      addFloodZonesToMap(map);
    } else {
      removeFloodZonesFromMap(map);
    }
  }

  function isFloodZonesEnabled() {
    return floodZonesEnabled;
  }

  // ---- Rivers & Waterways Overlay (Bundled US Major Rivers + Protomaps Streams/Water) ----
  let riversOverlayEnabled = false;
  let riversGeoJsonCache = null;
  let riversPendingFetch = null;
  const RIVER_SOURCE_ID = "infra-rivers-source";
  const RIVER_LAYER_IDS = [
    "infra-rivers-labels",
    "infra-rivers-major",
    "infra-rivers-local",
    "infra-rivers-water-poly",
  ];

  async function ensureRiversData() {
    if (riversGeoJsonCache) return riversGeoJsonCache;
    if (riversPendingFetch) return riversPendingFetch;
    riversPendingFetch = fetch("data/infrastructure/us_rivers.geojson")
      .then((res) => {
        if (!res.ok) throw new Error(`Failed to load US rivers dataset (${res.status})`);
        return res.json();
      })
      .then((fc) => {
        riversGeoJsonCache = fc;
        riversPendingFetch = null;
        return fc;
      })
      .catch((err) => {
        riversPendingFetch = null;
        throw err;
      });
    return riversPendingFetch;
  }

  function removeRiversOverlayFromMap(map) {
    if (!map) return;
    RIVER_LAYER_IDS.forEach((id) => {
      if (map.getLayer(id)) map.removeLayer(id);
    });
    if (map.getSource(RIVER_SOURCE_ID)) map.removeSource(RIVER_SOURCE_ID);
  }

  function addRiversOverlayToMap(map, fc) {
    if (!map || !fc) return;
    const style = map.getStyle();
    if (!style || !style.layers) return;

    removeRiversOverlayFromMap(map);

    const dark = isDarkMode();
    const waterSource =
      style.layers.find((l) => l["source-layer"] === "water")?.source ||
      (style.sources?.protomaps ? "protomaps" : null);

    // Place rivers above county/tract fills, below roads, alerts, facility points, and place labels
    const beforeId =
      style.layers.find((l) => l.id.startsWith("infra-roads-"))?.id ||
      style.layers.find((l) => l.id.startsWith("nws-alerts-"))?.id ||
      style.layers.find((l) => l.id.startsWith("infra-"))?.id ||
      style.layers.find((l) => l.type === "symbol")?.id ||
      undefined;

    if (waterSource) {
      map.addLayer(
        {
          id: "infra-rivers-water-poly",
          type: "fill",
          source: waterSource,
          "source-layer": "water",
          minzoom: 5,
          filter: ["==", ["geometry-type"], "Polygon"],
          paint: {
            "fill-color": dark ? "#0369a1" : "#38bdf8",
            "fill-opacity": dark ? 0.55 : 0.48,
          },
        },
        beforeId
      );

      map.addLayer(
        {
          id: "infra-rivers-local",
          type: "line",
          source: waterSource,
          "source-layer": "water",
          minzoom: 7,
          filter: [
            "all",
            ["==", ["geometry-type"], "LineString"],
            ["in", ["get", "kind"], ["literal", ["river", "stream", "canal"]]],
          ],
          layout: { "line-cap": "round", "line-join": "round" },
          paint: {
            "line-color": dark ? "#38bdf8" : "#0284c7",
            "line-width": [
              "interpolate",
              ["linear"],
              ["zoom"],
              7, 0.9,
              11, 1.8,
              14, 3.0,
            ],
            "line-opacity": dark ? 0.78 : 0.75,
          },
        },
        beforeId
      );
    }

    map.addSource(RIVER_SOURCE_ID, {
      type: "geojson",
      data: fc,
    });

    map.addLayer(
      {
        id: "infra-rivers-major",
        type: "line",
        source: RIVER_SOURCE_ID,
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": dark ? "#38bdf8" : "#0284c7",
          "line-width": [
            "interpolate",
            ["linear"],
            ["zoom"],
            3, ["+", 0.7, ["*", ["coalesce", ["get", "strokeweig"], 0.25], 1.6]],
            7, ["+", 1.2, ["*", ["coalesce", ["get", "strokeweig"], 0.25], 2.4]],
            12, ["+", 2.0, ["*", ["coalesce", ["get", "strokeweig"], 0.25], 3.2]],
          ],
          "line-opacity": dark ? 0.88 : 0.85,
        },
      },
      beforeId
    );

    map.addLayer(
      {
        id: "infra-rivers-labels",
        type: "symbol",
        source: RIVER_SOURCE_ID,
        minzoom: 5,
        filter: [
          "all",
          ["!=", ["get", "name"], ""],
          ["any", ["<=", ["get", "scalerank"], 6], [">=", ["zoom"], 8]],
        ],
        layout: {
          "symbol-placement": "line",
          "text-field": ["get", "name"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 5, 10, 10, 12],
          "text-font": ["Open Sans Italic", "Arial Unicode MS Regular"],
          "text-max-angle": 35,
        },
        paint: {
          "text-color": dark ? "#7dd3fc" : "#0369a1",
          "text-halo-color": dark ? "#0f172a" : "#ffffff",
          "text-halo-width": 1.6,
        },
      },
      beforeId
    );
  }

  async function setRiversOverlayEnabled(enabled) {
    riversOverlayEnabled = Boolean(enabled);
    const map = getMap();
    if (!riversOverlayEnabled) {
      if (map) removeRiversOverlayFromMap(map);
      return { count: riversGeoJsonCache?.features?.length || 0, enabled: false };
    }
    const fc = await ensureRiversData();
    if (!riversOverlayEnabled) return { count: fc?.features?.length || 0, enabled: false };
    if (map) addRiversOverlayToMap(map, fc);
    return { count: fc?.features?.length || 0, enabled: true };
  }

  function isRiversOverlayEnabled() {
    return riversOverlayEnabled;
  }

  // ---- Road Network Overlay (uses loaded Protomaps vector source) ----
  let roadsOverlayEnabled = false;
  const ROAD_LAYER_IDS = [
    "infra-roads-minor",
    "infra-roads-major",
    "infra-roads-highway-casing",
    "infra-roads-highway",
  ];

  function removeRoadsOverlayFromMap(map) {
    if (!map) return;
    ROAD_LAYER_IDS.forEach((id) => {
      if (map.getLayer(id)) map.removeLayer(id);
    });
  }

  function addRoadsOverlayToMap(map) {
    if (!map) return;
    const style = map.getStyle();
    if (!style || !style.layers) return;

    const roadSource =
      style.layers.find((l) => l["source-layer"] === "roads")?.source ||
      (style.sources?.protomaps ? "protomaps" : null);
    if (!roadSource) {
      console.warn("Road overlay: no 'roads' vector source found in map style.");
      return;
    }

    removeRoadsOverlayFromMap(map);

    const dark = isDarkMode();
    // Place roads above choropleth fills/outlines but below facility points, routes, and place labels
    const beforeId =
      style.layers.find((l) => l.id.startsWith("infra-"))?.id ||
      style.layers.find((l) => l.type === "symbol")?.id ||
      undefined;

    map.addLayer(
      {
        id: "infra-roads-minor",
        type: "line",
        source: roadSource,
        "source-layer": "roads",
        minzoom: 9,
        filter: [
          "all",
          ["!", ["in", ["get", "kind"], ["literal", ["highway", "major_road", "path", "rail", "ferry"]]]],
          ["!=", ["get", "kind_detail"], "service"],
        ],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": dark ? "rgba(226, 232, 240, 0.48)" : "rgba(15, 23, 42, 0.38)",
          "line-width": ["interpolate", ["linear"], ["zoom"], 9, 0.6, 14, 1.9],
        },
      },
      beforeId
    );

    map.addLayer(
      {
        id: "infra-roads-major",
        type: "line",
        source: roadSource,
        "source-layer": "roads",
        minzoom: 5,
        filter: ["==", ["get", "kind"], "major_road"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": dark ? "rgba(248, 250, 252, 0.75)" : "rgba(30, 41, 59, 0.65)",
          "line-width": ["interpolate", ["linear"], ["zoom"], 5, 0.7, 10, 1.8, 14, 3.2],
        },
      },
      beforeId
    );

    map.addLayer(
      {
        id: "infra-roads-highway-casing",
        type: "line",
        source: roadSource,
        "source-layer": "roads",
        minzoom: 2,
        filter: ["==", ["get", "kind"], "highway"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": dark ? "rgba(15, 23, 42, 0.88)" : "rgba(255, 255, 255, 0.9)",
          "line-width": ["interpolate", ["linear"], ["zoom"], 2, 1.6, 8, 3.0, 14, 6.0],
        },
      },
      beforeId
    );

    map.addLayer(
      {
        id: "infra-roads-highway",
        type: "line",
        source: roadSource,
        "source-layer": "roads",
        minzoom: 2,
        filter: ["==", ["get", "kind"], "highway"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": dark ? "#fbbf24" : "#d97706",
          "line-width": ["interpolate", ["linear"], ["zoom"], 2, 0.9, 8, 1.8, 14, 3.6],
          "line-opacity": 0.95,
        },
      },
      beforeId
    );
  }

  function setRoadsOverlayEnabled(enabled) {
    roadsOverlayEnabled = Boolean(enabled);
    const map = getMap();
    if (!map) return;
    try {
      if (roadsOverlayEnabled) {
        addRoadsOverlayToMap(map);
      } else {
        removeRoadsOverlayFromMap(map);
      }
    } catch (err) {
      console.error("Failed to toggle road network overlay:", err);
    }
  }

  async function getInfrastructureSummary({ geographyType = "county", geoid = "", lon = null, lat = null } = {}) {
    const geoType = String(geographyType || "").toLowerCase();
    if (geoType === "global" || geoType === "country") return null;

    const cleanId = String(geoid || "").trim();
    const stateFips = cleanId.padStart(geoType === "state" ? 2 : (geoType === "tract" ? 11 : 5), "0").slice(0, 2);
    const countyFips = geoType === "state" ? "" : cleanId.padStart(geoType === "tract" ? 11 : 5, "0").slice(0, 5);

    const keys = ["hospitals", "fire_stations", "police_stations"];
    const datasets = await Promise.all(
      keys.map(async (key) => {
        const fc = await ensureData(key);
        const idx = indexCache.get(key);
        return { key, fc, idx };
      })
    );

    const counts = { hospitals: 0, fire_stations: 0, police_stations: 0 };
    const scopedFeatures = {};

    for (const { key, idx } of datasets) {
      let list = [];
      if (geoType === "state") {
        list = idx?.byState?.get(stateFips) || [];
      } else if (countyFips.length === 5) {
        list = idx?.byCounty?.get(countyFips) || [];
      }
      counts[key] = list.length;
      scopedFeatures[key] = list;
    }

    let refLon = Number(lon);
    let refLat = Number(lat);
    const hasExplicitPoint = Number.isFinite(refLon) && Number.isFinite(refLat);

    // If no explicit click point was passed (e.g., opened from table), derive centroid of county facilities if available
    if (!hasExplicitPoint && geoType !== "state") {
      const sample = scopedFeatures.fire_stations?.length
        ? scopedFeatures.fire_stations
        : (scopedFeatures.hospitals?.length ? scopedFeatures.hospitals : scopedFeatures.police_stations);
      if (sample && sample.length) {
        let sumLon = 0;
        let sumLat = 0;
        for (let i = 0; i < sample.length; i++) {
          sumLon += sample[i].geometry.coordinates[0];
          sumLat += sample[i].geometry.coordinates[1];
        }
        refLon = sumLon / sample.length;
        refLat = sumLat / sample.length;
      }
    }

    const nearest = { hospitals: null, fire_stations: null, police_stations: null };
    const hasCoords = Number.isFinite(refLon) && Number.isFinite(refLat);

    if (hasCoords) {
      for (const { key, fc } of datasets) {
        // Search scoped county features first if >= 1 exists; otherwise scan full national dataset so border areas still find closest facility across county lines
        const allFeatures = fc?.features || [];
        let bestFeat = null;
        let bestDist = Infinity;
        for (let i = 0; i < allFeatures.length; i++) {
          const f = allFeatures[i];
          const [fLon, fLat] = f.geometry.coordinates;
          const d = haversineMiles(refLon, refLat, fLon, fLat);
          if (d < bestDist) {
            bestDist = d;
            bestFeat = f;
          }
        }
        if (bestFeat && Number.isFinite(bestDist)) {
          const p = bestFeat.properties || {};
          nearest[key] = {
            name: p.name || LAYER_CONFIG[key].shortLabel,
            address: p.address || "",
            city: p.city || "",
            state: p.state || "",
            extra: p.extra || "",
            distanceMiles: bestDist,
            lon: bestFeat.geometry.coordinates[0],
            lat: bestFeat.geometry.coordinates[1],
          };
        }
      }
    }

    // Estimated ISO Public Protection Class (PPC) Proxy
    // Calibrated from nearest fire station driving/radial distance and local station density
    const fireDist = nearest.fire_stations?.distanceMiles;
    let isoProxy = {
      ppcClass: "Class 4–5",
      tierLabel: "Standard Suburban Fire Protection",
      hoFactor: 1.0,
      rateDeltaPct: 0,
      badgeClass: "standard",
      basis: `${counts.fire_stations.toLocaleString()} fire stations in ${geoType === "state" ? "state" : "county"}`,
    };

    if (Number.isFinite(fireDist)) {
      if (fireDist <= 2.0) {
        isoProxy = {
          ppcClass: "Class 2–3",
          tierLabel: "Urban / Hydrant Rapid Response (< 2 mi)",
          hoFactor: 0.94,
          rateDeltaPct: -6,
          badgeClass: "good",
          basis: `Nearest fire station ${fireDist.toFixed(1)} mi away`,
        };
      } else if (fireDist <= 5.0) {
        isoProxy = {
          ppcClass: "Class 4–5",
          tierLabel: "Standard Suburban Protection (2–5 mi)",
          hoFactor: 1.0,
          rateDeltaPct: 0,
          badgeClass: "standard",
          basis: `Nearest fire station ${fireDist.toFixed(1)} mi away`,
        };
      } else if (fireDist <= 8.0) {
        isoProxy = {
          ppcClass: "Class 6–8",
          tierLabel: "Extended Rural Fire Response (5–8 mi)",
          hoFactor: 1.08,
          rateDeltaPct: 8,
          badgeClass: "elevated",
          basis: `Nearest fire station ${fireDist.toFixed(1)} mi away`,
        };
      } else {
        isoProxy = {
          ppcClass: "Class 9–10",
          tierLabel: "Unprotected / Remote Fire Area (> 8 mi)",
          hoFactor: 1.18,
          rateDeltaPct: 18,
          badgeClass: "severe",
          basis: `Nearest fire station ${fireDist.toFixed(1)} mi away`,
        };
      }
    } else if (geoType !== "state") {
      if (counts.fire_stations >= 25) {
        isoProxy = {
          ppcClass: "Class 3–4",
          tierLabel: "Dense County Fire Coverage",
          hoFactor: 0.96,
          rateDeltaPct: -4,
          badgeClass: "good",
          basis: `${counts.fire_stations} fire stations in county`,
        };
      } else if (counts.fire_stations <= 3) {
        isoProxy = {
          ppcClass: "Class 7–9",
          tierLabel: "Sparse Rural Fire Protection",
          hoFactor: 1.08,
          rateDeltaPct: 8,
          badgeClass: "elevated",
          basis: `${counts.fire_stations} fire stations in county`,
        };
      }
    }

    return {
      scopeLabel: geoType === "state" ? "Statewide" : "Countywide",
      hasExplicitPoint,
      counts,
      nearest,
      isoProxy,
    };
  }

  function isRoadsOverlayEnabled() {
    return roadsOverlayEnabled;
  }

  async function reapplyActiveLayers() {
    const map = getMap();
    if (!map) return;
    if (floodZonesEnabled) {
      addFloodZonesToMap(map);
    }
    if (riversOverlayEnabled) {
      const fc = riversGeoJsonCache || (await ensureRiversData());
      if (riversOverlayEnabled && fc) {
        addRiversOverlayToMap(map, fc);
      }
    }
    if (roadsOverlayEnabled) {
      addRoadsOverlayToMap(map);
    }
    if (activeLayers.size) {
      for (const key of activeLayers) {
        const geojson = geojsonCache.get(key) || (await ensureData(key));
        if (activeLayers.has(key) && geojson) {
          addLayerToMap(map, key, geojson);
        }
      }
    }
    if (activeRouteState) {
      renderRoutesOnMap(map, activeRouteState);
    }
  }

  function getActiveCount() {
    return activeLayers.size;
  }

  function getActiveKeys() {
    return Array.from(activeLayers);
  }

  return {
    LAYER_CONFIG,
    setLayerEnabled,
    reapplyActiveLayers,
    getActiveCount,
    getActiveKeys,
    closePopup,
    routeToNearest,
    clearRoutes,
    focusRouteTarget,
    setRoadsOverlayEnabled,
    isRoadsOverlayEnabled,
    setRiversOverlayEnabled,
    isRiversOverlayEnabled,
    setFloodZonesEnabled,
    isFloodZonesEnabled,
    getInfrastructureSummary,
  };
}
