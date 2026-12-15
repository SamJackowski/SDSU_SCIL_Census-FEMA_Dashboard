import { iconSvg } from "./icons.js";

/**
 * Searchable Methodology & Data Dictionary Modal (? Info Drawer)
 * - Fetches and parses VARIABLE_DICTIONARY.md
 * - Merges live variable labels & metadata overrides from the dashboard runtime
 * - Documents the Homeowners, Flood (NFIP/CRS), and Reinsurance pricing formulas
 */

export function createMethodologyModal({ escapeHtml, getLabels, getMetadataOverrides, getVariableMetadata, getActiveVariable, canNavigateToVariable, onSelectVariable }) {
  const MODAL_ID = "methodologyModalBackdrop";
  let cachedDictEntries = null;
  let activeTab = "dictionary";
  let activeCategory = "all";
  let searchQuery = "";

  function classifyCategory(sectionTitle, varCode) {
    const sec = String(sectionTitle || "").toLowerCase();
    const code = String(varCode || "").toLowerCase();
    if (code.startsWith("ca_wf_") || code.startsWith("camp_fire_")) return "Wildfires";
    if (sec.includes("insurance") || sec.includes("agricultural") || code.includes("agriculture") || code.startsWith("ag_") || code.includes("homeowners")) {
      return "Insurance & Ag";
    }
    if (sec.includes("census") && !sec.includes("fema")) return "Census";
    if (code.startsWith("fema_") || sec.includes("fema") || sec.includes("overall risk") || ["flood", "wildfire", "hurricane", "earthquake", "tornado", "hail", "strong wind", "drought", "heat wave"].includes(sec)) {
      return "FEMA NRI";
    }
    if (sec.includes("event") || code.includes("_nfip_") || code.startsWith("el_nino") || code.startsWith("usgs_eq_") || /^(average_payment_per_claim|building_payments|contents_payments|compliance_payments|nfip_|total_claim_payments)$/.test(code)) {
      return "Hazard Events";
    }
    if (sec.includes("global") || /^(wb_|ndgain_|emdat_|wri_|inform_|cereal_yield_)/.test(code)) {
      return "Global Risk";
    }
    return "Other";
  }

  const CENSUS_ACS_TABLES = {
    total_population: { table: "B01003", label: "ACS Table B01003" },
    median_age: { table: "B01002", label: "ACS Table B01002" },
    population_under_18: { table: "B01001", label: "ACS Table B01001" },
    pct_under_18: { table: "B01001", label: "ACS Table B01001" },
    population_65_plus: { table: "B01001", label: "ACS Table B01001" },
    pct_65_plus: { table: "B01001", label: "ACS Table B01001" },
    employment_rate: { table: "B23025", label: "ACS Table B23025" },
    emp_pop_ratio: { table: "B23025", label: "ACS Table B23025" },
    labor_force_participation: { table: "B23025", label: "ACS Table B23025" },
    unemployment_rate: { table: "B23025", label: "ACS Table B23025" },
    median_household_income: { table: "B19013", label: "ACS Table B19013" },
    per_capita_income: { table: "B19301", label: "ACS Table B19301" },
    poverty_rate: { table: "B17001", label: "ACS Table B17001" },
    gini_index: { table: "B19083", label: "ACS Table B19083" },
    pct_less_than_hs: { table: "B15003", label: "ACS Table B15003" },
    pct_hs_grad: { table: "B15003", label: "ACS Table B15003" },
    pct_bachelors_plus: { table: "B15003", label: "ACS Table B15003" },
    median_home_value: { table: "B25077", label: "ACS Table B25077" },
    median_gross_rent: { table: "B25064", label: "ACS Table B25064" },
    median_year_built: { table: "B25035", label: "ACS Table B25035" },
    median_homeowners_insurance: { table: "B25141", label: "ACS Table B25141" },
    vacancy_rate: { table: "B25002", label: "ACS Table B25002" },
    homeownership_rate: { table: "B25003", label: "ACS Table B25003" },
    renter_occupancy_rate: { table: "B25003", label: "ACS Table B25003" },
    pct_no_vehicle: { table: "B08201", label: "ACS Table B08201" },
  };

  const WB_INDICATORS = {
    wb_gdp_per_capita: { id: "NY.GDP.PCAP.CD", label: "World Bank NY.GDP.PCAP.CD" },
    wb_electricity_access: { id: "EG.ELC.ACCS.ZS", label: "World Bank EG.ELC.ACCS.ZS" },
    wb_safely_managed_water: { id: "SH.H2O.SMDW.ZS", label: "World Bank SH.H2O.SMDW.ZS" },
    wb_fertilizer_use: { id: "AG.CON.FERT.ZS", label: "World Bank AG.CON.FERT.ZS" },
  };

  function resolveSourceLink(item) {
    const code = String(item?.code || "").toLowerCase();
    const src = String(item?.source || "").toLowerCase();

    if (CENSUS_ACS_TABLES[code]) {
      const t = CENSUS_ACS_TABLES[code];
      return {
        url: `https://data.census.gov/table/ACSDT5Y2023.${t.table}`,
        label: `Open ${t.label} ↗`,
      };
    }
    if (WB_INDICATORS[code]) {
      const w = WB_INDICATORS[code];
      return {
        url: `https://data.worldbank.org/indicator/${w.id}`,
        label: `Open ${w.label} ↗`,
      };
    }
    if (code.startsWith("ca_wf_") || code.startsWith("camp_fire_")) {
      return { url: "https://www.fire.ca.gov/incidents", label: "CAL FIRE Incidents ↗" };
    }
    if (code.startsWith("usgs_eq_") || src.includes("usgs")) {
      return { url: "https://earthquake.usgs.gov/earthquakes/search/", label: "USGS Earthquake Catalog ↗" };
    }
    if (src.includes("community rating system") || code.includes("crs")) {
      return { url: "https://www.fema.gov/floodplain-management/community-rating-system", label: "FEMA CRS Program ↗" };
    }
    if (code.includes("nfip") || src.includes("nfip") || src.includes("openfema")) {
      return { url: "https://www.fema.gov/openfema-data-page/fima-nfip-redacted-claims-v2", label: "OpenFEMA NFIP Claims ↗" };
    }
    if (src.includes("usda") || src.includes("rma") || src.includes("nass") || code.startsWith("ag_")) {
      return { url: "https://www.rma.usda.gov/tools-reports/summary-of-business", label: "USDA RMA Summary of Business ↗" };
    }
    if (code.startsWith("fema_") || src.includes("national risk index") || src.includes("nri")) {
      return { url: "https://hazards.fema.gov/nri/data-resources", label: "FEMA NRI Data ↗" };
    }
    if (src.includes("noaa ncei") || src.includes("storm events")) {
      return { url: "https://www.ncei.noaa.gov/stormevents/", label: "NOAA Storm Events ↗" };
    }
    if (src.includes("inform") || code.startsWith("inform_")) {
      return { url: "https://drmkc.jrc.ec.europa.eu/inform-index", label: "INFORM Risk Index ↗" };
    }
    if (src.includes("nd-gain") || code.startsWith("ndgain_")) {
      return { url: "https://gain.nd.edu/our-work/country-index/", label: "ND-GAIN Country Index ↗" };
    }
    if (src.includes("aqueduct") || code.startsWith("wri_")) {
      return { url: "https://www.wri.org/aqueduct", label: "WRI Aqueduct 4.0 ↗" };
    }
    if (src.includes("em-dat") || code.startsWith("emdat_")) {
      return { url: "https://www.emdat.be/", label: "CRED EM-DAT ↗" };
    }
    if (src.includes("fao") || code.startsWith("cereal_yield_")) {
      return { url: "https://www.fao.org/faostat/en/#data/QCL", label: "FAOSTAT Crops ↗" };
    }
    if (src.includes("naic") || src.includes("state insurance department")) {
      return { url: "https://content.naic.org/research-and-data", label: "NAIC Data & Reports ↗" };
    }
    if (src.includes("acs") || src.includes("census")) {
      return { url: "https://data.census.gov/", label: "Census Data Portal ↗" };
    }
    return null;
  }

  function parseVariableDictionaryMarkdown(mdText, runtimeLabels = {}, resolveMeta = null) {
    const entries = [];
    const lines = String(mdText || "").split(/\r?\n/);
    let currentH1 = "General";
    let currentH2 = "";
    let currentEntry = null;
    let sectionBullets = [];
    let sectionNotes = [];

    const cleanMd = (str) => String(str || "").replace(/\\([$_*])/g, "$1").trim();

    const flushBullets = () => {
      if (!sectionBullets.length) return;
      const sharedDef = cleanMd(sectionNotes.join(" "));
      for (const code of sectionBullets) {
        const meta = typeof resolveMeta === "function" ? (resolveMeta(code) || {}) : {};
        entries.push({
          title: runtimeLabels[code] || code.replaceAll("_", " "),
          section: currentH1,
          subsection: "",
          code,
          dashboardLabel: runtimeLabels[code] || "",
          definition: meta.definition || sharedDef || `${currentH1} hazard metric from FEMA National Risk Index.`,
          unit: meta.unit || "",
          source: meta.source || "FEMA National Risk Index (NRI)",
          interpretation: meta.interpretation || "",
          category: classifyCategory(currentH1, code),
        });
      }
      sectionBullets = [];
      sectionNotes = [];
    };

    const flush = () => {
      if (currentEntry && (currentEntry.code || currentEntry.definition)) {
        if (!currentEntry.code) {
          currentEntry.code = currentEntry.title.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
        }
        const meta = typeof resolveMeta === "function" ? (resolveMeta(currentEntry.code) || {}) : {};
        currentEntry.title = cleanMd(currentEntry.title);
        currentEntry.definition = cleanMd(currentEntry.definition) || meta.definition || "";
        currentEntry.unit = cleanMd(currentEntry.unit) || meta.unit || "";
        currentEntry.source = cleanMd(currentEntry.source) || meta.source || "";
        currentEntry.interpretation = cleanMd(currentEntry.interpretation) || meta.interpretation || "";
        currentEntry.category = classifyCategory(
          `${currentEntry.section} ${currentEntry.subsection || ""}`,
          currentEntry.code
        );
        entries.push(currentEntry);
      }
      currentEntry = null;
    };

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (line.startsWith("# ") && !line.startsWith("## ")) {
        flush();
        flushBullets();
        currentH2 = "";
        const heading = line.slice(2).trim();
        if (heading !== "Variable Dictionary" && heading !== "Interpretation Notes") {
          currentH1 = heading;
        }
        continue;
      }
      if (line.startsWith("## ") && !line.startsWith("### ")) {
        flush();
        flushBullets();
        currentH2 = line.slice(3).trim();
        currentEntry = {
          title: currentH2,
          section: currentH1,
          subsection: "",
          code: "",
          dashboardLabel: "",
          definition: "",
          unit: "",
          source: "",
          interpretation: "",
        };
        continue;
      }
      if (line.startsWith("### ")) {
        flush();
        flushBullets();
        currentEntry = {
          title: line.slice(4).trim(),
          section: currentH1,
          subsection: currentH2,
          code: "",
          dashboardLabel: "",
          definition: "",
          unit: "",
          source: "",
          interpretation: "",
        };
        continue;
      }

      if (!currentEntry) {
        const bulletMatch = line.match(/^-\s+`([a-z0-9_]+)`/i);
        if (bulletMatch) {
          sectionBullets.push(bulletMatch[1]);
          continue;
        }
        if (sectionBullets.length && line && line !== "---" && !line.startsWith("**Dashboard") && !line.startsWith("- ")) {
          sectionNotes.push(line.replace(/^\*\*Definition(?:\s*&\s*Methodology)?:\*\*\s*/i, ""));
        }
        continue;
      }

      if (line.startsWith("**Variable:**")) {
        currentEntry.code = line.replace("**Variable:**", "").replaceAll("`", "").trim();
      } else if (line.startsWith("**Metric:**")) {
        currentEntry.code = line.replace("**Metric:**", "").replaceAll("`", "").trim();
      } else if (line.startsWith("**Dashboard Label:**") || line.startsWith("**Card Label:**")) {
        currentEntry.dashboardLabel = line.replace(/\*\*(Dashboard|Card) Label:\*\*/, "").replaceAll("`", "").trim();
      } else if (line.startsWith("**Definition:**")) {
        currentEntry.definition = line.replace("**Definition:**", "").trim();
      } else if (line.startsWith("**Unit:**")) {
        currentEntry.unit = line.replace("**Unit:**", "").trim();
      } else if (line.startsWith("**Source:**")) {
        currentEntry.source = line.replace("**Source:**", "").trim();
      } else if (line.startsWith("**Interpretation:**")) {
        currentEntry.interpretation = line.replace("**Interpretation:**", "").trim();
      } else if (
        currentEntry.code &&
        !currentEntry.definition &&
        line &&
        line !== "---" &&
        !line.startsWith("**") &&
        !line.startsWith("$$")
      ) {
        currentEntry.definition = line;
      }
    }
    flush();
    flushBullets();
    return entries;
  }

  async function loadDictionaryEntries() {
    if (cachedDictEntries) return cachedDictEntries;

    const runtimeLabels = typeof getLabels === "function" ? (getLabels() || {}) : {};
    const runtimeMeta = typeof getMetadataOverrides === "function" ? (getMetadataOverrides() || {}) : {};
    const resolveMeta = (code) =>
      typeof getVariableMetadata === "function"
        ? (getVariableMetadata(code) || {})
        : (runtimeMeta[code] || {});

    let parsed = [];
    try {
      const resp = await fetch("VARIABLE_DICTIONARY.md?v=" + Date.now());
      if (resp.ok) {
        const mdText = await resp.text();
        parsed = parseVariableDictionaryMarkdown(mdText, runtimeLabels, resolveMeta);
      }
    } catch (err) {
      console.warn("Could not fetch VARIABLE_DICTIONARY.md:", err);
    }

    const seen = new Set(parsed.map((e) => e.code));

    // Append all runtime variables not explicitly listed in VARIABLE_DICTIONARY.md
    // (FEMA hazard EAL/frequency/score metrics, California Wildfires, Live USGS Earthquakes, Ag metrics)
    for (const [code, label] of Object.entries(runtimeLabels)) {
      if (seen.has(code)) continue;
      if (code.includes("_nfip_")) continue; // Template NFIP cards already cover per-event NFIP metrics cleanly
      const meta = resolveMeta(code);
      if (!meta.definition && !code.startsWith("ca_wf_") && !code.startsWith("usgs_eq_") && !code.startsWith("fema_")) continue;
      seen.add(code);
      parsed.push({
        title: label,
        section: code.startsWith("ca_wf_") ? "California Wildfires" : (code.startsWith("fema_") ? "FEMA National Risk Index" : "Dashboard Metrics"),
        category: classifyCategory("", code),
        code,
        definition: meta.definition || label,
        unit: meta.unit || "",
        source: meta.source || "Dashboard Data Pipeline",
        interpretation: meta.interpretation || "",
      });
    }

    cachedDictEntries = parsed;
    return cachedDictEntries;
  }

  function renderFormulasContent() {
    return `
      <div class="meth-formulas-grid">
        <section class="meth-formula-card">
          <h4>1. Private Homeowners Pricing &amp; ACS De-Biasing</h4>
          <p class="meth-formula-lead">Ground-truth premiums anchor to <strong>Census ACS Table B25141</strong> (median annual homeowners insurance for mortgaged homes), mathematically de-biased into a neutral <code>1.0x</code> Clean Base Rate before applying property-specific rating factors.</p>
          <div class="meth-code-block">
            <div><code>&phi;_total = clamp(&phi;_type &times; &phi;_vintage &times; &phi;_underwriting, 0.45, 1.60)</code></div>
            <div><code>&phi;_type = (1 - c) + 0.28c</code> <span class="meth-muted">(c = 0.35 Coastal/&ge;$650k, 0.03 Rural/&lt;$200k, 0.12 Suburban)</span></div>
            <div><code>&phi;_underwriting = 0.94 (deductible) &times; 1.025 (claims) &times; 0.97 (mitigation) &approx; 0.9346</code></div>
            <div><code>Clean_SFH_Base = ACS_B25141 / &phi;_total</code> &nbsp;|&nbsp; <code>Clean_Condo_HO6 = Clean_SFH_Base &times; 0.28</code></div>
            <div><code>Annual_Premium = Base &times; (User_RCV / Tract_RCV) &times; Vintage &times; Claims &times; Deductible &times; ISO_PPC &times; Mitigation</code></div>
          </div>
          <ul class="meth-bullet-list">
            <li><strong>Structural RCV vs. Land Lot Share:</strong> Coastal/Metro (&ge;$650k or high-cost state &ge;$475k) covers <code>65%</code> RCV (35% land); Standard Suburban covers <code>80%</code> RCV; Low-Cost/Rural (&lt;$200k) uses <code>125%</code> rebuild-to-value; Condo HO-6 walls-in covers <code>22%</code> with a <code>0.90x</code> modifier.</li>
            <li><strong>FEMA NRI Fallback:</strong> When ACS B25141 is unavailable, rate uses state baseline (<code>$3.30–$9.80 per $1k</code> RCV) &times; catastrophe hazard factor (<code>0.72x</code> for score &lt;25 up to <code>2.40x</code> for score &ge;80).</li>
            <li><strong>Building Vintage Multipliers:</strong> Pre-1970 <code>1.22x</code>, 1970–79 <code>1.16x</code>, 1980–94 <code>1.05x</code>, 1995–2001 <code>1.00x</code>, 2002–12 <code>0.92x</code>, Post-2012 <code>0.86x</code>.</li>
            <li><strong>Deductibles, Claims &amp; Retrofits:</strong> <code>$2,500</code> ded <code>0.92x</code>, <code>$5,000</code> ded <code>0.84x</code>; 0 claims <code>0.90x</code> credit; 1 / 2+ claims surcharge: Water <code>+35%/+110%</code>, Fire <code>+30%/+90%</code>, Wind <code>+18%/+60%</code>. Fortified Roof <code>-20%</code>, Defensible Space <code>-12%</code>.</li>
          </ul>
        </section>

        <section class="meth-formula-card">
          <h4>2. FEMA NFIP Flood Pricing &amp; CRS Community Discounts</h4>
          <p class="meth-formula-lead">Flood insurance rates map FEMA NRI inland &amp; coastal peril scores and loss-cost rates onto NFIP Risk Rating 2.0 zone tiers, capped at the <code>$250,000</code> NFIP residential building limit.</p>
          <div class="meth-code-block">
            <div><code>Flood_Base = BaseRate_Zone &times; (0.60 + 0.40 &times; min(Valuation, $250k) / $250k) &times; (Condo ? 0.45 : 1.0)</code></div>
            <div><code>NFIP_Premium = Flood_Base &times; (1 - CRS_Discount) &times; Flood_Claim_Mult &times; Flood_Ded_Factor &times; Mit_Flood + Policy_Fee</code></div>
          </div>
          <ul class="meth-bullet-list">
            <li><strong>Flood Zone Base Tiers:</strong> Zone X Minimal <code>$560</code>, Low-Mod <code>$720</code>, Zone X Shaded (500-Yr) <code>$920</code>, Zone A/AE (100-Yr SFHA) <code>$1,420</code>, Severe Zone AE <code>$1,850</code>, Zone V/VE Coastal Surge <code>$2,650</code> (+ <code>$75</code> SFH / <code>$45</code> Condo policy fee).</li>
            <li><strong>FEMA CRS Discount Rules:</strong> Special Flood Hazard Areas scale <code>(10 - CRS_Class) &times; 5%</code> (up to <code>45%</code> for Class 1). Non-SFHA Zone X caps at <code>10%</code> (Classes 1–6) or <code>5%</code> (Classes 7–9).</li>
            <li><strong>Flood Claims &amp; Mitigation:</strong> 1 flood claim <code>+25%</code>, 2+ claims <code>+65%</code>; <code>$2,500</code> ded <code>0.95x</code>, <code>$5,000</code> <code>0.88x</code>; Certified Vents / Elevation <code>-25%</code>.</li>
          </ul>
        </section>

        <section class="meth-formula-card">
          <h4>3. Reinsurance &amp; Catastrophe Capital Stack</h4>
          <p class="meth-formula-lead">Decomposes the gross annual homeowners premium into <strong>Ground-Up Expected Loss</strong>, <strong>Catastrophe Reinsurance Cost</strong>, and <strong>Carrier Expenses</strong>.</p>
          <div class="meth-code-block">
            <div><code>catHazardSensitivity = (effectiveHazardScore - 50) / 100</code></div>
            <div><code>reinsShare = clamp(baseReinsRate + catHazardSensitivity &times; 0.12 + peakBonus, 0.10, 0.48)</code></div>
            <div><code>expenseShare = 0.18 (18%)</code> &nbsp;|&nbsp; <code>groundUpShare = max(0.34, 1.0 - reinsShare - 0.18)</code></div>
          </div>
          <ul class="meth-bullet-list">
            <li><strong>Regional Reinsurance Tiers (<code>baseReinsRate</code>):</strong> Tier 1 Extreme Coastal/Hurricane (FL, LA) <code>38%</code>; Tier 2 High Wind &amp; Wildfire (TX, CA, OK, CO, MS, AL, SC, NC) <code>28%</code>; Tier 3 Moderate Catastrophe (GA, TN, MO, KS, AR, VA, NY, NJ, CT, MA, WA, OR) <code>20%</code>; Tier 4 Low-Hazard <code>14%</code>.</li>
            <li><strong>Peak Surge / Wildfire Trigger:</strong> Adds <code>+4%</code> when Coastal Surge is active or Wildfire Score &ge; <code>70</code> alongside Composite Hazard Score &ge; <code>70</code>.</li>
            <li><strong>Pure Loss Cost Rates (Structural &amp; Crop):</strong> Computed as <code>(Expected Annual Loss / Exposure) &times; 1,000</code> (displayed in <code>$ per $1,000</code> insured value).</li>
          </ul>
        </section>
      </div>
    `;
  }

  function renderLiveRiskContent() {
    return `
      <div class="meth-formulas-grid">
        <section class="meth-formula-card">
          <h4>Live Hazard Feeds (Zero-Key Public APIs)</h4>
          <ul class="meth-bullet-list">
            <li><strong>${iconSvg("storm", 14)}Live NWS Weather Alerts:</strong> Active watches, warnings, and advisories from <code>api.weather.gov/alerts/active</code>, mapping polygon warnings and SAME county FIPS zones (cached 3 min).</li>
            <li><strong>${iconSvg("waves", 14)}Flood Gauges (NOAA NWPS):</strong> River gauges currently at <em>Action</em>, <em>Minor</em>, <em>Moderate</em>, or <em>Major</em> flood stage from NOAA Weather Service <code>riv_gauges</code>.</li>
            <li><strong>${iconSvg("fire", 14)}Active Wildfires (NIFC WFIGS):</strong> Interagency wildfire perimeter polygons and current incident origin markers from National Interagency Fire Center ArcGIS feeds.</li>
            <li><strong>${iconSvg("quake", 14)}Earthquakes M2.5+ (7 Days, USGS):</strong> Past-week global M2.5+ epicenters scaled by magnitude and depth from USGS GeoJSON feeds.</li>
            <li><strong>${iconSvg("tornado", 14)}SPC Storm Reports (48h):</strong> Verified Tornado, Damaging Wind, and Large Hail observer reports from NOAA Storm Prediction Center daily CSVs.</li>
            <li><strong>${iconSvg("wind", 14)}Smoke Plumes (NOAA NDGD):</strong> Active-hour surface smoke forecast polygons (&ge; 3 &micro;g/m&sup3;).</li>
          </ul>
        </section>

        <section class="meth-formula-card">
          <h4>California Wildfire Claims &amp; Geographic Crosswalks</h4>
          <ul class="meth-bullet-list">
            <li><strong>CDI Residential Claims &amp; Non-Renewals (2018–2023):</strong> Private residential catastrophic and non-catastrophic fire &amp; smoke claims, incurred losses (Coverage A + C), FAIR Plan exposure shares, and voluntary-market non-renewals from the California Department of Insurance.</li>
            <li><strong>2025 LA Wildfires (Palisades &amp; Eaton):</strong> Separated from OpenFEMA Disaster <code>DR-4856</code> Housing Assistance Owners &amp; Renters records by Westside/Malibu vs. Altadena/Pasadena ZIP clusters.</li>
            <li><strong>ZCTA-to-Tract Allocation:</strong> 2018 events allocate ZIP claims to <code>2010</code> Census Tracts using official Census housing-unit shares (<code>ZHUPCT</code>); 2020–2025 events allocate to <code>2020</code> Census Tracts using population-weighted land overlap. Tracts with zero event claims are omitted and shaded gray (<code>#94a3b8</code>).</li>
          </ul>
        </section>
      </div>
    `;
  }

  function ensureModalDom() {
    let backdrop = document.getElementById(MODAL_ID);
    if (backdrop) return backdrop;

    backdrop = document.createElement("div");
    backdrop.id = MODAL_ID;
    backdrop.className = "risk-card-backdrop meth-modal-backdrop hidden";
    backdrop.setAttribute("hidden", "");
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");
    backdrop.setAttribute("aria-labelledby", "methModalTitle");
    backdrop.innerHTML = `
      <div class="risk-card-modal meth-modal">
        <div class="meth-modal-header">
          <div class="meth-modal-title-wrap">
            <span class="meth-modal-icon" aria-hidden="true">?</span>
            <div>
              <h3 id="methModalTitle">Methodology &amp; Data Dictionary</h3>
              <p class="meth-modal-sub">Searchable variable definitions, actuarial insurance pricing, and reinsurance formulas</p>
            </div>
          </div>
          <button type="button" id="methCloseBtn" class="export-close-btn" aria-label="Close methodology modal">&times;</button>
        </div>

        <div class="meth-tabs" role="tablist">
          <button type="button" class="meth-tab active" data-meth-tab="dictionary" role="tab" aria-selected="true">Data Dictionary</button>
          <button type="button" class="meth-tab" data-meth-tab="formulas" role="tab" aria-selected="false">Insurance &amp; Reinsurance Formulas</button>
          <button type="button" class="meth-tab" data-meth-tab="wildfires" role="tab" aria-selected="false">Wildfires &amp; Live Feeds</button>
        </div>

        <div id="methSearchBar" class="meth-search-bar">
          <div class="meth-search-input-wrap">
            <input type="search" id="methSearchInput" class="meth-search-input" placeholder="Search variables, codes (e.g. fema_wildfire_eal), definitions, or sources..." autocomplete="off">
            <span id="methMatchCount" class="meth-match-count"></span>
          </div>
          <div id="methCategoryPills" class="meth-category-pills"></div>
        </div>

        <div id="methBody" class="meth-body"></div>
      </div>
    `;

    document.body.appendChild(backdrop);

    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) close();
    });
    backdrop.querySelector("#methCloseBtn")?.addEventListener("click", close);

    backdrop.querySelectorAll(".meth-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeTab = btn.dataset.methTab || "dictionary";
        backdrop.querySelectorAll(".meth-tab").forEach((b) => {
          const on = b === btn;
          b.classList.toggle("active", on);
          b.setAttribute("aria-selected", on ? "true" : "false");
        });
        renderBody();
      });
    });

    const searchInput = backdrop.querySelector("#methSearchInput");
    searchInput?.addEventListener("input", () => {
      searchQuery = searchInput.value.trim().toLowerCase();
      renderBody();
    });

    return backdrop;
  }

  function renderCategoryPills(entries) {
    const container = document.getElementById("methCategoryPills");
    if (!container) return;
    const counts = new Map();
    for (const e of entries) {
      counts.set(e.category, (counts.get(e.category) || 0) + 1);
    }
    const order = ["all", "Census", "FEMA NRI", "Wildfires", "Hazard Events", "Global Risk", "Insurance & Ag"];
    const pills = order.filter((c) => c === "all" || counts.has(c));
    container.innerHTML = pills
      .map((cat) => {
        const label = cat === "all" ? `All (${entries.length})` : `${cat} (${counts.get(cat)})`;
        const cls = activeCategory === cat ? "meth-pill active" : "meth-pill";
        return `<button type="button" class="${cls}" data-meth-cat="${escapeHtml(cat)}">${escapeHtml(label)}</button>`;
      })
      .join("");

    container.querySelectorAll("[data-meth-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeCategory = btn.dataset.methCat || "all";
        renderBody();
      });
    });
  }

  async function renderBody() {
    const bodyEl = document.getElementById("methBody");
    const searchBar = document.getElementById("methSearchBar");
    const countEl = document.getElementById("methMatchCount");
    if (!bodyEl) return;

    if (searchBar) {
      searchBar.classList.toggle("hidden", activeTab !== "dictionary");
    }

    if (activeTab === "formulas") {
      bodyEl.innerHTML = renderFormulasContent();
      return;
    }

    if (activeTab === "wildfires") {
      bodyEl.innerHTML = renderLiveRiskContent();
      return;
    }

    bodyEl.innerHTML = `<div class="meth-loading">Loading VARIABLE_DICTIONARY.md...</div>`;
    const entries = await loadDictionaryEntries();
    renderCategoryPills(entries);

    const activeVar = typeof getActiveVariable === "function" ? getActiveVariable() : "";
    const q = searchQuery;
    const filtered = entries.filter((e) => {
      if (activeCategory !== "all" && e.category !== activeCategory) return false;
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        e.code.toLowerCase().includes(q) ||
        e.definition.toLowerCase().includes(q) ||
        e.source.toLowerCase().includes(q) ||
        e.section.toLowerCase().includes(q)
      );
    });

    // Float currently active variable to top when no search query is entered
    const sorted = [...filtered].sort((a, b) => {
      if (!q && activeVar) {
        if (a.code === activeVar && b.code !== activeVar) return -1;
        if (b.code === activeVar && a.code !== activeVar) return 1;
      }
      return 0;
    });

    if (countEl) {
      countEl.textContent = `${sorted.length} variable${sorted.length === 1 ? "" : "s"}`;
    }

    if (!sorted.length) {
      bodyEl.innerHTML = `<div class="meth-empty">No matching variables found for "<strong>${escapeHtml(searchQuery)}</strong>". Try searching e.g. <code>wildfire</code>, <code>eal</code>, <code>income</code>, or <code>nfip</code>.</div>`;
      return;
    }

    bodyEl.innerHTML = `
      <div class="meth-dict-list">
        ${sorted
          .map((item) => {
            const isActive = activeVar && item.code === activeVar;
            const navMeta = typeof canNavigateToVariable === "function" ? canNavigateToVariable(item) : null;
            const clickable = Boolean(navMeta && typeof onSelectVariable === "function");
            const srcLink = resolveSourceLink(item);
            return `
              <article class="meth-dict-card${isActive ? " is-current-var" : ""}${clickable ? " is-clickable" : ""}"${clickable ? ` role="button" tabindex="0" data-open-var="${escapeHtml(item.code)}" title="Click to view on map"` : ""}>
                <div class="meth-dict-top">
                  <div class="meth-dict-title-row">
                    <h4>${escapeHtml(item.title)}</h4>
                    ${isActive ? '<span class="meth-current-badge">Active Variable</span>' : ""}
                  </div>
                  <div class="meth-dict-badges">
                    <span class="meth-cat-badge">${escapeHtml(item.category)}</span>
                    ${item.unit ? `<span class="meth-unit-badge">${escapeHtml(item.unit)}</span>` : ""}
                  </div>
                </div>
                <div class="meth-dict-code-row">
                  <div class="meth-dict-code"><code>${escapeHtml(item.code)}</code></div>
                  ${clickable ? `<span class="meth-open-hint">${escapeHtml(navMeta.hint || "Open on Map →")}</span>` : ""}
                </div>
                ${item.definition ? `<p class="meth-dict-def">${escapeHtml(item.definition)}</p>` : ""}
                ${item.interpretation ? `<p class="meth-dict-interp"><strong>Interpretation:</strong> ${escapeHtml(item.interpretation)}</p>` : ""}
                ${item.source || srcLink ? `
                  <div class="meth-dict-src">
                    ${item.source ? `<span><strong>Source:</strong> ${escapeHtml(item.source)}</span>` : ""}
                    ${srcLink ? `<a class="meth-src-link" href="${escapeHtml(srcLink.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(srcLink.label)}</a>` : ""}
                  </div>
                ` : ""}
              </article>
            `;
          })
          .join("")}
      </div>
    `;

    if (typeof onSelectVariable === "function") {
      const activateCard = (card) => {
        const code = card.dataset.openVar;
        if (!code) return;
        const matched = sorted.find((e) => e.code === code) || null;
        close();
        onSelectVariable(code, matched);
      };
      bodyEl.querySelectorAll(".meth-dict-card.is-clickable").forEach((card) => {
        card.addEventListener("click", (ev) => {
          if (ev.target.closest("a")) return;
          activateCard(card);
        });
        card.addEventListener("keydown", (ev) => {
          if (ev.target.closest("a")) return;
          if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            activateCard(card);
          }
        });
      });
    }
  }

  function open(initialTab = "dictionary", initialQuery = "") {
    const backdrop = ensureModalDom();
    if (initialTab) activeTab = initialTab;
    if (initialQuery) {
      searchQuery = initialQuery.toLowerCase();
      const input = backdrop.querySelector("#methSearchInput");
      if (input) input.value = initialQuery;
    }
    backdrop.querySelectorAll(".meth-tab").forEach((b) => {
      const on = b.dataset.methTab === activeTab;
      b.classList.toggle("active", on);
      b.setAttribute("aria-selected", on ? "true" : "false");
    });
    backdrop.classList.remove("hidden");
    backdrop.removeAttribute("hidden");
    renderBody();
    if (activeTab === "dictionary") {
      setTimeout(() => backdrop.querySelector("#methSearchInput")?.focus(), 40);
    }
  }

  function close() {
    const backdrop = document.getElementById(MODAL_ID);
    if (!backdrop) return;
    backdrop.classList.add("hidden");
    backdrop.setAttribute("hidden", "");
  }

  function isOpen() {
    const backdrop = document.getElementById(MODAL_ID);
    return Boolean(backdrop && !backdrop.classList.contains("hidden") && !backdrop.hasAttribute("hidden"));
  }

  function toggle(initialTab) {
    if (isOpen()) close();
    else open(initialTab);
  }

  return {
    open,
    close,
    isOpen,
    toggle,
  };
}
