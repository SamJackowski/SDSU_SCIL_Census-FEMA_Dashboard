/**
 * Deterministic Physical Catastrophe Scenario Engine & Hazus Fragility Curves (Step 2+)
 * - Hurricanes: Parametric Holland-style radial peak gust swath along historical/synthetic tracks + surge factor
 * - Earthquakes: Calibrated Crustal / Subduction PGA (g) attenuation along fault rupture traces (+ Live USGS option)
 * - Wildfires: WUI corridor burn severity + FEMA NRI wildfire hazard calibration
 * - Floods: Riverine & atmospheric-river inundation depth conditioned on FEMA floodplain exposure share
 * - Severe Convective Storms (SCS): Tornado supercell corridors, Derecho wind swaths & Mega-Hail cores
 * - Engineering Vulnerability: FEMA Hazus-style MDR (%) curves conditioned on building code era & retrofits
 */

export const SCENARIO_CATALOG = [
  {
    id: "cat5_miami",
    peril: "hurricane",
    name: "Cat 5 South Florida Direct Hit (Andrew Benchmark)",
    badge: "CAT 5 HURRICANE • 165 MPH",
    summary: "Compact Category 5 eyewall crossing Miami-Dade & Broward before exiting across Southwest Florida.",
    track: [
      { lat: 25.2, lon: -77.6, vmax: 155, rmw: 22 },
      { lat: 25.6, lon: -80.25, vmax: 165, rmw: 22 },
      { lat: 26.05, lon: -81.75, vmax: 135, rmw: 26 },
      { lat: 26.8, lon: -84.0, vmax: 120, rmw: 32 },
    ],
    surgeBoost: 1.32,
  },
  {
    id: "cat4_ian",
    peril: "hurricane",
    name: "Cat 4 Southwest & Central Florida (Ian Benchmark)",
    badge: "CAT 4 HURRICANE • 155 MPH",
    summary: "Powerful Category 4 landfall near Charlotte/Lee County sweeping northeast across Central Florida.",
    track: [
      { lat: 24.6, lon: -82.8, vmax: 145, rmw: 25 },
      { lat: 26.65, lon: -82.15, vmax: 155, rmw: 26 },
      { lat: 27.6, lon: -81.4, vmax: 110, rmw: 34 },
      { lat: 29.1, lon: -80.6, vmax: 85, rmw: 44 },
    ],
    surgeBoost: 1.28,
  },
  {
    id: "cat4_gulf",
    peril: "hurricane",
    name: "Cat 4 New Orleans & Gulf Coast (Katrina/Ida Benchmark)",
    badge: "CAT 4 HURRICANE • 150 MPH",
    summary: "Major Gulf hurricane impacting Southeast Louisiana, Greater New Orleans, and the Mississippi coast.",
    track: [
      { lat: 26.8, lon: -88.8, vmax: 160, rmw: 28 },
      { lat: 29.25, lon: -89.95, vmax: 150, rmw: 28 },
      { lat: 30.05, lon: -90.15, vmax: 125, rmw: 32 },
      { lat: 31.6, lon: -89.6, vmax: 80, rmw: 42 },
    ],
    surgeBoost: 1.38,
  },
  {
    id: "cat4_houston",
    peril: "hurricane",
    name: "Cat 4 Upper Texas Coast (Galveston / Houston)",
    badge: "CAT 4 HURRICANE • 140 MPH",
    summary: "Direct Category 4 wind and Galveston Bay surge event tracking across Harris & Galveston Counties.",
    track: [
      { lat: 27.1, lon: -93.9, vmax: 135, rmw: 28 },
      { lat: 29.3, lon: -94.85, vmax: 140, rmw: 28 },
      { lat: 29.8, lon: -95.35, vmax: 118, rmw: 32 },
      { lat: 31.4, lon: -95.2, vmax: 75, rmw: 44 },
    ],
    surgeBoost: 1.30,
  },
  {
    id: "sandy_ne",
    peril: "hurricane",
    name: "Post-Tropical Mid-Atlantic / NYC Surge (Sandy Benchmark)",
    badge: "HYBRID SURGE • 95 MPH WIDE",
    summary: "Extraordinarily broad wind field driving extreme coastal storm surge across NJ, NYC, and Long Island.",
    track: [
      { lat: 37.8, lon: -72.0, vmax: 95, rmw: 75 },
      { lat: 39.35, lon: -74.4, vmax: 92, rmw: 72 },
      { lat: 40.5, lon: -75.6, vmax: 72, rmw: 80 },
    ],
    surgeBoost: 1.55,
  },
  {
    id: "eq_san_andreas",
    peril: "earthquake",
    name: "Southern San Andreas M7.8 (ShakeOut Scenario)",
    badge: "M7.8 CRUSTAL FAULT",
    summary: "190-mile southern San Andreas rupture impacting San Bernardino, Riverside, Los Angeles, and Orange Counties.",
    mag: 7.8,
    subduction: false,
    fault: [
      { lat: 33.35, lon: -115.72 },
      { lat: 33.95, lon: -116.65 },
      { lat: 34.3, lon: -117.52 },
      { lat: 34.58, lon: -118.12 },
      { lat: 34.85, lon: -118.92 },
    ],
  },
  {
    id: "eq_hayward",
    peril: "earthquake",
    name: "Hayward Fault M7.0 (Bay Area Urban Core)",
    badge: "M7.0 URBAN FAULT",
    summary: "Direct rupture beneath Oakland, Berkeley, Fremont, and San Jose across dense Bay Area exposure.",
    mag: 7.0,
    subduction: false,
    fault: [
      { lat: 37.44, lon: -121.86 },
      { lat: 37.68, lon: -122.08 },
      { lat: 37.82, lon: -122.24 },
      { lat: 38.01, lon: -122.38 },
    ],
  },
  {
    id: "eq_cascadia",
    peril: "earthquake",
    name: "Cascadia Subduction Megathrust M9.0 (Pacific NW)",
    badge: "M9.0 MEGATHRUST",
    summary: "Full offshore subduction rupture affecting Puget Sound (Seattle/Tacoma), coastal WA, and Western Oregon.",
    mag: 9.0,
    subduction: true,
    fault: [
      { lat: 41.2, lon: -124.8 },
      { lat: 43.4, lon: -125.0 },
      { lat: 45.6, lon: -124.85 },
      { lat: 47.9, lon: -125.25 },
    ],
  },
  {
    id: "eq_new_madrid",
    peril: "earthquake",
    name: "New Madrid Seismic Zone M7.7 (Central U.S.)",
    badge: "M7.7 INTRAPLATE FAULT",
    summary: "1811–1812 style Mississippi Valley rupture impacting Memphis, St. Louis, Arkansas, and Southern Illinois.",
    mag: 7.7,
    subduction: false,
    fault: [
      { lat: 35.4, lon: -90.4 },
      { lat: 36.15, lon: -89.75 },
      { lat: 36.7, lon: -89.25 },
    ],
  },
  {
    id: "wf_socal_wui",
    peril: "wildfire",
    name: "Southern California WUI Conflagration (Palisades / Eaton)",
    badge: "EXTREME WUI WILDFIRE",
    summary: "Santa Ana wind-driven urban-interface firestorms sweeping LA Basin hillsides and coastal canyons.",
    corridors: [
      { lat: 34.08, lon: -118.55, radiusMi: 48, peakSeverity: 1.0 },
      { lat: 34.19, lon: -118.14, radiusMi: 42, peakSeverity: 0.95 },
      { lat: 33.68, lon: -117.65, radiusMi: 44, peakSeverity: 0.72 },
      { lat: 33.05, lon: -116.95, radiusMi: 46, peakSeverity: 0.65 },
    ],
  },
  {
    id: "wf_norcal_wui",
    peril: "wildfire",
    name: "Northern CA Foothills & Wine Country (Camp / Dixie)",
    badge: "EXTREME WUI WILDFIRE",
    summary: "Diablo wind conflagration across Sierra Foothills (Butte/Shasta) and North Bay (Sonoma/Napa).",
    corridors: [
      { lat: 39.78, lon: -121.58, radiusMi: 58, peakSeverity: 1.0 },
      { lat: 38.48, lon: -122.65, radiusMi: 50, peakSeverity: 0.92 },
      { lat: 40.58, lon: -122.35, radiusMi: 52, peakSeverity: 0.78 },
    ],
  },
  {
    id: "cat4_tampa",
    peril: "hurricane",
    name: "Cat 4 Tampa Bay Direct Eyewall (1921 Benchmark)",
    badge: "CAT 4 HURRICANE • 145 MPH",
    summary: "Direct eyewall crossing Pinellas/Hillsborough funneling extreme storm surge into Tampa Bay before moving inland toward Orlando.",
    track: [
      { lat: 26.2, lon: -84.2, vmax: 150, rmw: 26 },
      { lat: 27.82, lon: -82.78, vmax: 145, rmw: 26 },
      { lat: 28.05, lon: -82.35, vmax: 132, rmw: 28 },
      { lat: 28.65, lon: -81.25, vmax: 95, rmw: 36 },
    ],
    surgeBoost: 1.44,
  },
  {
    id: "cat3_carolina",
    peril: "hurricane",
    name: "Cat 3 Carolinas Landfall (Hugo / Florence Benchmark)",
    badge: "CAT 3 HURRICANE • 130 MPH",
    summary: "Major Southeast Atlantic hurricane impacting Charleston, Myrtle Beach, Wilmington, and pushing inland toward Charlotte/Raleigh.",
    track: [
      { lat: 31.1, lon: -77.9, vmax: 135, rmw: 32 },
      { lat: 32.85, lon: -79.65, vmax: 130, rmw: 30 },
      { lat: 34.1, lon: -78.4, vmax: 108, rmw: 36 },
      { lat: 35.45, lon: -79.85, vmax: 78, rmw: 46 },
    ],
    surgeBoost: 1.30,
  },
  {
    id: "eq_wasatch",
    peril: "earthquake",
    name: "Wasatch Fault M7.0 (Salt Lake City Corridor)",
    badge: "M7.0 INTERMOUNTAIN FAULT",
    summary: "Direct urban rupture beneath Salt Lake City, Provo, and Ogden along Utah's Wasatch Front sedimentary basin.",
    mag: 7.0,
    subduction: false,
    fault: [
      { lat: 40.23, lon: -111.64 },
      { lat: 40.58, lon: -111.82 },
      { lat: 40.79, lon: -111.88 },
      { lat: 41.22, lon: -111.95 },
    ],
  },
  {
    id: "eq_charleston",
    peril: "earthquake",
    name: "Charleston SC M7.3 (1886 Intraplate Repeat)",
    badge: "M7.3 INTRAPLATE FAULT",
    summary: "Historic 1886-style Coastal Plain liquefaction & unreinforced masonry event impacting Charleston, Columbia, and Savannah.",
    mag: 7.3,
    subduction: false,
    fault: [
      { lat: 32.85, lon: -80.22 },
      { lat: 33.05, lon: -80.06 },
      { lat: 33.32, lon: -79.92 },
    ],
  },
  {
    id: "eq_alaska",
    peril: "earthquake",
    name: "Southcentral Alaska Megathrust M8.4 (1964 Anchorage)",
    badge: "M8.4 SUBDUCTION",
    summary: "Major Gulf of Alaska subduction rupture driving severe ground motion across Anchorage, Mat-Su, and Kenai Peninsula.",
    mag: 8.4,
    subduction: true,
    fault: [
      { lat: 59.85, lon: -149.4 },
      { lat: 60.55, lon: -148.4 },
      { lat: 61.12, lon: -147.6 },
    ],
  },
  {
    id: "wf_front_range",
    peril: "wildfire",
    name: "Colorado Front Range Urban WUI (Marshall Fire Benchmark)",
    badge: "DOWNSLOPE WUI WILDFIRE",
    summary: "100+ mph chinook wind-driven grass & suburban conflagration sweeping Boulder, Jefferson, Denver fringes, and El Paso Counties.",
    corridors: [
      { lat: 39.96, lon: -105.18, radiusMi: 44, peakSeverity: 0.98 },
      { lat: 39.68, lon: -105.22, radiusMi: 38, peakSeverity: 0.85 },
      { lat: 38.88, lon: -104.88, radiusMi: 42, peakSeverity: 0.82 },
    ],
  },
  {
    id: "wf_pnw_cascades",
    peril: "wildfire",
    name: "Pacific NW Cascades Wind-Driven Fires (2020 Labor Day)",
    badge: "EXTREME WUI WILDFIRE",
    summary: "East-wind canyon firestorm hitting Oregon Willamette Valley foothills, Rogue Valley (Medford), and Central Washington.",
    corridors: [
      { lat: 44.82, lon: -122.62, radiusMi: 52, peakSeverity: 0.95 },
      { lat: 42.32, lon: -122.86, radiusMi: 46, peakSeverity: 0.90 },
      { lat: 44.12, lon: -122.42, radiusMi: 44, peakSeverity: 0.82 },
      { lat: 47.48, lon: -120.38, radiusMi: 48, peakSeverity: 0.78 },
    ],
  },
  {
    id: "wf_maui_wui",
    peril: "wildfire",
    name: "West Maui & Hawaii Trade-Wind Conflagration (Lahaina)",
    badge: "ISLAND WUI WILDFIRE",
    summary: "Downslope hurricane-enhanced trade winds driving extreme urban-interface fire across West Maui and Leeward Hawaii.",
    corridors: [
      { lat: 20.88, lon: -156.67, radiusMi: 28, peakSeverity: 1.0 },
      { lat: 20.78, lon: -156.34, radiusMi: 24, peakSeverity: 0.78 },
      { lat: 19.95, lon: -155.82, radiusMi: 30, peakSeverity: 0.70 },
    ],
  },
  {
    id: "fl_arkstorm",
    peril: "flood",
    name: "California ARkStorm Atmospheric River Mega-Flood",
    badge: "ATMOSPHERIC RIVER FLOOD",
    summary: "Multi-week extreme atmospheric river overwhelming Central Valley levees (Sacramento/San Joaquin), Bay Area watersheds, and LA Basin.",
    riverTrack: [
      { lat: 39.75, lon: -121.84, depthFt: 8.5, halfWidthMi: 46 },
      { lat: 38.58, lon: -121.49, depthFt: 10.5, halfWidthMi: 52 },
      { lat: 37.96, lon: -121.29, depthFt: 9.5, halfWidthMi: 48 },
      { lat: 36.75, lon: -119.77, depthFt: 6.5, halfWidthMi: 45 },
    ],
    zones: [
      { lat: 37.55, lon: -122.15, radiusMi: 55, peakDepthFt: 6.0 },
      { lat: 34.08, lon: -118.25, radiusMi: 58, peakDepthFt: 5.5 },
      { lat: 34.42, lon: -119.70, radiusMi: 42, peakDepthFt: 6.2 },
    ],
  },
  {
    id: "fl_harvey_rain",
    peril: "flood",
    name: "SE Texas Catastrophic Rain Stall (Harvey Pluvial Benchmark)",
    badge: "50-INCH PLUVIAL FLOOD",
    summary: "Stalled tropical moisture plume dumping 40–60 inches across Greater Houston (Harris/Fort Bend/Montgomery) & Beaumont.",
    zones: [
      { lat: 29.76, lon: -95.37, radiusMi: 72, peakDepthFt: 9.5 },
      { lat: 30.08, lon: -94.13, radiusMi: 56, peakDepthFt: 9.0 },
      { lat: 29.32, lon: -94.82, radiusMi: 45, peakDepthFt: 7.5 },
    ],
  },
  {
    id: "fl_mississippi",
    peril: "flood",
    name: "Lower Mississippi & Midwest Spring Mega-Flood",
    badge: "RIVER BASIN FLOOD",
    summary: "1993/2011-scale mainstem levee stress impacting St. Louis, Memphis, Vicksburg, Baton Rouge, and Greater New Orleans.",
    riverTrack: [
      { lat: 38.63, lon: -90.20, depthFt: 8.0, halfWidthMi: 48 },
      { lat: 37.00, lon: -89.18, depthFt: 9.0, halfWidthMi: 50 },
      { lat: 35.15, lon: -90.05, depthFt: 9.5, halfWidthMi: 52 },
      { lat: 32.35, lon: -90.88, depthFt: 10.0, halfWidthMi: 54 },
      { lat: 30.45, lon: -91.15, depthFt: 10.5, halfWidthMi: 56 },
      { lat: 29.95, lon: -90.07, depthFt: 9.5, halfWidthMi: 52 },
    ],
  },
  {
    id: "fl_appalachia",
    peril: "flood",
    name: "Southern Appalachian Orographic Flood (Helene Benchmark)",
    badge: "OROGRAPHIC FLASH FLOOD",
    summary: "Extreme upslope mountain rainfall devastating Asheville (Buncombe), Boone, East Tennessee, and Upstate South Carolina valleys.",
    riverTrack: [
      { lat: 34.85, lon: -82.40, depthFt: 6.5, halfWidthMi: 42 },
      { lat: 35.60, lon: -82.55, depthFt: 11.0, halfWidthMi: 48 },
      { lat: 36.14, lon: -82.42, depthFt: 9.5, halfWidthMi: 44 },
      { lat: 36.22, lon: -81.67, depthFt: 9.0, halfWidthMi: 42 },
    ],
  },
  {
    id: "scs_dixie_ok",
    peril: "scs",
    subType: "tornado",
    name: "Plains & Dixie Alley EF5 Tornado Super Outbreak",
    badge: "EF5 TORNADO OUTBREAK",
    summary: "Dual violent long-track tornado corridors across OKC/Tulsa/Joplin and Tuscaloosa/Birmingham/Huntsville/Nashville.",
    tracks: [
      [
        { lat: 35.22, lon: -97.62, gustMph: 195, widthMi: 32 },
        { lat: 35.48, lon: -97.45, gustMph: 205, widthMi: 34 },
        { lat: 36.15, lon: -95.98, gustMph: 175, widthMi: 30 },
        { lat: 37.08, lon: -94.51, gustMph: 200, widthMi: 32 },
      ],
      [
        { lat: 33.21, lon: -87.57, gustMph: 195, widthMi: 34 },
        { lat: 33.52, lon: -86.81, gustMph: 190, widthMi: 34 },
        { lat: 34.73, lon: -86.59, gustMph: 185, widthMi: 32 },
        { lat: 36.16, lon: -86.78, gustMph: 165, widthMi: 30 },
      ],
    ],
  },
  {
    id: "scs_midwest_derecho",
    peril: "scs",
    subType: "derecho",
    name: "Midwest Corn Belt 140-mph Derecho (2020 Benchmark)",
    badge: "DERECHO • 130 MPH SWATH",
    summary: "600-mile serial straight-line wind bow echo tearing across Omaha, Des Moines, Cedar Rapids, Quad Cities, and Metro Chicago.",
    tracks: [
      [
        { lat: 41.26, lon: -95.93, gustMph: 105, widthMi: 68 },
        { lat: 41.59, lon: -93.62, gustMph: 122, widthMi: 75 },
        { lat: 41.98, lon: -91.67, gustMph: 138, widthMi: 78 },
        { lat: 41.52, lon: -90.58, gustMph: 125, widthMi: 75 },
        { lat: 41.88, lon: -87.63, gustMph: 108, widthMi: 72 },
      ],
    ],
  },
  {
    id: "scs_dfw_hail",
    peril: "scs",
    subType: "hail",
    name: "Texas & Front Range Mega-Hail Metro Outbreak",
    badge: "4.0\" GIANT HAIL CORES",
    summary: "Supercell hailstorms hammering roof & envelope exposure across Dallas–Fort Worth, San Antonio, and the Denver Metro.",
    hailCores: [
      { lat: 32.82, lon: -96.80, radiusMi: 48, peakHailIn: 3.75, gustMph: 85 },
      { lat: 32.75, lon: -97.35, radiusMi: 46, peakHailIn: 3.50, gustMph: 82 },
      { lat: 29.46, lon: -98.50, radiusMi: 44, peakHailIn: 3.25, gustMph: 80 },
      { lat: 39.72, lon: -104.92, radiusMi: 46, peakHailIn: 3.40, gustMph: 84 },
    ],
  },
];

export const CT_REGION_CENTROIDS = {
  "09110": [41.765, -72.673],
  "09120": [41.186, -73.195],
  "09130": [41.456, -72.522],
  "09140": [41.498, -73.065],
  "09150": [41.835, -71.964],
  "09160": [41.833, -73.243],
  "09170": [41.334, -72.885],
  "09180": [41.482, -72.092],
  "09190": [41.258, -73.442],
};

export function haversineMiles(lat1, lon1, lat2, lon2) {
  if (![lat1, lon1, lat2, lon2].every(Number.isFinite)) return Infinity;
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 3958.8 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function pointToSegmentInfo(lat, lon, p1, p2) {
  const cosLat = Math.cos(((p1.lat + p2.lat) * 0.5 * Math.PI) / 180);
  const dx = (p2.lon - p1.lon) * cosLat;
  const dy = p2.lat - p1.lat;
  const lenSq = dx * dx + dy * dy;
  let t = 0;
  if (lenSq > 1e-10) {
    const px = (lon - p1.lon) * cosLat;
    const py = lat - p1.lat;
    t = Math.max(0, Math.min(1, (px * dx + py * dy) / lenSq));
  }
  const nearLat = p1.lat + t * (p2.lat - p1.lat);
  const nearLon = p1.lon + t * (p2.lon - p1.lon);
  const distMi = haversineMiles(lat, lon, nearLat, nearLon);
  return { distMi, t, nearLat, nearLon };
}

function minDistanceToPolyline(lat, lon, pts) {
  if (!pts || !pts.length) return { distMi: Infinity, segIdx: 0, t: 0 };
  if (pts.length === 1) {
    return { distMi: haversineMiles(lat, lon, pts[0].lat, pts[0].lon), segIdx: 0, t: 0 };
  }
  let best = { distMi: Infinity, segIdx: 0, t: 0 };
  for (let i = 0; i < pts.length - 1; i++) {
    const res = pointToSegmentInfo(lat, lon, pts[i], pts[i + 1]);
    if (res.distMi < best.distMi) {
      best = { distMi: res.distMi, segIdx: i, t: res.t };
    }
  }
  return best;
}

function windDamageRatio(windMph, yearBuilt, surgeFactor, retrofitsOn) {
  if (windMph < 62) return 0;
  // Hazus-calibrated logistic MDR over 3-sec peak gust (mph)
  const effectiveWind = retrofitsOn ? windMph * 0.90 : windMph;
  const rawMdr = 0.72 / (1 + Math.exp(-(effectiveWind - 146) / 14.5));
  const thresholdDecay = Math.min(1, Math.max(0, (effectiveWind - 62) / 18));
  const y = Number(yearBuilt) || 1985;
  const codeMult = y < 1980 ? 1.32 : y < 1995 ? 1.12 : y < 2002 ? 0.96 : 0.72;
  const retMult = retrofitsOn ? 0.78 : 1.0;
  return Math.min(0.95, Math.max(0, rawMdr * thresholdDecay * codeMult * retMult * surgeFactor));
}

function quakeDamageRatio(pgaG, yearBuilt, retrofitsOn) {
  if (pgaG < 0.06) return 0;
  const effectivePga = retrofitsOn ? pgaG * 0.85 : pgaG;
  // Hazus seismic PGA fragility curve: 0.25g -> ~2.5%, 0.50g -> ~12%, 0.85g -> ~34%
  const rawMdr = 0.65 / (1 + Math.exp(-(Math.log(effectivePga) + 0.22) / 0.55));
  const onset = Math.min(1, Math.max(0, (effectivePga - 0.06) / 0.08));
  const y = Number(yearBuilt) || 1985;
  const codeMult = y < 1975 ? 1.45 : y < 1994 ? 1.12 : 0.68;
  const retMult = retrofitsOn ? 0.76 : 1.0;
  return Math.min(0.92, Math.max(0, rawMdr * onset * codeMult * retMult));
}

function wildfireDamageRatio(corridorIntensity, wfRiskScore, isTract, yearBuilt, retrofitsOn) {
  if (corridorIntensity <= 0.02) return 0;
  // Wildfire hazard amplifies sharply at tract resolution vs countywide smoothing
  const score = Math.max(15, Math.min(100, Number(wfRiskScore) || 55));
  const hazardScale = score / 75;
  const concScale = isTract ? 1.45 : 0.62;
  const y = Number(yearBuilt) || 1985;
  const codeMult = y < 1990 ? 1.22 : y < 2008 ? 1.02 : 0.76;
  const retMult = retrofitsOn ? 0.68 : 1.0; // Defensible space + Class A roof
  const rawMdr = 0.36 * Math.pow(corridorIntensity, 1.35) * hazardScale * concScale * codeMult * retMult;
  return Math.min(0.92, Math.max(0, rawMdr));
}

function floodDamageRatio(depthFt, row, isTract, yearBuilt, retrofitsOn) {
  if (depthFt <= 0.15) return 0;
  // Hazus depth-damage function on inundated structures
  const depthMdr = 0.64 * (1 - Math.exp(-0.185 * depthFt));
  const floodBldg = (Number(row?.fema_inland_flood_building_exposure) || 0)
    + (Number(row?.fema_coastal_flood_building_exposure) || 0);
  const estTotalBldg = Math.max(
    1e6,
    (Number(row?.housing_units) || 0) * (Number(row?.median_home_value) || 260000) * 0.75,
    floodBldg
  );
  // Extreme pluvial/riverine mega-floods spill beyond mapped 100-yr SFHA
  const rawShare = floodBldg > 0 ? floodBldg / estTotalBldg : 0.22;
  const floodplainShare = Math.min(
    0.85,
    Math.max(0.14, rawShare * (isTract ? 1.35 : 0.85) + Math.min(0.22, depthFt * 0.02))
  );
  const y = Number(yearBuilt) || 1985;
  const codeMult = y < 1974 ? 1.28 : y < 2000 ? 1.0 : 0.74;
  const retMult = retrofitsOn ? 0.68 : 1.0; // Elevation + flood vents + backflow valves
  return Math.min(0.88, Math.max(0, depthMdr * floodplainShare * codeMult * retMult));
}

function scsDamageRatio(gustMph, hailIn, subType, row, isTract, yearBuilt, retrofitsOn) {
  const y = Number(yearBuilt) || 1985;
  const codeMult = y < 1985 ? 1.22 : y < 2005 ? 1.02 : 0.78;

  if (subType === "tornado") {
    if (gustMph < 85) return 0;
    const effGust = retrofitsOn ? gustMph * 0.91 : gustMph;
    const pointMdr = 0.82 / (1 + Math.exp(-(effGust - 150) / 16));
    // Sub-county footprint hit probability: higher concentration at tract resolution vs entire county
    const torScore = Math.max(20, Math.min(100, Number(row?.fema_tornado_risk_score) || 60));
    const hitShare = (isTract ? 0.30 : 0.14) * (0.75 + 0.45 * (torScore / 100));
    const retMult = retrofitsOn ? 0.76 : 1.0;
    return Math.min(0.85, Math.max(0, pointMdr * hitShare * codeMult * retMult));
  }

  if (subType === "hail") {
    if (hailIn < 1.25 && gustMph < 60) return 0;
    const hailTerm = Math.max(0, (hailIn - 1.0) / 2.8);
    const hailMdr = 0.24 * Math.pow(hailTerm, 1.25);
    const windAddon = gustMph >= 65 ? 0.04 * ((gustMph - 65) / 35) : 0;
    const hailScore = Math.max(20, Math.min(100, Number(row?.fema_hail_risk_score) || 60));
    const regionalMult = 0.82 + 0.36 * (hailScore / 100);
    const retMult = retrofitsOn ? 0.56 : 1.0; // Class-4 impact-resistant roof
    return Math.min(0.45, Math.max(0, (hailMdr + windAddon) * regionalMult * codeMult * retMult));
  }

  // Derecho straight-line wind swath
  if (gustMph < 68) return 0;
  const effGust = retrofitsOn ? gustMph * 0.90 : gustMph;
  const rawMdr = 0.34 / (1 + Math.exp(-(effGust - 118) / 13.5));
  const onset = Math.min(1, Math.max(0, (effGust - 68) / 18));
  const retMult = retrofitsOn ? 0.72 : 1.0;
  return Math.min(0.55, Math.max(0, rawMdr * onset * codeMult * retMult));
}

export function evaluateScenarioOnPortfolio({
  scenario,
  portfolio,
  countyIndex,
  tractRowMap,
  coordsByCounty,
  stressPct = 0,
  deductiblePct = 0.02,
  attachPct = 0.02,
  exhaustPct = 0.15,
  retrofitsOn = false,
}) {
  const stressMult = 1 + stressPct / 100;
  const results = [];

  for (let i = 0; i < portfolio.length; i++) {
    const item = portfolio[i];
    const geoid = String(item.geoid || "");
    const countyGeoid = geoid.slice(0, 5).padStart(5, "0");
    const row = geoid.length === 11 ? tractRowMap.get(geoid) : countyIndex.get(countyGeoid);
    if (!row) continue;

    const coords = coordsByCounty.get(countyGeoid) || CT_REGION_CENTROIDS[countyGeoid] || null;
    const lat = Number(row.lat) || (coords ? coords[0] : NaN);
    const lon = Number(row.lon) || (coords ? coords[1] : NaN);
    const tiv = Math.max(0, Number(item.tiv) || 0);
    const yearBuilt = Number(item.yearBuilt || row.median_year_built) || 1985;

    let distMi = Infinity;
    let intensityVal = 0;
    let intensityLabel = "Unaffected";
    let mdr = 0;

    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      if (scenario.peril === "hurricane") {
        const seg = minDistanceToPolyline(lat, lon, scenario.track);
        distMi = seg.distMi;
        const p1 = scenario.track[seg.segIdx];
        const p2 = scenario.track[Math.min(scenario.track.length - 1, seg.segIdx + 1)];
        const localVmax = (p1.vmax + seg.t * (p2.vmax - p1.vmax)) * stressMult;
        const localRmw = p1.rmw + seg.t * (p2.rmw - p1.rmw);
        const windMph = distMi <= localRmw
          ? localVmax
          : localVmax * Math.pow(localRmw / Math.max(localRmw, distMi), 0.56);

        if (windMph >= 45 && distMi <= 240) {
          intensityVal = windMph;
          intensityLabel = `${Math.round(windMph)} mph gust`;
          const hasCoast = Number(row.fema_coastal_flood_expected_annual_loss) > 0;
          const surgeFactor = hasCoast && distMi <= 95 ? (scenario.surgeBoost || 1.25) : 1.0;
          mdr = windDamageRatio(windMph, yearBuilt, surgeFactor, retrofitsOn);
        }
      } else if (scenario.peril === "earthquake") {
        const seg = minDistanceToPolyline(lat, lon, scenario.fault);
        distMi = seg.distMi;
        const rKm = distMi * 1.60934;
        const effMag = scenario.mag + (stressPct / 100) * 0.45;
        const pga = scenario.subduction
          ? Math.min(1.25, Math.exp(-2.55 + 0.72 * effMag - 1.05 * Math.log(Math.hypot(rKm, 22))))
          : Math.min(1.45, Math.exp(-3.15 + 0.85 * effMag - 1.25 * Math.log(Math.hypot(rKm, 10))));

        if (pga >= 0.04 && distMi <= 350) {
          intensityVal = pga;
          intensityLabel = `${pga.toFixed(2)}g PGA`;
          mdr = quakeDamageRatio(pga, yearBuilt, retrofitsOn);
        }
      } else if (scenario.peril === "wildfire") {
        let bestCorr = 0;
        for (const c of scenario.corridors || []) {
          const d = haversineMiles(lat, lon, c.lat, c.lon);
          if (d < distMi) distMi = d;
          const effR = c.radiusMi * (0.9 + 0.15 * stressMult);
          if (d <= effR) {
            const val = c.peakSeverity * (1 - d / effR) * stressMult;
            if (val > bestCorr) bestCorr = val;
          }
        }
        if (bestCorr > 0.03) {
          intensityVal = bestCorr;
          const tier = bestCorr > 0.65 ? "Extreme WUI" : bestCorr > 0.35 ? "High Smoke/Ember" : "Moderate Fringe";
          intensityLabel = `${tier} (${Math.round(bestCorr * 100)}%)`;
          mdr = wildfireDamageRatio(
            bestCorr,
            row.fema_wildfire_risk_score,
            geoid.length === 11,
            yearBuilt,
            retrofitsOn
          );
        }
      } else if (scenario.peril === "flood") {
        let bestDepth = 0;
        if (scenario.riverTrack?.length) {
          const seg = minDistanceToPolyline(lat, lon, scenario.riverTrack);
          if (seg.distMi < distMi) distMi = seg.distMi;
          const p1 = scenario.riverTrack[seg.segIdx];
          const p2 = scenario.riverTrack[Math.min(scenario.riverTrack.length - 1, seg.segIdx + 1)];
          const localDepth = (p1.depthFt + seg.t * (p2.depthFt - p1.depthFt)) * stressMult;
          const localHalfW = (p1.halfWidthMi + seg.t * (p2.halfWidthMi - p1.halfWidthMi)) * (0.9 + 0.15 * stressMult);
          if (seg.distMi <= localHalfW) {
            const dFt = localDepth * Math.max(0, 1 - seg.distMi / (localHalfW * 1.12));
            if (dFt > bestDepth) bestDepth = dFt;
          }
        }
        for (const z of scenario.zones || []) {
          const d = haversineMiles(lat, lon, z.lat, z.lon);
          if (d < distMi) distMi = d;
          const effR = z.radiusMi * (0.9 + 0.15 * stressMult);
          if (d <= effR) {
            const dFt = z.peakDepthFt * stressMult * Math.max(0, 1 - d / (effR * 1.08));
            if (dFt > bestDepth) bestDepth = dFt;
          }
        }
        if (bestDepth > 0.25) {
          intensityVal = bestDepth;
          intensityLabel = `${bestDepth.toFixed(1)} ft flood depth`;
          mdr = floodDamageRatio(bestDepth, row, geoid.length === 11, yearBuilt, retrofitsOn);
        }
      } else if (scenario.peril === "scs") {
        let bestGust = 0;
        let bestHail = 0;
        for (const trk of scenario.tracks || []) {
          const seg = minDistanceToPolyline(lat, lon, trk);
          if (seg.distMi < distMi) distMi = seg.distMi;
          const p1 = trk[seg.segIdx];
          const p2 = trk[Math.min(trk.length - 1, seg.segIdx + 1)];
          const peakGust = (p1.gustMph + seg.t * (p2.gustMph - p1.gustMph)) * stressMult;
          const effW = (p1.widthMi + seg.t * (p2.widthMi - p1.widthMi)) * (0.9 + 0.12 * stressMult);
          if (seg.distMi <= effW * 1.65) {
            const atten = Math.exp(-0.75 * Math.pow(seg.distMi / Math.max(10, effW), 1.8));
            const gMph = 45 + (peakGust - 45) * atten;
            if (gMph > bestGust) bestGust = gMph;
          }
        }
        for (const hc of scenario.hailCores || []) {
          const d = haversineMiles(lat, lon, hc.lat, hc.lon);
          if (d < distMi) distMi = d;
          const effR = hc.radiusMi * (0.9 + 0.12 * stressMult);
          if (d <= effR * 1.25) {
            const atten = Math.max(0, 1 - Math.pow(d / (effR * 1.25), 1.5));
            const hIn = hc.peakHailIn * stressMult * atten;
            const gMph = hc.gustMph * stressMult * (0.65 + 0.35 * atten);
            if (hIn > bestHail) bestHail = hIn;
            if (gMph > bestGust) bestGust = gMph;
          }
        }
        mdr = scsDamageRatio(
          bestGust,
          bestHail,
          scenario.subType,
          row,
          geoid.length === 11,
          yearBuilt,
          retrofitsOn
        );
        if (mdr > 0 || bestGust >= 65 || bestHail >= 1.25) {
          intensityVal = scenario.subType === "hail" ? bestHail : bestGust;
          intensityLabel = scenario.subType === "hail"
            ? `${bestHail.toFixed(1)}" hail / ${Math.round(bestGust)} mph`
            : scenario.subType === "tornado"
              ? `${Math.round(bestGust)} mph EF-swath`
              : `${Math.round(bestGust)} mph straight-line`;
        }
      }
    }

    const grossLoss = tiv * mdr;
    const ded = deductiblePct > 0
      ? Math.min(grossLoss * 0.85, deductiblePct * Math.sqrt(grossLoss * tiv))
      : 0;
    const primaryNet = Math.max(0, grossLoss - ded);

    results.push({
      portfolioIdx: i,
      geoid,
      isTract: geoid.length === 11,
      name: row.county_name || geoid,
      state: row.state_name || "",
      lat,
      lon,
      tiv,
      yearBuilt,
      distMi: Number.isFinite(distMi) ? Math.round(distMi) : null,
      intensityVal,
      intensityLabel,
      mdr,
      grossLoss,
      deductible: ded,
      primaryNet,
      netRetained: primaryNet,
      ceded: 0,
    });
  }

  const totalTiv = results.reduce((s, r) => s + r.tiv, 0);
  const totalGross = results.reduce((s, r) => s + r.grossLoss, 0);
  const totalDed = results.reduce((s, r) => s + r.deductible, 0);
  const totalPrimaryNet = results.reduce((s, r) => s + r.primaryNet, 0);

  const attachDollars = totalTiv * attachPct;
  const exhaustDollars = Math.max(attachDollars + 1, totalTiv * exhaustPct);
  const layerLimit = exhaustDollars - attachDollars;
  const totalCeded = Math.max(0, Math.min(layerLimit, totalPrimaryNet - attachDollars));
  const totalNetRetained = Math.max(0, totalPrimaryNet - totalCeded);

  // Allocate treaty recovery pro-rata across contributing damaged locations
  if (totalPrimaryNet > 0 && totalCeded > 0) {
    const cededShare = totalCeded / totalPrimaryNet;
    for (const r of results) {
      r.ceded = r.primaryNet * cededShare;
      r.netRetained = Math.max(0, r.primaryNet - r.ceded);
    }
  }

  results.sort((a, b) => b.grossLoss - a.grossLoss);

  return {
    scenario,
    results,
    totalTiv,
    hitCount: results.filter((r) => r.grossLoss > 0).length,
    totalGross,
    portfolioMdr: totalTiv > 0 ? totalGross / totalTiv : 0,
    totalDed,
    totalPrimaryNet,
    totalCeded,
    totalNetRetained,
    attachDollars,
    exhaustDollars,
  };
}

function mathHypot(a, b) {
  return Math.sqrt(a * a + b * b);
}

/* ==================== Custom Scenario Templates & Compiler ==================== */

function clampNum(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function hurricaneCategoryLabel(vmax) {
  if (vmax >= 157) return "CAT 5";
  if (vmax >= 130) return "CAT 4";
  if (vmax >= 111) return "CAT 3";
  if (vmax >= 96) return "CAT 2";
  if (vmax >= 74) return "CAT 1";
  return "TROP. STORM";
}

function tornadoEfLabel(gustMph) {
  if (gustMph >= 200) return "EF5";
  if (gustMph >= 166) return "EF4";
  if (gustMph >= 136) return "EF3";
  if (gustMph >= 111) return "EF2";
  if (gustMph >= 86) return "EF1";
  return "EF0";
}

export function extractTemplateDraft(scenario) {
  const sc = scenario || SCENARIO_CATALOG[0];
  const baseName = String(sc.name || "Benchmark Event").split(" (")[0];
  const draft = {
    baseId: sc.id || null,
    baseName: sc.name || "Custom Scenario",
    name: `Custom ${baseName}`,
    peril: sc.peril || "hurricane",
    subType: sc.subType || "tornado",
    startLat: 25.76,
    startLon: -80.19,
    endLat: 26.8,
    endLon: -82.4,
    hasEnd: true,
    approachDlat: -0.5,
    approachDlon: 2.2,
    vmax: 145,
    rmw: 28,
    surgeBoost: 1.3,
    mag: 7.4,
    subduction: false,
    wfRadiusMi: 48,
    wfSeverity: 0.92,
    floodDepthFt: 9.0,
    floodWidthMi: 48,
    scsGustMph: 165,
    scsWidthMi: 36,
    scsHailIn: 3.25,
  };

  if (sc.peril === "hurricane" && sc.track?.length) {
    const pStart = sc.track[Math.min(1, sc.track.length - 1)];
    const pEnd = sc.track[sc.track.length - 1];
    const p0 = sc.track[0];
    draft.startLat = Number(pStart.lat);
    draft.startLon = Number(pStart.lon);
    draft.endLat = Number(pEnd.lat);
    draft.endLon = Number(pEnd.lon);
    draft.hasEnd = sc.track.length > 1;
    if (p0 !== pStart) {
      draft.approachDlat = Number((p0.lat - pStart.lat).toFixed(3));
      draft.approachDlon = Number((p0.lon - pStart.lon).toFixed(3));
    }
    draft.vmax = Math.round(Math.max(...sc.track.map((p) => Number(p.vmax) || 100)));
    draft.rmw = Math.round(Number(pStart.rmw) || 28);
    draft.surgeBoost = Number((sc.surgeBoost || 1.3).toFixed(2));
  } else if (sc.peril === "earthquake" && sc.fault?.length) {
    const p0 = sc.fault[0];
    const pEnd = sc.fault[sc.fault.length - 1];
    draft.startLat = Number(p0.lat);
    draft.startLon = Number(p0.lon);
    draft.endLat = Number(pEnd.lat);
    draft.endLon = Number(pEnd.lon);
    draft.hasEnd = sc.fault.length > 1;
    draft.mag = Number((sc.mag || 7.2).toFixed(1));
    draft.subduction = Boolean(sc.subduction);
  } else if (sc.peril === "wildfire" && sc.corridors?.length) {
    const c0 = sc.corridors[0];
    const c1 = sc.corridors[1];
    draft.startLat = Number(c0.lat);
    draft.startLon = Number(c0.lon);
    draft.endLat = c1 ? Number(c1.lat) : Number((c0.lat + 0.45).toFixed(3));
    draft.endLon = c1 ? Number(c1.lon) : Number((c0.lon + 0.35).toFixed(3));
    draft.hasEnd = Boolean(c1);
    draft.wfRadiusMi = Math.round(Number(c0.radiusMi) || 48);
    draft.wfSeverity = Number((Number(c0.peakSeverity) || 0.92).toFixed(2));
  } else if (sc.peril === "flood") {
    if (sc.riverTrack?.length) {
      const p0 = sc.riverTrack[0];
      const pEnd = sc.riverTrack[sc.riverTrack.length - 1];
      draft.startLat = Number(p0.lat);
      draft.startLon = Number(p0.lon);
      draft.endLat = Number(pEnd.lat);
      draft.endLon = Number(pEnd.lon);
      draft.hasEnd = sc.riverTrack.length > 1;
      draft.floodDepthFt = Number(Math.max(...sc.riverTrack.map((p) => Number(p.depthFt) || 6)).toFixed(1));
      draft.floodWidthMi = Math.round(
        sc.riverTrack.reduce((s, p) => s + (Number(p.halfWidthMi) || 45), 0) / sc.riverTrack.length
      );
    } else if (sc.zones?.length) {
      const z0 = sc.zones[0];
      const z1 = sc.zones[1];
      draft.startLat = Number(z0.lat);
      draft.startLon = Number(z0.lon);
      draft.endLat = z1 ? Number(z1.lat) : Number((z0.lat + 0.4).toFixed(3));
      draft.endLon = z1 ? Number(z1.lon) : Number((z0.lon + 0.5).toFixed(3));
      draft.hasEnd = false;
      draft.floodDepthFt = Number((Number(z0.peakDepthFt) || 8.5).toFixed(1));
      draft.floodWidthMi = Math.round(Number(z0.radiusMi) || 56);
    }
  } else if (sc.peril === "scs") {
    draft.subType = sc.subType || "tornado";
    if (draft.subType === "hail" && sc.hailCores?.length) {
      const h0 = sc.hailCores[0];
      const h1 = sc.hailCores[1];
      draft.startLat = Number(h0.lat);
      draft.startLon = Number(h0.lon);
      draft.endLat = h1 ? Number(h1.lat) : Number((h0.lat + 0.25).toFixed(3));
      draft.endLon = h1 ? Number(h1.lon) : Number((h0.lon - 0.5).toFixed(3));
      draft.hasEnd = Boolean(h1);
      draft.scsHailIn = Number((Number(h0.peakHailIn) || 3.25).toFixed(2));
      draft.scsWidthMi = Math.round(Number(h0.radiusMi) || 46);
      draft.scsGustMph = Math.round(Number(h0.gustMph) || 82);
    } else if (sc.tracks?.length && sc.tracks[0].length) {
      const trk = sc.tracks[0];
      const p0 = trk[0];
      const pEnd = trk[trk.length - 1];
      draft.startLat = Number(p0.lat);
      draft.startLon = Number(p0.lon);
      draft.endLat = Number(pEnd.lat);
      draft.endLon = Number(pEnd.lon);
      draft.hasEnd = true;
      draft.scsGustMph = Math.round(Math.max(...trk.map((p) => Number(p.gustMph) || 120)));
      draft.scsWidthMi = Math.round(
        trk.reduce((s, p) => s + (Number(p.widthMi) || 32), 0) / trk.length
      );
    }
  }

  return draft;
}

export function buildCustomScenarioFromDraft(draft, overrideId = null) {
  const sLat = clampNum(draft.startLat, 18.2, 71.0, 25.76);
  const sLon = clampNum(draft.startLon, -171.0, -66.0, -80.19);
  const hasEnd = Boolean(draft.hasEnd);
  const eLat = clampNum(draft.endLat, 18.2, 71.0, sLat + 0.6);
  const eLon = clampNum(draft.endLon, -171.0, -66.0, sLon - 1.2);
  const peril = ["hurricane", "earthquake", "wildfire", "flood", "scs"].includes(draft.peril)
    ? draft.peril
    : "hurricane";
  const name = String(draft.name || "Custom Scenario").trim() || "Custom Scenario";
  const refNote = draft.baseName ? `Modeled after ${draft.baseName}.` : "User-defined custom event.";
  const baseObj = {
    id: overrideId || `custom_${Date.now()}`,
    isCustom: true,
    baseId: draft.baseId || null,
    baseName: draft.baseName || "",
    peril,
    name,
    customDraft: { ...draft, startLat: sLat, startLon: sLon, endLat: eLat, endLon: eLon },
  };

  if (peril === "hurricane") {
    const vmax = Math.round(clampNum(draft.vmax, 60, 195, 145));
    const rmw = Math.round(clampNum(draft.rmw, 10, 90, 28));
    const surgeBoost = Number(clampNum(draft.surgeBoost, 1.0, 1.75, 1.3).toFixed(2));
    const aDlat = clampNum(draft.approachDlat, -4.0, 4.0, -0.5);
    const aDlon = clampNum(draft.approachDlon, -4.5, 4.5, 2.0);
    const midLat = sLat + (eLat - sLat) * 0.5;
    const midLon = sLon + (eLon - sLon) * 0.5;
    const endVmax = Math.max(55, Math.round(vmax * 0.68));
    const midVmax = Math.max(60, Math.round(vmax * 0.84));
    const cat = hurricaneCategoryLabel(vmax);
    return {
      ...baseObj,
      badge: `CUSTOM • ${cat} ${vmax} MPH`,
      summary: `${refNote} Landfall at ${sLat.toFixed(2)}, ${sLon.toFixed(2)} (${rmw} mi RMW, ${surgeBoost}x surge factor).`,
      surgeBoost,
      track: hasEnd
        ? [
            { lat: sLat + aDlat, lon: sLon + aDlon, vmax: Math.max(65, Math.round(vmax * 0.94)), rmw },
            { lat: sLat, lon: sLon, vmax, rmw },
            { lat: midLat, lon: midLon, vmax: midVmax, rmw: Math.round(rmw * 1.18) },
            { lat: eLat, lon: eLon, vmax: endVmax, rmw: Math.round(rmw * 1.42) },
          ]
        : [
            { lat: sLat + aDlat, lon: sLon + aDlon, vmax: Math.max(65, Math.round(vmax * 0.95)), rmw },
            { lat: sLat, lon: sLon, vmax, rmw },
            { lat: sLat - aDlat * 1.4, lon: sLon - aDlon * 1.2, vmax: endVmax, rmw: Math.round(rmw * 1.4) },
          ],
    };
  }

  if (peril === "earthquake") {
    const mag = Number(clampNum(draft.mag, 4.5, 9.2, 7.4).toFixed(1));
    const subduction = Boolean(draft.subduction);
    const fault = hasEnd
      ? [0, 0.33, 0.67, 1].map((t) => ({
          lat: Number((sLat + (eLat - sLat) * t).toFixed(4)),
          lon: Number((sLon + (eLon - sLon) * t).toFixed(4)),
        }))
      : [{ lat: sLat, lon: sLon }];
    return {
      ...baseObj,
      badge: `CUSTOM • M${mag.toFixed(1)} ${subduction ? "SUBDUCTION" : "CRUSTAL"}`,
      summary: `${refNote} Rupture anchored at ${sLat.toFixed(2)}, ${sLon.toFixed(2)}${hasEnd ? ` extending to ${eLat.toFixed(2)}, ${eLon.toFixed(2)}` : " (point epicenter)"}.`,
      mag,
      subduction,
      fault,
    };
  }

  if (peril === "wildfire") {
    const rMi = Math.round(clampNum(draft.wfRadiusMi, 12, 100, 48));
    const sev = Number(clampNum(draft.wfSeverity, 0.3, 1.3, 0.92).toFixed(2));
    const corridors = [{ lat: sLat, lon: sLon, radiusMi: rMi, peakSeverity: sev }];
    if (hasEnd) {
      corridors.push({
        lat: eLat,
        lon: eLon,
        radiusMi: Math.max(12, Math.round(rMi * 0.85)),
        peakSeverity: Number(Math.max(0.25, sev * 0.88).toFixed(2)),
      });
    }
    return {
      ...baseObj,
      badge: `CUSTOM • WUI FIRE (${Math.round(sev * 100)}%)`,
      summary: `${refNote} Primary firestorm core near ${sLat.toFixed(2)}, ${sLon.toFixed(2)} (${rMi} mi ember radius).`,
      corridors,
    };
  }

  if (peril === "flood") {
    const dFt = Number(clampNum(draft.floodDepthFt, 1.0, 18.0, 9.0).toFixed(1));
    const wMi = Math.round(clampNum(draft.floodWidthMi, 15, 120, 48));
    if (hasEnd) {
      const riverTrack = [0, 0.33, 0.67, 1].map((t) => ({
        lat: Number((sLat + (eLat - sLat) * t).toFixed(4)),
        lon: Number((sLon + (eLon - sLon) * t).toFixed(4)),
        depthFt: Number((dFt * (1 - 0.12 * Math.abs(t - 0.5))).toFixed(1)),
        halfWidthMi: wMi,
      }));
      return {
        ...baseObj,
        badge: `CUSTOM • FLOOD ${dFt.toFixed(1)} FT`,
        summary: `${refNote} River/basin inundation corridor (${wMi} mi half-width) from ${sLat.toFixed(2)}, ${sLon.toFixed(2)} to ${eLat.toFixed(2)}, ${eLon.toFixed(2)}.`,
        riverTrack,
      };
    }
    return {
      ...baseObj,
      badge: `CUSTOM • PLUVIAL ${dFt.toFixed(1)} FT`,
      summary: `${refNote} Stalled pluvial flood basin centered at ${sLat.toFixed(2)}, ${sLon.toFixed(2)} (${wMi} mi radius).`,
      zones: [{ lat: sLat, lon: sLon, radiusMi: wMi, peakDepthFt: dFt }],
    };
  }

  // SCS: tornado / derecho / hail
  const subType = ["tornado", "derecho", "hail"].includes(draft.subType) ? draft.subType : "tornado";
  if (subType === "hail") {
    const hIn = Number(clampNum(draft.scsHailIn, 1.25, 5.0, 3.25).toFixed(2));
    const rMi = Math.round(clampNum(draft.scsWidthMi, 15, 95, 45));
    const gMph = Math.round(clampNum(draft.scsGustMph, 55, 130, 82));
    const hailCores = [{ lat: sLat, lon: sLon, radiusMi: rMi, peakHailIn: hIn, gustMph: gMph }];
    if (hasEnd) {
      hailCores.push({
        lat: eLat,
        lon: eLon,
        radiusMi: Math.max(15, Math.round(rMi * 0.9)),
        peakHailIn: Number(Math.max(1.25, hIn * 0.92).toFixed(2)),
        gustMph: Math.max(55, Math.round(gMph * 0.95)),
      });
    }
    return {
      ...baseObj,
      subType: "hail",
      badge: `CUSTOM • ${hIn.toFixed(2)}" HAIL CORE`,
      summary: `${refNote} Supercell hail swath centered at ${sLat.toFixed(2)}, ${sLon.toFixed(2)} (${rMi} mi core, ${gMph} mph gust).`,
      hailCores,
    };
  }

  const gMph = Math.round(clampNum(draft.scsGustMph, 75, 225, subType === "tornado" ? 190 : 128));
  const wMi = Math.round(clampNum(draft.scsWidthMi, 12, 110, subType === "tornado" ? 32 : 72));
  const endLatUse = hasEnd ? eLat : sLat + 0.95;
  const endLonUse = hasEnd ? eLon : sLon + 1.55;
  const pts = [0, 0.33, 0.67, 1].map((t) => ({
    lat: Number((sLat + (endLatUse - sLat) * t).toFixed(4)),
    lon: Number((sLon + (endLonUse - sLon) * t).toFixed(4)),
    gustMph: Math.round(gMph * (t === 0.33 || t === 0.67 ? 1.0 : 0.9)),
    widthMi: wMi,
  }));
  const badge = subType === "tornado"
    ? `CUSTOM • ${tornadoEfLabel(gMph)} (${gMph} MPH)`
    : `CUSTOM • DERECHO ${gMph} MPH`;
  return {
    ...baseObj,
    subType,
    badge,
    summary: `${refNote} Convective track from ${sLat.toFixed(2)}, ${sLon.toFixed(2)} to ${endLatUse.toFixed(2)}, ${endLonUse.toFixed(2)} (${wMi} mi swath).`,
    tracks: [pts],
  };
}

/* ============================ Canvas Footprint Map ============================ */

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

function createAlbersInvert(phi1Deg, phi2Deg, lon0Deg, lat0Deg) {
  const rad = Math.PI / 180;
  const phi1 = phi1Deg * rad;
  const phi2 = phi2Deg * rad;
  const phi0 = lat0Deg * rad;
  const lambda0 = lon0Deg * rad;
  const n = 0.5 * (Math.sin(phi1) + Math.sin(phi2));
  const C = Math.cos(phi1) * Math.cos(phi1) + 2 * n * Math.sin(phi1);
  const rho0 = Math.sqrt(C - 2 * n * Math.sin(phi0)) / n;

  return (x, y) => {
    const dx = x;
    const dy = rho0 - y;
    const rho = Math.hypot(dx, dy);
    const theta = Math.atan2(dx, dy);
    const lon = (lambda0 + theta / n) / rad;
    const sinPhi = Math.max(-1, Math.min(1, (C - n * n * rho * rho) / (2 * n)));
    const lat = Math.asin(sinPhi) / rad;
    return [lon, lat];
  };
}

function createUsCompositeProjector() {
  const conus = createAlbersProjector(29.5, 45.5, -96, 37.5);
  const alaska = createAlbersProjector(55, 65, -154, 62);
  const hawaii = createAlbersProjector(18, 23, -157, 20.5);
  const conusInv = createAlbersInvert(29.5, 45.5, -96, 37.5);
  const alaskaInv = createAlbersInvert(55, 65, -154, 62);
  const hawaiiInv = createAlbersInvert(18, 23, -157, 20.5);

  const proj = (lonRaw, latRaw, stateAbbr = "") => {
    let lon = Number(lonRaw);
    const lat = Number(latRaw);
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null;
    if (lon > 0) lon -= 360;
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

  proj.invert = (px, py, insetBounds = {}) => {
    const inside = (b) => b && px >= b.minX && px <= b.maxX && py >= b.minY && py <= b.maxY;
    if (inside(insetBounds.ak)) {
      const [lon, lat] = alaskaInv((px + 0.34) / 0.28, (0.175 - py) / 0.28);
      if (Number.isFinite(lon) && Number.isFinite(lat)) return [lon, lat];
    }
    if (inside(insetBounds.hi)) {
      const [lon, lat] = hawaiiInv((px + 0.195) / 0.85, (0.18 - py) / 0.85);
      if (Number.isFinite(lon) && Number.isFinite(lat)) return [lon, lat];
    }
    const [lon, lat] = conusInv(px, -py);
    return [lon, lat];
  };

  return proj;
}

export function createScenarioFootprintMap(getCanvas, isDark) {
  const proj = createUsCompositeProjector();
  let projectedStates = [];
  let baseBounds = { minX: -0.45, maxX: 0.45, minY: -0.26, maxY: 0.24 };
  let viewMode = "fit"; // "fit" | "us"
  let currentSim = null;
  let currentStressPct = 0;
  let lastScenarioId = null;
  let zoomScale = 1;
  let panX = 0;
  let panY = 0;
  let insetBounds = { ak: null, hi: null };
  let pickMode = null; // null | "start" | "end"
  let pickHandler = null;
  const boundCanvases = new WeakSet();

  function loadStates(geojson) {
    projectedStates = [];
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    let akMinX = Infinity, akMaxX = -Infinity, akMinY = Infinity, akMaxY = -Infinity;
    let hiMinX = Infinity, hiMaxX = -Infinity, hiMinY = Infinity, hiMaxY = -Infinity;
    for (const feat of geojson?.features || []) {
      const abbr = String(feat.properties?.STUSPS || "").toUpperCase();
      if (["PR", "VI", "GU", "AS", "MP"].includes(abbr)) continue;
      const geom = feat.geometry || {};
      const polys = geom.type === "Polygon" ? [geom.coordinates] : (geom.type === "MultiPolygon" ? geom.coordinates : []);
      const rings = [];
      for (const poly of polys) {
        for (const ring of poly) {
          if (abbr === "HI" && ring.length && ring[0][0] < -160.6) continue;
          const pts = [];
          for (const c of ring) {
            const pt = proj(c[0], c[1], abbr);
            if (!pt) continue;
            pts.push(pt);
            if (pt[0] < minX) minX = pt[0];
            if (pt[0] > maxX) maxX = pt[0];
            if (pt[1] < minY) minY = pt[1];
            if (pt[1] > maxY) maxY = pt[1];
            if (abbr === "AK") {
              if (pt[0] < akMinX) akMinX = pt[0];
              if (pt[0] > akMaxX) akMaxX = pt[0];
              if (pt[1] < akMinY) akMinY = pt[1];
              if (pt[1] > akMaxY) akMaxY = pt[1];
            } else if (abbr === "HI") {
              if (pt[0] < hiMinX) hiMinX = pt[0];
              if (pt[0] > hiMaxX) hiMaxX = pt[0];
              if (pt[1] < hiMinY) hiMinY = pt[1];
              if (pt[1] > hiMaxY) hiMaxY = pt[1];
            }
          }
          if (pts.length >= 3) rings.push(pts);
        }
      }
      if (rings.length) projectedStates.push({ abbr, rings });
    }
    if (Number.isFinite(minX)) baseBounds = { minX, maxX, minY, maxY };
    insetBounds = {
      ak: Number.isFinite(akMinX) ? { minX: akMinX - 0.015, maxX: akMaxX + 0.015, minY: akMinY - 0.015, maxY: akMaxY + 0.015 } : null,
      hi: Number.isFinite(hiMinX) ? { minX: hiMinX - 0.015, maxX: hiMaxX + 0.015, minY: hiMinY - 0.015, maxY: hiMaxY + 0.015 } : null,
    };
    draw();
  }

  function computeCamera() {
    if (viewMode === "fit" && currentSim?.scenario) {
      const sc = currentSim.scenario;
      const pts = [];
      const eventPts = [
        ...(sc.track || []),
        ...(sc.fault || []),
        ...(sc.corridors || []),
        ...(sc.riverTrack || []),
        ...(sc.zones || []),
        ...(sc.hailCores || []),
        ...(sc.tracks || []).flat(),
      ];
      for (const p of eventPts) {
        const pt = proj(p.lon, p.lat);
        if (pt) pts.push(pt);
      }
      for (const r of currentSim.results || []) {
        if (r.grossLoss > 0 && Number.isFinite(r.lat) && Number.isFinite(r.lon)) {
          const pt = proj(r.lon, r.lat, r.state?.slice(0, 2));
          if (pt) pts.push(pt);
        }
      }
      if (pts.length) {
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const p of pts) {
          if (p[0] < minX) minX = p[0];
          if (p[0] > maxX) maxX = p[0];
          if (p[1] < minY) minY = p[1];
          if (p[1] > maxY) maxY = p[1];
        }
        const pad = 0.055;
        return {
          minX: minX - pad,
          maxX: maxX + pad,
          minY: minY - pad,
          maxY: maxY + pad,
        };
      }
    }
    return baseBounds;
  }

  function milesToScreenRadius(lat, lon, miles, toScr) {
    const p1 = proj(lon, lat);
    const p2 = proj(lon + miles / (69 * Math.cos((lat * Math.PI) / 180)), lat);
    if (!p1 || !p2) return 20;
    const [x1, y1] = toScr(p1);
    const [x2, y2] = toScr(p2);
    return Math.max(8, Math.hypot(x2 - x1, y2 - y1));
  }

  function getCameraTransform(w, h) {
    const cam = computeCamera();
    const pad = 20;
    const drawW = Math.max(40, w - pad * 2);
    const drawH = Math.max(40, h - pad * 2);
    const spanX = Math.max(0.08, cam.maxX - cam.minX);
    const spanY = Math.max(0.06, cam.maxY - cam.minY);
    const baseScale = Math.min(drawW / spanX, drawH / spanY);
    const baseMidX = (cam.minX + cam.maxX) / 2;
    const baseMidY = (cam.minY + cam.maxY) / 2;
    const scale = baseScale * zoomScale;
    const midX = baseMidX + panX;
    const midY = baseMidY + panY;
    return { baseScale, baseMidX, baseMidY, scale, midX, midY };
  }

  function zoomAroundPoint(factor, sx, sy) {
    const canvas = getCanvas();
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const w = rect.width;
    const h = rect.height;
    const cx = Number.isFinite(sx) ? sx : w / 2;
    const cy = Number.isFinite(sy) ? sy : h / 2;
    const t = getCameraTransform(w, h);
    const worldX = t.midX + (cx - w / 2) / t.scale;
    const worldY = t.midY + (cy - h / 2) / t.scale;
    zoomScale = Math.max(0.7, Math.min(20, zoomScale * factor));
    const newScale = t.baseScale * zoomScale;
    panX = worldX - t.baseMidX - (cx - w / 2) / newScale;
    panY = worldY - t.baseMidY - (cy - h / 2) / newScale;
    draw();
  }

  function bindInteractions(canvas) {
    if (!canvas || boundCanvases.has(canvas)) return;
    boundCanvases.add(canvas);

    let dragging = false;
    let movedDist = 0;
    let downX = 0;
    let downY = 0;
    let lastX = 0;
    let lastY = 0;
    const activePointers = new Map();
    let lastPinchDist = null;

    canvas.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const rect = canvas.getBoundingClientRect();
        const sx = e.clientX - rect.left;
        const sy = e.clientY - rect.top;
        const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
        zoomAroundPoint(factor, sx, sy);
      },
      { passive: false }
    );

    canvas.addEventListener("dblclick", (e) => {
      if (pickMode) return;
      const rect = canvas.getBoundingClientRect();
      zoomAroundPoint(1.65, e.clientX - rect.left, e.clientY - rect.top);
    });

    canvas.addEventListener("pointerdown", (e) => {
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      canvas.setPointerCapture?.(e.pointerId);
      if (activePointers.size === 1) {
        dragging = true;
        movedDist = 0;
        downX = e.clientX;
        downY = e.clientY;
        lastX = e.clientX;
        lastY = e.clientY;
        canvas.classList.add("is-dragging");
      } else if (activePointers.size === 2) {
        dragging = false;
        const pts = Array.from(activePointers.values());
        lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      }
    });

    canvas.addEventListener("pointermove", (e) => {
      if (!activePointers.has(e.pointerId)) return;
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (activePointers.size === 2) {
        const pts = Array.from(activePointers.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        if (lastPinchDist && dist > 8) {
          const rect = canvas.getBoundingClientRect();
          const midPx = (pts[0].x + pts[1].x) / 2 - rect.left;
          const midPy = (pts[0].y + pts[1].y) / 2 - rect.top;
          zoomAroundPoint(dist / lastPinchDist, midPx, midPy);
        }
        lastPinchDist = dist;
        return;
      }

      if (!dragging) return;
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const t = getCameraTransform(rect.width, rect.height);
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      movedDist = Math.max(movedDist, Math.hypot(e.clientX - downX, e.clientY - downY));
      lastX = e.clientX;
      lastY = e.clientY;
      panX -= dx / t.scale;
      panY -= dy / t.scale;
      draw();
    });

    const endPtr = (e) => {
      const wasSingleClick = dragging && movedDist < 6 && activePointers.size === 1;
      activePointers.delete(e.pointerId);
      if (activePointers.size < 2) lastPinchDist = null;
      if (activePointers.size === 0) {
        dragging = false;
        canvas.classList.remove("is-dragging");
      }
      if (wasSingleClick && pickMode && typeof pickHandler === "function") {
        const rect = canvas.getBoundingClientRect();
        if (rect.width && rect.height) {
          const sx = e.clientX - rect.left;
          const sy = e.clientY - rect.top;
          const t = getCameraTransform(rect.width, rect.height);
          const worldX = t.midX + (sx - rect.width / 2) / t.scale;
          const worldY = t.midY + (sy - rect.height / 2) / t.scale;
          const [lon, lat] = proj.invert(worldX, worldY, insetBounds);
          if (Number.isFinite(lat) && Number.isFinite(lon) && lat >= 18 && lat <= 72 && lon >= -172 && lon <= -65) {
            pickHandler({ mode: pickMode, lat: Number(lat.toFixed(4)), lon: Number(lon.toFixed(4)) });
          }
        }
      }
    };
    canvas.addEventListener("pointerup", endPtr);
    canvas.addEventListener("pointercancel", endPtr);
  }

  function draw() {
    const canvas = getCanvas();
    if (!canvas) return;
    bindInteractions(canvas);
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    const ctx = canvas.getContext("2d");
    ctx.save();
    ctx.scale(dpr, dpr);

    const w = rect.width;
    const h = rect.height;
    const dark = isDark();

    ctx.fillStyle = dark ? "#0b0d12" : "#f8fafc";
    ctx.fillRect(0, 0, w, h);

    const { scale, midX, midY } = getCameraTransform(w, h);

    const toScr = (pt) => [w / 2 + (pt[0] - midX) * scale, h / 2 + (pt[1] - midY) * scale];

    // US states base
    for (const st of projectedStates) {
      ctx.beginPath();
      for (const ring of st.rings) {
        ring.forEach((p, idx) => {
          const [sx, sy] = toScr(p);
          if (idx === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        });
        ctx.closePath();
      }
      ctx.fillStyle = dark ? "#181d27" : "#e2e8f0";
      ctx.fill();
      ctx.lineWidth = 0.85;
      ctx.strokeStyle = dark ? "#2e3545" : "#94a3b8";
      ctx.stroke();
    }

    // Physical footprint swath
    if (currentSim?.scenario) {
      const sc = currentSim.scenario;
      const stressMult = 1 + currentStressPct / 100;

      if (sc.peril === "hurricane" && sc.track?.length) {
        const scrPts = sc.track.map((p) => {
          const pt = proj(p.lon, p.lat);
          const [sx, sy] = toScr(pt);
          return {
            sx,
            sy,
            rOuter: milesToScreenRadius(p.lat, p.lon, 130 * stressMult, toScr),
            rInner: milesToScreenRadius(p.lat, p.lon, p.rmw * 1.4, toScr),
            vmax: Math.round(p.vmax * stressMult),
          };
        });

        ctx.save();
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        scrPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
        ctx.strokeStyle = "rgba(56, 189, 248, 0.16)";
        ctx.lineWidth = Math.max(24, scrPts[1]?.rOuter * 1.6 || 70);
        ctx.stroke();

        ctx.beginPath();
        scrPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
        ctx.strokeStyle = "rgba(239, 68, 68, 0.28)";
        ctx.lineWidth = Math.max(12, scrPts[1]?.rInner * 1.8 || 28);
        ctx.stroke();

        ctx.setLineDash([6, 5]);
        ctx.beginPath();
        scrPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
        ctx.strokeStyle = dark ? "#f8fafc" : "#0f172a";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();

        scrPts.forEach((p, idx) => {
          ctx.beginPath();
          ctx.arc(p.sx, p.sy, idx === 1 ? 6 : 4, 0, Math.PI * 2);
          ctx.fillStyle = idx === 1 ? "#ef4444" : "#38bdf8";
          ctx.fill();
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = "#ffffff";
          ctx.stroke();
        });
      } else if (sc.peril === "earthquake" && sc.fault?.length) {
        const scrPts = sc.fault.map((p) => toScr(proj(p.lon, p.lat)));
        const midPt = sc.fault[Math.floor(sc.fault.length / 2)];
        const rStrong = milesToScreenRadius(midPt.lat, midPt.lon, 65 * stressMult, toScr);
        const rSevere = milesToScreenRadius(midPt.lat, midPt.lon, 28 * stressMult, toScr);

        ctx.save();
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        scrPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
        ctx.strokeStyle = "rgba(168, 85, 247, 0.22)";
        ctx.lineWidth = Math.max(20, rStrong);
        ctx.stroke();

        ctx.beginPath();
        scrPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
        ctx.strokeStyle = "rgba(239, 68, 68, 0.42)";
        ctx.lineWidth = Math.max(10, rSevere);
        ctx.stroke();

        ctx.beginPath();
        scrPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
        ctx.strokeStyle = "#fde047";
        ctx.lineWidth = 2.6;
        ctx.stroke();
        ctx.restore();
      } else if (sc.peril === "wildfire" && sc.corridors?.length) {
        for (const c of sc.corridors) {
          const [sx, sy] = toScr(proj(c.lon, c.lat));
          const radPx = milesToScreenRadius(c.lat, c.lon, c.radiusMi * (0.9 + 0.15 * stressMult), toScr);
          const grad = ctx.createRadialGradient(sx, sy, 2, sx, sy, radPx);
          grad.addColorStop(0, "rgba(239, 68, 68, 0.52)");
          grad.addColorStop(0.55, "rgba(249, 115, 22, 0.24)");
          grad.addColorStop(1, "rgba(249, 115, 22, 0)");
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(sx, sy, radPx, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (sc.peril === "flood") {
        if (sc.riverTrack?.length) {
          const scrPts = sc.riverTrack.map((p) => {
            const [sx, sy] = toScr(proj(p.lon, p.lat));
            return {
              sx,
              sy,
              rPx: milesToScreenRadius(p.lat, p.lon, p.halfWidthMi * (0.9 + 0.15 * stressMult), toScr),
            };
          });
          ctx.save();
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          ctx.beginPath();
          scrPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
          ctx.strokeStyle = "rgba(37, 99, 235, 0.26)";
          ctx.lineWidth = Math.max(22, (scrPts[0]?.rPx || 24) * 1.45);
          ctx.stroke();

          ctx.beginPath();
          scrPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
          ctx.strokeStyle = "rgba(56, 189, 248, 0.72)";
          ctx.lineWidth = 3;
          ctx.stroke();
          ctx.restore();
        }
        for (const z of sc.zones || []) {
          const [sx, sy] = toScr(proj(z.lon, z.lat));
          const radPx = milesToScreenRadius(z.lat, z.lon, z.radiusMi * (0.9 + 0.15 * stressMult), toScr);
          const grad = ctx.createRadialGradient(sx, sy, 2, sx, sy, radPx);
          grad.addColorStop(0, "rgba(14, 165, 233, 0.45)");
          grad.addColorStop(0.6, "rgba(37, 99, 235, 0.22)");
          grad.addColorStop(1, "rgba(37, 99, 235, 0)");
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(sx, sy, radPx, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (sc.peril === "scs") {
        for (const trk of sc.tracks || []) {
          const scrPts = trk.map((p) => {
            const [sx, sy] = toScr(proj(p.lon, p.lat));
            return {
              sx,
              sy,
              rPx: milesToScreenRadius(p.lat, p.lon, p.widthMi * (0.9 + 0.12 * stressMult), toScr),
            };
          });
          ctx.save();
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          ctx.beginPath();
          scrPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
          ctx.strokeStyle = sc.subType === "tornado" ? "rgba(249, 115, 22, 0.26)" : "rgba(234, 179, 8, 0.24)";
          ctx.lineWidth = Math.max(18, (scrPts[0]?.rPx || 24) * 1.5);
          ctx.stroke();

          ctx.beginPath();
          scrPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
          ctx.strokeStyle = sc.subType === "tornado" ? "#fb7185" : "#facc15";
          ctx.lineWidth = 2.4;
          ctx.stroke();
          ctx.restore();
        }
        for (const hc of sc.hailCores || []) {
          const [sx, sy] = toScr(proj(hc.lon, hc.lat));
          const radPx = milesToScreenRadius(hc.lat, hc.lon, hc.radiusMi * (0.9 + 0.12 * stressMult), toScr);
          const grad = ctx.createRadialGradient(sx, sy, 2, sx, sy, radPx);
          grad.addColorStop(0, "rgba(192, 132, 252, 0.50)");
          grad.addColorStop(0.55, "rgba(234, 179, 8, 0.24)");
          grad.addColorStop(1, "rgba(234, 179, 8, 0)");
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(sx, sy, radPx, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (sc.id === "custom_preview__draft" && sc.customDraft) {
        const d = sc.customDraft;
        const pins = [{ lbl: "S", lat: d.startLat, lon: d.startLon, col: "#38bdf8" }];
        if (d.hasEnd) pins.push({ lbl: "E", lat: d.endLat, lon: d.endLon, col: "#a855f7" });
        for (const pin of pins) {
          const pt = proj(pin.lon, pin.lat);
          if (!pt) continue;
          const [sx, sy] = toScr(pt);
          ctx.beginPath();
          ctx.arc(sx, sy, 9, 0, Math.PI * 2);
          ctx.fillStyle = pin.col;
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = "#ffffff";
          ctx.stroke();
          ctx.fillStyle = "#0f172a";
          ctx.font = "800 9.5px system-ui, -apple-system, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(pin.lbl, sx, sy + 0.5);
        }
      }

      // Overlay SOV locations
      for (const r of currentSim.results || []) {
        if (!Number.isFinite(r.lat) || !Number.isFinite(r.lon)) continue;
        const stAbbr = r.state === "Alaska" ? "AK" : (r.state === "Hawaii" ? "HI" : "");
        const pt = proj(r.lon, r.lat, stAbbr);
        if (!pt) continue;
        const [sx, sy] = toScr(pt);
        const col = r.mdr >= 0.25
          ? "#ef4444"
          : r.mdr >= 0.08
            ? "#f97316"
            : r.mdr > 0.005
              ? "#eab308"
              : "#10b981";
        const rad = r.grossLoss > 0 ? Math.max(6, Math.min(13, 5.5 + r.mdr * 25)) : 4.5;

        ctx.beginPath();
        ctx.arc(sx, sy, rad, 0, Math.PI * 2);
        ctx.fillStyle = col;
        ctx.fill();
        ctx.lineWidth = 1.8;
        ctx.strokeStyle = dark ? "#0f172a" : "#ffffff";
        ctx.stroke();

        if (r.grossLoss > 0) {
          const shortName = String(r.name || "").split(" County")[0].split(" Parish")[0].split(" Borough")[0];
          const lbl = `${shortName} (${(r.mdr * 100).toFixed(1)}%)`;
          ctx.font = "700 10.5px system-ui, -apple-system, sans-serif";
          const tw = ctx.measureText(lbl).width;
          const bx = Math.max(6, Math.min(w - tw - 16, sx - (tw + 10) / 2));
          const by = sy < 28 ? sy + rad + 4 : sy - rad - 21;
          ctx.fillStyle = dark ? "rgba(15, 23, 42, 0.88)" : "rgba(255, 255, 255, 0.92)";
          ctx.strokeStyle = col;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(bx, by, tw + 10, 17, 5);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = dark ? "#f8fafc" : "#0f172a";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(lbl, bx + (tw + 10) / 2, by + 9);
        }
      }
    }

    ctx.restore();
  }

  return {
    loadStates,
    setScenarioResult(sim, stressPct) {
      const nextId = sim?.scenario?.id || null;
      if (nextId !== lastScenarioId) {
        lastScenarioId = nextId;
        zoomScale = 1;
        panX = 0;
        panY = 0;
      }
      currentSim = sim;
      currentStressPct = stressPct || 0;
      draw();
    },
    setViewMode(mode) {
      viewMode = mode === "us" ? "us" : "fit";
      zoomScale = 1;
      panX = 0;
      panY = 0;
      draw();
    },
    zoomBy(factor) {
      zoomAroundPoint(factor);
    },
    setPickMode(mode) {
      pickMode = mode === "start" || mode === "end" ? mode : null;
      const canvas = getCanvas();
      canvas?.classList.toggle("is-picking", Boolean(pickMode));
    },
    onMapPick(cb) {
      pickHandler = cb;
    },
    redraw: draw,
  };
}
