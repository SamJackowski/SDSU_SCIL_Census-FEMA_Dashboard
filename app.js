import * as maplibregl from "https://cdn.jsdelivr.net/npm/maplibre-gl@6.14.0/+esm";

import { Protocol } from "https://cdn.jsdelivr.net/npm/pmtiles@4.5.0/+esm";

import centroid from "https://cdn.jsdelivr.net/npm/@turf/centroid@7.2.0/+esm";

import booleanPointInPolygon from "https://cdn.jsdelivr.net/npm/@turf/boolean-point-in-polygon@7.2.0/+esm";

import { parquetReadObjects } from "https://cdn.jsdelivr.net/npm/hyparquet@1.31.3/+esm";

import { createStatsExplorer } from "./stats-explorer.js";

import { createRiskCard } from "./risk-card.js";

import { createMapCompare } from "./compare-map.js";
import { createBivariateMap } from "./bivariate-map.js";
import { initMapExporter } from "./map-exporter.js";
import { createInfrastructureLayer } from "./infrastructure-layer.js";
import { createWeatherAlertsLayer } from "./weather-alerts.js";
import { createLiveHazardsLayer } from "./live-hazards.js";
import { createMethodologyModal } from "./methodology-modal.js";
import { createCatModelTab } from "./cat-model.js";
import { iconSvg } from "./icons.js";



const pmtilesProtocol = new Protocol();

maplibregl.addProtocol("pmtiles", pmtilesProtocol.tile);

window.mapboxgl = maplibregl;

const { default: MapboxDraw } = await import(

  "https://cdn.jsdelivr.net/npm/@mapbox/mapbox-gl-draw@1.5.0/+esm"

);

Object.assign(MapboxDraw.constants.classes, {

  CANVAS: "maplibregl-canvas",

  CONTROL_BASE: "maplibregl-ctrl",

  CONTROL_PREFIX: "maplibregl-ctrl-",

  CONTROL_GROUP: "maplibregl-ctrl-group",

  ATTRIBUTION: "maplibregl-ctrl-attrib",

});



function sanitizeDrawStyles(styles) {

  if (!Array.isArray(styles)) return styles;

  return styles.map((layer) => {

    if (layer?.paint && Array.isArray(layer.paint["line-dasharray"])) {

      const arr = layer.paint["line-dasharray"];

      const cleanArr = arr[0] === "literal" && Array.isArray(arr[1]) ? arr[1] : arr;

      return {

        ...layer,

        paint: {

          ...layer.paint,

          "line-dasharray": cleanArr.filter((n) => typeof n === "number"),

        },

      };

    }

    return layer;

  });

}



const US_TRACTS_PMTILES_URLS = {

  2010: new URL("data/tiles/us-tracts-2010.pmtiles", import.meta.url).href,

  2020: new URL("data/tiles/us-tracts.pmtiles", import.meta.url).href,

};



const GEOGRAPHY_CONFIG = {

  county: {

    label: "County",

    plural: "Counties",

    dataUrl: "data/acs_county_year_fema_flood_risk.parquet",

    geojsonUrl: "data/us_counties_geojson.json",

    featureIdKey: "id",

    geoidLength: 5,

  },

  state: {

    label: "State",

    plural: "States",

    dataUrl: "data/acs_state_year_fema_flood_risk.parquet",

    geojsonUrl: "data/us_states_geojson.json",

    featureIdKey: "properties.GEOID",

    geoidLength: 2,

  },

  tract: {

    label: "Census Tract",

    plural: "Census Tracts",

    dataUrl: (stateFips) => `data/by_state/acs_tract_year_fema_state_${stateFips}.parquet`,

    geojsonUrl: (stateFips) => `data/by_state/us_tracts_2022_state_${stateFips}.geojson`,

    featureIdKey: "properties.GEOID",

    geoidLength: 11,

  },

  global: {

    label: "Global",

    plural: "Countries",

    dataUrl: "data/fao_cereal_yield_by_country.parquet",

    geojsonUrl: "data/world_countries_geojson.json",

    featureIdKey: "id",

    geoidLength: 3,

  },

};



const TRACT_STATES = {

  "01": "Alabama", "02": "Alaska", "04": "Arizona", "05": "Arkansas", "06": "California", "08": "Colorado", "09": "Connecticut", "10": "Delaware", "11": "District of Columbia", "12": "Florida", "13": "Georgia", "15": "Hawaii", "16": "Idaho", "17": "Illinois", "18": "Indiana", "19": "Iowa", "20": "Kansas", "21": "Kentucky", "22": "Louisiana", "23": "Maine", "24": "Maryland", "25": "Massachusetts", "26": "Michigan", "27": "Minnesota", "28": "Mississippi", "29": "Missouri", "30": "Montana", "31": "Nebraska", "32": "Nevada", "33": "New Hampshire", "34": "New Jersey", "35": "New Mexico", "36": "New York", "37": "North Carolina", "38": "North Dakota", "39": "Ohio", "40": "Oklahoma", "41": "Oregon", "42": "Pennsylvania", "44": "Rhode Island", "45": "South Carolina", "46": "South Dakota", "47": "Tennessee", "48": "Texas", "49": "Utah", "50": "Vermont", "51": "Virginia", "53": "Washington", "54": "West Virginia", "55": "Wisconsin", "56": "Wyoming", "72": "Puerto Rico",

};



const HYPARQUET_URL = "https://cdn.jsdelivr.net/npm/hyparquet@1.31.3/+esm";

const EVENT_VARIABLE_SUFFIXES = [

  "claim_count",

  "claims_per_1000_residents",

  "total_claim_payments",

  "claim_payments_per_capita",

  "average_payment_per_claim",

  "building_payments",

  "contents_payments",

  "icc_payments",

];

const EVENT_CONFIGS = {

  sandy: { name: "Hurricane Sandy", year: 2012, states: ["New Jersey", "New York"], boundaryVintage: "2010", kind: "nfip" },

  matthew: { name: "Hurricane Matthew", year: 2016, states: ["Florida", "Georgia", "South Carolina", "North Carolina"], boundaryVintage: "2010", kind: "nfip" },

  harvey: { name: "Hurricane Harvey", year: 2017, states: ["Louisiana", "Texas"], boundaryVintage: "2010", kind: "nfip" },

  irma: { name: "Hurricane Irma", year: 2017, states: ["Florida", "Georgia", "South Carolina"], boundaryVintage: "2010", kind: "nfip" },

  maria: { name: "Hurricane Maria", year: 2017, states: ["Puerto Rico"], boundaryVintage: "2010", kind: "nfip" },

  florence: { name: "Hurricane Florence", year: 2018, states: ["North Carolina", "South Carolina"], boundaryVintage: "2010", kind: "nfip" },

  michael: { name: "Hurricane Michael", year: 2018, states: ["Florida"], boundaryVintage: "2010", kind: "nfip" },

  laura: { name: "Hurricane Laura", year: 2020, states: ["Louisiana", "Texas"], boundaryVintage: "2020", kind: "nfip" },

  ida: { name: "Hurricane Ida", year: 2021, states: ["Louisiana"], boundaryVintage: "2020", kind: "nfip" },

  ian: { name: "Hurricane Ian", year: 2022, states: ["Florida"], boundaryVintage: "2020", kind: "nfip" },

  louisiana_floods_2016: { name: "2016 Louisiana Floods", year: 2016, states: ["Louisiana"], boundaryVintage: "2010", kind: "nfip" },

  el_nino_2015_16: { name: "2015-16 El Niño", year: 2016, boundaryVintage: "2010", kind: "nfip", countyDataUrl: "data/events/el_nino_2015_16_damages_by_county.csv", extraVariables: ["total_damage", "property_damage", "crop_damage", "fema_ia_registrations", "fema_ia_ihp_amount", "oct_mar_precip", "oct_mar_precip_anomaly"] },

  el_nino_2023_24: { name: "2023-24 El Niño", year: 2024, boundaryVintage: "2020", kind: "nfip", countyDataUrl: "data/events/el_nino_2023_24_damages_by_county.csv", extraVariables: ["total_damage", "property_damage", "crop_damage", "fema_ia_registrations", "fema_ia_ihp_amount", "oct_mar_precip", "oct_mar_precip_anomaly"] },

  nationwide_nfip_policies_2023: { name: "Nationwide NFIP Policies (2023)", year: 2023, boundaryVintage: "2020", geography: "tract", dataUrl: "data/events/nationwide_nfip_policies_2023_by_tract.csv", variables: ["nfip_policy_count", "nfip_policies_per_1000"], initialVariable: "nfip_policy_count", states: Object.values(TRACT_STATES), initialStates: [] },

  usgs_earthquakes: {

    name: "Live Earthquakes (USGS)",

    year: new Date().getFullYear(),

    kind: "usgs_earthquake",

    geography: "county",

    variables: [

      "usgs_eq_count_month", "usgs_eq_count_week", "usgs_eq_count_day",

      "usgs_eq_max_mag_month", "usgs_eq_max_mag_week",

      "usgs_eq_avg_mag_month", "usgs_eq_avg_mag_week",

    ],

    initialVariable: "usgs_eq_count_month",

    states: Object.values(TRACT_STATES),

    initialStates: [],

  },

  ca_camp_2018: {

    name: "Camp Fire (2018)",

    year: 2018,

    states: ["California"],

    boundaryVintage: "2010",

    geography: "tract",

    kind: "ca_wildfire",

    prefix: "ca_wf_camp_2018_",

    dataUrl: "data/events/ca_camp_2018_by_tract.csv",

    hasNonRenewals: false,

    focusCounties: ["06007"],

    noDataLabel: "No wildfire claim data",

    loadingLabel: "CDI wildfire claims",

  },

  ca_woolsey_2018: {

    name: "Woolsey Fire (2018)",

    year: 2018,

    states: ["California"],

    boundaryVintage: "2010",

    geography: "tract",

    kind: "ca_wildfire",

    prefix: "ca_wf_woolsey_2018_",

    dataUrl: "data/events/ca_woolsey_2018_by_tract.csv",

    hasNonRenewals: false,

    focusCounties: ["06037", "06111"],

    noDataLabel: "No wildfire claim data",

    loadingLabel: "CDI wildfire claims",

  },

  ca_carr_2018: {

    name: "Carr Fire (2018)",

    year: 2018,

    states: ["California"],

    boundaryVintage: "2010",

    geography: "tract",

    kind: "ca_wildfire",

    prefix: "ca_wf_carr_2018_",

    dataUrl: "data/events/ca_carr_2018_by_tract.csv",

    hasNonRenewals: false,

    focusCounties: ["06089", "06105"],

    noDataLabel: "No wildfire claim data",

    loadingLabel: "CDI wildfire claims",

  },

  ca_mendocino_2018: {

    name: "Mendocino Complex (2018)",

    year: 2018,

    states: ["California"],

    boundaryVintage: "2010",

    geography: "tract",

    kind: "ca_wildfire",

    prefix: "ca_wf_mendocino_2018_",

    dataUrl: "data/events/ca_mendocino_2018_by_tract.csv",

    hasNonRenewals: false,

    focusCounties: ["06033", "06045", "06011", "06021"],

    noDataLabel: "No wildfire claim data",

    loadingLabel: "CDI wildfire claims",

  },

  ca_czu_2020: {

    name: "CZU Lightning Complex (2020)",

    year: 2020,

    states: ["California"],

    boundaryVintage: "2020",

    geography: "tract",

    kind: "ca_wildfire",

    prefix: "ca_wf_czu_2020_",

    dataUrl: "data/events/ca_czu_2020_by_tract.csv",

    hasNonRenewals: true,

    focusCounties: ["06087", "06081"],

    noDataLabel: "No wildfire claim data",

    loadingLabel: "CDI wildfire claims",

  },

  ca_lnu_glass_2020: {

    name: "LNU & Glass Fires (2020)",

    year: 2020,

    states: ["California"],

    boundaryVintage: "2020",

    geography: "tract",

    kind: "ca_wildfire",

    prefix: "ca_wf_lnu_2020_",

    dataUrl: "data/events/ca_lnu_glass_2020_by_tract.csv",

    hasNonRenewals: true,

    focusCounties: ["06055", "06097", "06095", "06113", "06033"],

    noDataLabel: "No wildfire claim data",

    loadingLabel: "CDI wildfire claims",

  },

  ca_north_complex_2020: {

    name: "North Complex Fire (2020)",

    year: 2020,

    states: ["California"],

    boundaryVintage: "2020",

    geography: "tract",

    kind: "ca_wildfire",

    prefix: "ca_wf_north_2020_",

    dataUrl: "data/events/ca_north_complex_2020_by_tract.csv",

    hasNonRenewals: true,

    focusCounties: ["06007", "06063", "06115"],

    noDataLabel: "No wildfire claim data",

    loadingLabel: "CDI wildfire claims",

  },

  ca_creek_2020: {

    name: "Creek Fire (2020)",

    year: 2020,

    states: ["California"],

    boundaryVintage: "2020",

    geography: "tract",

    kind: "ca_wildfire",

    prefix: "ca_wf_creek_2020_",

    dataUrl: "data/events/ca_creek_2020_by_tract.csv",

    hasNonRenewals: true,

    focusCounties: ["06019", "06039"],

    noDataLabel: "No wildfire claim data",

    loadingLabel: "CDI wildfire claims",

  },

  ca_caldor_2021: {

    name: "Caldor Fire (2021)",

    year: 2021,

    states: ["California"],

    boundaryVintage: "2020",

    geography: "tract",

    kind: "ca_wildfire",

    prefix: "ca_wf_caldor_2021_",

    dataUrl: "data/events/ca_caldor_2021_by_tract.csv",

    hasNonRenewals: true,

    focusCounties: ["06017", "06005", "06003"],

    noDataLabel: "No wildfire claim data",

    loadingLabel: "CDI wildfire claims",

  },

  ca_dixie_2021: {

    name: "Dixie Fire (2021)",

    year: 2021,

    states: ["California"],

    boundaryVintage: "2020",

    geography: "tract",

    kind: "ca_wildfire",

    prefix: "ca_wf_dixie_2021_",

    dataUrl: "data/events/ca_dixie_2021_by_tract.csv",

    hasNonRenewals: true,

    focusCounties: ["06063", "06035", "06007", "06103", "06089"],

    noDataLabel: "No wildfire claim data",

    loadingLabel: "CDI wildfire claims",

  },

  ca_palisades_2025: {

    name: "Palisades Fire (2025)",

    year: 2025,

    states: ["California"],

    boundaryVintage: "2020",

    geography: "tract",

    kind: "ca_wildfire_fema",

    prefix: "ca_wf_palisades_2025_",

    dataUrl: "data/events/ca_palisades_2025_by_tract.csv",

    focusBounds: [-118.92, 33.96, -118.39, 34.18],

    noDataLabel: "No FEMA IA claim data",

    loadingLabel: "OpenFEMA IA claims",

  },

  ca_eaton_2025: {

    name: "Eaton Fire (2025)",

    year: 2025,

    states: ["California"],

    boundaryVintage: "2020",

    geography: "tract",

    kind: "ca_wildfire_fema",

    prefix: "ca_wf_eaton_2025_",

    dataUrl: "data/events/ca_eaton_2025_by_tract.csv",

    focusBounds: [-118.30, 34.04, -117.95, 34.25],

    noDataLabel: "No FEMA IA claim data",

    loadingLabel: "OpenFEMA IA claims",

  },

  ca_wildfires_2018_2023: {

    name: "2018-2023 CA Wildfires Cumulative (CDI)",

    year: 2023,

    states: ["California"],

    boundaryVintage: "2020",

    geography: "tract",

    kind: "ca_wildfire",

    prefix: "ca_wf_cum_",

    dataUrl: "data/events/ca_wildfires_2018_2023_by_tract.csv",

    hasNonRenewals: true,

    defaultVar: "total_fire_smoke_losses",

    noDataLabel: "No wildfire claim data",

    loadingLabel: "CDI wildfire claims",

  },

};

const CA_WILDFIRE_CDI_SUFFIXES = [

  "cat_fire_losses",

  "cat_fire_claims",

  "cat_smoke_losses",

  "cat_smoke_claims",

  "total_fire_smoke_losses",

  "total_fire_smoke_claims",

  "claims_per_1000_residents",

  "loss_per_capita",

  "avg_loss_per_claim",

  "loss_ratio_pct",

  "earned_premium",

  "earned_exposure",

  "fair_plan_share_pct",

  "high_extreme_risk_pct",

];

const CA_WILDFIRE_NONRENEW_SUFFIXES = [

  "nonrenewed_policies",

  "nonrenewal_rate_pct",

];

const CA_WILDFIRE_FEMA_SUFFIXES = [

  "inspected_damage",

  "ia_registrations",

  "approved_claims",

  "ihp_approved_amount",

  "repair_replace_amount",

  "rental_assist_amount",

  "other_needs_amount",

  "avg_ihp_per_approved_claim",

  "registrations_per_1000_residents",

];

Object.entries(EVENT_CONFIGS).forEach(([id, event]) => {

  event.id = id;

  if (event.kind === "nfip") {

    event.dataUrl = `data/events/${id}_nfip_by_tract.csv`;

    event.prefix = `${id}_nfip_`;

    event.variables = [...EVENT_VARIABLE_SUFFIXES.map((suffix) => `${event.prefix}${suffix}`), ...(event.extraVariables || [])];

    event.initialVariable = `${event.prefix}claim_count`;

  } else if (event.kind === "ca_wildfire") {

    const suffixes = event.hasNonRenewals

      ? [...CA_WILDFIRE_CDI_SUFFIXES, ...CA_WILDFIRE_NONRENEW_SUFFIXES]

      : [...CA_WILDFIRE_CDI_SUFFIXES];

    event.variables = suffixes.map((suffix) => `${event.prefix}${suffix}`);

    event.initialVariable = `${event.prefix}${event.defaultVar || "cat_fire_losses"}`;

  } else if (event.kind === "ca_wildfire_fema") {

    event.variables = CA_WILDFIRE_FEMA_SUFFIXES.map((suffix) => `${event.prefix}${suffix}`);

    event.initialVariable = `${event.prefix}inspected_damage`;

  }

});



const isAnnualMode = (mode) => ["census", "fema", "agriculture", "annual"].includes(mode);

const isLiveRiskMode = (mode = state.dataMode) => mode === "live_risk";

function currentEventConfig() {

  return EVENT_CONFIGS[state.dataMode] || null;

}



function eventConfigFromVariable(variable) {

  const name = String(variable || "");

  return Object.values(EVENT_CONFIGS).find((event) => {

    if (event.prefix && name.startsWith(event.prefix)) return true;

    if (event.variables && event.variables.includes(name)) return true;

    if (event.extraVariables && event.extraVariables.includes(name)) return true;

    return false;

  }) || null;

}



const GLOBAL_VARIABLES = [

  "wb_gdp_per_capita",

  "wb_drinking_water_pct",

  "wb_fertilizer_kg_per_ha",

  "wb_electricity_access_pct",

  "ndgain_index",

  "ndgain_vulnerability",

  "ndgain_readiness",

  "ndgain_food_vulnerability",

  "ndgain_water_vulnerability",

  "emdat_disaster_count",

  "emdat_total_deaths",

  "emdat_total_affected",

  "wri_water_stress",

  "wri_water_stress_pessimistic",

  "wri_water_stress_optimistic",

  "wri_water_stress_agri",

  "wri_water_stress_domestic",

  "wri_drought_risk",

  "wri_riverine_flood_risk",

  "inform_risk",

  "inform_hazard",

  "inform_vulnerability",

  "inform_coping_capacity",

  "cereal_yield_anomaly_pct",

  "cereal_yield_kg_per_ha",

  "cereal_yield_tonnes_per_ha",

];



function isGlobalVariable(v) {

  return GLOBAL_VARIABLES.includes(v);

}



function isZeroIgnoredVariable(variable = state?.variable) {

  if (!variable) return false;

  const name = String(variable);

  if (name.startsWith("emdat_")) return true;

  if (name.startsWith("ca_wf_") && /(cat_fire|cat_smoke|total_fire|claims_per_1000|loss_per_capita|avg_loss_per_claim|nonrenewed_policies|inspected_damage|ihp_approved|repair_replace|rental_assist|other_needs|avg_ihp|ia_registrations|approved_claims|registrations_per_1000)/.test(name)) {

    return true;

  }

  return false;

}



const labels = {

  // Commercial Agriculture & Cropland Risk (USDA / FEMA)
  fema_drought_total_exposure: "Commercial Cropland Asset Exposure (USD)",
  fema_inland_flood_agriculture_exposure: "Cropland Exposed to Inland Flood (USD)",
  fema_wildfire_agriculture_exposure: "Cropland Exposed to Wildfire (USD)",
  total_agriculture_eal: "Total Agricultural Crop EAL (USD/yr)",
  fema_inland_flood_agriculture_eal: "Inland Flood Agricultural Crop EAL (USD/yr)",
  fema_wildfire_agriculture_eal: "Wildfire Agricultural Crop EAL (USD/yr)",
  ag_loss_cost_rate: "Indicative Crop Pure Loss Rate ($ / $1k Crop)",
  fema_inland_flood_agriculture_loss_rate: "Inland Flood Ag Loss Rate ($ / $1k)",
  fema_wildfire_agriculture_loss_rate: "Wildfire Ag Loss Rate ($ / $1k)",

  wb_gdp_per_capita: "GDP per Capita (USD) (World Bank)",

  wb_drinking_water_pct: "Safely Managed Drinking Water (% pop) (World Bank)",

  wb_fertilizer_kg_per_ha: "Fertilizer Consumption (kg/ha) (World Bank)",

  wb_electricity_access_pct: "Access to Electricity (% pop) (World Bank)",

  ndgain_index: "ND-GAIN Climate Resilience Index (Notre Dame)",

  ndgain_vulnerability: "Climate Vulnerability Score (Notre Dame)",

  ndgain_readiness: "Climate Adaptation Readiness (Notre Dame)",

  ndgain_food_vulnerability: "Food Vulnerability Score (Notre Dame)",

  ndgain_water_vulnerability: "Water Vulnerability Score (Notre Dame)",

  emdat_disaster_count: "Disaster Count (CRED EM-DAT)",

  emdat_total_deaths: "Disaster Deaths (CRED EM-DAT)",

  emdat_total_affected: "Disaster Affected Population (CRED EM-DAT)",

  wri_water_stress: "Water Stress Index (WRI)",

  wri_water_stress_pessimistic: "Water Stress - Pessimistic Scenario (WRI)",

  wri_water_stress_optimistic: "Water Stress - Optimistic Scenario (WRI)",

  wri_water_stress_agri: "Agricultural Water Stress (WRI)",

  wri_water_stress_domestic: "Domestic Water Stress (WRI)",

  wri_drought_risk: "Drought Risk Index (WRI)",

  wri_riverine_flood_risk: "Riverine Flood Risk Index (WRI)",

  inform_risk: "INFORM Risk Index (UN OCHA)",

  inform_hazard: "Hazard & Exposure Index (UN OCHA)",

  inform_vulnerability: "Vulnerability Index (UN OCHA)",

  inform_coping_capacity: "Lack of Coping Capacity Index (UN OCHA)",

  cereal_yield_anomaly_pct: "Cereal Yield Anomaly (% vs Normal) (UN FAO)",

  cereal_yield_kg_per_ha: "Cereal Yield (kg/ha) (UN FAO)",

  cereal_yield_tonnes_per_ha: "Cereal Yield (tonnes/ha) (UN FAO)",

  total_damage: "Total Economic Damage (USD)",

  property_damage: "Property Damage (USD)",

  crop_damage: "Crop Damage (USD)",

  fema_ia_registrations: "FEMA IA Applicants",

  fema_ia_ihp_amount: "FEMA IA Grants (USD)",

  oct_mar_precip: "Winter Rainfall (Oct-Mar Inches)",

  oct_mar_precip_anomaly: "Winter Rainfall Anomaly (Inches)",

  usgs_eq_count_month: "Earthquake Count (Past Month)",

  usgs_eq_count_week: "Earthquake Count (Past Week)",

  usgs_eq_count_day: "Earthquake Count (Past Day)",

  usgs_eq_max_mag_month: "Max Magnitude (Past Month)",

  usgs_eq_max_mag_week: "Max Magnitude (Past Week)",

  usgs_eq_avg_mag_month: "Avg Magnitude (Past Month)",

  usgs_eq_avg_mag_week: "Avg Magnitude (Past Week)",

  total_population: "Total Population",

  median_age: "Median Age",

  under_18_population: "Population Under 18",

  under_18_pct: "Population Under 18 (%)",

  age_65_plus_population: "Population Age 65+",

  age_65_plus_pct: "Population Age 65+ (%)",

  employment_rate: "Employment Rate",

  employment_population_ratio: "Employment-to-Population Ratio",

  labor_force_participation_rate: "Labor Force Participation Rate",

  unemployment_rate: "Unemployment Rate",

  median_household_income: "Median Household Income",

  per_capita_income: "Per Capita Income",

  poverty_rate: "Poverty Rate",

  gini_index: "Gini Index",

  less_than_high_school_pct: "Less Than High School (%)",

  median_home_value: "Median Home Value",

  median_gross_rent: "Median Gross Rent",

  median_year_built: "Median Year Built",

  median_homeowners_insurance: "Median Annual Homeowners Insurance",

  vacancy_rate: "Vacancy Rate",

  owner_occupied_pct: "Homeownership Rate",

  renter_occupied_pct: "Renter Occupancy Rate",

  no_vehicle_pct: "Households Without a Vehicle (%)",

  fema_risk_score: "FEMA Overall Risk Score",

  fema_expected_annual_loss: "FEMA Expected Annual Loss",

  fema_eal_score: "FEMA Expected Annual Loss Score",

  fema_social_vulnerability_score: "FEMA Social Vulnerability",

  fema_resilience_score: "FEMA Community Resilience",

  fema_flood_max_risk_score: "Combined Flood Risk Score",

  fema_flood_expected_annual_loss: "Combined Flood Expected Annual Loss",

  fema_flood_max_eal_score: "Combined Flood EAL Score",

  fema_coastal_flood_risk_score: "Coastal Flood Risk Score",

  fema_coastal_flood_expected_annual_loss: "Coastal Flood Expected Annual Loss",

  fema_coastal_flood_eal_score: "Coastal Flood EAL Score",

  fema_inland_flood_risk_score: "Inland Flood Risk Score",

  fema_inland_flood_expected_annual_loss: "Inland Flood Expected Annual Loss",

  fema_inland_flood_eal_score: "Inland Flood EAL Score",

  fema_wildfire_risk_score: "Wildfire Risk Score",

  fema_wildfire_expected_annual_loss: "Wildfire Expected Annual Loss",

  fema_wildfire_eal_score: "Wildfire EAL Score",

  fema_wildfire_total_exposure: "Wildfire Total Exposure",

  fema_wildfire_annual_frequency: "Wildfire Annual Frequency",

  fema_wildfire_risk_value: "Wildfire Risk Value",

  fema_hurricane_risk_score: "Hurricane Risk Score",

  fema_hurricane_expected_annual_loss: "Hurricane Expected Annual Loss",

  fema_hurricane_eal_score: "Hurricane EAL Score",

  fema_hurricane_annual_frequency: "Hurricane Annual Frequency",

  fema_earthquake_risk_score: "Earthquake Risk Score",

  fema_earthquake_expected_annual_loss: "Earthquake Expected Annual Loss",

  fema_earthquake_eal_score: "Earthquake EAL Score",

  fema_earthquake_annual_frequency: "Earthquake Annual Frequency",

  fema_tornado_risk_score: "Tornado Risk Score",

  fema_tornado_expected_annual_loss: "Tornado Expected Annual Loss",

  fema_tornado_eal_score: "Tornado EAL Score",

  fema_tornado_annual_frequency: "Tornado Annual Frequency",

  fema_hail_risk_score: "Hail Risk Score",

  fema_hail_expected_annual_loss: "Hail Expected Annual Loss",

  fema_hail_eal_score: "Hail EAL Score",

  fema_hail_annual_frequency: "Hail Annual Frequency",

  fema_strong_wind_risk_score: "Strong Wind Risk Score",

  fema_strong_wind_expected_annual_loss: "Strong Wind Expected Annual Loss",

  fema_strong_wind_eal_score: "Strong Wind EAL Score",

  fema_strong_wind_annual_frequency: "Strong Wind Annual Frequency",

  fema_drought_risk_score: "Drought Risk Score",

  fema_drought_expected_annual_loss: "Drought Expected Annual Loss",

  fema_drought_eal_score: "Drought EAL Score",

  fema_drought_annual_frequency: "Drought Annual Frequency",

  fema_heat_wave_risk_score: "Heat Wave Risk Score",

  fema_heat_wave_expected_annual_loss: "Heat Wave Expected Annual Loss",

  fema_heat_wave_eal_score: "Heat Wave EAL Score",

  fema_heat_wave_annual_frequency: "Heat Wave Annual Frequency",

  pa_federal_share: "Public Assistance Federal Share",

  pa_project_amount: "Public Assistance Project Amount",

  nfip_policy_count: "Active NFIP Policies",

  nfip_policies_per_1000: "Active NFIP Policies per 1,000 Residents",

};



Object.entries(EVENT_CONFIGS).forEach(([id, event]) => {

  if (event.kind === "ca_wildfire") {

    const p = event.prefix;

    const nrSpan = id === "ca_wildfires_2018_2023" ? "2020-2023 " : "";

    Object.assign(labels, {

      [`${p}cat_fire_losses`]: `${event.name}: Catastrophic Wildfire Incurred Losses (USD)`,

      [`${p}cat_fire_claims`]: `${event.name}: Catastrophic Wildfire Claims`,

      [`${p}cat_smoke_losses`]: `${event.name}: Catastrophic Smoke Incurred Losses (USD)`,

      [`${p}cat_smoke_claims`]: `${event.name}: Catastrophic Smoke Claims`,

      [`${p}total_fire_smoke_losses`]: `${event.name}: Total Fire & Smoke Losses (USD)`,

      [`${p}total_fire_smoke_claims`]: `${event.name}: Total Fire & Smoke Claims`,

      [`${p}claims_per_1000_residents`]: `${event.name}: Fire & Smoke Claims per 1,000 Residents`,

      [`${p}loss_per_capita`]: `${event.name}: Fire & Smoke Loss per Capita (USD)`,

      [`${p}avg_loss_per_claim`]: `${event.name}: Avg Loss per Claim (USD)`,

      [`${p}loss_ratio_pct`]: `${event.name}: Fire & Smoke Loss Ratio (%)`,

      [`${p}earned_premium`]: `${event.name}: Residential Earned Premium (USD)`,

      [`${p}earned_exposure`]: `${event.name}: Insured Policy-Years (Exposure)`,

      [`${p}fair_plan_share_pct`]: `${event.name}: California FAIR Plan Share (%)`,

      [`${p}high_extreme_risk_pct`]: `${event.name}: High / Extreme Wildfire Risk Policies (%)`,

    });

    if (event.hasNonRenewals) {

      Object.assign(labels, {

        [`${p}nonrenewed_policies`]: `${event.name}: ${nrSpan}Insurer Non-Renewals`,

        [`${p}nonrenewal_rate_pct`]: `${event.name}: ${nrSpan}Insurer Non-Renewal Rate (%)`,

      });

    }

    return;

  }

  if (event.kind === "ca_wildfire_fema") {

    const p = event.prefix;

    Object.assign(labels, {

      [`${p}inspected_damage`]: `${event.name}: Inspected Homeowner Damage (USD)`,

      [`${p}ia_registrations`]: `${event.name}: FEMA IA Registrations`,

      [`${p}approved_claims`]: `${event.name}: Approved IA Claims`,

      [`${p}ihp_approved_amount`]: `${event.name}: Approved IHP Aid Grants (USD)`,

      [`${p}repair_replace_amount`]: `${event.name}: Home Repair & Replacement Grants (USD)`,

      [`${p}rental_assist_amount`]: `${event.name}: Temporary Rental Grants (USD)`,

      [`${p}other_needs_amount`]: `${event.name}: Personal Property & Other Grants (USD)`,

      [`${p}avg_ihp_per_approved_claim`]: `${event.name}: Avg IHP Grant per Approved Claim (USD)`,

      [`${p}registrations_per_1000_residents`]: `${event.name}: IA Registrations per 1,000 Residents`,

    });

    return;

  }

  if (event.kind !== "nfip") return;

  const prefix = event.prefix;

  labels[`${prefix}claim_count`] = `${event.name} NFIP Claim Count`;

  labels[`${prefix}claims_per_1000_residents`] = `${event.name} NFIP Claims per 1,000 Residents`;

  labels[`${prefix}total_claim_payments`] = `${event.name} Total Claim Payments`;

  labels[`${prefix}claim_payments_per_capita`] = `${event.name} NFIP Claim Payments per Capita`;

  labels[`${prefix}average_payment_per_claim`] = `${event.name} Average Payment per Claim`;

  labels[`${prefix}building_payments`] = `${event.name} Building Payments`;

  labels[`${prefix}contents_payments`] = `${event.name} Contents Payments`;

  labels[`${prefix}icc_payments`] = `${event.name} Compliance Payments`;

});



Object.assign(labels, {

  camp_fire_structures_destroyed: "Camp Fire Structures Destroyed",

  camp_fire_destroyed_structures_per_1000_residents: "Camp Fire Destroyed Structures per 1,000 Residents",

  camp_fire_structures_damaged_or_destroyed: "Camp Fire Structures Damaged or Destroyed",

  camp_fire_damaged_or_destroyed_structures_per_1000_residents: "Camp Fire Damaged or Destroyed Structures per 1,000 Residents",

  camp_fire_residential_structures_destroyed: "Camp Fire Residential Structures Destroyed",

  camp_fire_structures_inspected: "Camp Fire Structures Inspected",

  camp_fire_destruction_rate_pct: "Camp Fire Destruction Rate (%)",

});



const ID_COLUMNS = new Set([

  "NAME",

  "county_name",

  "state_name",

  "state",

  "county",

  "year",

  "GEOID",

]);



const REGION_PRESETS = {

  "Northeast": [

    "Connecticut",

    "Maine",

    "Massachusetts",

    "New Hampshire",

    "Rhode Island",

    "Vermont",

    "New Jersey",

    "New York",

    "Pennsylvania",

  ],



  "Midwest": [

    "Illinois",

    "Indiana",

    "Michigan",

    "Ohio",

    "Wisconsin",

    "Iowa",

    "Kansas",

    "Minnesota",

    "Missouri",

    "Nebraska",

    "North Dakota",

    "South Dakota",

  ],



  "South": [

    "Delaware",

    "District of Columbia",

    "Florida",

    "Georgia",

    "Maryland",

    "North Carolina",

    "South Carolina",

    "Virginia",

    "West Virginia",

    "Alabama",

    "Kentucky",

    "Mississippi",

    "Tennessee",

    "Arkansas",

    "Louisiana",

    "Oklahoma",

    "Texas",

  ],



  "West": [

    "Arizona",

    "Colorado",

    "Idaho",

    "Montana",

    "Nevada",

    "New Mexico",

    "Utah",

    "Wyoming",

    "Alaska",

    "California",

    "Hawaii",

    "Oregon",

    "Washington",

  ],



  "Pacific": [

    "Alaska",

    "California",

    "Hawaii",

    "Oregon",

    "Washington",

  ],



  "Mountain": [

    "Arizona",

    "Colorado",

    "Idaho",

    "Montana",

    "Nevada",

    "New Mexico",

    "Utah",

    "Wyoming",

  ],



  "East Coast": [

    "Maine",

    "New Hampshire",

    "Massachusetts",

    "Rhode Island",

    "Connecticut",

    "New York",

    "New Jersey",

    "Delaware",

    "Maryland",

    "District of Columbia",

    "Virginia",

    "North Carolina",

    "South Carolina",

    "Georgia",

    "Florida",

  ],



  "Gulf Coast": [

    "Texas",

    "Louisiana",

    "Mississippi",

    "Alabama",

    "Florida",

  ],



  "Ohio River Valley": [

    "Pennsylvania",

    "Ohio",

    "West Virginia",

    "Kentucky",

    "Indiana",

    "Illinois",

  ],



  "Tennessee River Valley": [

    "Tennessee",

    "Alabama",

    "Mississippi",

    "Kentucky",

    "Georgia",

    "North Carolina",

    "Virginia",

  ],

};





const els = Object.fromEntries(

  [

    "dataModeSelect",

    "geographySelect",

    "variableSelect",

    "stateSelect",

    "statePicker",

    "statePickerButton",

    "statePickerText",

    "stateMenu",

    "stateOptions",

    "stateChips",

    "clearStatesButton",

    "colorScaleSelect",

    "scaleModeSelect",

    "filters",

    "resetButton",

    "status",

    "dashboardTitle",

    "dashboardMeta",

    "mapSection",

    "trendSection",

    "statsSection",

    "catModelSection",

    "dashboardTabs",

    "mapChart",

    "trendChart",

    "insuranceAnalysis",

    "insuranceSummary",

    "insuranceCompositionChart",

    "insuranceTopTable",

    "summaryCards",

    "topTable",

    "bottomTable",

    "topTableTitle",

    "bottomTableTitle",

    "statsSubtitle",

    "themeToggle",

    "themeToggleText",

    "yearSlider",

    "yearDisplay",

    "yearStartLabel",

    "yearEndLabel",

    "yearPlayButton",

    "yearAnimationHelp",

    "countyPicker",

    "countyPickerButton",

    "countyPickerText",

    "countyMenu",

    "countySearch",

    "countyOptions",

    "countySelect",

    "countyCardBtn",

    "tractStateSelect",

    "mapChart",

    "tractMap",

    "drawSelectionNotice",

    "trendChart",

    "statsViewTabs",

    "analysisXSelect",

    "analysisYSelect",

    "analysisMessage",

    "analysisSummary",

    "analysisChart",

    "customDrawControls",

    "drawPolygonBtn",

    "clearPolygonBtn",

  ].map((id) => [id, document.getElementById(id)]),

);



let tractMap = null;

let mapDraw = null;

let mapCompare = null;
let bivariateMap = null;
let mapExporter = null;

let tractLegend = null;

let tractHoverPopup = null;

let tractCountyBoundaries = null;

let countyLookup = null;

let adminMapRows = new Map();

let pendingAdminData = null;

let lastAdminFitKey = null;

let lastTractStateFitKey = null;

let activeTractBoundaryVintage = null;

const tractRowsByState = new Map();

const tractMetadataByState = new Map();

const tractVariableRowsCache = new Map();

const tractLoadPromises = new Map();

const nationwideTractLoadPromises = new Map();

let activeNationwideTractVariable = null;

const TRACT_DOWNLOAD_CONCURRENCY = 6;

let drawnAreaActive = false;

let drawnGeoids = new Set();

let rows = [];

let cachedCountyRows = null;

let geojson = null;

let variables = [];

let state = {

  dataMode: "census",

  geography: "county",

  variable: "total_population",

  year: null,

  selectedStates: [],

  countyKey: "All counties",

  tractStateFips: "06",

  colorScale: "Viridis",

  scaleMode: "robust",

  activeTab: "map",

  statsView: "overview",

  bandFractions: [0.20, 0.40, 0.60, 0.80],

  compareBandFractions: [0.20, 0.40, 0.60, 0.80],

};

let availableYears = [];

let yearAnimationTimer = null;



const YEAR_ANIMATION_INTERVAL = 900;

const DEFAULT_MAP_CENTER = [-90, 39.8];

const MAP_FIT_PADDING = { top: 45, bottom: 45, left: 45, right: 135 };

let isRestoringUrlState = false;
let pendingUrlCamera = null;
let urlHashSyncTimer = null;

function parseUrlHashState() {
  try {
    const raw = (window.location.hash || "").replace(/^#/, "");
    if (!raw || !raw.includes("=")) return {};
    const params = new URLSearchParams(raw);
    const out = {};
    if (params.get("mode")) out.mode = params.get("mode");
    if (params.get("geo")) out.geo = params.get("geo");
    if (params.get("var")) out.var = params.get("var");
    if (params.get("yr")) out.yr = Number(params.get("yr"));
    if (params.get("st")) out.st = params.get("st").split(",").map((s) => s.trim()).filter(Boolean);
    if (params.get("cnty")) out.cnty = params.get("cnty");
    if (params.get("pal")) out.pal = params.get("pal");
    if (params.get("sc")) out.sc = params.get("sc");
    if (params.get("tab")) out.tab = params.get("tab");
    if (params.get("theme")) out.theme = params.get("theme");
    if (params.get("infra")) out.infra = params.get("infra").split(",").map((s) => s.trim()).filter(Boolean);
    if (params.get("live")) out.live = params.get("live").split(",").map((s) => s.trim()).filter(Boolean);
    if (params.get("roads") === "1") out.roads = true;
    if (params.get("rivers") === "1") out.rivers = true;
    if (params.get("nfhl") === "1") out.nfhl = true;
    if (params.get("alerts") === "1") out.alerts = true;
    const lat = Number(params.get("lat"));
    const lng = Number(params.get("lng"));
    const z = Number(params.get("z"));
    if (Number.isFinite(lat) && Number.isFinite(lng) && Number.isFinite(z) && z >= 0.5 && z <= 22) {
      out.camera = { lat, lng, z };
    }
    return out;
  } catch {
    return {};
  }
}

const initialHashState = parseUrlHashState();
if (initialHashState.camera) {
  pendingUrlCamera = initialHashState.camera;
}

function buildUrlHashString() {
  const params = new URLSearchParams();
  if (state.dataMode && state.dataMode !== "census") params.set("mode", state.dataMode);
  if (state.geography && state.geography !== "county") params.set("geo", state.geography);
  if (state.variable) params.set("var", state.variable);
  if (Number.isFinite(Number(state.year))) params.set("yr", String(state.year));
  if (Array.isArray(state.selectedStates) && state.selectedStates.length) {
    params.set("st", state.selectedStates.join(","));
  }
  if (state.countyKey && state.countyKey !== "All counties") {
    params.set("cnty", state.countyKey);
  }
  if (state.colorScale && state.colorScale !== "Viridis") {
    params.set("pal", state.colorScale);
  }
  if (state.scaleMode && state.scaleMode !== "robust") {
    params.set("sc", state.scaleMode);
  }
  if (state.activeTab && state.activeTab !== "map") {
    params.set("tab", state.activeTab);
  }
  params.set("theme", isDarkMode() ? "dark" : "light");

  if (tractMap) {
    const c = tractMap.getCenter();
    const z = tractMap.getZoom();
    if (c && Number.isFinite(c.lat) && Number.isFinite(c.lng) && Number.isFinite(z)) {
      params.set("lat", c.lat.toFixed(3));
      params.set("lng", c.lng.toFixed(3));
      params.set("z", z.toFixed(2));
    }
  }

  if (typeof infraLayer !== "undefined") {
    const activeInfra = infraLayer.getActiveKeys();
    if (activeInfra.length) params.set("infra", activeInfra.join(","));
    if (infraLayer.isRoadsOverlayEnabled?.()) params.set("roads", "1");
    if (infraLayer.isRiversOverlayEnabled?.()) params.set("rivers", "1");
    if (infraLayer.isFloodZonesEnabled?.()) params.set("nfhl", "1");
  }
  if (typeof weatherAlertsLayer !== "undefined" && weatherAlertsLayer.isEnabled()) {
    params.set("alerts", "1");
  }
  if (typeof liveHazardsLayer !== "undefined") {
    const activeLive = liveHazardsLayer.getActiveKeys();
    if (activeLive.length) params.set("live", activeLive.join(","));
  }

  const str = params.toString();
  return str ? `#${str}` : "";
}

function scheduleUrlHashSync() {
  if (isRestoringUrlState) return;
  if (urlHashSyncTimer) clearTimeout(urlHashSyncTimer);
  urlHashSyncTimer = setTimeout(() => {
    urlHashSyncTimer = null;
    try {
      const nextHash = buildUrlHashString();
      if (nextHash && window.location.hash !== nextHash) {
        history.replaceState(null, "", nextHash);
      }
    } catch {
      // Ignore history restrictions in sandboxed origins
    }
  }, 240);
}



const titleCase = (value) =>

  String(value)

    .replaceAll("_", " ")

    .replace(/\b\w/g, (character) => character.toUpperCase());



const variableLabel = (variable) => labels[variable] || titleCase(variable);



function geographyConfig() {

  return GEOGRAPHY_CONFIG[state.geography];

}



function geographyLabel() {

  return geographyConfig().label;

}



function geographyPlural() {

  return geographyConfig().plural;

}



function isMobile() {

  if (typeof window.matchMedia === "function") {

    const narrowPortrait = window.matchMedia("(max-width: 800px)").matches;

    const shortLandscape = window.matchMedia(

      "(max-width: 1000px) and (max-height: 500px)",

    ).matches;



    return narrowPortrait || shortLandscape;

  }



  const widths = [

    window.innerWidth,

    document.documentElement.clientWidth,

    window.visualViewport?.width,

    window.screen?.width,

  ].filter((value) => Number.isFinite(value) && value > 0);



  return Math.min(...widths) <= 800;

}

function defaultMetadata(variable) {

  const label = variableLabel(variable);



  const meta = {

    definition: label,

    unit: "Value",

    interpretation: "Higher values indicate a larger measured value.",

    source: variable.startsWith("fema_")

      ? "FEMA National Risk Index"

      : "U.S. Census Bureau American Community Survey",

  };



  if (variable === "median_year_built") {

    meta.definition = "Median year in which occupied housing units were built.";

    meta.unit = "Year";

    meta.interpretation =

      "Higher values indicate a newer housing stock.";

  } else if (variable === "median_homeowners_insurance") {

    meta.definition = "Median annual homeowners insurance cost for owner-occupied housing units with a mortgage.";

    meta.unit = "USD/year";

    meta.interpretation =

      "Higher values indicate higher neighborhood property insurance costs.";

    meta.source = "U.S. Census Bureau American Community Survey (Table B25141)";

  } else if (/_risk_score$/.test(variable) || variable === "fema_risk_score") {

    meta.definition = `${label} calculated as part of FEMA's National Risk Index.`;

    meta.unit = "Risk score";

    meta.interpretation =

      "Higher scores indicate greater modeled hazard risk.";

  } else if (/_expected_annual_loss$/.test(variable)) {

    const hazard = label.replace(" Expected Annual Loss", "");



    meta.definition =

      `Estimated average economic loss from ${hazard.toLowerCase()} expected each year.`;

    meta.unit = "USD/year";

    meta.interpretation =

      "Higher values indicate greater expected annual economic loss.";

  } else if (/_population_exposure$/.test(variable)) {

    const hazard = label.replace(" Population Exposure", "");



    meta.definition =

      `Estimated number of people exposed to ${hazard.toLowerCase()}.`;

    meta.unit = "People";

    meta.interpretation =

      "Higher values indicate that more people are exposed.";

  } else if (variable === "fema_drought_total_exposure") {

    meta.definition = "Total dollar valuation of commercial agricultural cropland exposed to natural hazards.";

    meta.unit = "USD";

    meta.interpretation = "Higher values indicate a larger commercial crop commodity baseline.";

    meta.source = "USDA Census of Agriculture & FEMA National Risk Index";

  } else if (variable === "total_agriculture_eal") {

    meta.definition = "Total modeled annual economic crop damage across all agricultural hazard vectors (Drought, Inland Flood, Wildfire).";

    meta.unit = "USD/year";

    meta.interpretation = "Higher values indicate greater expected multi-peril annual crop losses.";

    meta.source = "FEMA National Risk Index & USDA Risk Management Agency (RMA)";

  } else if (variable === "ag_loss_cost_rate") {

    meta.definition = "Modeled pure loss cost per $1,000 of commercial cropland valuation (annual crop burn rate).";

    meta.unit = "$ per $1,000 crop value";

    meta.interpretation = "Higher rates indicate higher catastrophic crop yield volatility and greater insurance loss exposure.";

    meta.source = "SDSU SCIL Actuarial Engine & USDA RMA";

  } else if (String(variable).endsWith("_agriculture_eal")) {

    meta.definition = `${label} calculated as part of FEMA's National Risk Index.`;

    meta.unit = "USD/year";

    meta.interpretation = "Higher values indicate greater expected annual crop damage from this hazard vector.";

    meta.source = "FEMA National Risk Index & USDA RMA";

  } else if (String(variable).endsWith("_agriculture_exposure")) {

    meta.definition = `${label} calculated as part of FEMA's National Risk Index.`;

    meta.unit = "USD";

    meta.interpretation = "Higher values indicate more commercial cropland exposed to this peril.";

    meta.source = "USDA Census of Agriculture & FEMA National Risk Index";

  } else if (String(variable).endsWith("_agriculture_loss_rate")) {

    meta.definition = `${label} calculated as part of FEMA's National Risk Index.`;

    meta.unit = "$ per $1,000 crop value";

    meta.interpretation = "Higher rates indicate a higher proportion of cropland value damaged annually.";

    meta.source = "FEMA National Risk Index";

  } else if (/_total_exposure$/.test(variable)) {

    const hazard = label.replace(" Total Exposure", "");



    meta.definition =

      `Estimated total assets or property exposed to ${hazard.toLowerCase()}.`;

    meta.unit = "Exposure value";

    meta.interpretation =

      "Higher values indicate more exposed assets or property.";

  } else if (/_annual_frequency$/.test(variable)) {

  const hazard = label.replace(" Annual Frequency", "");



  meta.definition =

    `Estimated annual frequency of ${hazard.toLowerCase()} hazard conditions.`;



  if (/heat_wave|drought/.test(variable)) {

    meta.unit = "Days/year";

    meta.interpretation =

      "Higher values indicate more days each year with this hazard.";

  } else if (/earthquake/.test(variable)) {

      meta.unit = "Probability/year";

      meta.interpretation =

        "Higher values indicate a greater annual probability of a damaging earthquake event.";

    } else {

      meta.unit = "Events/year";

      meta.interpretation =

        "Higher values indicate more hazard events each year.";

    }

  } else if (/_exposed_area$/.test(variable)) {

    const hazard = label.replace(" Exposed Area", "");



    meta.definition =

      `Estimated land area exposed to ${hazard.toLowerCase()}.`;

    meta.unit = "Area";

    meta.interpretation =

      `This measure is strongly influenced by ${geographyLabel().toLowerCase()} size and should be used cautiously when comparing ${geographyPlural().toLowerCase()}.`;

  } else if (/_risk_value$/.test(variable)) {

    meta.definition = `${label} estimated by FEMA.`;

    meta.unit = "Risk value";

    meta.interpretation =

      "Higher values indicate a larger modeled risk value.";

  } else if (/income|rent|home_value/.test(variable)) {

    meta.definition = label;

    meta.unit = "USD";

    meta.interpretation =

      "Higher values indicate a larger dollar amount.";

  } else if (/population/.test(variable)) {

    meta.definition = label;

    meta.unit = "People";

    meta.interpretation =

      "Higher values indicate more people.";

  } else if (/pct|rate/.test(variable)) {

    meta.definition = label;

    meta.unit = "%";

    meta.interpretation =

      "Higher values indicate a larger percentage.";

  } else if (/score|index/.test(variable)) {

    meta.definition = label;

    meta.unit = "Score";

    meta.interpretation =

      "Higher values indicate a higher score.";

  }



  return meta;

}



const variableMetadataOverrides = {

  harvey_nfip_claim_count: {

    definition:

      "Number of National Flood Insurance Program claims associated with Hurricane Harvey and assigned to this census tract.",

    unit: "Claims",

    interpretation:

      "Higher values indicate more NFIP-insured properties filed flood claims. This does not include uninsured damage.",

    source: "FEMA OpenFEMA NFIP Redacted Claims v3",

  },

  harvey_nfip_claims_per_1000_residents: {

    definition:

      "Number of Hurricane Harvey NFIP claims per 1,000 residents, using the 2017 ACS 5-year census tract population as the denominator.",

    unit: "Claims per 1,000 residents",

    interpretation:

      "Higher values indicate more NFIP claims relative to the tract population. This is a population-normalized claim measure, not the percentage of residents or properties that filed a claim.",

    source:

      "FEMA OpenFEMA NFIP Redacted Claims v3 and U.S. Census Bureau 2017 ACS 5-year estimates",

  },

  harvey_nfip_total_claim_payments: {

    definition:

      "Total NFIP building, contents, and Increased Cost of Compliance payments associated with Hurricane Harvey in this census tract.",

    unit: "USD",

    interpretation:

      "Higher values indicate larger paid insured flood losses. This is not a comprehensive estimate of all Hurricane Harvey damage.",

    source: "FEMA OpenFEMA NFIP Redacted Claims v3",

  },

  harvey_nfip_claim_payments_per_capita: {

    definition:

      "Total Hurricane Harvey NFIP claim payments divided by the 2017 ACS 5-year census tract population.",

    unit: "USD per resident",

    interpretation:

      "Higher values indicate larger NFIP payments relative to the tract population. This is not a comprehensive measure of all Hurricane Harvey losses.",

    source:

      "FEMA OpenFEMA NFIP Redacted Claims v3 and U.S. Census Bureau 2017 ACS 5-year estimates",

  },

  harvey_nfip_average_payment_per_claim: {

    definition:

      "Average total NFIP payment per Hurricane Harvey claim in this census tract.",

    unit: "USD per claim",

    interpretation:

      "Higher values indicate a larger average paid amount among NFIP claims in the tract.",

    source: "FEMA OpenFEMA NFIP Redacted Claims v3",

  },

  harvey_nfip_building_payments: {

    definition: "Total NFIP payments for insured building damage associated with Hurricane Harvey.",

    unit: "USD",

    interpretation: "Higher values indicate larger paid building-loss claims.",

    source: "FEMA OpenFEMA NFIP Redacted Claims v3",

  },

  harvey_nfip_contents_payments: {

    definition: "Total NFIP payments for insured contents damage associated with Hurricane Harvey.",

    unit: "USD",

    interpretation: "Higher values indicate larger paid contents-loss claims.",

    source: "FEMA OpenFEMA NFIP Redacted Claims v3",

  },

  harvey_nfip_icc_payments: {

    definition:

      "Total NFIP Increased Cost of Compliance payments associated with Hurricane Harvey.",

    unit: "USD",

    interpretation:

      "Higher values indicate more payments for qualifying flood-risk reduction and code-compliance work.",

    source: "FEMA OpenFEMA NFIP Redacted Claims v3",

  },

  fema_risk_score: {

    definition:

      "Composite FEMA National Risk Index score summarizing expected annual loss, social vulnerability, and community resilience.",

    unit: "Risk score",

    interpretation:

      "Higher values indicate greater overall natural hazard risk.",

  },



  fema_expected_annual_loss: {

    definition:

      "Estimated average economic loss from all modeled natural hazards expected each year.",

    unit: "USD/year",

    interpretation:

      "Higher values indicate greater expected annual economic loss.",

  },



  fema_social_vulnerability_score: {

    definition:

      "FEMA score representing characteristics that may make a community more vulnerable to hazard impacts.",

    unit: "Score",

    interpretation:

      "Higher values indicate greater social vulnerability.",

  },



  fema_resilience_score: {

    definition:

      "FEMA score representing a community's ability to prepare for, adapt to, and recover from hazards.",

    unit: "Score",

    interpretation:

      "Higher values indicate greater community resilience.",

  },



  fema_earthquake_annual_frequency: {

    definition:

      "Estimated annual frequency of damaging earthquake ground-shaking conditions.",

    unit: "Per year",

    interpretation:

      "A value of 0.03 represents approximately 0.03 modeled occurrences per year, or about one occurrence every 33 years on average.",

    source: "USGS / FEMA National Risk Index",

  },



  fema_hail_exposed_area: {

    interpretation:

      "This measure is strongly affected by county size and may not be useful for direct comparisons between counties.",

  },

};



Object.entries(EVENT_CONFIGS).forEach(([id, event]) => {

  if (event.kind === "ca_wildfire") {

    const p = event.prefix;

    const cdiSource = "California Department of Insurance (CDI) Wildfire Risk & Losses Experience Report";

    const cdiNonRenSource = "California Department of Insurance (CDI) Voluntary Market New, Renew & Non-Renew Report";

    Object.assign(variableMetadataOverrides, {

      [`${p}cat_fire_losses`]: {

        definition: `Incurred private residential catastrophic wildfire losses (Coverage A Dwelling + Coverage C Contents) reported to CDI for ${event.name}.`,

        unit: "USD",

        interpretation: "Higher values indicate greater insured residential wildfire property damage.",

        source: cdiSource,

      },

      [`${p}cat_fire_claims`]: {

        definition: `Total number of catastrophic wildfire insurance claims (Coverage A + Coverage C) paid or incurred for ${event.name}.`,

        unit: "Claims",

        interpretation: "Higher values reflect greater claim volume across residential homeowners, dwelling fire, and FAIR Plan policies.",

        source: cdiSource,

      },

      [`${p}cat_smoke_losses`]: {

        definition: `Incurred catastrophic smoke damage losses (Coverage A + Coverage C) reported to CDI for ${event.name}.`,

        unit: "USD",

        interpretation: "Higher values highlight smoke damage and remediation claims inside and downwind of burn zones.",

        source: cdiSource,

      },

      [`${p}cat_smoke_claims`]: {

        definition: `Number of catastrophic smoke insurance claims (Coverage A + Coverage C) reported to CDI for ${event.name}.`,

        unit: "Claims",

        interpretation: "Higher values indicate elevated downwind smoke claim activity.",

        source: cdiSource,

      },

      [`${p}total_fire_smoke_losses`]: {

        definition: `Combined catastrophic and non-catastrophic fire and smoke incurred residential insurance losses for ${event.name}.`,

        unit: "USD",

        interpretation: "Comprehensive measure of total insured residential fire and smoke losses.",

        source: cdiSource,

      },

      [`${p}total_fire_smoke_claims`]: {

        definition: `Combined catastrophic and non-catastrophic fire and smoke claims allocated from ZIP codes to this census tract for ${event.name}.`,

        unit: "Claims",

        interpretation: "Total insured fire and smoke claim filings in the tract.",

        source: cdiSource,

      },

      [`${p}claims_per_1000_residents`]: {

        definition: `Estimated fire and smoke insurance claims per 1,000 tract residents for ${event.name}.`,

        unit: "Claims per 1,000 residents",

        interpretation: "Normalizes claim frequency by tract population.",

        source: cdiSource,

      },

      [`${p}loss_per_capita`]: {

        definition: `Estimated fire and smoke incurred losses per resident in the census tract for ${event.name}.`,

        unit: "USD per capita",

        interpretation: "Normalizes insured wildfire losses across tracts of different population size.",

        source: cdiSource,

      },

      [`${p}avg_loss_per_claim`]: {

        definition: `Average incurred residential loss per fire or smoke claim for ${event.name}.`,

        unit: "USD per claim",

        interpretation: "Higher values signal more severe per-property destruction (total losses vs smoke remediation).",

        source: cdiSource,

      },

      [`${p}loss_ratio_pct`]: {

        definition: `Total residential fire and smoke incurred losses as a percentage of earned residential premium for ${event.name}.`,

        unit: "Percent (%)",

        interpretation: "Values above 100% indicate fire and smoke losses alone exceeded all residential property premiums collected in the county.",

        source: cdiSource,

      },

      [`${p}earned_premium`]: {

        definition: `Total residential property insurance earned premiums collected across all admitted insurers and the FAIR Plan for ${event.name}.`,

        unit: "USD",

        interpretation: "Reflects overall insured premium base in the county.",

        source: cdiSource,

      },

      [`${p}earned_exposure`]: {

        definition: `Total residential insured policy-years (earned exposure) across homeowners, renters, condo, dwelling fire, mobile home, and FAIR Plan policies.`,

        unit: "Policy-years",

        interpretation: "Measures the size of the insured residential market in the county.",

        source: cdiSource,

      },

      [`${p}fair_plan_share_pct`]: {

        definition: `Share of total county residential earned exposures written by the California FAIR Plan (insurer of last resort).`,

        unit: "Percent (%)",

        interpretation: "Higher shares indicate tighter voluntary insurance availability and greater reliance on residual market fire coverage.",

        source: cdiSource,

      },

      [`${p}high_extreme_risk_pct`]: {

        definition: `Percentage of county residential exposures classified in High or Extreme wildfire risk tiers in CDI reporting.`,

        unit: "Percent (%)",

        interpretation: "Higher percentages indicate concentrated physical wildfire hazard across insured homes.",

        source: cdiSource,

      },

    });

    if (event.hasNonRenewals) {

      const nrNote = id === "ca_wildfires_2018_2023" ? " (aggregated over 2020-2023)" : "";

      Object.assign(variableMetadataOverrides, {

        [`${p}nonrenewed_policies`]: {

          definition: `Total voluntary-market residential policies non-renewed by insurers${nrNote}.`,

          unit: "Policies",

          interpretation: "Higher counts reflect voluntary market retrenchment by private insurers.",

          source: cdiNonRenSource,

        },

        [`${p}nonrenewal_rate_pct`]: {

          definition: `Insurer-initiated non-renewals as a share of renewed plus non-renewed voluntary-market policies${nrNote}.`,

          unit: "Percent (%)",

          interpretation: "Higher rates show elevated underwriting pullback in wildfire-exposed counties.",

          source: cdiNonRenSource,

        },

      });

    }

    return;

  }

  if (event.kind === "ca_wildfire_fema") {

    const p = event.prefix;

    const dr4856Source = "FEMA OpenFEMA Housing Assistance Owners & Renters (DR-4856), allocated to 2020 Census Tracts";

    Object.assign(variableMetadataOverrides, {

      [`${p}ia_registrations`]: {

        definition: `Total valid FEMA Individual Assistance registrations across homeowners and renters allocated to this census tract for ${event.name}.`,

        unit: "Registrations",

        interpretation: "Higher counts reflect broader household disaster displacement and relief applications.",

        source: dr4856Source,

      },

      [`${p}approved_claims`]: {

        definition: `Number of Individual Assistance applications approved for FEMA housing or other needs grants for ${event.name}.`,

        unit: "Approved claims",

        interpretation: "Higher counts reflect confirmed disaster-eligible household losses.",

        source: dr4856Source,

      },

      [`${p}inspected_damage`]: {

        definition: `FEMA-verified homeowner structural damage assessed during Individual Assistance inspections for ${event.name}.`,

        unit: "USD",

        interpretation: "Direct federal inspection estimate of residential disaster damage.",

        source: dr4856Source,

      },

      [`${p}ihp_approved_amount`]: {

        definition: `Total FEMA Individuals and Households Program (IHP) grant dollars approved across repair, rental, and other needs assistance for ${event.name}.`,

        unit: "USD",

        interpretation: "Higher values indicate larger federal household recovery payouts.",

        source: dr4856Source,

      },

      [`${p}repair_replace_amount`]: {

        definition: `FEMA IHP home repair and replacement assistance approved for damaged owner-occupied residences for ${event.name}.`,

        unit: "USD",

        interpretation: "Reflects direct structural repair grants.",

        source: dr4856Source,

      },

      [`${p}rental_assist_amount`]: {

        definition: `FEMA IHP temporary rental assistance approved for displaced homeowners and renters for ${event.name}.`,

        unit: "USD",

        interpretation: "Reflects short-term housing displacement assistance.",

        source: dr4856Source,

      },

      [`${p}other_needs_amount`]: {

        definition: `FEMA Other Needs Assistance (ONA) approved for personal property, medical, moving, and disaster expenses for ${event.name}.`,

        unit: "USD",

        interpretation: "Higher values reflect uninsured non-housing household disaster needs.",

        source: dr4856Source,

      },

      [`${p}avg_ihp_per_approved_claim`]: {

        definition: `Average total FEMA IHP grant approved per eligible household claim for ${event.name}.`,

        unit: "USD per claim",

        interpretation: "Measures average federal relief grant size among approved applicants.",

        source: dr4856Source,

      },

      [`${p}registrations_per_1000_residents`]: {

        definition: `FEMA Individual Assistance registrations per 1,000 census tract residents for ${event.name}.`,

        unit: "Registrations per 1,000 residents",

        interpretation: "Normalizes disaster application density relative to tract population.",

        source: dr4856Source,

      },

    });

    return;

  }

  if (id === "harvey" || event.kind !== "nfip") return;

  const prefix = event.prefix;

  const geographyNote =

    "FEMA block-group GEOIDs were aligned to 2020 census tracts using the dominant land-area overlap in the official Census Bureau 2010-2020 relationship file.";

  const femaSource = "FEMA OpenFEMA NFIP Redacted Claims v3";

  const combinedSource = `${femaSource}, U.S. Census Bureau ${event.year} ACS 5-year estimates, and Census Bureau 2010-2020 geographic relationship files`;

  variableMetadataOverrides[`${prefix}claim_count`] = {

    definition: `Number of National Flood Insurance Program claims associated with ${event.name} and assigned to this census tract. ${geographyNote}`,

    unit: "Claims",

    interpretation: "Higher values indicate more NFIP-insured properties filed flood claims. This does not include uninsured damage.",

    source: femaSource,

  };

  variableMetadataOverrides[`${prefix}claims_per_1000_residents`] = {

    definition: `Number of ${event.name} NFIP claims per 1,000 residents, using the ${event.year} ACS 5-year census tract population as the denominator. ${geographyNote}`,

    unit: "Claims per 1,000 residents",

    interpretation: "Higher values indicate more NFIP claims relative to the tract population. This is not the percentage of residents or properties that filed a claim.",

    source: combinedSource,

  };

  variableMetadataOverrides[`${prefix}total_claim_payments`] = {

    definition: `Total NFIP building, contents, and Increased Cost of Compliance payments associated with ${event.name} in this census tract. ${geographyNote}`,

    unit: "USD",

    interpretation: `Higher values indicate larger paid insured flood losses. This is not a comprehensive estimate of all ${event.name} damage.`,

    source: femaSource,

  };

  variableMetadataOverrides[`${prefix}claim_payments_per_capita`] = {

    definition: `Total ${event.name} NFIP claim payments divided by the ${event.year} ACS 5-year census tract population. ${geographyNote}`,

    unit: "USD per resident",

    interpretation: `Higher values indicate larger NFIP payments relative to the tract population. This is not a comprehensive measure of all ${event.name} losses.`,

    source: combinedSource,

  };

  variableMetadataOverrides[`${prefix}average_payment_per_claim`] = {

    definition: `Average total NFIP payment per ${event.name} claim in this census tract.`,

    unit: "USD per claim",

    interpretation: "Higher values indicate a larger average paid amount among NFIP claims in the tract.",

    source: femaSource,

  };

  variableMetadataOverrides[`${prefix}building_payments`] = {

    definition: `Total NFIP payments for insured building damage associated with ${event.name}.`,

    unit: "USD",

    interpretation: "Higher values indicate larger paid building-loss claims.",

    source: femaSource,

  };

  variableMetadataOverrides[`${prefix}contents_payments`] = {

    definition: `Total NFIP payments for insured contents damage associated with ${event.name}.`,

    unit: "USD",

    interpretation: "Higher values indicate larger paid contents-loss claims.",

    source: femaSource,

  };

  variableMetadataOverrides[`${prefix}icc_payments`] = {

    definition: `Total NFIP Increased Cost of Compliance payments associated with ${event.name}.`,

    unit: "USD",

    interpretation: "Higher values indicate more payments for qualifying flood-risk reduction and code-compliance work.",

    source: femaSource,

  };

});



const campFireSource = "CAL FIRE Damage Inspection (DINS) Data";

const campFireCombinedSource = `${campFireSource} and U.S. Census Bureau 2018 ACS 5-year estimates`;

Object.assign(variableMetadataOverrides, {



  oct_mar_precip: {

    definition: "Total precipitation from October through March of the winter season, measured in inches.",

    unit: "Inches",

    interpretation: "Higher values indicate more total rainfall and snowfall during the primary rainy season."

  },

  oct_mar_precip_anomaly: {

    definition: "Difference in October-March precipitation compared to the 1991-2020 normal baseline.",

    unit: "Inches",

    interpretation: "Positive values indicate wetter-than-normal conditions. Negative values indicate drier-than-normal conditions."

  },



  total_damage: {

    definition: "Total combined property and crop economic damage reported during the 2015-16 El Niño (NFIP & NOAA Data)",

    unit: "USD",

    interpretation: "Higher values indicate more severe economic impacts from heavy precipitation, floods, and coastal storms.",

    source: "NOAA NCEI Storm Events Database",

  },

  camp_fire_structures_destroyed: {

    definition: "Number of structures classified by CAL FIRE inspectors as destroyed (>50% damage) during the 2018 Camp Fire.",

    unit: "Structures",

    interpretation: "Higher values indicate more destroyed structures. The database reflects structures documented through the damage-inspection process.",

    source: campFireSource,

  },

  camp_fire_destroyed_structures_per_1000_residents: {

    definition: "Camp Fire structures classified as destroyed per 1,000 residents, using the 2018 ACS 5-year tract population.",

    unit: "Destroyed structures per 1,000 residents",

    interpretation: "Higher values indicate more destroyed structures relative to the tract population. This is not the percentage of residents who lost a home.",

    source: campFireCombinedSource,

  },

  camp_fire_structures_damaged_or_destroyed: {

    definition: "Number of Camp Fire structures classified as affected, minor damage, major damage, or destroyed by CAL FIRE inspectors.",

    unit: "Structures",

    interpretation: "Higher values indicate a larger number of documented structures with fire damage.",

    source: campFireSource,

  },

  camp_fire_damaged_or_destroyed_structures_per_1000_residents: {

    definition: "Camp Fire structures with any documented damage per 1,000 residents, using the 2018 ACS 5-year tract population.",

    unit: "Damaged structures per 1,000 residents",

    interpretation: "Higher values indicate more damaged or destroyed structures relative to the tract population.",

    source: campFireCombinedSource,

  },

  camp_fire_residential_structures_destroyed: {

    definition: "Number of destroyed structures identified as residential in the CAL FIRE damage-inspection data.",

    unit: "Structures",

    interpretation: "Higher values indicate more destroyed residential structures; this is a structure count rather than a household or resident count.",

    source: campFireSource,

  },

  camp_fire_structures_inspected: {

    definition: "Number of structures documented by the CAL FIRE Camp Fire damage-inspection process, including structures with no recorded damage.",

    unit: "Structures",

    interpretation: "Higher values indicate more inspected structures and may partly reflect settlement density and inspection coverage.",

    source: campFireSource,

  },

  camp_fire_destruction_rate_pct: {

    definition: "Percentage of inspected Camp Fire structures classified as destroyed (>50% damage).",

    unit: "% of inspected structures",

    interpretation: "Higher values indicate that a larger share of inspected structures in the tract was destroyed.",

    source: campFireSource,

  },

  inform_risk: {

    definition: "INFORM Risk Index is a global, open-source risk assessment for humanitarian crises and disasters, combining Hazard & Exposure, Vulnerability, and Lack of Coping Capacity (scale 0-10).",

    unit: "Index (0-10)",

    interpretation: "Higher scores indicate greater overall humanitarian crisis risk (0 = Very Low, 10 = Very High).",

    source: "UN OCHA (Disaster Risk Management Knowledge Centre / INFORM)",

  },

  inform_hazard: {

    definition: "Hazard & Exposure dimension of the INFORM Risk Index, measuring people and assets exposed to natural and human-induced hazards (scale 0-10).",

    unit: "Index (0-10)",

    interpretation: "Higher scores indicate greater physical exposure to natural and human hazards.",

    source: "UN OCHA (INFORM)",

  },

  inform_vulnerability: {

    definition: "Vulnerability dimension of the INFORM Risk Index, assessing socio-economic vulnerability and vulnerable groups (scale 0-10).",

    unit: "Index (0-10)",

    interpretation: "Higher scores indicate greater susceptibility to harm when hazards occur.",

    source: "UN OCHA (INFORM)",

  },

  inform_coping_capacity: {

    definition: "Lack of Coping Capacity dimension of the INFORM Risk Index, assessing institutional and infrastructure deficits to reduce disaster risk (scale 0-10).",

    unit: "Index (0-10)",

    interpretation: "Higher scores indicate weaker coping capacity (greater deficit in disaster risk reduction and governance).",

    source: "UN OCHA (INFORM)",

  },

  cereal_yield_anomaly_pct: {

    definition: "Percentage departure of national cereal crop yield compared to the country's 2000-2020 normal baseline.",

    unit: "% vs Normal",

    interpretation: "Positive values indicate yields above normal; negative values indicate yield shortfalls and agricultural drought impacts.",

    source: "UN Food and Agriculture Organization (FAO)",

  },

  cereal_yield_kg_per_ha: {

    definition: "National cereal crop yield in kilograms per harvested hectare.",

    unit: "kg/ha",

    interpretation: "Higher values indicate greater agricultural productivity.",

    source: "UN Food and Agriculture Organization (FAO)",

  },

  cereal_yield_tonnes_per_ha: {

    definition: "National cereal crop yield in metric tonnes per harvested hectare.",

    unit: "tonnes/ha",

    interpretation: "Higher values indicate greater agricultural productivity.",

    source: "UN Food and Agriculture Organization (FAO)",

  },

  wri_water_stress: {

    definition: "Ratio of total water withdrawals to annual available renewable water supplies (score 0-5, where >4 indicates Extremely High stress >80%). Baseline (2024) and projected (2030, 2050, 2080) under Business-as-Usual (SSP3-RCP7.0).",

    unit: "Score (0-5)",

    interpretation: "Higher scores indicate more severe competition and depletion of renewable water supplies (0 = Low <10%, 4+ = Extremely High >80%).",

    source: "World Resources Institute (WRI Aqueduct 4.0)",

  },

  wri_water_stress_pessimistic: {

    definition: "Projected water stress under the Pessimistic climate scenario (SSP3-RCP8.5, high fossil-fuel emissions and slow economic adaptation).",

    unit: "Score (0-5)",

    interpretation: "Higher scores indicate greater water stress under high-emissions climate trajectories.",

    source: "World Resources Institute (WRI Aqueduct 4.0)",

  },

  wri_water_stress_optimistic: {

    definition: "Projected water stress under the Optimistic climate scenario (SSP1-RCP2.6, rapid green transition and strong climate mitigation).",

    unit: "Score (0-5)",

    interpretation: "Shows projected water stress under ambitious global climate action.",

    source: "World Resources Institute (WRI Aqueduct 4.0)",

  },

  wri_water_stress_agri: {

    definition: "Water stress weighted by national irrigation demand. Evaluates water competition and scarcity in primary agricultural zones.",

    unit: "Score (0-5)",

    interpretation: "Higher scores indicate greater water vulnerability for irrigated agriculture and food production.",

    source: "World Resources Institute (WRI Aqueduct 4.0)",

  },

  wri_water_stress_domestic: {

    definition: "Water stress weighted by municipal and domestic water demand. Evaluates water supply stress on urban and residential populations.",

    unit: "Score (0-5)",

    interpretation: "Higher scores indicate greater pressure on public water utilities and household drinking supplies.",

    source: "World Resources Institute (WRI Aqueduct 4.0)",

  },

  wri_drought_risk: {

    definition: "Aqueduct Drought Risk Index assessing drought hazard exposure and vulnerability based on historical agricultural and socio-economic deficit patterns.",

    unit: "Index (0-5)",

    interpretation: "Higher values indicate greater susceptibility to adverse drought impacts.",

    source: "World Resources Institute (WRI Aqueduct 4.0)",

  },

  wri_riverine_flood_risk: {

    definition: "Aqueduct Riverine Flood Risk Index measuring the percentage of population annually exposed to river flooding.",

    unit: "Index (0-5)",

    interpretation: "Higher values indicate more population and assets located within active river floodplains.",

    source: "World Resources Institute (WRI Aqueduct 4.0)",

  },

  emdat_disaster_count: {

    definition: "Number of recorded natural disaster events meeting EM-DAT entry criteria (10+ deaths, 100+ affected, state of emergency declared, or international appeal).",

    unit: "Disasters",

    interpretation: "Higher counts indicate more frequent disaster occurrences in that country during the year.",

    source: "CRED EM-DAT",

  },

  emdat_total_deaths: {

    definition: "Total confirmed fatalities and missing persons attributed directly to natural disasters in the year.",

    unit: "People",

    interpretation: "Higher values indicate more lethal disaster events.",

    source: "CRED EM-DAT",

  },

  emdat_total_affected: {

    definition: "Total number of people injured, left homeless, or requiring immediate emergency assistance following natural disasters in the year.",

    unit: "People",

    interpretation: "Higher numbers indicate greater humanitarian disruption across the national population.",

    source: "CRED EM-DAT",

  },

  ndgain_index: {

    definition: "Notre Dame Global Adaptation Initiative (ND-GAIN) Country Index summarizing a country's overall vulnerability to climate disruptions and its readiness to leverage adaptation investment.",

    unit: "Index (0-100)",

    interpretation: "Higher values indicate greater national climate resilience and adaptation capacity.",

    source: "University of Notre Dame (ND-GAIN)",

  },

  ndgain_vulnerability: {

    definition: "Overall climate vulnerability measuring exposure, sensitivity, and lack of adaptive capacity across six life-supporting sectors: food, water, health, ecosystem services, human habitat, and infrastructure.",

    unit: "Score (0-1)",

    interpretation: "Higher values indicate greater physical and socio-economic susceptibility to adverse climate shocks.",

    source: "University of Notre Dame (ND-GAIN)",

  },

  ndgain_readiness: {

    definition: "Overall climate adaptation readiness measuring a country's ability to attract and effectively deploy adaptation investments across economic, governance, and social pillars.",

    unit: "Score (0-1)",

    interpretation: "Higher values indicate stronger institutional capacity and investment readiness to absorb adaptation financing.",

    source: "University of Notre Dame (ND-GAIN)",

  },

  ndgain_food_vulnerability: {

    definition: "Vulnerability of food supply and agricultural systems, measuring projected yield changes, agricultural dependency, and food import reliance.",

    unit: "Score (0-1)",

    interpretation: "Higher values indicate greater vulnerability to climate-induced food shortfalls and agricultural instability.",

    source: "University of Notre Dame (ND-GAIN)",

  },

  ndgain_water_vulnerability: {

    definition: "Vulnerability of freshwater resources, measuring projected water runoff changes, access to reliable drinking water, and dam/groundwater storage capacity.",

    unit: "Score (0-1)",

    interpretation: "Higher values indicate greater susceptibility to freshwater deficits, drought, and water supply disruption.",

    source: "University of Notre Dame (ND-GAIN)",

  },

  wb_gdp_per_capita: {

    definition: "Gross domestic product divided by midyear population in current U.S. dollars. Serves as a primary metric for national economic resilience and disaster absorption capacity.",

    unit: "USD",

    interpretation: "Higher values indicate greater financial resources and buffer capacity to recover from climate shocks and natural disasters.",

    source: "World Bank (World Development Indicators)",

  },

  wb_drinking_water_pct: {

    definition: "Percentage of the national population using safely managed drinking water services located on premises, available when needed, and free from contamination.",

    unit: "Percent",

    interpretation: "Higher values indicate stronger municipal water infrastructure and resilience against water-borne disease during droughts and floods.",

    source: "World Bank (WDI / WHO-UNICEF JMP)",

  },

  wb_fertilizer_kg_per_ha: {

    definition: "Total fertilizer consumption (nitrogenous, potash, and phosphate nutrients) in kilograms per hectare of arable land.",

    unit: "kg/ha",

    interpretation: "Higher values reflect intensive agricultural inputs, fertigation, and high-productivity farming technologies.",

    source: "World Bank (WDI / FAO)",

  },

  wb_electricity_access_pct: {

    definition: "Percentage of the national population with access to electricity, representing a critical baseline for emergency services, water pumping, and healthcare infrastructure.",

    unit: "Percent",

    interpretation: "Higher percentages indicate greater modern infrastructure coverage and disaster response capability.",

    source: "World Bank (WDI / IEA)",

  },

});



const VARIABLE_GROUP_ORDER = [

  "World Bank - Development & Resilience",

  "Notre Dame - ND-GAIN Index",

  "CRED EM-DAT - Disaster Impact",

  "WRI - Water Risk",

  "UN OCHA - INFORM Risk",

  "UN FAO - Food & Agriculture",

  "Specific Event - Hurricane Sandy",

  "Specific Event - Hurricane Matthew",

  "Specific Event - Hurricane Harvey",

  "Specific Event - Hurricane Irma",

  "Specific Event - Hurricane Maria",

  "Specific Event - Hurricane Florence",

  "Specific Event - Hurricane Michael",

  "Specific Event - Hurricane Laura",

  "Specific Event - Hurricane Ida",

  "Specific Event - Hurricane Ian",

  "Specific Event - Camp Fire",

  "Specific Event - 2016 Louisiana Floods",

  "Specific Event - 2021 Tennessee Flooding",

  "Specific Event - 2022 Eastern Kentucky Flooding",

  "Specific Event - 2015-16 El Niño",

  "Specific Event - 2023-24 El Niño",

  "Specific Event - 2022-23 Extreme Winter Storms (FEMA PA)",

  "Specific Event - Nationwide NFIP Policies (2023)",

  ...Object.values(EVENT_CONFIGS)

    .filter((e) => e.kind === "ca_wildfire" || e.kind === "ca_wildfire_fema")

    .map((e) => `Specific Event - ${e.name}`),

  "Specific Event - Live Earthquakes (USGS)",

  "Census - Demographics",

  "Census - Employment",

  "Census - Income & Poverty",

  "Census - Education",

  "Census - Housing & Transportation",

  "Agriculture - Cropland Exposure",
  "Agriculture - Crop Losses (EAL)",
  "Agriculture - Pure Loss Rates",

  "FEMA - Overall Risk",

  "FEMA - Flood",

  "FEMA - Wildfire",

  "FEMA - Hurricanes",

  "FEMA - Earthquakes",

  "FEMA - Tornadoes",

  "FEMA - Strong Wind",

  "FEMA - Hail",

  "FEMA - Heat Wave",

  "FEMA - Drought",



  "FEMA - Other Hazards",

  "Other",

];



function getVariableCategory(variable) {
  const name = String(variable).toLowerCase();
  if (
    name === "ag_loss_cost_rate" ||
    name === "total_agriculture_eal" ||
    name === "fema_drought_total_exposure" ||
    name.includes("agriculture_")
  ) {
    return "agriculture";
  }
  if (name.startsWith("fema_")) {
    return "fema";
  }
  if (
    isGlobalVariable(variable) ||
    name.startsWith("wb_") ||
    name.startsWith("ndgain_") ||
    name.startsWith("emdat_") ||
    name.startsWith("wri_") ||
    name.startsWith("inform_") ||
    name.startsWith("fao_")
  ) {
    return "global";
  }
  const event = eventConfigFromVariable(name);
  if (event) return "event";
  return "census";
}

function variableGroup(variable) {
  const name = String(variable).toLowerCase();

  // Commercial Agriculture & Cropland Risk (USDA / FEMA)
  if (name === "fema_drought_total_exposure" || name === "fema_inland_flood_agriculture_exposure" || name === "fema_wildfire_agriculture_exposure") {
    return "Agriculture - Cropland Exposure";
  }
  if (name === "total_agriculture_eal" || name === "fema_inland_flood_agriculture_eal" || name === "fema_wildfire_agriculture_eal") {
    return "Agriculture - Crop Losses (EAL)";
  }
  if (name === "ag_loss_cost_rate" || name === "fema_inland_flood_agriculture_loss_rate" || name === "fema_wildfire_agriculture_loss_rate") {
    return "Agriculture - Pure Loss Rates";
  }



  if (name.startsWith("wb_")) {

    return "World Bank - Development & Resilience";

  }



  if (name.startsWith("ndgain_")) {

    return "Notre Dame - ND-GAIN Index";

  }



  if (name.startsWith("emdat_")) {

    return "CRED EM-DAT - Disaster Impact";

  }



  if (name.startsWith("wri_")) {

    return "WRI - Water Risk";

  }



  if (name.startsWith("inform_")) {

    return "UN OCHA - INFORM Risk";

  }



  if (name.startsWith("fao_") || /cereal_yield/.test(name)) {

    return "UN FAO - Food & Agriculture";

  }



  if (isGlobalVariable(variable) || name.startsWith("global_")) {

    return "World Bank - Development & Resilience";

  }



  const event = eventConfigFromVariable(name);

  if (event) return `Specific Event - ${event.name}`;



  if (!name.startsWith("fema_")) {

    if (/population|median_age|under_18|age_65|race|ethnicity|sex|gender/.test(name)) {

      return "Census - Demographics";

    }



    if (/employment|labor_force|unemployment|employed/.test(name)) {

      return "Census - Employment";

    }



    if (/income|poverty|gini|earnings|wage|salary/.test(name)) {

      return "Census - Income & Poverty";

    }



    if (/school|education|bachelor|graduate|degree/.test(name)) {

      return "Census - Education";

    }



    if (/home|housing|rent|vacancy|owner|renter|vehicle|units|year_built/.test(name)) {

      return "Census - Housing & Transportation";

    }



    return "Other";

  }



  // Check hazard-specific groups first.

  if (/wildfire/.test(name)) {

    return "FEMA - Wildfire";

  }



  if (/flood|coastal|inland/.test(name)) {

    return "FEMA - Flood";

  }



  if (/hurricane/.test(name)) {

    return "FEMA - Hurricanes";

  }



  if (/earthquake/.test(name)) {

    return "FEMA - Earthquakes";

  }



  if (/tornado/.test(name)) {

    return "FEMA - Tornadoes";

  }



  if (/strong_wind/.test(name)) {

    return "FEMA - Strong Wind";

  }



  if (/hail/.test(name)) {

    return "FEMA - Hail";

  }



  if (/heat_wave/.test(name)) {

    return "FEMA - Heat Wave";

  }



  if (/drought/.test(name)) {

    return "FEMA - Drought";

  }



  if (

    [

      "fema_risk_score",

      "fema_expected_annual_loss",

      "fema_social_vulnerability_score",

      "fema_resilience_score",

    ].includes(name)

  ) {

    return "FEMA - Overall Risk";

  }



  return "FEMA - Other Hazards";

}







function setGroupedVariableOptions(element, values, selected) {

  let effectiveValues = values;

  if (element === els.variableSelect) {

    if (state.dataMode === "global" || state.geography === "global") {

      effectiveValues = GLOBAL_VARIABLES;

    } else if (isAnnualMode(state.dataMode)) {

      const activeCat = ["census", "fema", "agriculture"].includes(state.dataMode) ? state.dataMode : "census";

      effectiveValues = values.filter((v) => !isGlobalVariable(v) && getVariableCategory(v) === activeCat);

    } else {

      effectiveValues = values.filter((v) => !isGlobalVariable(v));

    }

  }

  const groups = new Map(VARIABLE_GROUP_ORDER.map((group) => [group, []]));



  effectiveValues.forEach((variable) => {

    const group = variableGroup(variable);

    if (!groups.has(group)) groups.set(group, []);

    groups.get(group).push(variable);

  });



  element.innerHTML = Array.from(groups.keys())

    .filter((group) => groups.get(group)?.length)

    .map((group) => {

      const varList = groups.get(group);

      if (state.geography === "global" || state.dataMode === "global") {

        varList.sort((a, b) => GLOBAL_VARIABLES.indexOf(a) - GLOBAL_VARIABLES.indexOf(b));

      } else {

        varList.sort((a, b) => variableLabel(a).localeCompare(variableLabel(b)));

      }



      const options = varList

        .map((variable) => {

          const safeValue = String(variable).replaceAll('"', "&quot;");

          const isSelected = variable === selected ? "selected" : "";

          return `<option value="${safeValue}" ${isSelected}>${variableLabel(variable)}</option>`;

        })

        .join("");



      return `<optgroup label="${group}">${options}</optgroup>`;

    })

    .join("");



  if (selected && element.value !== selected) {

    element.value = selected;

  }

  if (!element.value && element.options.length > 0) {

    element.selectedIndex = 0;

    if (element === els.variableSelect) {

      state.variable = element.value;

    }

  }

}



function toPlainValue(value) {

  if (typeof value === "bigint") {

    return Number(value);

  }

  return value;

}



function toNumber(value) {

  const plain = toPlainValue(value);

  if (plain === null || plain === undefined || plain === "") {

    return NaN;

  }

  return Number(plain);

}



function validNumber(value) {

  const number = toNumber(value);

  return Number.isFinite(number) && number > -1_000_000;

}



function quantile(sorted, q) {

  if (!sorted.length) return null;

  const position = (sorted.length - 1) * q;

  const base = Math.floor(position);

  const remainder = position - base;

  return sorted[base + 1] === undefined

    ? sorted[base]

    : sorted[base] + remainder * (sorted[base + 1] - sorted[base]);

}



const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;

const median = (values) => quantile([...values].sort((a, b) => a - b), 0.5);

const stddev = (values) => {

  if (values.length < 2) return 0;

  const average = mean(values);

  return Math.sqrt(

    values.reduce((sum, value) => sum + (value - average) ** 2, 0) /

      (values.length - 1),

  );

};



function valueKind(variable) {

  if (variable === "median_year_built") return "year";

  if (variable === "ag_loss_cost_rate" || String(variable).endsWith("_agriculture_loss_rate")) return "rate";

  if (/fema_drought_total_exposure|agriculture_exposure|total_agriculture_eal|agriculture_eal/.test(variable)) return "dollar";

  if (/^inform_|^wri_|^ndgain_/.test(variable)) return "score";

  if (/per_1000_residents/.test(variable)) return "number";

  if (/rate|pct|percent/.test(variable)) return "percent";

  if (/gdp|income|rent|home_value|insurance|expected_annual_loss|wage|salary|earnings|payments|payment_per_claim|amount|share|damage|losses|loss_per_capita|premium|loss_per_claim|ihp_per_approved_claim/.test(variable)) {

    return "dollar";

  }

  if (/population|units|households|labor_force|employed|unemployed|exposure|claim_count|claims|nonrenewed_policies|ia_registrations|structures|deaths|affected|disaster_count|assessment_locations$|assessments_110_plus_mph$/.test(variable)) {

    return "count";

  }

  if (/score|index|frequency|percentile|loss_rate/.test(variable)) return "score";

  return "number";

}



function formatValue(value, variable) {

  const number = toNumber(value);

  if (!Number.isFinite(number)) return "-";

  if (variable === "ag_loss_cost_rate") {
    return `$${number.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} / $1k`;
  }

  if (String(variable).endsWith("_agriculture_loss_rate")) {
    const rateVal = number <= 1.0 ? number * 1000 : number;
    return `$${rateVal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} / $1k`;
  }



  if (variable === "wb_fertilizer_kg_per_ha") {

    return `${number.toLocaleString(undefined, { maximumFractionDigits: 1 })} kg/ha`;

  }



  const kind = valueKind(variable);

  if (kind === "year") return String(Math.round(number));

  if (kind === "percent") {

    return `${number.toLocaleString(undefined, { maximumFractionDigits: 1 })}%`;

  }

  if (kind === "dollar") {

    return number.toLocaleString(undefined, {

      style: "currency",

      currency: "USD",

      maximumFractionDigits: 0,

    });

  }

  if (kind === "count") {

    return number.toLocaleString(undefined, { maximumFractionDigits: 0 });

  }

  if (kind === "score") {

    if (/^inform_/.test(variable)) {

      return number.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 });

    }

    if (/^wri_/.test(variable)) {

      return number.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    }

    if (/^ndgain_index/.test(variable)) {

      return number.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 });

    }

    if (/^ndgain_/.test(variable)) {

      return number.toLocaleString(undefined, { minimumFractionDigits: 3, maximumFractionDigits: 3 });

    }

    return number.toLocaleString(undefined, { maximumFractionDigits: 3 });

  }

  return number.toLocaleString(undefined, { maximumFractionDigits: 2 });

}



function tractNoDataLabel() {

  const event = currentEventConfig();

  if (event) return event.noDataLabel || (event.kind === "nfip" ? "No NFIP claim data" : "No structure damage data");

  return "No data loaded";

}



function normalizeRow(row) {

  const name = String(row.NAME ?? "");

  const nameParts = name.split(",").map((part) => part.trim());

  const config = geographyConfig();

  const normalizedGeoid = String(toPlainValue(row.GEOID) ?? "").padStart(

    config.geoidLength,

    "0",

  );



  if (state.geography === "global") {

    return {

      ...row,

      year: toNumber(row.year),

      GEOID: String(toPlainValue(row.GEOID) ?? row.ISO3 ?? "").toUpperCase(),

      country_name: row.country_name || row.NAME || "Unknown country",

      county_name: row.country_name || row.NAME || "Unknown country",

      state_name: row.state_name || row.continent || "World",

    };

  }



  if (state.geography === "state") {

    return {

      ...row,

      year: toNumber(row.year),

      GEOID: normalizedGeoid,

      state_name: row.state_name || row.NAME || "Unknown state",

      county_name: null,

    };

  }



  if (state.geography === "tract") {

    return {

      ...row,

      year: toNumber(row.year),

      GEOID: normalizedGeoid,

      tract_name: row.tract_name || row.NAME || "Unknown tract",

      county_name: row.fema_county || row.county_name || "Unknown county",

      state_name: row.fema_state || row.state_name || "Unknown state",

    };

  }



  // Derived Agricultural Cropland Risk Metrics
  const droughtExp = Number(row.fema_drought_total_exposure) || 0;
  const floodAgExp = Number(row.fema_inland_flood_agriculture_exposure) || 0;
  const wildfireAgExp = Number(row.fema_wildfire_agriculture_exposure) || 0;
  const agExposure = Math.max(droughtExp, floodAgExp, wildfireAgExp);

  const droughtEal = Number(row.fema_drought_expected_annual_loss) || 0;
  const floodAgEal = Number(row.fema_inland_flood_agriculture_eal) || 0;
  const wildfireAgEal = Number(row.fema_wildfire_agriculture_eal) || 0;
  const totalAgEal = droughtEal + floodAgEal + wildfireAgEal;
  const agLossCostRate = agExposure > 0 ? (totalAgEal / agExposure) * 1000 : 0;

  return {

    ...row,

    year: toNumber(row.year),

    GEOID: normalizedGeoid,

    county_name: row.county_name || nameParts[0] || "Unknown county",

    state_name: row.state_name || nameParts.at(-1) || "Unknown state",

    total_agriculture_eal: totalAgEal,

    ag_loss_cost_rate: agLossCostRate,

  };

}



function countySelectionKey(row) {

  return state.geography === "tract"

    ? `${String(row.state).padStart(2, "0")}${String(row.county).padStart(3, "0")}`

    : row.GEOID;

}



function setOptions(element, values, selected, formatter = variableLabel) {

  element.innerHTML = values

    .map((value) => {

      const safeValue = String(value).replaceAll('"', "&quot;");

      const isSelected = String(value) === String(selected) ? "selected" : "";

      return `<option value="${safeValue}" ${isSelected}>${formatter(value)}</option>`;

    })

    .join("");

}



function selectedStateNames() {

  return state.selectedStates.length ? state.selectedStates : null;

}



function rowMatchesStates(row) {

  const states = selectedStateNames();

  return !states || states.includes(row.state_name);

}



function rowMatchesDrawnArea(row) {

  return !drawnAreaActive || drawnGeoids.has(String(row.GEOID).padStart(

    geographyConfig().geoidLength,

    "0",

  ));

}



function filtered({ includeYear = true, includeCounty = true } = {}) {

  const sourceRows = state.geography === "tract"

    ? [...tractRowsByState.values()].flat()

    : rows;



  return sourceRows

    .filter(

      (row) =>

        (!includeYear || Number(row.year) === Number(state.year)) &&

        rowMatchesStates(row) &&

        rowMatchesDrawnArea(row) &&

        (state.geography === "state" ||

          !includeCounty ||

          state.countyKey === "All counties" ||

          countySelectionKey(row) === state.countyKey) &&

        validNumber(row[state.variable]),

    )

    .map((row) => ({ ...row, value: toNumber(row[state.variable]) }));

}



function getSelectedValues(select) {

  return [...select.selectedOptions].map((option) => option.value);

}



function escapeHtml(value) {

  return String(value)

    .replaceAll("&", "&amp;")

    .replaceAll("<", "&lt;")

    .replaceAll(">", "&gt;")

    .replaceAll('"', "&quot;")

    .replaceAll("'", "&#039;");

}



function renderStatePicker() {

  const selected = new Set(state.selectedStates);



  [...els.stateSelect.options].forEach((option) => {

    option.selected = selected.has(option.value);

  });



  els.stateOptions.querySelectorAll('input[type="checkbox"]').forEach((checkbox) => {

    checkbox.checked = selected.has(checkbox.value);

  });



  els.statePickerText.textContent = selected.size

    ? `${selected.size} state${selected.size === 1 ? "" : "s"} selected`

    : "All states";



  els.stateChips.innerHTML = state.selectedStates

    .map(

      (stateName) =>

        `<button type="button" class="state-chip" data-state="${escapeHtml(stateName)}" title="Remove ${escapeHtml(stateName)}">` +

        `<span>${escapeHtml(stateName)}</span><span aria-hidden="true">&times;</span></button>`,

    )

    .join("");

}



function isFemaVariable(variable = state.variable) {

  return String(variable || "").startsWith("fema_") || Boolean(eventConfigFromVariable(variable));

}



function yearsForVariable(variable) {

  if (variable === "median_homeowners_insurance") {

    return [2023];

  }



  const years = [

    ...new Set(

      rows

        .filter((row) => validNumber(row[variable]))

        .map((row) => Number(row.year))

        .filter(Number.isFinite),

    ),

  ].sort((a, b) => a - b);



  if (isFemaVariable(variable) && years.length) {

    return [years.at(-1)];

  }



  return years;

}



function currentYearIndex() {

  return Math.max(0, availableYears.indexOf(Number(state.year)));

}



function syncYearAnimationControls({

  preserveYear = true,

} = {}) {

  stopYearAnimation();



  availableYears = yearsForVariable(state.variable);



  if (!availableYears.length) {

    state.year = null;



    els.yearSlider.min = "0";

    els.yearSlider.max = "0";

    els.yearSlider.value = "0";

    els.yearSlider.disabled = true;



    els.yearPlayButton.disabled = true;

    els.yearDisplay.textContent = "No years";

    els.yearStartLabel.textContent = "-";

    els.yearEndLabel.textContent = "-";

    els.yearAnimationHelp.textContent =

      "No year data is available for this variable.";



    return;

  }



  const previousYear = Number(state.year);



  if (

    preserveYear &&

    availableYears.includes(previousYear)

  ) {

    state.year = previousYear;

  } else {

    const historicalYears = availableYears.filter((y) => y <= 2025);

    state.year = historicalYears.length ? historicalYears.at(-1) : availableYears[0];

  }



  const index = currentYearIndex();

  const hasMultipleYears = availableYears.length > 1;

  const femaVariable = isFemaVariable();



  const animationEnabled =

    hasMultipleYears && !femaVariable;



  els.yearSlider.min = "0";

  els.yearSlider.max = String(

    Math.max(availableYears.length - 1, 0),

  );

  els.yearSlider.value = String(index);

  els.yearSlider.disabled = !animationEnabled;



  els.yearPlayButton.disabled = !animationEnabled;

  els.yearPlayButton.textContent = "▶ Play";

  els.yearPlayButton.setAttribute(

    "aria-label",

    "Play year animation",

  );



  els.yearDisplay.textContent = String(state.year);

  els.yearStartLabel.textContent = String(availableYears[0]);

  els.yearEndLabel.textContent = String(

    availableYears.at(-1),

  );



  if (state.variable === "median_homeowners_insurance") {

    els.yearAnimationHelp.textContent =

      "Only 2023 Census ACS 5-Year data is available for this variable.";

  } else if (femaVariable) {

    els.yearAnimationHelp.textContent =

      `Year animation is unavailable for FEMA variables. Showing ${state.year}.`;

  } else if (!hasMultipleYears) {

    els.yearAnimationHelp.textContent =

      `Only ${state.year} is available for this variable.`;

  } else {

    els.yearAnimationHelp.textContent =

      "Drag the slider or ▶ Play to move through available years.";

  }

}



function updateYearFromSlider({ renderDashboard = true } = {}) {

  const index = Number(els.yearSlider.value);

  const nextYear = availableYears[index];



  if (!Number.isFinite(nextYear)) return;



  state.year = nextYear;

  els.yearDisplay.textContent = String(nextYear);



  if (renderDashboard) {

    render();

  }

}



function startYearAnimation() {

  if (availableYears.length < 2) return;



  stopYearAnimation();



  els.yearPlayButton.textContent = "⏸ Pause";

  els.yearPlayButton.setAttribute(

    "aria-label",

    "Pause year animation",

  );



  yearAnimationTimer = window.setInterval(() => {

    let nextIndex = currentYearIndex() + 1;



    if (nextIndex >= availableYears.length) {

      nextIndex = 0;

    }



    els.yearSlider.value = String(nextIndex);

    updateYearFromSlider();

  }, YEAR_ANIMATION_INTERVAL);

}



function stopYearAnimation() {

  if (yearAnimationTimer !== null) {

    window.clearInterval(yearAnimationTimer);

    yearAnimationTimer = null;

  }



  if (els.yearPlayButton) {

    els.yearPlayButton.textContent = "▶ Play";

    els.yearPlayButton.setAttribute(

      "aria-label",

      "Play year animation",

    );

  }

}



function toggleYearAnimation() {

  if (yearAnimationTimer === null) {

    startYearAnimation();

  } else {

    stopYearAnimation();

  }

}







function setMultiSelectOptions(element, values, selectedValues) {

  const selected = new Set(selectedValues);

  const availableStates = new Set(values);



  element.innerHTML = values

    .map((value) => {

      const safeValue = escapeHtml(value);

      const isSelected = selected.has(value) ? "selected" : "";



      return `

        <option value="${safeValue}" ${isSelected}>

          ${safeValue}

        </option>

      `;

    })

    .join("");



  const regionButtons = Object.entries(REGION_PRESETS)

    .map(([regionName, regionStates]) => {

      const matchingStates = regionStates.filter((stateName) =>

        availableStates.has(stateName),

      );



      if (!matchingStates.length) return "";



      return `

        <button

          type="button"

          class="region-preset"

          data-region="${escapeHtml(regionName)}"

          title="Select ${escapeHtml(regionName)}"

        >

          ${escapeHtml(regionName)}

        </button>

      `;

    })

    .join("");



  const stateCheckboxes = values

    .map((value) => {

      const safeValue = escapeHtml(value);

      const checked = selected.has(value) ? "checked" : "";



      return `

        <label class="state-option">

          <input

            type="checkbox"

            value="${safeValue}"

            ${checked}

          >

          <span>${safeValue}</span>

        </label>

      `;

    })

    .join("");



  els.stateOptions.innerHTML = `

    <div class="region-presets">

      <div class="region-presets-label">Select a region</div>



      <div class="region-preset-grid">

        ${regionButtons}

      </div>

    </div>



    <div class="state-options-label">Or select individual states</div>



    <div class="state-checkbox-list">

      ${stateCheckboxes}

    </div>

  `;



  renderStatePicker();

}



function setSelectedStates(nextStates) {

  state.selectedStates = [...new Set(nextStates)].sort((a, b) => a.localeCompare(b));

  state.countyKey = "All counties";

  renderStatePicker();

  syncCountyOptions();

}



function syncGeographySelectLocking() {

  const geoSelect = els.geographySelect;

  if (!geoSelect) return;



  const isGlobalMode = state.dataMode === "global";

  const countyOpt = geoSelect.querySelector('option[value="county"]');

  const stateOpt = geoSelect.querySelector('option[value="state"]');

  const tractOpt = geoSelect.querySelector('option[value="tract"]');

  const globalOpt = geoSelect.querySelector('option[value="global"]');



  if (isGlobalMode) {

    if (countyOpt) countyOpt.disabled = true;

    if (stateOpt) stateOpt.disabled = true;

    if (tractOpt) tractOpt.disabled = true;

    if (globalOpt) globalOpt.disabled = false;

    geoSelect.value = "global";

    state.geography = "global";

  } else {

    if (globalOpt) globalOpt.disabled = true;

    if (countyOpt) countyOpt.disabled = false;

    if (stateOpt) stateOpt.disabled = false;

    if (tractOpt) tractOpt.disabled = false;

    if (state.geography === "global") {

      state.geography = "county";

      geoSelect.value = "county";

    }

  }

}



function syncGeographyControls() {

  syncGeographySelectLocking();

  const countyField = document.querySelector(".county-filter-field");

  const stateField = document.querySelector(".state-filter-field");

  const tractStateField = document.querySelector(".tract-state-field");

  const isDetailGeography = state.geography !== "state" && state.geography !== "global";



  tractStateField.hidden = true;

  stateField.hidden = false;



  countyField?.classList.toggle("hidden", !isDetailGeography);

  stateField?.classList.remove("hidden");

  tractStateField?.classList.toggle("hidden", true);



  if (state.geography === "tract") {

    setOptions(

      els.tractStateSelect,

      Object.keys(TRACT_STATES),

      state.tractStateFips,

      (fips) => TRACT_STATES[fips],

    );

  }



  if (!isDetailGeography) {

    state.countyKey = "All counties";

    els.countyMenu.classList.add("hidden");

    els.countyPickerButton.setAttribute("aria-expanded", "false");

  }



  els.topTableTitle.textContent = `Top 10 ${geographyPlural()}`;

  els.bottomTableTitle.textContent = `Bottom 10 ${geographyPlural()}`;

  els.statsSubtitle.textContent =

    `Summary values, sum totals, and ${geographyLabel().toLowerCase()} rankings for the selected map year.`;

}



function syncCountyOptions() {

  if (state.geography === "tract" && countyLookup) {

    const counties = countyLookup

      .filter((county) => {

        if (!state.selectedStates.length) return true;

        const geoid = String(county.geoid).padStart(5, "0");

        return state.selectedStates.includes(TRACT_STATES[geoid.slice(0, 2)]);

      })

      .map((county) => {

        const geoid = String(county.geoid).padStart(5, "0");

        const stateName = TRACT_STATES[geoid.slice(0, 2)] || "Unknown state";

        return [geoid, `${county.name}, ${stateName}`];

      })

      .sort((a, b) => a[1].localeCompare(b[1]));

    els.countySelect.innerHTML = [

      '<option value="All counties">All counties</option>',

      ...counties.map(([geoid, name]) => `<option value="${escapeHtml(geoid)}">${escapeHtml(name)}</option>`),

    ].join("");

    els.countyOptions.innerHTML = [

      '<button type="button" class="county-option selected" data-county-key="All counties">All counties</button>',

      ...counties.map(([geoid, name]) => `<button type="button" class="county-option" data-county-key="${escapeHtml(geoid)}">${escapeHtml(name)}</button>`),

    ].join("");

    els.countyPickerText.textContent = "All counties";

    return;

  }

  if (state.geography === "state") {

    state.countyKey = "All counties";

    els.countySelect.innerHTML =

      `<option value="All counties">All counties</option>`;

    els.countySelect.value = "All counties";

    els.countyPickerText.textContent = "All counties";

    els.countyOptions.innerHTML = "";

    return;

  }



  const countyRows = rows

    .filter(rowMatchesStates)

    .filter((row) => row.GEOID && row.county_name);



  const countyMap = new Map();



  countyRows.forEach((row) => {

    countyMap.set(

      countySelectionKey(row),

      `${row.county_name}, ${row.state_name}`,

    );

  });



  const counties = [...countyMap.entries()].sort((a, b) =>

    a[1].localeCompare(b[1]),

  );



  if (

    state.countyKey !== "All counties" &&

    !countyMap.has(state.countyKey)

  ) {

    state.countyKey = "All counties";

  }



  // Keep hidden select synchronized.

  els.countySelect.innerHTML = [

    `<option value="All counties">All counties</option>`,

    ...counties.map(

      ([geoid, label]) =>

        `<option value="${escapeHtml(geoid)}">${escapeHtml(label)}</option>`,

    ),

  ].join("");



  els.countySelect.value = state.countyKey;



  // Build visible searchable dropdown.

  els.countyOptions.innerHTML = [

    `

      <button

        type="button"

        class="county-option"

        data-county-key="All counties"

      >

        All counties

      </button>

    `,

    ...counties.map(

      ([geoid, label]) => `

        <button

          type="button"

          class="county-option"

          data-county-key="${escapeHtml(geoid)}"

        >

          ${escapeHtml(label)}

        </button>

      `,

    ),

  ].join("");



  const selectedLabel =

    state.countyKey === "All counties"

      ? "All counties"

      : countyMap.get(state.countyKey) || "All counties";



  els.countyPickerText.textContent = selectedLabel;



  if (els.countyCardBtn) {

    if (state.geography === "county" && state.countyKey && state.countyKey !== "All counties") {

      els.countyCardBtn.classList.remove("hidden");

      els.countyCardBtn.removeAttribute("hidden");

    } else {

      els.countyCardBtn.classList.add("hidden");

      els.countyCardBtn.setAttribute("hidden", "");

    }

  }

  els.countySearch.value = "";



  filterCountyOptions("");

}



function filterCountyOptions(searchText) {

  const query = String(searchText).trim().toLowerCase();



  els.countyOptions

    .querySelectorAll(".county-option")

    .forEach((option) => {

      const matches =

        !query ||

        option.textContent.toLowerCase().includes(query);



      option.hidden = !matches;

    });

}



function unitLabel(variable) {

  const kind = valueKind(variable);

  if (kind === "percent") return "%";

  if (kind === "dollar") return "USD";

  if (kind === "year") return "year";

  if (kind === "count") {

    if (/population|exposure/.test(variable)) return "people";

    if (/households/.test(variable)) return "households";

    if (/units/.test(variable)) return "housing units";

    return "count";

  }

  if (/frequency/.test(variable)) return "annual frequency";

  if (/score/.test(variable)) return "score";

  if (/index/.test(variable)) return "index";

  return "value";

}



function axisTitle(variable) {

  const unit = unitLabel(variable);

  const label = variableLabel(variable);

  return unit === "value" ? label : `${label} (${unit})`;

}



function colorRange(values, mode = "robust") {

  const finite = values.filter(Number.isFinite).sort((a, b) => a - b);

  if (!finite.length) return [0, 1];



  let low;

  let high;



  if (mode === "robust" && finite.length >= 20) {

    low = quantile(finite, 0.05);

    high = quantile(finite, 0.95);

  } else {

    low = finite[0];

    high = finite.at(-1);

  }



  if (!Number.isFinite(low) || !Number.isFinite(high)) {

    low = finite[0];

    high = finite.at(-1);

  }



  if (low === high) {

    const buffer = Math.abs(low) * 0.03 || 1;

    low -= buffer;

    high += buffer;

  }



  return [low, high];

}



function colorbarTickFormat(variable) {

  const kind = valueKind(variable);

  if (kind === "dollar") return "$,.3s";

  if (kind === "percent") return ".1f";

  if (kind === "year") return "d";

  if (kind === "count") return ",.3s";

  return ".3g";

}



const VALID_COLOR_SCALES = new Set([

  "Viridis",

  "Plasma",

  "Cividis",

  "RdBu",

  "Blues",

  "Reds",

  "YlOrRd",

  "Jet",

]);



function isDarkMode() {

  return document.documentElement.dataset.theme === "dark";

}



function plotTheme() {

  const dark = isDarkMode();



  return {

    paper_bgcolor: dark ? "#111827" : "#ffffff",

    plot_bgcolor: dark ? "#111827" : "#ffffff",

    font: {

      color: dark ? "#e5e7eb" : "#111827",

    },

  };

}



function setTheme(theme, { save = true, rerender = true } = {}) {

  const dark = theme === "dark";



  document.documentElement.dataset.theme = dark ? "dark" : "light";



  els.themeToggle.setAttribute("aria-pressed", String(dark));

  els.themeToggleText.textContent = dark ? "Light Mode" : "Dark Mode";



  if (save) {

    localStorage.setItem("dashboard-theme", dark ? "dark" : "light");

  }



  if (tractMap) {

    let savedDrawings = { type: "FeatureCollection", features: [] };

    if (mapDraw) {

      savedDrawings = mapDraw.getAll();

    }

    

    const center = tractMap.getCenter();

    const zoom = tractMap.getZoom();

    

    tractMap.remove();

    tractMap = null;

    mapDraw = null;

    tractHoverPopup = null;

    

    initTractMap();

    

    // We must wait for the new map to load before adding the drawings back

    tractMap.on("load", () => {

      tractMap.jumpTo({ center, zoom });

      if (mapDraw && savedDrawings.features.length) {

        mapDraw.add(savedDrawings);

        updateDrawSelection();

      }

    });

  }



  if (rerender && rows.length && state.variable) {

    render();

  }

  if (save) {

    scheduleUrlHashSync();

  }

}



function initializeTheme() {

  const savedTheme = localStorage.getItem("dashboard-theme");

  const urlTheme = initialHashState.theme === "dark" || initialHashState.theme === "light"

    ? initialHashState.theme

    : null;



  const preferredTheme =

    urlTheme ||

    savedTheme ||

    (window.matchMedia("(prefers-color-scheme: dark)").matches

      ? "dark"

      : "light");



  setTheme(preferredTheme, {

    save: false,

    rerender: false,

  });

}



let lastMapWasMobile = null;



function renderMap(data) {

  const mobile = isMobile();



  // County and state maps now use the same MapLibre instance and basemap as

  // Census tracts. The remaining Plotly code is retained below only as a

  // fallback and is bypassed for every current geography option.

  if (state.geography !== "tract") {

    renderAdminMap(data);

    return;

  }



  // Plotly.react() doesn't reliably clear the old colorbar's DOM when its

  // orientation changes (vertical <-> horizontal) - it can leave a stale

  // copy behind. Force a full purge/rebuild whenever we cross the

  // mobile/desktop boundary so there's never a leftover bar on screen.

  if (lastMapWasMobile !== null && lastMapWasMobile !== mobile) {

    Plotly.purge(els.mapChart);

  }



  els.mapChart.classList.remove("hidden");

  els.tractMap.classList.add("hidden");



  lastMapWasMobile = mobile;





    if (state.geography === "tract") {

    // Hide Plotly map, show MapLibre map.

    // Do not fetch a tract GeoJSON.

    renderTractMap();

    return;

  }



  // Existing Plotly county/state code remains unchanged.



  const values = data.map((row) => row.value);

  const [cmin, cmax] = mapColorRange();



  let colorscale;



  if (state.colorScale === "Plasma") {

    colorscale = [

      [0.00, "#0d0887"],

      [0.20, "#5b02a3"],

      [0.40, "#9a179b"],

      [0.60, "#cb4679"],

      [0.80, "#ed7953"],

      [1.00, "#f0f921"],

    ];

  } else if (state.colorScale === "RdBu") {

    colorscale = "RdBu";

  } else if (state.colorScale === "Jet") {

    colorscale = "Jet";

  } else {

    colorscale = VALID_COLOR_SCALES.has(state.colorScale)

      ? state.colorScale

      : "Viridis";

  }



  const includesInsetState = data.some(

    (row) =>

      row.state_name === "Alaska" ||

      row.state_name === "Hawaii",

  );



  const shouldFitBounds =

    (state.selectedStates.length > 0 ||

      (state.geography !== "state" && state.countyKey !== "All counties")) &&

    !includesInsetState;



  const dark = isDarkMode();



  const trace = {

    type: "choropleth",

    geojson,

    locations: data.map((row) => row.GEOID),

    z: values,

    featureidkey: geographyConfig().featureIdKey,



    colorscale: getPlotlySteppedColorscale(),

    autocolorscale: false,

    reversescale: false,

    zmin: cmin,

    zmax: cmax,

    showscale: false,



    marker: {

      line: {

        color: dark ? "#cbd5e1" : "#ffffff",

        width: dark ? 0.4 : 0.25,

      },

    },



    customdata: data.map((row) => [

      state.geography === "state"

        ? row.state_name

        : state.geography === "tract"

          ? `${row.tract_name}, ${row.county_name}, ${row.state_name}`

          : `${row.county_name}, ${row.state_name}`,

      row.year,

      formatValue(row.value, state.variable),

    ]),



    hovertemplate:

      "<b>%{customdata[0]}</b><br>" +

      "Year: %{customdata[1]}<br>" +

      `${variableLabel(state.variable)}: %{customdata[2]}` +

      "<extra></extra>",



colorbar: {

  title: {

    text: mobile ? "" : axisTitle(state.variable),

    side: "right",

    font: {

      size: mobile ? 11 : 16,

      color: dark ? "#e5e7eb" : "#111827",

    },

  },



  tickfont: {

    size: mobile ? 10 : 15,

    color: dark ? "#d1d5db" : "#374151",

  },



  tickformat: colorbarTickFormat(state.variable),



  ticksuffix:

    valueKind(state.variable) === "percent"

      ? "%"

      : "",



  // Mobile = horizontal color bar below map

  orientation: mobile ? "h" : "v",



  x: mobile ? 0.5 : 0.98,

  xanchor: mobile ? "center" : "right",



  // Float the mobile colorbar nicely at the bottom

  y: mobile ? 0.05 : 0.5,

  yanchor: mobile ? "bottom" : "middle",



  len: mobile ? 0.6 : 0.88,

  thickness: mobile ? 12 : 60,

},

};



updateInteractiveColorbar();

  Plotly.react(

  els.mapChart,

  [trace],

  {

    ...plotTheme(),



      geo: {

        scope: "usa",



        projection: {

          type: "albers usa",

        },



        fitbounds: shouldFitBounds

          ? "locations"

          : false,



        visible: false,



        bgcolor: dark

          ? "#111827"

          : "#ffffff",



        showland: true,



        landcolor: dark

          ? "#1f2937"

          : "#f3f4f6",



        showlakes: true,



        lakecolor: dark

          ? "#111827"

          : "#ffffff",

      },



      margin: {

        l: mobile ? 5 : 10,

        r: mobile ? 5 : 80,

        t: mobile ? 5 : 10,

        b: mobile ? 70 : 20,

      },



      height: mobile ? 450 : 650,



      hoverlabel: {

        bgcolor: dark

          ? "#1f2937"

          : "#ffffff",



        bordercolor: dark

          ? "#4b5563"

          : "#d1d5db",



        font: {

          color: dark

            ? "#f3f4f6"

            : "#111827",

        },

      },



      uirevision: [

        state.geography,

        state.variable,

        state.selectedStates.join(","),

        state.countyKey,

        state.colorScale,

        state.scaleMode,

        dark ? "dark" : "light",

        mobile ? "mobile" : "desktop",

      ].join("|"),

    },

    {
      responsive: true,
      displayModeBar: false,
      displaylogo: false,
    },

  );

}



function renderTrend() {

  const chartElement = els.trendChart;

  const data = filtered({ includeYear: false, includeCounty: true });

  const selectedStates = selectedStateNames();

  const traces = [];



  if (state.geography === "county" && state.countyKey !== "All counties") {

    const byYear = new Map();

    data.forEach((row) => byYear.set(Number(row.year), row.value));

    const years = [...byYear.keys()].sort((a, b) => a - b);

    const countyRow = rows.find((row) => row.GEOID === state.countyKey);

    const name = countyRow

      ? `${countyRow.county_name}, ${countyRow.state_name}`

      : "Selected county";



    traces.push({

      type: "scatter",

      mode: "lines+markers",

      x: years,

      y: years.map((year) => byYear.get(year)),

      name,

      hovertemplate: "Year: %{x}<br>Value: %{y}<extra></extra>",

    });

  } else if (selectedStates && selectedStates.length <= 10) {

    selectedStates.forEach((stateName) => {

      const byYear = new Map();

      data

        .filter((row) => row.state_name === stateName)

        .forEach((row) => {

          const year = Number(row.year);

          if (!byYear.has(year)) byYear.set(year, []);

          byYear.get(year).push(row.value);

        });



      const years = [...byYear.keys()].sort((a, b) => a - b);

      traces.push({

        type: "scatter",

        mode: "lines+markers",

        x: years,

        y: years.map((year) => mean(byYear.get(year))),

        name: stateName,

        hovertemplate: `${stateName}<br>Year: %{x}<br>Average: %{y}<extra></extra>`,

      });

    });

  } else {

    const byYear = new Map();

    data.forEach((row) => {

      const year = Number(row.year);

      if (!byYear.has(year)) byYear.set(year, []);

      byYear.get(year).push(row.value);

    });

    const years = [...byYear.keys()].sort((a, b) => a - b);

    traces.push({

      type: "scatter",

      mode: "lines+markers",

      x: years,

      y: years.map((year) => mean(byYear.get(year))),

      name: selectedStates ? `${selectedStates.length} selected ${state.geography === "global" ? "regions" : "states"}` : (state.geography === "global" ? "Worldwide" : "United States"),

      hovertemplate: "Year: %{x}<br>Average: %{y}<extra></extra>",

    });

  }



    traces.forEach((trace) => {

      trace.line = {

        ...(trace.line || {}),

        width: 5,

      };



      trace.marker = {

        ...(trace.marker || {}),

        size: 9,

      };

    });



    Plotly.react(

      chartElement,

      traces,

      {

        ...plotTheme(),



      title: {

        text: `${variableLabel(state.variable)} Over Time`,

        x: 0.01,

        font: {

          size: isMobile() ? 18 : 28,

        },

      },



      legend: {

        orientation: "h",

        y: -0.4,

        font: {

          size: 16,

        },

      },



    xaxis: {

      title: {

        text: "Year",

        font: {

          size: isMobile() ? 14 : 20,

        },

      },



      tickfont: {

        size: isMobile() ? 11 : 16,

      },



      dtick: 1,



      gridcolor: isDarkMode() ? "#374151" : "#e5e7eb",

      zerolinecolor: isDarkMode() ? "#4b5563" : "#d1d5db",

    },



    yaxis: {

      title: {

        text: axisTitle(state.variable),

        font: {

          size: isMobile() ? 14 : 20,

        } ,

        standoff: 28,

      },



      tickfont: {

        size: isMobile() ? 11 : 16,

      },



      automargin: true,

      tickformat: colorbarTickFormat(state.variable),



      gridcolor: isDarkMode() ? "#374151" : "#e5e7eb",

      zerolinecolor: isDarkMode() ? "#4b5563" : "#d1d5db",

    },

        hovermode: "x unified",



    margin: {

      l: isMobile() ? 50 : 65,

      r: 10,

      t: isMobile() ? 45 : 60,

      b: isMobile() ? 70 : 90,

    },



    height: isMobile() ? 380 : 460,



      },

      {
        responsive: true,
        displayModeBar: false,
        displaylogo: false,
      },

    );

}



function tableHtml(data) {

  if (state.geography === "global") {

    return `<table class="dash-table clickable-rows"><thead><tr><th>Country</th><th>Continent</th><th>Value</th><th></th></tr></thead><tbody>${data

      .map(

        (row) =>

          `<tr data-geoid="${escapeHtml(row.GEOID)}" title="Click to view Risk Card"><td><strong>${escapeHtml(row.country_name || row.NAME || row.GEOID)}</strong></td><td>${escapeHtml(

            row.state_name || "World",

          )}</td><td>${formatValue(row.value, state.variable)}</td><td style="text-align:right;"><span class="row-card-pill">${iconSvg("clipboard", 12)}Risk Card</span></td></tr>`,

      )

      .join("")}</tbody></table>`;

  }



  if (state.geography === "state") {

    return `<table class="dash-table clickable-rows"><thead><tr><th>State</th><th>Value</th><th></th></tr></thead><tbody>${data

      .map(

        (row) =>

          `<tr data-geoid="${escapeHtml(row.GEOID)}" title="Click to view Risk Card"><td><strong>${escapeHtml(row.state_name)}</strong></td><td>${formatValue(

            row.value,

            state.variable,

          )}</td><td style="text-align:right;"><span class="row-card-pill">${iconSvg("clipboard", 12)}Risk Card</span></td></tr>`,

      )

      .join("")}</tbody></table>`;

  }



  if (state.geography === "tract") {

    return `<table class="dash-table clickable-rows"><thead><tr><th>Census Tract</th><th>County</th><th>State</th><th>Value</th><th></th></tr></thead><tbody>${data

      .map(

        (row) =>

          `<tr data-geoid="${escapeHtml(row.GEOID)}" title="Click to view Underwriting Card"><td><strong>${escapeHtml(row.tract_name)}</strong></td><td>${escapeHtml(row.county_name)}</td><td>${escapeHtml(row.state_name)}</td><td>${formatValue(row.value, state.variable)}</td><td style="text-align:right;"><span class="row-card-pill">${iconSvg("clipboard", 12)}Risk Card</span></td></tr>`,

      )

      .join("")}</tbody></table>`;

  }



  return `<table class="dash-table clickable-rows"><thead><tr><th>County</th><th>State</th><th>Value</th><th></th></tr></thead><tbody>${data

    .map(

      (row) =>

        `<tr data-geoid="${escapeHtml(row.GEOID)}" title="Click to view Underwriting Card"><td><strong>${escapeHtml(row.county_name)}</strong></td><td>${escapeHtml(

          row.state_name,

        )}</td><td>${formatValue(row.value, state.variable)}</td><td style="text-align:right;"><span class="row-card-pill">${iconSvg("clipboard", 12)}Risk Card</span></td></tr>`,

    )

    .join("")}</tbody></table>`;

}



function syncStatsViewVisibility() {

  document.querySelectorAll("#statsSection .stats-view").forEach((element) => {

    element.classList.toggle("hidden", element.dataset.view !== state.statsView);

  });

  document.querySelectorAll(".stats-view-tab").forEach((button) => {

    const active = button.dataset.statsView === state.statsView;

    button.classList.toggle("active", active);

    button.setAttribute("aria-selected", String(active));

  });

}



function renderStats(data) {

  syncStatsViewVisibility();



  switch (state.statsView) {

    case "distribution":

      statsExplorer.renderDistribution(data);

      break;

    case "table":

      statsExplorer.renderTable(data);

      break;

    case "relationships":

      renderAnalysis().catch(console.error);

      break;

    case "events":

      statsExplorer.renderEvents().catch(console.error);

      break;

    default:

      renderStatsOverview(data);

  }

}



function renderStatsOverview(data) {

  const values = data.map((row) => row.value);

  const hasValues = values.length > 0;

  const total = hasValues ? values.reduce((sum, value) => sum + value, 0) : NaN;

  const cards = [

    [geographyPlural(), values.length.toLocaleString()],

    ["Average", hasValues ? formatValue(mean(values), state.variable) : "-"],

    ["Median", hasValues ? formatValue(median(values), state.variable) : "-"],

    ["Sum", hasValues ? formatValue(total, state.variable) : "-"],

    ["Minimum", hasValues ? formatValue(Math.min(...values), state.variable) : "-"],

    ["Maximum", hasValues ? formatValue(Math.max(...values), state.variable) : "-"],

    ["Std. Dev.", hasValues ? formatValue(stddev(values), state.variable) : "-"],

  ];



  els.summaryCards.innerHTML = cards

    .map(

      ([label, value]) =>

        `<div class="summary-card"><div class="summary-label">${label}</div><div class="summary-value">${value}</div></div>`,

    )

    .join("");



  const ranked = [...data].sort((a, b) => b.value - a.value);

  els.topTable.innerHTML = tableHtml(ranked.slice(0, 10));

  els.bottomTable.innerHTML = tableHtml(ranked.slice(-10).reverse());

  renderInsuranceAnalysis(data);

}



function renderInsuranceAnalysis(data) {

  const event = currentEventConfig();

  if (!event || event.kind !== "nfip") {

    els.insuranceAnalysis.classList.add("hidden");

    els.insuranceSummary.innerHTML = "";

    els.insuranceTopTable.innerHTML = "";

    Plotly.purge(els.insuranceCompositionChart);

    return;

  }



  const prefix = event.prefix;

  const keys = {

    claims: `${prefix}claim_count`,

    payments: `${prefix}total_claim_payments`,

    averagePayment: `${prefix}average_payment_per_claim`,

    claimsPerThousand: `${prefix}claims_per_1000_residents`,

    building: `${prefix}building_payments`,

    contents: `${prefix}contents_payments`,

    icc: `${prefix}icc_payments`,

  };



  const numericValues = (key) => data

    .map((row) => toNumber(row[key]))

    .filter(Number.isFinite);

  const sumFor = (key) => numericValues(key).reduce((sum, value) => sum + value, 0);



  const totalClaims = sumFor(keys.claims);

  const totalPayments = sumFor(keys.payments);

  const weightedAverage = totalClaims ? totalPayments / totalClaims : NaN;

  const topPaymentRows = data

    .filter((row) => validNumber(row[keys.payments]))

    .sort((a, b) => toNumber(b[keys.payments]) - toNumber(a[keys.payments]));

  const topTenPayments = topPaymentRows

    .slice(0, 10)

    .reduce((sum, row) => sum + toNumber(row[keys.payments]), 0);

  const topTenShare = totalPayments ? (topTenPayments / totalPayments) * 100 : NaN;

  const claimsPerThousand = numericValues(keys.claimsPerThousand);



  const cards = [

    ["Total NFIP Claims", formatValue(totalClaims, keys.claims)],

    ["Total Paid Losses", formatValue(totalPayments, keys.payments)],

    ["Weighted Avg. Payment", formatValue(weightedAverage, keys.averagePayment)],

    ["Top 10 Payment Share", Number.isFinite(topTenShare) ? `${topTenShare.toFixed(1)}%` : "-"],

    ["Avg. Claims per 1,000", claimsPerThousand.length ? mean(claimsPerThousand).toFixed(2) : "-"],

  ];

  els.insuranceSummary.innerHTML = cards

    .map(([label, value]) =>

      `<div class="summary-card"><div class="summary-label">${label}</div><div class="summary-value">${value}</div></div>`,

    )

    .join("");



  const composition = [

    ["Building payments", sumFor(keys.building)],

    ["Contents payments", sumFor(keys.contents)],

    ["Compliance payments", sumFor(keys.icc)],

  ];

  const dark = isDarkMode();

  Plotly.react(

    els.insuranceCompositionChart,

    [{

      type: "bar",

      x: composition.map(([label]) => label),

      y: composition.map(([, value]) => value),

      marker: { color: ["#2563eb", "#14b8a6", "#f59e0b"] },

      hovertemplate: "%{x}<br>%{y:$,.0f}<extra></extra>",

    }],

    {

      ...plotTheme(),

      title: { text: `${event.name} paid-loss composition`, x: 0.01 },

      xaxis: { title: { text: "Payment category" }, automargin: true },

      yaxis: { title: { text: "Paid amount (USD)" }, tickprefix: "$", separatethousands: true, gridcolor: dark ? "#374151" : "#e5e7eb" },

      margin: { l: 70, r: 20, t: 55, b: 80 },

      height: 390,

      showlegend: false,

    },

    { responsive: true, displayModeBar: false, displaylogo: false },

  );



  els.insuranceTopTable.innerHTML = `<table class="dash-table"><thead><tr><th>Tract</th><th>County</th><th>Claims</th><th>Paid losses</th><th>Avg. payment</th></tr></thead><tbody>${topPaymentRows

    .slice(0, 10)

    .map((row) => `<tr><td>${escapeHtml(row.tract_name || row.GEOID)}</td><td>${escapeHtml(row.county_name || "Unknown county")}</td><td>${formatValue(row[keys.claims], keys.claims)}</td><td>${formatValue(row[keys.payments], keys.payments)}</td><td>${formatValue(row[keys.averagePayment], keys.averagePayment)}</td></tr>`)

    .join("")}</tbody></table>`;

  els.insuranceAnalysis.classList.remove("hidden");

}





function analysisLocationLabel(row) {

  if (state.geography === "state") return row.state_name || "Unknown state";

  if (state.geography === "tract") {

    return `${row.tract_name || row.GEOID}, ${row.county_name || "Unknown county"}, ${row.state_name || "Unknown state"}`;

  }

  return `${row.county_name || "Unknown county"}, ${row.state_name || "Unknown state"}`;

}



function syncAnalysisVariableOptions() {

  if (!els.analysisXSelect || !els.analysisYSelect || !variables.length) return;



  const available = variables.filter(Boolean);

  if (!available.length) return;



  if (!state.analysisX || !available.includes(state.analysisX)) {

    state.analysisX = available.includes("poverty_rate")

      ? "poverty_rate"

      : available.find((variable) => variable !== state.variable) || available[0];

  }



  if (!state.analysisY || !available.includes(state.analysisY)) {

    state.analysisY = available.includes(state.variable)

      ? state.variable

      : available.find((variable) => variable !== state.analysisX) || available[0];

  }



  if (state.analysisX === state.analysisY && available.length > 1) {

    state.analysisX = available.find((variable) => variable !== state.analysisY) || available[0];

  }



  setGroupedVariableOptions(els.analysisXSelect, available, state.analysisX);

  setGroupedVariableOptions(els.analysisYSelect, available, state.analysisY);

}



function pearsonCorrelation(xValues, yValues) {

  const count = Math.min(xValues.length, yValues.length);

  if (count < 2) return NaN;



  const xMean = mean(xValues);

  const yMean = mean(yValues);

  let numerator = 0;

  let xSquared = 0;

  let ySquared = 0;



  for (let index = 0; index < count; index += 1) {

    const xDelta = xValues[index] - xMean;

    const yDelta = yValues[index] - yMean;

    numerator += xDelta * yDelta;

    xSquared += xDelta ** 2;

    ySquared += yDelta ** 2;

  }



  const denominator = Math.sqrt(xSquared * ySquared);

  return denominator ? numerator / denominator : NaN;

}



function linearRegression(xValues, yValues) {

  if (xValues.length < 2) return { slope: NaN, intercept: NaN };

  const xMean = mean(xValues);

  const yMean = mean(yValues);

  let numerator = 0;

  let denominator = 0;



  for (let index = 0; index < xValues.length; index += 1) {

    const xDelta = xValues[index] - xMean;

    numerator += xDelta * (yValues[index] - yMean);

    denominator += xDelta ** 2;

  }



  if (!denominator) return { slope: NaN, intercept: NaN };

  const slope = numerator / denominator;

  return { slope, intercept: yMean - slope * xMean };

}



function analysisBaseRows() {

  const sourceRows = state.geography === "tract"

    ? [...tractRowsByState.values()].flat()

    : rows;



  return sourceRows.filter(

    (row) =>

      Number(row.year) === Number(state.year) &&

      rowMatchesStates(row) &&

      rowMatchesDrawnArea(row) &&

      (state.geography === "state" ||

        state.countyKey === "All counties" ||

        countySelectionKey(row) === state.countyKey),

  );

}



async function tractAnalysisRows() {

  const event = currentEventConfig();

  if (event) return analysisBaseRows();



  if (!state.selectedStates.length) {

    return null;

  }



  const selectedFips = Object.entries(TRACT_STATES)

    .filter(([, stateName]) => state.selectedStates.includes(stateName))

    .map(([fips]) => fips);



  const pairMaps = await Promise.all(

    [state.analysisX, state.analysisY].map(async (variable) => {

      const variableRows = (

        await Promise.all(

          selectedFips.map((fips) =>

            loadTractStateData(fips, { variable, updateUi: false }),

          ),

        )

      ).flat();

      return new Map(

        variableRows

          .filter((row) => Number(row.year) === Number(state.year))

          .map((row) => [String(row.GEOID).padStart(11, "0"), row]),

      );

    }),

  );



  const [xRows, yRows] = pairMaps;

  const joined = [];



  xRows.forEach((xRow, geoid) => {

    const yRow = yRows.get(geoid);

    if (!yRow) return;

    const row = {

      ...xRow,

      [state.analysisY]: yRow[state.analysisY],

    };

    if (

      rowMatchesStates(row) &&

      rowMatchesDrawnArea(row) &&

      (state.countyKey === "All counties" || countySelectionKey(row) === state.countyKey)

    ) {

      joined.push(row);

    }

  });



  return joined;

}



function renderAnalysisSummary(pairs, correlation, regression) {

  const rSquared = Number.isFinite(correlation) ? correlation ** 2 : NaN;

  const cards = [

    ["Observations", pairs.length.toLocaleString()],

    ["Pearson r", Number.isFinite(correlation) ? correlation.toFixed(3) : "-"],

    ["R²", Number.isFinite(rSquared) ? rSquared.toFixed(3) : "-"],

    ["Slope", Number.isFinite(regression.slope) ? regression.slope.toLocaleString(undefined, { maximumFractionDigits: 3 }) : "-"],

  ];



  els.analysisSummary.innerHTML = cards

    .map(

      ([label, value]) =>

        `<div class="summary-card"><div class="summary-label">${label}</div><div class="summary-value">${value}</div></div>`,

    )

    .join("");

}



async function renderAnalysis() {

  syncAnalysisVariableOptions();

  els.analysisMessage.classList.add("hidden");

  els.analysisMessage.textContent = "";



  if (!state.analysisX || !state.analysisY) return;



  if (state.analysisX === state.analysisY) {

    els.analysisMessage.textContent = "Choose two different variables to compare.";

    els.analysisMessage.classList.remove("hidden");

    els.analysisSummary.innerHTML = "";

    Plotly.purge(els.analysisChart);

    return;

  }



  if (state.geography === "tract" && !currentEventConfig() && !state.selectedStates.length) {

    els.analysisMessage.textContent =

      "Select one or more states before running tract-level relationship analysis. This avoids loading two variables for every census tract nationwide.";

    els.analysisMessage.classList.remove("hidden");

    els.analysisSummary.innerHTML = "";

    Plotly.purge(els.analysisChart);

    return;

  }



  els.analysisMessage.textContent = "Loading analysis data...";

  els.analysisMessage.classList.remove("hidden");



  const sourceRows = state.geography === "tract"

    ? await tractAnalysisRows()

    : analysisBaseRows();



  if (sourceRows === null) return;



  const pairs = sourceRows

    .filter(

      (row) =>

        validNumber(row[state.analysisX]) &&

        validNumber(row[state.analysisY]),

    )

    .map((row) => ({

      row,

      x: toNumber(row[state.analysisX]),

      y: toNumber(row[state.analysisY]),

    }));



  if (state.activeTab !== "stats" || state.statsView !== "relationships") return;



  if (pairs.length < 2) {

    els.analysisMessage.textContent =

      "Not enough matched observations are available for these variables and filters.";

    els.analysisMessage.classList.remove("hidden");

    els.analysisSummary.innerHTML = "";

    Plotly.purge(els.analysisChart);

    return;

  }



  els.analysisMessage.classList.add("hidden");

  const xValues = pairs.map((pair) => pair.x);

  const yValues = pairs.map((pair) => pair.y);

  const correlation = pearsonCorrelation(xValues, yValues);

  const regression = linearRegression(xValues, yValues);

  renderAnalysisSummary(pairs, correlation, regression);



  const dark = isDarkMode();

  const traces = [

    {

      type: "scatter",

      mode: "markers",

      x: xValues,

      y: yValues,

      text: pairs.map((pair) => analysisLocationLabel(pair.row)),

      marker: { size: 8, opacity: 0.65 },

      hovertemplate:

        "<b>%{text}</b><br>" +

        `${variableLabel(state.analysisX)}: %{x}<br>` +

        `${variableLabel(state.analysisY)}: %{y}<extra></extra>`,

      name: "Observations",

    },

  ];



  if (Number.isFinite(regression.slope) && Number.isFinite(regression.intercept)) {

    const xMin = Math.min(...xValues);

    const xMax = Math.max(...xValues);

    traces.push({

      type: "scatter",

      mode: "lines",

      x: [xMin, xMax],

      y: [

        regression.intercept + regression.slope * xMin,

        regression.intercept + regression.slope * xMax,

      ],

      line: { width: 3 },

      hoverinfo: "skip",

      name: "Linear fit",

    });

  }



  Plotly.react(

    els.analysisChart,

    traces,

    {

      ...plotTheme(),

      title: {

        text: `${variableLabel(state.analysisY)} vs. ${variableLabel(state.analysisX)}`,

        x: 0.01,

        font: { size: isMobile() ? 17 : 24 },

      },

      xaxis: {

        title: { text: axisTitle(state.analysisX) },

        automargin: true,

        gridcolor: dark ? "#374151" : "#e5e7eb",

        zerolinecolor: dark ? "#4b5563" : "#d1d5db",

      },

      yaxis: {

        title: { text: axisTitle(state.analysisY) },

        automargin: true,

        gridcolor: dark ? "#374151" : "#e5e7eb",

        zerolinecolor: dark ? "#4b5563" : "#d1d5db",

      },

      legend: { orientation: "h", y: -0.2 },

      margin: { l: 70, r: 20, t: 60, b: 80 },

      height: isMobile() ? 440 : 560,

      hovermode: "closest",

    },

    { responsive: true, displayModeBar: false, displaylogo: false },

  );

}



function syncLiveRiskModeUI() {
  const live = isLiveRiskMode();
  const infraCard = document.getElementById("infraLayerControl");
  if (infraCard) {
    infraCard.classList.toggle("hidden", !live);
  }
  document.querySelectorAll(".choropleth-only-field, .year-animation-field").forEach((el) => {
    el.classList.toggle("hidden", live);
  });
  if (els.countyCardBtn && live) {
    els.countyCardBtn.classList.add("hidden");
    els.countyCardBtn.setAttribute("hidden", "");
  }
  const drawBtn = document.getElementById("drawPolygonBtn");
  const compareBtn = document.getElementById("toggleCompareBtn");
  const bivariateBtn = document.getElementById("toggleBivariateBtn");
  [drawBtn, compareBtn, bivariateBtn].forEach((btn) => {
    if (!btn) return;
    btn.disabled = live;
    btn.classList.toggle("hidden", live);
  });
  if (live && els.drawSelectionNotice) {
    els.drawSelectionNotice.classList.remove("active");
  }
  if (live) {
    tractHoverPopup?.remove();
  }
  const bar = document.getElementById("interactiveColorbar");
  if (bar) {
    bar.classList.toggle("alerts-muted", live || (typeof weatherAlertsLayer !== "undefined" && weatherAlertsLayer.isEnabled()));
  }
}

function renderVisibility() {

  const sections = {

    map: els.mapSection,

    trend: els.trendSection,

    stats: els.statsSection,

    catmodel: els.catModelSection,

  };



  Object.entries(sections).forEach(([name, element]) => {

    element.classList.toggle("hidden", state.activeTab !== name);

  });

  const bar = document.getElementById("interactiveColorbar");

  if (bar) {

    bar.classList.toggle("hidden", state.activeTab !== "map");

  }

  document.body.dataset.activeTab = state.activeTab;
  syncLiveRiskModeUI();



  document.querySelectorAll(".dashboard-tab").forEach((button) => {

    const active = button.dataset.tab === state.activeTab;

    button.classList.toggle("active", active);

    button.setAttribute("aria-selected", String(active));

  });

}



function updateTabAvailability() {

  const hasNoTimeSeries = isLiveRiskMode() || isFemaVariable(state.variable) || state.variable === "median_homeowners_insurance";

  const trendButton = document.querySelector(

    '.dashboard-tab[data-tab="trend"]',

  );



  trendButton.disabled = hasNoTimeSeries;

  trendButton.setAttribute("aria-disabled", String(hasNoTimeSeries));



  trendButton.title = hasNoTimeSeries

    ? "Time-series data is unavailable for this variable."

    : "";



  if (hasNoTimeSeries && state.activeTab === "trend") {

    state.activeTab = "map";

  }

}



let cachedColorRange = null;

let cachedColorRangeKey = null;



function mapColorRange() {

  const key = `${state.geography}|${state.variable}|${state.scaleMode}|${state.selectedStates.join(",")}|${state.countyKey}|${state.tractStateFips}`;

  if (cachedColorRange && cachedColorRangeKey === key) {

    return cachedColorRange;

  }

  const allYearData = filtered({

    includeYear: false,

    includeCounty: true,

  });



  let values = allYearData.map((row) => row.value);

  if (isZeroIgnoredVariable(state.variable)) {

    values = values.filter((v) => Number.isFinite(v) && v > 0);

  }



  const range = colorRange(values, state.scaleMode);

  cachedColorRange = range;

  cachedColorRangeKey = key;

  return range;

}



function render() {

  scheduleUrlHashSync();

  updateTabAvailability();

  const data = filtered();

  const selectedStates = selectedStateNames();

  const countyRow =

    state.geography === "county" && state.countyKey !== "All counties"

      ? rows.find((row) => row.GEOID === state.countyKey)

      : null;

  const area = countyRow

    ? `${countyRow.county_name}, ${countyRow.state_name}`

    : drawnAreaActive

      ? "Custom drawn area"

    : selectedStates

      ? selectedStates.length === 1

        ? selectedStates[0]

        : `${selectedStates.length} selected ${state.geography === "global" ? "regions" : "states"}`

      : (state.geography === "global" ? "Worldwide" : "United States");



  if (isLiveRiskMode()) {
    els.dashboardTitle.textContent = `Live Risk & Critical Infrastructure in ${area}`;
    els.dashboardTitle.title = els.dashboardTitle.textContent;
    els.dashboardMeta.innerHTML =
      `<b>Mode:</b> Live NWS Alerts &amp; Critical Infrastructure &nbsp; | &nbsp; ` +
      `<b>Geography:</b> ${geographyLabel()} &nbsp; | &nbsp; ` +
      `<b>Area:</b> ${area}`;
  } else {
    els.dashboardTitle.textContent = `${variableLabel(state.variable)} in ${area} (${state.year})`;
    els.dashboardTitle.title = els.dashboardTitle.textContent;
    els.dashboardMeta.innerHTML =
      `<b>Variable:</b> ${variableLabel(state.variable)} &nbsp; | &nbsp; ` +
      `<b>Year:</b> ${state.year} &nbsp; | &nbsp; ` +
      `<b>Geography:</b> ${geographyLabel()} &nbsp; | &nbsp; ` +
      `<b>Area:</b> ${area} &nbsp; | &nbsp; ` +
      `<b>Rows:</b> ${data.length.toLocaleString()}`;
  }

  els.dashboardMeta.title = els.dashboardMeta.textContent;



  renderVisibility();



  if (state.geography === "tract") {

    const loadedTractRows = [...tractRowsByState.values()].reduce(

      (total, stateRows) =>

        total + stateRows.filter(

          (row) =>

            Number(row.year) === Number(state.year) &&

            rowMatchesStates(row) &&

            rowMatchesDrawnArea(row) &&

            validNumber(row[state.variable]),

        ).length,

      0,

    );



    els.dashboardMeta.innerHTML =

      `<b>Variable:</b> ${variableLabel(state.variable)} &nbsp; | &nbsp; ` +

      `<b>Year:</b> ${state.year} &nbsp; | &nbsp; ` +

      `<b>Geography:</b> Census Tract &nbsp; | &nbsp; ` +

      `<b>Area:</b> ${area} &nbsp; | &nbsp; ` +

      `<b>Rows:</b> ${loadedTractRows.toLocaleString()}`;



    if (!data.length) {

      els.status.textContent = tractLoadPromises.size

        ? "Loading census tract data for the selected states..."

        : "No census tract data matches these filters.";

    }



    if (state.activeTab === "map") renderMap(data);

    if (state.activeTab === "trend") renderTrend();

    if (state.activeTab === "stats") renderStats(data);

    if (state.activeTab === "catmodel") catModelTab.render().catch(console.error);

    return;

  }



  if (!data.length) {

    els.status.innerHTML = '<div class="error">No data matches these filters.</div>';

    Plotly.purge(els.mapChart);

    Plotly.purge(els.trendChart);

    Plotly.purge(els.insuranceCompositionChart);

    els.summaryCards.innerHTML = "";

    els.topTable.innerHTML = "";

    els.bottomTable.innerHTML = "";

    if (state.activeTab === "stats" && state.statsView === "events") {

      syncStatsViewVisibility();

      statsExplorer.renderEvents().catch(console.error);

    }

    if (state.activeTab === "catmodel") catModelTab.render().catch(console.error);

    return;

  }



  els.status.textContent = state.geography === "global"

    ? `Showing ${data.length.toLocaleString()} country records.`

    : `Showing ${data.length.toLocaleString()} ${geographyLabel().toLowerCase()} records.`;

  if (state.activeTab === "map") {

    renderMap(data);

    updateInteractiveColorbar();

  }

  if (state.activeTab === "trend") renderTrend();

  if (state.activeTab === "stats") renderStats(data);

  if (state.activeTab === "catmodel") catModelTab.render().catch(console.error);

}



function readForm() {

  const previousVariable = state.variable;



  state.variable = els.variableSelect.value;

  state.selectedStates = getSelectedValues(els.stateSelect);

  state.countyKey =

    state.geography !== "state"

      ? els.countySelect.value

      : "All counties";

  state.colorScale = els.colorScaleSelect.value;

  state.scaleMode = els.scaleModeSelect.value;



  if (state.variable !== previousVariable) {

    cachedColorRangeKey = null;

    if (state.geography === "tract" && !currentEventConfig()) {

      activeNationwideTractVariable = null;

      tractRowsByState.clear();

      Object.keys(TRACT_STATES).forEach((stateFips) => {

        const key = `${stateFips}|${state.variable}`;

        if (tractVariableRowsCache.has(key)) {

          const cached = tractVariableRowsCache.get(key);

          if (cached?.length && (state.variable in cached[0])) {

            tractRowsByState.set(stateFips, cached);

          }

        }

      });

    }

    syncYearAnimationControls({

      preserveYear: true,

    });

  } else {

    updateYearFromSlider({

      renderDashboard: false,

    });

  }

}



const parquetCache = new Map();



async function loadParquet(dataUrl) {

  if (parquetCache.has(dataUrl)) {

    return parquetCache.get(dataUrl);

  }



  els.status.textContent =

    `Downloading ${geographyLabel().toLowerCase()} Parquet data...`;



  const response = await fetch(dataUrl);

  if (!response.ok) {

    throw new Error(

      `Could not load ${dataUrl}. Put the Parquet file inside the dashboard data folder.`,

    );

  }



  const contentLength = Number(response.headers.get("content-length")) || 0;

  let parquetBuffer;



  if (response.body && contentLength > 0) {

    const reader = response.body.getReader();

    const chunks = [];

    let received = 0;

    while (true) {

      const { done, value } = await reader.read();

      if (done) break;

      chunks.push(value);

      received += value.length;

      const estimatedTotal = dataUrl.includes("county")

        ? Math.max(contentLength, 17.5 * 1024 * 1024)

        : Math.max(contentLength, received);

      const pct = Math.min(99, Math.round((received / estimatedTotal) * 100));

      const mbReceived = (received / (1024 * 1024)).toFixed(1);

      const mbTotal = (estimatedTotal / (1024 * 1024)).toFixed(1);

      els.status.textContent =

        `Downloading ${geographyLabel().toLowerCase()} data (${mbReceived} / ${mbTotal} MB · ${pct}%)...`;

    }

    const merged = new Uint8Array(received);

    let offset = 0;

    for (const chunk of chunks) {

      merged.set(chunk, offset);

      offset += chunk.length;

    }

    parquetBuffer = merged.buffer;

  } else {

    parquetBuffer = await response.arrayBuffer();

  }



  els.status.textContent = "Reading Parquet data in the browser (parsing rows)...";

  await new Promise((resolve) => setTimeout(resolve, 20));



  const rows = parquetReadObjects({ file: parquetBuffer });

  parquetCache.set(dataUrl, rows);

  return rows;

}



function parseCsv(text) {

  const lines = text.trim().split(/\r?\n/);

  if (!lines.length) return [];



  const parseLine = (line) => {

    const values = [];

    let value = "";

    let quoted = false;



    for (let index = 0; index < line.length; index += 1) {

      const character = line[index];

      if (character === '"' && line[index + 1] === '"' && quoted) {

        value += '"';

        index += 1;

      } else if (character === '"') {

        quoted = !quoted;

      } else if (character === "," && !quoted) {

        values.push(value);

        value = "";

      } else {

        value += character;

      }

    }

    values.push(value);

    return values;

  };



  const headers = parseLine(lines[0]);

  return lines.slice(1).filter(Boolean).map((line) => {

    const values = parseLine(line);

    return Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""]));

  });

}



// ---- USGS Earthquake live data helpers ----



function buildCountyBBoxes(geojson) {

  return geojson.features.map(f => {

    const rings = f.geometry.type === "Polygon"

      ? [f.geometry.coordinates[0]]

      : f.geometry.coordinates.map(p => p[0]);

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;

    for (const ring of rings) {

      for (const [x, y] of ring) {

        if (x < minX) minX = x; if (x > maxX) maxX = x;

        if (y < minY) minY = y; if (y > maxY) maxY = y;

      }

    }

    const fips = String(f.id || (f.properties && (f.properties.GEOID || f.properties.geoid)) || "").padStart(5, "0");

    return { fips, feature: f, bbox: [minX, minY, maxX, maxY] };

  });

}



function aggregateQuakesByCounty(eqFeatures, countyBBoxes) {

  const result = new Map(countyBBoxes.map(c => [c.fips, { count: 0, mags: [] }]));

  for (const eq of eqFeatures) {

    if (!eq.geometry) continue;

    const [lon, lat] = eq.geometry.coordinates;

    const mag = eq.properties.mag;

    // Rough US + territories bounding box

    if (lat < 17 || lat > 72 || lon < -180 || lon > -60) continue;

    const pt = { type: "Feature", geometry: { type: "Point", coordinates: [lon, lat] } };

    for (const county of countyBBoxes) {

      const [minX, minY, maxX, maxY] = county.bbox;

      if (lon < minX - 0.05 || lon > maxX + 0.05 || lat < minY - 0.05 || lat > maxY + 0.05) continue;

      if (booleanPointInPolygon(pt, county.feature)) {

        const d = result.get(county.fips);

        d.count++;

        if (mag != null && mag > -9) d.mags.push(mag);

        break;

      }

    }

  }

  return result;

}



// ---- End USGS helpers ----



async function loadSpecificEvent(eventId) {

  const event = EVENT_CONFIGS[eventId];

  if (!event) throw new Error(`Unknown event: ${eventId}`);

  const prefix = event.prefix;

  stopYearAnimation();

  state.dataMode = eventId;

  const targetVar = els.variableSelect.value;

  const isNoaa = ["total_damage", "property_damage", "crop_damage", "fema_ia_registrations", "fema_ia_ihp_amount", "oct_mar_precip", "oct_mar_precip_anomaly"].includes(targetVar);

  if (isNoaa) {

    state.geography = "county";

  } else {

    state.geography = event.geography || "tract";

  }

  state.selectedStates = event.initialStates ? [...event.initialStates] : (event.states ? [...event.states] : []);

  state.countyKey = "All counties";

  state.activeTab = "map";

  state.year = event.year;



  els.dataModeSelect.value = eventId;

  els.geographySelect.value = state.geography;

  syncGeographySelectLocking();

  els.geographySelect.disabled = true;

  const eventLoadingLabel = event.loadingLabel || (event.kind === "nfip" ? "NFIP claims" : (event.kind === "fema_pa" ? "Public Assistance" : "damage inspections"));

  els.status.textContent = `Loading ${event.name} ${eventLoadingLabel} by ...`;



  // ---- USGS live earthquake branch ----

  if (event.kind === "usgs_earthquake") {

    els.status.textContent = "Fetching live earthquake data from USGS...";

    await loadCountyLookup();

    const countyNames = new Map(countyLookup.map(c => [String(c.geoid).padStart(5, "0"), c.name]));



    // Fetch county GeoJSON for point-in-polygon and all 3 USGS feeds in parallel

    const [countyGeoJson, monthGj, weekGj, dayGj] = await Promise.all([

      fetch("data/us_counties_geojson.json").then(r => r.json()),

      fetch("https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_month.geojson").then(r => r.json()),

      fetch("https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_week.geojson").then(r => r.json()),

      fetch("https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson").then(r => r.json()),

    ]);



    els.status.textContent = "Aggregating earthquakes by county (this may take a moment)...";

    const countyBBoxes = buildCountyBBoxes(countyGeoJson);

    const monthAgg = aggregateQuakesByCounty(monthGj.features, countyBBoxes);

    const weekAgg  = aggregateQuakesByCounty(weekGj.features,  countyBBoxes);

    const dayAgg   = aggregateQuakesByCounty(dayGj.features,   countyBBoxes);



    const maxMag = arr => arr.length ? Math.max(...arr) : null;

    const avgMag = arr => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null;



    rows = countyBBoxes.map(({ fips }) => {

      const m = monthAgg.get(fips) || { count: 0, mags: [] };

      const w = weekAgg.get(fips)  || { count: 0, mags: [] };

      const d = dayAgg.get(fips)   || { count: 0, mags: [] };

      return normalizeRow({

        GEOID: fips,

        year: event.year,

        state: fips.slice(0, 2),

        county: fips.slice(2, 5),

        state_name: TRACT_STATES[fips.slice(0, 2)] || "Unknown state",

        county_name: countyNames.get(fips) || "Unknown county",

        tract_name: null,

        usgs_eq_count_month:  m.count || null,

        usgs_eq_count_week:   w.count || null,

        usgs_eq_count_day:    d.count || null,

        usgs_eq_max_mag_month: maxMag(m.mags),

        usgs_eq_max_mag_week:  maxMag(w.mags),

        usgs_eq_avg_mag_month: avgMag(m.mags),

        usgs_eq_avg_mag_week:  avgMag(w.mags),

      });

    });



    if (state.geography === "county") {

      const uniqueRows = new Map();

      rows.forEach(r => uniqueRows.set(r.GEOID, r));

      rows = Array.from(uniqueRows.values());

    }

    tractRowsByState.clear();

    activeNationwideTractVariable = null;

    rows.forEach(row => {

      const stateFips = row.GEOID.slice(0, 2);

      if (!tractRowsByState.has(stateFips)) tractRowsByState.set(stateFips, []);

      tractRowsByState.get(stateFips).push(row);

    });



    variables = [...event.variables];

    state.variable = targetVar && event.variables.includes(targetVar) ? targetVar : event.initialVariable;

    setGroupedVariableOptions(els.variableSelect, variables, state.variable);

    syncAnalysisVariableOptions();

    setMultiSelectOptions(els.stateSelect, event.states || Object.values(TRACT_STATES), state.selectedStates);

    syncYearAnimationControls({ preserveYear: true });

    syncGeographyControls();

    syncCountyOptions();

    renderStatePicker();

    lastTractStateFitKey = null;

    tractMap?.removeFeatureState({ source: "us-tracts", sourceLayer: "tracts" });

    render();

    return;

  }

  // ---- End USGS branch ----



  await loadCountyLookup();

  const response = await fetch(event.dataUrl + "?v=" + Date.now());

  if (!response.ok) {

    throw new Error(

      `Could not load ${event.dataUrl}. Put ${event.dataUrl.split("/").at(-1)} inside the dashboard data folder.`,

    );

  }



  const countyNames = new Map(

    countyLookup.map((county) => [

      String(county.geoid).padStart(5, "0"),

      county.name,

    ]),

  );



  let parsedRows = parseCsv(await response.text());

    if (event.countyDataUrl) {

      const countyResponse = await fetch(event.countyDataUrl + "?v=" + Date.now());

      const countyRows = parseCsv(await countyResponse.text());

      const countyMap = new Map();

      countyRows.forEach(row => {

          countyMap.set(String(row.GEOID).padStart(5, "0"), row);

      });

      const seenCounties = new Set();

      parsedRows.forEach(row => {

          const countyGeoid = String(row.GEOID).padStart(11, "0").slice(0, 5);

          seenCounties.add(countyGeoid);

          const countyData = countyMap.get(countyGeoid) || {};

          const { GEOID, ...restCountyData } = countyData;

          Object.assign(row, restCountyData);

      });

      countyRows.forEach(row => {

          const countyGeoid = String(row.GEOID).padStart(5, "0");

          if (!seenCounties.has(countyGeoid)) {

              parsedRows.push({

                  GEOID: countyGeoid,

                  ...row

              });

          }

      });

    }

    rows = parsedRows.map((row) => {

    const isCounty = state.geography === "county";

    const geoidLen = isCounty ? 5 : 11;

    let geoid = String(row.GEOID);

    if (!isCounty && geoid.length === 5) geoid = geoid + "999999";

    if (isCounty) geoid = geoid.slice(0, 5).padStart(5, "0");

    else geoid = geoid.padStart(11, "0");

    const eventValues = event.kind === "nfip"

      ? {

          [`${prefix}claim_count`]: row.claim_count,

          [`${prefix}claims_per_1000_residents`]: row.claims_per_1000_residents,

          [`${prefix}total_claim_payments`]: row.total_claim_payments,

          [`${prefix}claim_payments_per_capita`]: row.claim_payments_per_capita,

          [`${prefix}average_payment_per_claim`]: row.average_payment_per_claim,

          [`${prefix}building_payments`]: row.building_payments,

          [`${prefix}contents_payments`]: row.contents_payments,

          [`${prefix}icc_payments`]: row.icc_payments,

          ...(event.extraVariables ? Object.fromEntries(event.extraVariables.map(v => [v, row[v]])) : {})

        }

      : Object.fromEntries(event.variables.map((variable) => [

          variable,

          row[variable.replace(prefix || "", "")],

        ]));

    return normalizeRow({

      GEOID: geoid,

      year: event.year,

      state: geoid.slice(0, 2),

      county: geoid.slice(2, 5),

      state_name: TRACT_STATES[geoid.slice(0, 2)] || "Unknown state",

      county_name: countyNames.get(geoid.slice(0, 5)) || "Unknown county",

      tract_name: isCounty ? null : `Census Tract ${geoid.slice(5)}`,

      ...eventValues,

    });

  });



  if (state.geography === "county") {

      const uniqueRows = new Map();

      rows.forEach(r => uniqueRows.set(r.GEOID, r));

      rows = Array.from(uniqueRows.values());

  }



  tractRowsByState.clear();

  activeNationwideTractVariable = null;

  rows.forEach((row) => {

    const stateFips = row.GEOID.slice(0, 2);

    if (!tractRowsByState.has(stateFips)) tractRowsByState.set(stateFips, []);

    tractRowsByState.get(stateFips).push(row);

  });



  variables = [...event.variables];

  state.variable = targetVar && event.variables.includes(targetVar) ? targetVar : event.initialVariable;

  setGroupedVariableOptions(els.variableSelect, variables, state.variable);

  syncAnalysisVariableOptions();

  setMultiSelectOptions(

    els.stateSelect,

    event.states || Object.values(TRACT_STATES),

    state.selectedStates,

  );

  syncYearAnimationControls({ preserveYear: true });

  syncGeographyControls();

  syncCountyOptions();

  renderStatePicker();



  lastTractStateFitKey = null;

  tractMap?.removeFeatureState({ source: "us-tracts", sourceLayer: "tracts" });

  render();

}



async function loadGeography({ preserveVariable = true } = {}) {

  stopYearAnimation();

  cachedColorRangeKey = null;



  const config = geographyConfig();

  const previousVariable = state.variable;



  // Census tracts are rendered from the nationwide PMTiles archive while

  // attribute values are loaded from the state-level Parquet files.

  if (state.geography === "tract") {

    state.selectedStates = [];

    state.countyKey = "All counties";

    state.activeTab = "map";

    activeNationwideTractVariable = null;

    tractRowsByState.clear();



    // Ensure we have county-level reference rows for available years and variable list

    if (!cachedCountyRows || !rows.length || !rows[0]?.total_population) {

      if (!cachedCountyRows) {

        const parquetRows = await loadParquet("data/acs_county_year_fema_flood_risk.parquet");

        cachedCountyRows = parquetRows.map(normalizeRow);

      }

      rows = cachedCountyRows;

    }



    variables = Object.keys(labels)

      .filter((column) => Object.prototype.hasOwnProperty.call(rows[0], column))

      .filter((column) => !isGlobalVariable(column))

      .filter((column) => rows.some((row) => validNumber(row[column])))

      .sort((a, b) => variableLabel(a).localeCompare(variableLabel(b)));



    if (isGlobalVariable(state.variable) || !variables.includes(state.variable) || !state.variable || (state.dataMode !== "live_risk" && getVariableCategory(state.variable) !== state.dataMode)) {

      if (state.dataMode === "fema") {

        state.variable = variables.includes("fema_risk_score") ? "fema_risk_score" : variables[0];

      } else if (state.dataMode === "agriculture") {

        state.variable = variables.includes("ag_loss_cost_rate") ? "ag_loss_cost_rate" : (variables.includes("fema_drought_total_exposure") ? "fema_drought_total_exposure" : variables[0]);

      } else {

        state.variable = variables.includes("total_population") ? "total_population" : variables[0];

      }

    }



    await loadCountyLookup();

    setGroupedVariableOptions(els.variableSelect, variables, state.variable);

    if (els.dataModeSelect && els.dataModeSelect.value !== state.dataMode) {

      els.dataModeSelect.value = state.dataMode;

    }

    syncAnalysisVariableOptions();

    syncYearAnimationControls({ preserveYear: true });

    setMultiSelectOptions(

      els.stateSelect,

      Object.values(TRACT_STATES).sort((a, b) => a.localeCompare(b)),

      state.selectedStates,

    );

    syncGeographyControls();

    syncCountyOptions();

    if (mapDraw) updateDrawSelection({ rerender: false });

    els.status.textContent = "Loading Census tract data by state...";

    Plotly.purge(els.mapChart);

    lastMapWasMobile = null;

    render();

    return;

  }



  els.status.textContent = `Loading ${config.label.toLowerCase()} data...`;



  const dataUrl = typeof config.dataUrl === "function"

    ? config.dataUrl(state.tractStateFips)

    : config.dataUrl;

  const geojsonUrl = typeof config.geojsonUrl === "function"

    ? config.geojsonUrl(state.tractStateFips)

    : config.geojsonUrl;



  const [parquetRows, geoResponse] = await Promise.all([

    loadParquet(dataUrl),

    fetch(geojsonUrl),

  ]);



  if (!geoResponse.ok) {

    throw new Error(

      `Could not load ${geojsonUrl}. Put the GeoJSON file inside the dashboard data folder.`,

    );

  }



  geojson = await geoResponse.json();

  rows = parquetRows.map(normalizeRow);

  if (state.geography === "county") {

    cachedCountyRows = rows;

  }



  if (!rows.length) {

    throw new Error(`${config.label} Parquet loaded but contained no rows.`);

  }



  if (state.geography === "global") {

    variables = GLOBAL_VARIABLES.filter((column) =>

      Object.prototype.hasOwnProperty.call(rows[0], column) || true

    );

  } else {

    variables = Object.keys(labels)

      .filter((column) => Object.prototype.hasOwnProperty.call(rows[0], column))

      .filter((column) => !isGlobalVariable(column))

      .filter((column) => rows.some((row) => validNumber(row[column])))

      .sort((a, b) => variableLabel(a).localeCompare(variableLabel(b)));

  }



  if (!variables.length) {

    throw new Error(

      `No numeric dashboard variables were found for ${config.label}.`,

    );

  }



  if (preserveVariable && variables.includes(previousVariable) && (state.dataMode === "live_risk" || !isAnnualMode(state.dataMode) || getVariableCategory(previousVariable) === state.dataMode)) {

    state.variable = previousVariable;

  } else {

    if (state.geography === "global") {

      state.variable = variables.includes("ndgain_index")

        ? "ndgain_index"

        : (variables.includes("inform_risk") ? "inform_risk" : variables[0]);

    } else if (state.dataMode === "fema") {

      state.variable = variables.includes("fema_risk_score")

        ? "fema_risk_score"

        : variables[0];

    } else if (state.dataMode === "agriculture") {

      state.variable = variables.includes("ag_loss_cost_rate")

        ? "ag_loss_cost_rate"

        : (variables.includes("fema_drought_total_exposure") ? "fema_drought_total_exposure" : variables[0]);

    } else {

      state.variable = variables.includes("total_population")

        ? "total_population"

        : variables[0];

    }

  }



  state.selectedStates = [];

  state.countyKey = "All counties";

  state.activeTab = "map";



  const states = [

    ...new Set(rows.map((row) => row.state_name).filter(Boolean)),

  ].sort();



  setGroupedVariableOptions(els.variableSelect, variables, state.variable);

  if (els.dataModeSelect && els.dataModeSelect.value !== state.dataMode) {

    els.dataModeSelect.value = state.dataMode;

  }

  syncAnalysisVariableOptions();

  setMultiSelectOptions(els.stateSelect, states, state.selectedStates);



  syncYearAnimationControls({ preserveYear: false });

  syncGeographyControls();

  syncCountyOptions();

  if (mapDraw) updateDrawSelection({ rerender: false });



  Plotly.purge(els.mapChart);

  Plotly.purge(els.trendChart);

  lastMapWasMobile = null;



  render();

}



const statsExplorer = createStatsExplorer({

  getState: () => state,

  getVariables: () => variables,

  variableLabel,

  formatValue,

  escapeHtml,

  axisTitle,

  isDarkMode,

  plotTheme,

  isMobile,

  geographyPlural,

  eventConfigs: EVENT_CONFIGS,

  parseCsv,

  tractStates: TRACT_STATES,

  getCountyNames: async () => {

    await loadCountyLookup();

    return new Map(

      countyLookup.map((county) => [String(county.geoid).padStart(5, "0"), county.name]),

    );

  },

});



const riskCard = createRiskCard({

  getState: () => state,

  getRows: () => rows,

  getCachedCountyRows: () => cachedCountyRows,

  getInfrastructureSummary: (opts) => infraLayer.getInfrastructureSummary(opts),

  getCountyLookup: async () => {

    await loadCountyLookup();

    return countyLookup;

  },

  loadParquet,

  formatValue,

  variableLabel,

  escapeHtml,

  isDarkMode,

  tractStates: TRACT_STATES,

  tractVariableRowsCache,

  adminMapRows,

});

const catModelTab = createCatModelTab({
  getState: () => state,
  getPlotTheme: plotTheme,
  isDarkMode,
  escapeHtml,
  loadParquet,
  loadTractMetadata,
  tractStates: TRACT_STATES,
  ensureCountyRows: async () => {
    if (cachedCountyRows && cachedCountyRows.length) return cachedCountyRows;
    const parquetRows = await loadParquet("data/acs_county_year_fema_flood_risk.parquet");
    cachedCountyRows = parquetRows.map(normalizeRow);
    return cachedCountyRows;
  },
  getCountyLookup: async () => {
    await loadCountyLookup();
    return countyLookup;
  },
  getFilteredMapSelection: () => {
    if (state.geography === "tract") {
      const tractList = filtered();
      if (tractList && tractList.length) return tractList;
    }
    if (state.geography === "county") return filtered();
    return (cachedCountyRows || []).filter((r) => Number(r.year) === 2023 && rowMatchesStates(r));
  },
});



els.statsViewTabs.addEventListener("click", (event) => {

  const button = event.target.closest("[data-stats-view]");

  if (!button) return;

  state.statsView = button.dataset.statsView;

  render();

});



els.analysisXSelect.addEventListener("change", () => {

  state.analysisX = els.analysisXSelect.value;

  renderAnalysis().catch(console.error);

});



els.analysisYSelect.addEventListener("change", () => {

  state.analysisY = els.analysisYSelect.value;

  renderAnalysis().catch(console.error);

});



async function init() {

  isRestoringUrlState = true;

  try {

    const validGeos = ["county", "state", "tract", "global"];

    state.geography = validGeos.includes(initialHashState.geo) ? initialHashState.geo : "county";

    const hasValidMode = initialHashState.mode && els.dataModeSelect?.querySelector(`option[value="${CSS.escape(initialHashState.mode)}"]`);

    state.dataMode = hasValidMode ? initialHashState.mode : "census";

    state.variable = initialHashState.var || (state.dataMode === "fema" ? "fema_risk_score" : "total_population");

    if (els.dataModeSelect) {

      els.dataModeSelect.value = state.dataMode;

    }

    els.geographySelect.value = state.geography;

    syncGeographySelectLocking();

    state.colorScale = initialHashState.pal || "Viridis";

    if (els.colorScaleSelect && [...els.colorScaleSelect.options].some((o) => o.value === state.colorScale || o.text === state.colorScale)) {

      els.colorScaleSelect.value = state.colorScale;

    }

    state.scaleMode = initialHashState.sc === "full" ? "full" : "robust";

    if (els.scaleModeSelect) {

      els.scaleModeSelect.value = state.scaleMode;

    }

    state.activeTab = ["map", "trend", "stats"].includes(initialHashState.tab) ? initialHashState.tab : "map";



    await loadGeography({ preserveVariable: Boolean(initialHashState.var) });



    let needsPostRestoreRender = false;

    if (Array.isArray(initialHashState.st) && initialHashState.st.length && state.geography !== "global") {

      const availableSet = new Set([...els.stateSelect.options].map((o) => o.value));

      const matched = initialHashState.st.filter((s) => availableSet.has(s));

      if (matched.length) {

        state.selectedStates = matched;

        setMultiSelectOptions(els.stateSelect, [...availableSet], state.selectedStates);

        syncCountyOptions();

        needsPostRestoreRender = true;

      }

    }

    if (initialHashState.cnty && state.geography === "county") {

      state.countyKey = initialHashState.cnty;

      syncCountyOptions();

      needsPostRestoreRender = true;

    }

    if (Number.isFinite(initialHashState.yr) && availableYears.includes(initialHashState.yr)) {

      state.year = initialHashState.yr;

      if (els.yearSlider) els.yearSlider.value = String(currentYearIndex());

      if (els.yearDisplay) els.yearDisplay.textContent = String(state.year);

      needsPostRestoreRender = true;

    }

    if (initialHashState.tab && ["map", "trend", "stats"].includes(initialHashState.tab)) {

      state.activeTab = initialHashState.tab;

      needsPostRestoreRender = true;

    }



    if (needsPostRestoreRender) {

      render();

    }



    if (isLiveRiskMode()) {

      await activateLiveRiskLayers({ restoreFromHash: true });

    }

  } catch (error) {

    els.status.innerHTML =

      `<div class="error">${escapeHtml(error.message)}</div>`;

    console.error(error);

  } finally {

    isRestoringUrlState = false;

    scheduleUrlHashSync();

  }

}



els.countyPickerButton.addEventListener("click", () => {

  const willOpen = els.countyMenu.classList.contains("hidden");



  els.countyMenu.classList.toggle("hidden", !willOpen);

  els.countyPickerButton.setAttribute(

    "aria-expanded",

    String(willOpen),

  );



  if (willOpen) {

    els.countySearch.value = "";

    filterCountyOptions("");



    window.setTimeout(() => {

      els.countySearch.focus();

    }, 0);

  }

});



els.countySearch.addEventListener("input", () => {

  filterCountyOptions(els.countySearch.value);

});



els.countyOptions.addEventListener("click", (event) => {

  const option = event.target.closest(".county-option");

  if (!option) return;



  state.countyKey = option.dataset.countyKey;

  els.countySelect.value = state.countyKey;

  els.countyPickerText.textContent =

    option.textContent.trim();



  els.countyMenu.classList.add("hidden");

  els.countyPickerButton.setAttribute(

    "aria-expanded",

    "false",

  );



  if (state.geography === "tract" && state.countyKey !== "All counties") {

    zoomToTractCounty(state.countyKey);

  } else if (state.geography === "tract") {

    tractMap?.getSource("selected-county")?.setData({

      type: "FeatureCollection",

      features: [],

    });

  }

});



function zoomToTractCounty(countyGeoid) {

  if (!tractMap?.getSource("us-tracts")) return;



  const lookupCounty = countyLookup?.find((county) => county.geoid === countyGeoid);

  if (lookupCounty) {

    const [west, south, east, north] = lookupCounty.bounds;

    tractMap.fitBounds(

      [[west, south], [east, north]],

      { padding: MAP_FIT_PADDING, maxZoom: 11, duration: 700 },

    );

    highlightTractCounty(countyGeoid);

    return;

  }



  const bounds = new maplibregl.LngLatBounds();

  const extendCoordinates = (coordinates) => {

    if (typeof coordinates[0] === "number") {

      bounds.extend(coordinates);

      return;

    }

    coordinates.forEach(extendCoordinates);

  };



  tractMap

    .querySourceFeatures("us-tracts", { sourceLayer: "tracts" })

    .filter((feature) => String(feature.id).padStart(11, "0").slice(0, 5) === countyGeoid)

    .forEach((feature) => extendCoordinates(feature.geometry.coordinates));



  if (!bounds.isEmpty()) {

    tractMap.fitBounds(bounds, { padding: MAP_FIT_PADDING, maxZoom: 11, duration: 700 });

  }



  highlightTractCounty(countyGeoid);

}



async function loadCountyLookup() {

  if (countyLookup) return countyLookup;

  const response = await fetch("data/county_lookup.json");

  if (!response.ok) throw new Error("Could not load the county lookup file.");

  countyLookup = await response.json();

  return countyLookup;

}



async function highlightTractCounty(countyGeoid) {

  if (!tractMap?.getSource("selected-county")) return;

  if (!tractCountyBoundaries) {

    const response = await fetch("data/us_counties_geojson.json");

    if (!response.ok) return;

    tractCountyBoundaries = await response.json();

  }

  const features = tractCountyBoundaries.features.filter((feature) =>

    String(feature.id || feature.properties?.GEOID || "").padStart(5, "0") === countyGeoid,

  );

  tractMap.getSource("selected-county").setData({ type: "FeatureCollection", features });

}





async function activateLiveRiskLayers({ restoreFromHash = false } = {}) {
  const alertsCb = document.getElementById("nwsAlertsCheckbox");
  const roadsCb = document.getElementById("infraRoadsCheckbox");

  if (restoreFromHash && initialHashState && (initialHashState.alerts || initialHashState.infra?.length || initialHashState.live?.length || initialHashState.roads || initialHashState.rivers || initialHashState.nfhl)) {
    if (initialHashState.alerts && alertsCb && !alertsCb.checked) {
      alertsCb.checked = true;
      alertsCb.dispatchEvent(new Event("change"));
    }
    if (Array.isArray(initialHashState.infra)) {
      for (const key of initialHashState.infra) {
        const cb = document.querySelector(`.infra-checkbox[data-infra-key="${key}"]`);
        if (cb && !cb.checked) {
          cb.checked = true;
          cb.dispatchEvent(new Event("change"));
        }
      }
    }
    if (Array.isArray(initialHashState.live)) {
      for (const key of initialHashState.live) {
        const cb = document.querySelector(`.live-feed-checkbox[data-live-feed="${key}"]`);
        if (cb && !cb.checked) {
          cb.checked = true;
          cb.dispatchEvent(new Event("change"));
        }
      }
    }
    if (initialHashState.roads && roadsCb && !roadsCb.checked) {
      roadsCb.checked = true;
      roadsCb.dispatchEvent(new Event("change"));
    }
    const riversCb = document.getElementById("infraRiversCheckbox");
    if (initialHashState.rivers && riversCb && !riversCb.checked) {
      riversCb.checked = true;
      riversCb.dispatchEvent(new Event("change"));
    }
    const nfhlCb = document.getElementById("infraNfhlCheckbox");
    if (initialHashState.nfhl && nfhlCb && !nfhlCb.checked) {
      nfhlCb.checked = true;
      nfhlCb.dispatchEvent(new Event("change"));
    }
    return;
  }

  if (els.status) {
    els.status.textContent = "Live Risk mode active. Toggle alerts, infrastructure, roads, or routing on the left.";
  }
}

function clearLiveRiskLayers() {
  const alertsCb = document.getElementById("nwsAlertsCheckbox");
  const roadsCb = document.getElementById("infraRoadsCheckbox");
  const clearRouteBtn = document.getElementById("infraRouteClearBtn");

  if (alertsCb && alertsCb.checked) {
    alertsCb.checked = false;
    alertsCb.dispatchEvent(new Event("change"));
  }
  document.querySelectorAll('.infra-checkbox[data-infra-key]').forEach((cb) => {
    if (cb.checked) {
      cb.checked = false;
      cb.dispatchEvent(new Event("change"));
    }
  });
  document.querySelectorAll('.live-feed-checkbox[data-live-feed]').forEach((cb) => {
    if (cb.checked) {
      cb.checked = false;
      cb.dispatchEvent(new Event("change"));
    }
  });
  if (typeof liveHazardsLayer !== "undefined") {
    liveHazardsLayer.clearAll();
  }
  if (roadsCb && roadsCb.checked) {
    roadsCb.checked = false;
    roadsCb.dispatchEvent(new Event("change"));
  }
  const riversCb = document.getElementById("infraRiversCheckbox");
  if (riversCb && riversCb.checked) {
    riversCb.checked = false;
    riversCb.dispatchEvent(new Event("change"));
  }
  const nfhlCb = document.getElementById("infraNfhlCheckbox");
  if (nfhlCb && nfhlCb.checked) {
    nfhlCb.checked = false;
    nfhlCb.dispatchEvent(new Event("change"));
  }
  if (typeof setInfraRoutePickMode === "function") {
    setInfraRoutePickMode(false);
  }
  if (clearRouteBtn && !clearRouteBtn.classList.contains("hidden")) {
    clearRouteBtn.click();
  }
}

els.dataModeSelect.addEventListener("change", async () => {

  try {

    const selectedMode = els.dataModeSelect.value;

    const prevMode = state.dataMode;

    if (prevMode === "live_risk" && selectedMode !== "live_risk") {

      clearLiveRiskLayers();

    }

    if (EVENT_CONFIGS[selectedMode]) {

      await loadSpecificEvent(selectedMode);

      syncGeographySelectLocking();

      return;

    }



    stopYearAnimation();



    if (selectedMode === "global") {

      state.dataMode = "global";

      state.geography = "global";

      els.geographySelect.disabled = false;

      syncGeographySelectLocking();

      tractRowsByState.clear();

      activeNationwideTractVariable = null;

      tractMap?.removeFeatureState({ source: "us-tracts", sourceLayer: "tracts" });

      if (!isGlobalVariable(state.variable)) {

        state.variable = "ndgain_index";

      }

      await loadGeography({ preserveVariable: true });

      return;

    }



    if (selectedMode === "live_risk") {

      state.dataMode = "live_risk";

      els.dataModeSelect.value = "live_risk";

      els.geographySelect.disabled = false;

      syncGeographySelectLocking();

      state.activeTab = "map";

      if (mapCompare && mapCompare.isActive()) mapCompare.disable();

      if (bivariateMap && bivariateMap.isActive()) bivariateMap.disable();

      if (drawnAreaActive || isDrawModeActive()) {
        lastDrawFinishTime = Date.now();
        mapDraw?.deleteAll();
        mapDraw?.changeMode("simple_select");
        updateDrawSelection({ rerender: false });
        updateDrawButtonUI(false);
      }

      if (!rows.length || !isAnnualMode(prevMode) || state.geography === "global") {

        if (state.geography === "global") state.geography = "county";

        state.variable = "fema_risk_score";

        await loadGeography({ preserveVariable: true });

      } else {

        render();

        _applyBandClassificationInternal();

      }

      await activateLiveRiskLayers({ restoreFromHash: false });

      return;

    }



    // "census", "fema", or "agriculture"

    state.dataMode = selectedMode;

    els.dataModeSelect.value = selectedMode;

    els.geographySelect.disabled = false;

    syncGeographySelectLocking();



    // Assign default variable for selected category

    if (selectedMode === "census") {

      state.variable = "total_population";

    } else if (selectedMode === "fema") {

      state.variable = "fema_risk_score";

    } else if (selectedMode === "agriculture") {

      state.variable = "ag_loss_cost_rate";

    }



    if (!isAnnualMode(prevMode) || state.geography === "global" || state.geography === "tract") {

      if (state.geography !== "tract") {

        state.geography = "county";

      }

      state.selectedStates = [];

      state.countyKey = "All counties";

      tractRowsByState.clear();

      activeNationwideTractVariable = null;

      tractMap?.removeFeatureState({ source: "us-tracts", sourceLayer: "tracts" });

      await loadGeography({ preserveVariable: false });

    } else {

      setGroupedVariableOptions(els.variableSelect, variables, state.variable);

      syncAnalysisVariableOptions();

      syncYearAnimationControls({ preserveYear: true });

      render();

    }

  } catch (error) {

    els.status.innerHTML = `<div class="error-banner">Could not switch data mode: ${error.message}</div>`;

    console.error(error);

  }

});



els.geographySelect.addEventListener("change", async () => {

  try {

    stopYearAnimation();

    const newGeography = els.geographySelect.value;



    // Safety checks for cross-mode geography selection

    if (state.dataMode === "global" && newGeography !== "global") {

      syncGeographySelectLocking();

      return;

    }

    if (state.dataMode !== "global" && newGeography === "global") {

      syncGeographySelectLocking();

      return;

    }



    state.geography = newGeography;

    state.selectedStates = [];

    state.countyKey = "All counties";



    if (state.geography === "global" && !isGlobalVariable(state.variable)) {

      state.variable = "ndgain_index";

    } else if (state.geography !== "global" && isGlobalVariable(state.variable)) {

      state.variable = "total_population";

    }



    await loadGeography({ preserveVariable: true });

  } catch (error) {

    els.status.innerHTML =

      `<div class="error">${escapeHtml(error.message)}</div>`;

    console.error(error);

  }

});



els.tractStateSelect.addEventListener("change", async () => {

  state.tractStateFips = els.tractStateSelect.value;

  state.countyKey = "All counties";

  await loadGeography({ preserveVariable: true });

});



els.filters.addEventListener("submit", (event) => {

  event.preventDefault();



  stopYearAnimation();

  readForm();

  syncCountyOptions();

  if (state.geography !== "state") {

    state.countyKey = els.countySelect.value;

  }

  render();

});



function getGeoidCentroidCoords(geoid) {
  try {
    const targetId = String(geoid || "").trim();
    const feat = geojson?.features?.find((f) => String(f.id) === targetId);
    if (feat?.geometry) {
      const c = centroid(feat);
      const coords = c?.geometry?.coordinates;
      if (Array.isArray(coords) && Number.isFinite(coords[0]) && Number.isFinite(coords[1])) {
        return { lon: coords[0], lat: coords[1] };
      }
    }
    const lookupMatch = countyLookup?.find((c) => String(c.geoid).padStart(5, "0") === targetId.slice(0, 5));
    if (Array.isArray(lookupMatch?.bounds) && lookupMatch.bounds.length === 4) {
      const [w, s, e, n] = lookupMatch.bounds;
      return { lon: (w + e) / 2, lat: (s + n) / 2 };
    }
  } catch {
    // Fallback gracefully
  }
  return {};
}

[els.topTable, els.bottomTable].forEach((table) => {

  table.addEventListener("click", (event) => {

    const tr = event.target.closest("tr[data-geoid]");

    if (!isLiveRiskMode() && tr && tr.dataset.geoid) {

      riskCard.open(tr.dataset.geoid, state.geography, getGeoidCentroidCoords(tr.dataset.geoid));

    }

  });

});



els.countyCardBtn?.addEventListener("click", () => {

  if (isLiveRiskMode()) return;

  if (state.countyKey && state.countyKey !== "All counties") {

    riskCard.open(state.countyKey, "county", getGeoidCentroidCoords(state.countyKey));

  }

});



els.yearSlider.addEventListener("input", () => {

  stopYearAnimation();

  updateYearFromSlider();

});



els.yearPlayButton.addEventListener("click", () => {

  toggleYearAnimation();

});



els.statePickerButton.addEventListener("click", () => {

  const willOpen = els.stateMenu.classList.contains("hidden");

  els.stateMenu.classList.toggle("hidden", !willOpen);

  els.statePickerButton.setAttribute("aria-expanded", String(willOpen));

});



els.stateOptions.addEventListener("change", (event) => {

  const checkbox = event.target.closest('input[type="checkbox"]');

  if (!checkbox) return;



  const next = new Set(state.selectedStates);

  if (checkbox.checked) next.add(checkbox.value);

  else next.delete(checkbox.value);

  setSelectedStates([...next]);

});



els.stateOptions.addEventListener("click", (event) => {

  const regionButton = event.target.closest(".region-preset");

  if (!regionButton) return;



  const regionName = regionButton.dataset.region;

  const regionStates = REGION_PRESETS[regionName] || [];



  const availableStates = new Set(

    [...els.stateSelect.options].map((option) => option.value),

  );



  const matchingStates = regionStates.filter((stateName) =>

    availableStates.has(stateName),

  );



  setSelectedStates(matchingStates);

});



els.stateChips.addEventListener("click", (event) => {

  const chip = event.target.closest(".state-chip");

  if (!chip) return;

  setSelectedStates(state.selectedStates.filter((name) => name !== chip.dataset.state));

});



els.clearStatesButton.addEventListener("click", () => {

  setSelectedStates([]);

});



document.addEventListener("click", (event) => {

  if (!els.statePicker.contains(event.target)) {

    els.stateMenu.classList.add("hidden");

    els.statePickerButton.setAttribute(

      "aria-expanded",

      "false",

    );

  }



  if (!els.countyPicker.contains(event.target)) {

    els.countyMenu.classList.add("hidden");

    els.countyPickerButton.setAttribute(

      "aria-expanded",

      "false",

    );

  }

});

els.dashboardTabs.addEventListener("click", (event) => {

  const button = event.target.closest(".dashboard-tab");



  if (!button || button.disabled) return;



  stopYearAnimation();

  state.activeTab = button.dataset.tab;
  if (state.activeTab !== "map") {
    if (mapCompare && mapCompare.isActive()) mapCompare.disable();
    if (bivariateMap && bivariateMap.isActive()) bivariateMap.disable();
  }

  render();

});





els.resetButton.addEventListener("click", () => {

  stopYearAnimation();



  if (state.geography === "global") {

    state.variable = variables.includes("ndgain_index")

      ? "ndgain_index"

      : (variables.includes("inform_risk") ? "inform_risk" : variables[0]);

  } else if (state.dataMode === "fema") {

    state.variable = variables.includes("fema_risk_score")

      ? "fema_risk_score"

      : variables[0];

  } else if (state.dataMode === "agriculture") {

    state.variable = variables.includes("ag_loss_cost_rate")

      ? "ag_loss_cost_rate"

      : (variables.includes("fema_drought_total_exposure") ? "fema_drought_total_exposure" : variables[0]);

  } else {

    state.variable = variables.includes("total_population")

      ? "total_population"

      : variables[0];

  }



  state.selectedStates = [];

  state.countyKey = "All counties";

  state.colorScale = "Viridis";

  state.scaleMode = "robust";

  state.activeTab = "map";

  mapDraw?.deleteAll();

  updateDrawSelection({ rerender: false });



  setGroupedVariableOptions(

    els.variableSelect,

    variables,

    state.variable,

  );

  syncYearAnimationControls({

    preserveYear: false,

  });



  renderStatePicker();



  els.geographySelect.value = state.geography;

  els.colorScaleSelect.value = state.colorScale;

  els.scaleModeSelect.value = state.scaleMode;



  syncGeographyControls();

  syncCountyOptions();

  render();

});



els.themeToggle.addEventListener("click", () => {

  setTheme(isDarkMode() ? "light" : "dark");
  catModelTab.redrawIfActive();

});



let resizeTimer = null;

let lastRenderWasMobile = isMobile();



function handleViewportResize() {

  clearTimeout(resizeTimer);



  resizeTimer = setTimeout(() => {

    if (!rows.length || !state.variable) return;



    // Only force a full re-render (recomputes thickness/margins/height)

    // when we've actually crossed the mobile/desktop breakpoint, or when

    // the map is the visible tab, so we don't over-render on every pixel

    // of a drag-resize.

    const nowMobile = isMobile();



    if (nowMobile !== lastRenderWasMobile || state.activeTab === "map") {

      lastRenderWasMobile = nowMobile;

      render();

    } else {

      lastRenderWasMobile = nowMobile;

    }

  }, 150);

}



function desiredTractBoundaryVintage() {

  return currentEventConfig()?.boundaryVintage || (Number(state.year) < 2020 ? "2010" : "2020");

}



function addTractBoundarySource(vintage) {

  const firstLabelLayerId = tractMap

    .getStyle()

    .layers.find((layer) => layer.type === "symbol")?.id;



  tractMap.addSource("us-tracts", {

    type: "vector",

    url: `pmtiles://${US_TRACTS_PMTILES_URLS[vintage]}`,

    ...(vintage === "2010" ? { promoteId: "GEOID" } : {}),

  });



  tractMap.addLayer({

    id: "tract-fill",

    type: "fill",

    source: "us-tracts",

    "source-layer": "tracts",

    paint: {

      "fill-color": "#94a3b8",

      "fill-opacity": 0.82,

    },

  }, firstLabelLayerId);



  tractMap.addLayer({

    id: "tract-outline",

    type: "line",

    source: "us-tracts",

    "source-layer": "tracts",

    paint: {

      "line-color": "#334155",

      "line-width": 0.4,

    },

  }, firstLabelLayerId);



  activeTractBoundaryVintage = vintage;

}



function ensureTractBoundaryVintage() {

  if (!tractMap?.isStyleLoaded()) return;



  const vintage = desiredTractBoundaryVintage();

  if (activeTractBoundaryVintage === vintage && tractMap.getSource("us-tracts")) {

    return;

  }



  tractHoverPopup?.remove();

  if (tractMap.getLayer("tract-outline")) tractMap.removeLayer("tract-outline");

  if (tractMap.getLayer("tract-fill")) tractMap.removeLayer("tract-fill");

  if (tractMap.getSource("us-tracts")) tractMap.removeSource("us-tracts");



  addTractBoundarySource(vintage);

}



const DRAW_TOOL_ICON_HTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2l10 6.5v7L12 22 2 15.5v-7L12 2z"></path></svg> <span>Draw Tool</span>`;
const CLEAR_TOOL_ICON_HTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg> <span>Clear</span>`;

function updateDrawButtonUI(isClear) {
  if (!els.drawPolygonBtn) return;
  if (isClear) {
    els.drawPolygonBtn.innerHTML = CLEAR_TOOL_ICON_HTML;
    els.drawPolygonBtn.classList.add("is-clear");
    els.drawPolygonBtn.setAttribute("title", "Clear drawn area");
  } else {
    els.drawPolygonBtn.innerHTML = DRAW_TOOL_ICON_HTML;
    els.drawPolygonBtn.classList.remove("is-clear");
    els.drawPolygonBtn.setAttribute("title", "Draw polygon to filter areas");
  }
}

let lastDrawFinishTime = 0;

function isDrawModeActive() {
  if (!mapDraw) return false;
  const mode = typeof mapDraw.getMode === "function" ? mapDraw.getMode() : null;
  return mode === "draw_polygon" || mode === "draw_line_string" || mode === "draw_point" || mode === "direct_select";
}

let drawUpdateTimer = null;
function debouncedUpdateDrawSelection(delay = 100) {
  if (drawUpdateTimer) clearTimeout(drawUpdateTimer);
  drawUpdateTimer = setTimeout(() => {
    updateDrawSelection();
  }, delay);
}

const featureCentroidCache = new Map();

function getFeatureCentroid(feature, id) {
  if (id && featureCentroidCache.has(id)) {
    return featureCentroidCache.get(id);
  }
  try {
    const geojsonFeature = typeof feature?.toJSON === "function" ? feature.toJSON() : feature;
    if (!geojsonFeature?.geometry) return null;
    const pt = centroid(geojsonFeature)?.geometry?.coordinates;
    if (pt && id) {
      featureCentroidCache.set(id, pt);
    }
    return pt;
  } catch (err) {
    return null;
  }
}

function getPolygonBBox(polygon) {
  if (!polygon?.geometry?.coordinates) return null;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const geomType = polygon.geometry.type;
  const coords = polygon.geometry.coordinates;
  const rings = geomType === "Polygon" ? coords : coords.flat(1);
  for (let i = 0; i < rings.length; i++) {
    const ring = rings[i];
    for (let j = 0; j < ring.length; j++) {
      const pt = ring[j];
      if (pt[0] < minX) minX = pt[0];
      if (pt[0] > maxX) maxX = pt[0];
      if (pt[1] < minY) minY = pt[1];
      if (pt[1] > maxY) maxY = pt[1];
    }
  }
  return Number.isFinite(minX) ? [minX, minY, maxX, maxY] : null;
}

function drawnPolygon() {

  return mapDraw?.getAll()?.features?.find((feature) =>

    feature.geometry?.type === "Polygon" || feature.geometry?.type === "MultiPolygon"

  ) || null;

}



function centroidInsideDrawnPolygon(feature, polygon, id = null, polyBBox = null) {

  try {

    const pt = getFeatureCentroid(feature, id);
    if (!pt) return false;

    // Fast bounding box rejection (avoids expensive polygon ray-casting for outside features)
    if (polyBBox) {
      const [minX, minY, maxX, maxY] = polyBBox;
      if (pt[0] < minX || pt[0] > maxX || pt[1] < minY || pt[1] > maxY) {
        return false;
      }
    }

    return booleanPointInPolygon(pt, polygon);

  } catch (error) {

    console.warn("Could not test a feature centroid against the drawn polygon.", error);

    return false;

  }

}



function updateDrawSelection({ rerender = true } = {}) {

  const polygon = drawnPolygon();

  drawnGeoids = new Set();

  drawnAreaActive = Boolean(polygon);

  updateDrawButtonUI(drawnAreaActive || isDrawModeActive());

  if (els.clearPolygonBtn) {
    els.clearPolygonBtn.classList.toggle("hidden", !drawnAreaActive);
  }

  if (polygon) {
    const polyBBox = getPolygonBBox(polygon);

    if (state.geography === "tract" && tractMap?.getSource("us-tracts")) {
      const seen = new Set();
      tractMap
        .querySourceFeatures("us-tracts", { sourceLayer: "tracts" })
        .forEach((feature) => {
          const geoid = String(feature.id).padStart(11, "0");
          if (seen.has(geoid)) return;
          seen.add(geoid);

          if (!centroidInsideDrawnPolygon(feature, polygon, geoid, polyBBox)) return;
          drawnGeoids.add(geoid);
        });
    } else if (geojson?.features) {
      geojson.features.forEach((feature) => {
        const id = adminFeatureId(feature);
        if (!centroidInsideDrawnPolygon(feature, polygon, id, polyBBox)) return;
        drawnGeoids.add(id);
      });
    }
  }



  if (drawnAreaActive) {

    els.drawSelectionNotice.textContent = drawnGeoids.size

      ? `Custom area active: ${drawnGeoids.size.toLocaleString()} ${geographyPlural().toLowerCase()} selected. Time Series and Statistics are filtered.`

      : `Custom area active: no ${geographyPlural().toLowerCase()} intersect the shape at the current map view.`;

    els.drawSelectionNotice.classList.add("active");

  } else {

    els.drawSelectionNotice.textContent =

      "Use the polygon tool to select areas whose centroids fall inside the shape. Time Series and Statistics update automatically.";

    els.drawSelectionNotice.classList.remove("active");

  }



  if (rerender && state.variable) {

    refreshTractMapValues();

    render();

  }

}



function handleDrawCreate(event) {

  lastDrawFinishTime = Date.now();

  const newestId = event.features?.[0]?.id;

  const olderIds = mapDraw

    .getAll()

    .features

    .map((feature) => feature.id)

    .filter((id) => id !== newestId);

  if (olderIds.length) mapDraw.delete(olderIds);

  updateDrawSelection();
  updateDrawButtonUI(true);

}



function initTractMap() {

  if (tractMap) return;



  tractMap = new maplibregl.Map({

    container: "tractMap",

    style: isDarkMode() ? "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json" : "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json",

    center: pendingUrlCamera ? [pendingUrlCamera.lng, pendingUrlCamera.lat] : DEFAULT_MAP_CENTER,

    zoom: pendingUrlCamera ? pendingUrlCamera.z : 3.5,

    clickTolerance: 10,

    preserveDrawingBuffer: true,

  });



  window.debugMap = tractMap;



  tractMap.addControl(new maplibregl.NavigationControl(), "top-right");



  const customDrawStyles = sanitizeDrawStyles(

    MapboxDraw.constants?.theme || MapboxDraw.lib?.theme || []

  );

  mapDraw = new MapboxDraw({

    displayControlsDefault: false,

    controls: {},

    ...(customDrawStyles?.length ? { styles: customDrawStyles } : {}),

  });

  tractMap.addControl(mapDraw, "top-left");

  attachColorbarToMap();

  if (!mapExporter) {
    mapExporter = initMapExporter({
      getTractMap: () => tractMap,
      getMapCompare: () => mapCompare,
      getBivariateMap: () => bivariateMap,
      getState: () => state,
      isDarkMode,
      variableLabel,
      formatValue,
    });
  }

  

  els.drawPolygonBtn?.addEventListener("click", (event) => {
    event.stopPropagation();
    if (drawnAreaActive || isDrawModeActive()) {
      lastDrawFinishTime = Date.now();
      mapDraw?.deleteAll();
      mapDraw?.changeMode("simple_select");
      updateDrawSelection();
      updateDrawButtonUI(false);
      return;
    }

    mapDraw?.changeMode("draw_polygon");
    updateDrawButtonUI(true);
    tractHoverPopup?.remove();
  });

  

  els.clearPolygonBtn?.addEventListener("click", () => {

    lastDrawFinishTime = Date.now();
    mapDraw?.deleteAll();
    mapDraw?.changeMode("simple_select");

    updateDrawSelection();
    updateDrawButtonUI(false);

  });

  tractMap.on("draw.create", handleDrawCreate);

  tractMap.on("draw.update", () => debouncedUpdateDrawSelection(100));

  tractMap.on("draw.delete", () => {
    updateDrawSelection();
    updateDrawButtonUI(drawnAreaActive);
  });

  tractMap.on("draw.modechange", (event) => {
    if (event.mode === "draw_polygon") {
      updateDrawButtonUI(true);
      tractHoverPopup?.remove();
      tractMap.getCanvas().style.cursor = "crosshair";
    } else {
      lastDrawFinishTime = Date.now();
      updateDrawButtonUI(drawnAreaActive);
    }
  });

  tractMap.on("dblclick", (event) => {
    if (isDrawModeActive() || Date.now() - lastDrawFinishTime < 600) {
      event.preventDefault();
    }
  });

  tractMap.on("click", (event) => {
    if (!infraRoutePickActive || Date.now() - lastInfraRoutePickTime < 600 || isDrawModeActive()) return;
    if (event.lngLat) {
      handleInfraRoutePick(event.lngLat.lng, event.lngLat.lat);
    }
  });



  tractMap.on("load", () => {

    // Insert dashboard polygons below the CARTO symbol layers so city and

    // place-name labels remain visible above every geography layer.

    const firstLabelLayerId = tractMap

      .getStyle()

      .layers.find((layer) => layer.type === "symbol")?.id;



    addTractBoundarySource(desiredTractBoundaryVintage());

    infraLayer?.reapplyActiveLayers();
    weatherAlertsLayer?.reapplyIfEnabled();
    liveHazardsLayer?.reapplyActiveFeeds();
    syncColorbarAlertsMode();

    tractMap.on("moveend", () => {
      scheduleUrlHashSync();
    });



    tractMap.addSource("admin-areas", {

      type: "geojson",

      data: { type: "FeatureCollection", features: [] },

      promoteId: "id",

    });



    tractMap.addLayer({

      id: "admin-fill",

      type: "fill",

      source: "admin-areas",

      layout: { visibility: "none" },

      paint: {

        "fill-color": "#94a3b8",

        "fill-opacity": 0.82,

      },

    }, firstLabelLayerId);



    tractMap.addLayer({

      id: "admin-outline",

      type: "line",

      source: "admin-areas",

      layout: { visibility: "none" },

      paint: {

        "line-color": "#cbd5e1",

        "line-width": 0.65,

      },

    }, firstLabelLayerId);



    addTractLegend();



    tractMap.addSource("selected-county", {

      type: "geojson",

      data: { type: "FeatureCollection", features: [] },

    });

    tractMap.addLayer({

      id: "selected-county-outline",

      type: "line",

      source: "selected-county",

      paint: { "line-color": isDarkMode() ? "#f8fafc" : "#0f172a", "line-width": 3.5, "line-opacity": 0.95 },

    }, firstLabelLayerId);



    tractMap.on("mouseenter", "tract-fill", () => {

      if (isLiveRiskMode() || isDrawModeActive()) return;

      tractMap.getCanvas().style.cursor = "pointer";

    });



    tractMap.on("mouseleave", "tract-fill", () => {

      if (infraRoutePickActive) {
      setInfraRoutePickMode(false);
      return;
    }
    if (isDrawModeActive()) {

        tractHoverPopup?.remove();

        return;

      }

      tractMap.getCanvas().style.cursor = "";

      tractHoverPopup?.remove();

    });



    tractMap.on("mouseenter", "admin-fill", () => {

      if (isLiveRiskMode() || isDrawModeActive()) return;

      tractMap.getCanvas().style.cursor = "pointer";

    });



    let touchStartTime = 0;

    let touchStartPoint = null;

    let lastRiskCardOpenTime = 0;



    const openFeatureRiskCard = (feature, geog, lngLat = null) => {

      if (!feature) return;

      if (isLiveRiskMode() || infraRoutePickActive || Date.now() - lastInfraRoutePickTime < 600 || isDrawModeActive() || Date.now() - lastDrawFinishTime < 600 || Date.now() - (weatherAlertsLayer?.getLastAlertClickTime?.() || 0) < 400) return;

      const featureId = geog === "tract"

        ? String(feature.id).padStart(11, "0")

        : (geog === "global"

            ? String(feature.id || feature.properties?.ISO_A3 || "").toUpperCase()

            : String(feature.id).padStart(geog === "state" ? 2 : 5, "0"));

      if (featureId) {

        let coords = {};
        if (lngLat && Number.isFinite(lngLat.lng) && Number.isFinite(lngLat.lat)) {
          coords = { lon: lngLat.lng, lat: lngLat.lat };
        } else {
          try {
            const c = centroid(feature);
            if (Array.isArray(c?.geometry?.coordinates)) {
              coords = { lon: c.geometry.coordinates[0], lat: c.geometry.coordinates[1] };
            }
          } catch {}
        }

        lastRiskCardOpenTime = Date.now();

        tractHoverPopup?.remove();

        riskCard.open(featureId, geog, coords);

      }

    };



    // Dedicated touch tap detection for mobile touchscreens

    tractMap.on("touchstart", (event) => {

      if (event.originalEvent?.touches?.length === 1) {

        touchStartTime = Date.now();

        touchStartPoint = event.point;

      } else {

        touchStartPoint = null;

      }

    });



    tractMap.on("touchend", (event) => {

      if (Date.now() - lastInfraRoutePickTime < 600 || isDrawModeActive() || Date.now() - lastDrawFinishTime < 600) return;

      if (!touchStartPoint) return;

      const elapsed = Date.now() - touchStartTime;

      const dx = Math.abs(event.point.x - touchStartPoint.x);

      const dy = Math.abs(event.point.y - touchStartPoint.y);

      touchStartPoint = null;

      if (infraRoutePickActive) {
        if (elapsed < 500 && dx < 20 && dy < 20) {
          const lngLat = event.lngLat || tractMap.unproject(event.point);
          if (lngLat) {
            event.originalEvent?.preventDefault?.();
            handleInfraRoutePick(lngLat.lng, lngLat.lat);
          }
        }
        return;
      }



      // Clean tap: quick (< 400ms) and minimal finger movement (< 14px)

      if (elapsed < 400 && dx < 14 && dy < 14) {

        const targetLayer = state.geography === "tract" ? "tract-fill" : "admin-fill";

        if (tractMap.getLayer(targetLayer)) {

          const features = tractMap.queryRenderedFeatures(event.point, { layers: [targetLayer] });

          if (features?.length && features[0]) {

            openFeatureRiskCard(features[0], state.geography, event.lngLat || tractMap.unproject(event.point));

          }

        }

      }

    });



    tractMap.on("click", "admin-fill", (event) => {

      if (isLiveRiskMode() || infraRoutePickActive || Date.now() - lastInfraRoutePickTime < 600 || isDrawModeActive() || Date.now() - lastDrawFinishTime < 600 || Date.now() - (weatherAlertsLayer?.getLastAlertClickTime?.() || 0) < 400) return;

      if (Date.now() - lastRiskCardOpenTime < 450) return;

      const feature = event.features?.[0];

      if (feature) openFeatureRiskCard(feature, state.geography, event.lngLat);

    });



    tractMap.on("click", "tract-fill", (event) => {

      if (isLiveRiskMode() || infraRoutePickActive || Date.now() - lastInfraRoutePickTime < 600 || isDrawModeActive() || Date.now() - lastDrawFinishTime < 600 || Date.now() - (weatherAlertsLayer?.getLastAlertClickTime?.() || 0) < 400) return;

      if (Date.now() - lastRiskCardOpenTime < 450) return;

      const feature = event.features?.[0];

      if (feature) openFeatureRiskCard(feature, "tract", event.lngLat);

    });



    tractMap.on("mouseleave", "admin-fill", () => {

      if (isDrawModeActive()) {

        tractHoverPopup?.remove();

        return;

      }

      tractMap.getCanvas().style.cursor = "";

      tractHoverPopup?.remove();

    });



    tractMap.on("mousemove", "admin-fill", (event) => {

      if (isLiveRiskMode() || isDrawModeActive()) {

        tractHoverPopup?.remove();

        return;

      }

      if (isMobile()) return;

      const feature = event.features?.[0];

      // MapLibre may expose numeric GeoJSON ids without their leading zero.

      // Normalize them back to their state/county FIPS width before lookup.

      const featureId = feature

        ? (state.geography === "global"

            ? String(feature.id || feature.properties?.ISO_A3 || "").toUpperCase()

            : String(feature.id).padStart(state.geography === "state" ? 2 : 5, "0"))

        : "";

      const row = adminMapRows.get(featureId);

      if (!row) return;

      if (bivariateMap && bivariateMap.isActive()) {
        if (!tractHoverPopup) {
          tractHoverPopup = new maplibregl.Popup({
            closeButton: false,
            closeOnClick: false,
            offset: 12,
            maxWidth: "340px",
            className: "tract-hover-popup",
          });
        }
        bivariateMap.renderHoverPopup(event, featureId, row, tractHoverPopup);
        return;
      }



      if (!tractHoverPopup) {

        tractHoverPopup = new maplibregl.Popup({

          closeButton: false,

          closeOnClick: false,

          offset: 12,

        });

      }



      const areaName = state.geography === "state"

        ? row.state_name

        : (state.geography === "global"

            ? (row.country_name || row.NAME || row.GEOID)

            : `${row.county_name}, ${row.state_name}`);



      tractHoverPopup

        .setLngLat(event.lngLat)

        .setHTML(

          `<strong>${escapeHtml(areaName)}</strong><br>` +

          `<strong>Year:</strong> ${escapeHtml(row.year)}<br>` +

          `<strong>${escapeHtml(variableLabel(state.variable))}:</strong> ` +

          `${escapeHtml(formatValue(row.value, state.variable))}` +

          `<div style="margin-top:6px;font-size:11px;color:#2563eb;font-weight:700;">Click to view Underwriting Data Card &rarr;</div>`,

        )

        .addTo(tractMap);



      styleMapPopup();

    });



    tractMap.on("mousemove", "tract-fill", (event) => {

      if (isLiveRiskMode() || isDrawModeActive()) {

        tractHoverPopup?.remove();

        return;

      }

      if (isMobile()) return;

      const feature = event.features?.[0];

      if (!feature) return;



      const geoid = String(feature.id).padStart(11, "0");

      if (bivariateMap && bivariateMap.isActive()) {
        if (!tractHoverPopup) {
          tractHoverPopup = new maplibregl.Popup({
            closeButton: false,
            closeOnClick: false,
            offset: 12,
            maxWidth: "340px",
            className: "tract-hover-popup",
          });
        }
        bivariateMap.renderHoverPopup(event, geoid, null, tractHoverPopup);
        return;
      }

      const { value } = tractMap.getFeatureState({

        source: "us-tracts",

        sourceLayer: "tracts",

        // Use the same numeric ID used by refreshTractMapValues(). The 2010

        // PMTiles source can expose promoted GEOIDs as strings (for example,

        // "06007002200"), while feature state is stored under Number(GEOID).

        id: Number(geoid),

      });



      if (!tractHoverPopup) {

        tractHoverPopup = new maplibregl.Popup({

          closeButton: false,

          closeOnClick: false,

          offset: 12,

        });

      }



      tractHoverPopup

        .setLngLat(event.lngLat)

        .setHTML(

          `<strong>Census Tract:</strong> ${escapeHtml(geoid)}<br>` +

          `<strong>${escapeHtml(variableLabel(state.variable))}:</strong> ` +

          `${Number.isFinite(value) ? escapeHtml(formatValue(value, state.variable)) : escapeHtml(tractNoDataLabel())}` +

          `<div style="margin-top:6px;font-size:11px;color:#2563eb;font-weight:700;">Click to view Underwriting Data Card &rarr;</div>`,

        )

        .addTo(tractMap);



      const popupContent = tractHoverPopup.getElement()?.querySelector(

        ".maplibregl-popup-content",

      );

      if (popupContent) {

        popupContent.style.background = isDarkMode() ? "#0f172a" : "#ffffff";

        popupContent.style.color = isDarkMode() ? "#f8fafc" : "#0f172a";

        popupContent.style.border = isDarkMode() ? "1px solid #2563eb" : "1px solid #cbd5e1";

        popupContent.style.borderRadius = "8px";

        popupContent.style.boxShadow = "0 8px 22px rgba(0, 0, 0, 0.45)";

        popupContent.style.padding = "10px 12px";

        popupContent.style.fontSize = "13px";

      }

    });



    tractMap.on("moveend", loadVisibleTractStateData);

    tractMap.on("moveend", () => {

      if (drawnAreaActive) updateDrawSelection();

    });

    tractMap.on("idle", loadVisibleTractStateData);



    if (pendingAdminData && state.geography !== "tract") {

      renderAdminMap(pendingAdminData);

    }

    if (!mapCompare) {
      mapCompare = createMapCompare({
        maplibregl,
        getTractMap: () => tractMap,
        getState: () => state,
        isDarkMode,
        variableLabel,
        formatValue,
        colorRange,
        tractColorRamp,
        getTractStepFillExpression,
        getTractRowsByState: () => tractRowsByState,
        getAdminMapRows: () => adminMapRows,
        getAdminGeojson: () => geojson,
        US_TRACTS_PMTILES_URLS,
        desiredTractBoundaryVintage,
        toNumber,
        getAllVariables: () => variables,
        variableGroup,
        VARIABLE_GROUP_ORDER,
        isZeroIgnoredVariable,
        mapColorRange,
        applySingleClassification: () => applyBandClassificationToMap(true),
        updateInteractiveColorbar: () => updateInteractiveColorbar(),
        ensureTractVariableLoaded: (v) => ensureTractVariableLoaded(v),
      });
    }

    if (!bivariateMap) {
      bivariateMap = createBivariateMap({
        getTractMap: () => tractMap,
        getState: () => state,
        isDarkMode,
        variableLabel,
        formatValue,
        getAdminMapRows: () => adminMapRows,
        getAdminGeojson: () => geojson,
        getTractRowsByState: () => tractRowsByState,
        getAllVariables: () => variables,
        variableGroup,
        VARIABLE_GROUP_ORDER,
        isZeroIgnoredVariable,
        toNumber,
        applySingleClassification: () => applyBandClassificationToMap(true),
        updateInteractiveColorbar: () => updateInteractiveColorbar(),
        getMapCompare: () => mapCompare,
        ensureTractVariableLoaded: (v) => ensureTractVariableLoaded(v),
      });
      if (mapCompare) {
        mapCompare.setBivariateMap(bivariateMap);
      }
    }

  });

}



function renderTractMap() {

  pendingAdminData = null;

  initTractMap();



  els.mapChart.classList.add("hidden");

  els.tractMap.classList.remove("hidden");



  // MapLibre was hidden when initialized, so it needs one resize after showing.

  requestAnimationFrame(() => {

    tractMap.resize();

    ensureTractBoundaryVintage();

    setMapLayerVisibility(true);

    fitTractStateSelection();

    loadVisibleTractStateData();

    refreshTractMapValues();

  });

}



function fitTractStateSelection() {

  if (!tractMap || !countyLookup || state.countyKey !== "All counties") return;



  const activeEvent = currentEventConfig();

  const eventFitScope = activeEvent && (activeEvent.focusBounds || activeEvent.focusCounties) ? `::${activeEvent.id}` : "";

  const fitKey = `${state.selectedStates.join("|")}${eventFitScope}`;

  if (fitKey === lastTractStateFitKey) return;

  if (pendingUrlCamera) {
    tractMap.jumpTo({ center: [pendingUrlCamera.lng, pendingUrlCamera.lat], zoom: pendingUrlCamera.z });
    pendingUrlCamera = null;
    lastTractStateFitKey = fitKey;
    return;
  }

  if (activeEvent && Array.isArray(activeEvent.focusBounds) && activeEvent.focusBounds.length === 4) {

    const [west, south, east, north] = activeEvent.focusBounds;

    tractMap.fitBounds([[west, south], [east, north]], { padding: MAP_FIT_PADDING, maxZoom: 11, duration: 650 });

    lastTractStateFitKey = fitKey;

    return;

  }

  if (!state.selectedStates.length) {

    tractMap.jumpTo({ center: DEFAULT_MAP_CENTER, zoom: 3.5 });

    lastTractStateFitKey = fitKey;

    return;

  }



  const selected = new Set(state.selectedStates);

  const focusCountySet = activeEvent && Array.isArray(activeEvent.focusCounties) ? new Set(activeEvent.focusCounties) : null;

  const bounds = new maplibregl.LngLatBounds();



  countyLookup.forEach((county) => {

    const geoid = String(county.geoid).padStart(5, "0");

    const stateName = TRACT_STATES[geoid.slice(0, 2)];

    if (!selected.has(stateName) || !Array.isArray(county.bounds)) return;

    if (focusCountySet && !focusCountySet.has(geoid)) return;



    const [west, south, east, north] = county.bounds;

    bounds.extend([west, south]);

    bounds.extend([east, north]);

  });



  if (!bounds.isEmpty()) {

    tractMap.fitBounds(bounds, { padding: MAP_FIT_PADDING, maxZoom: focusCountySet ? 10 : 8, duration: 650 });

  }

  lastTractStateFitKey = fitKey;

}



function styleMapPopup() {

  const popupContent = tractHoverPopup?.getElement()?.querySelector(

    ".maplibregl-popup-content",

  );

  if (!popupContent) return;



  popupContent.style.background = isDarkMode() ? "#0f172a" : "#ffffff";

        popupContent.style.color = isDarkMode() ? "#f8fafc" : "#0f172a";

        popupContent.style.border = isDarkMode() ? "1px solid #2563eb" : "1px solid #cbd5e1";

  popupContent.style.borderRadius = "8px";

  popupContent.style.boxShadow = "0 8px 22px rgba(0, 0, 0, 0.45)";

  popupContent.style.padding = "10px 12px";

  popupContent.style.fontSize = "13px";

}



function setMapLayerVisibility(showTracts) {

  if (!tractMap?.getSource("us-tracts")) return;



  ["tract-fill", "tract-outline"].forEach((layerId) => {

    if (tractMap.getLayer(layerId)) {

      tractMap.setLayoutProperty(layerId, "visibility", showTracts ? "visible" : "none");

    }

  });



  ["admin-fill", "admin-outline"].forEach((layerId) => {

    if (tractMap.getLayer(layerId)) {

      tractMap.setLayoutProperty(layerId, "visibility", showTracts ? "none" : "visible");

    }

  });

}



function adminFeatureId(feature) {

  if (state.geography === "global") {

    const rawId = feature.properties?.ISO_A3 ?? feature.properties?.iso_a3 ?? feature.id ?? "";

    return String(rawId).toUpperCase();

  }

  const rawId = feature.properties?.GEOID ?? feature.id ?? "";

  return String(rawId).padStart(state.geography === "state" ? 2 : 5, "0");

}



function extendMapBounds(coordinates, bounds) {

  if (!Array.isArray(coordinates)) return;

  if (typeof coordinates[0] === "number" && typeof coordinates[1] === "number") {

    bounds.extend(coordinates);

    return;

  }

  coordinates.forEach((coordinate) => extendMapBounds(coordinate, bounds));

}



function renderAdminMap(data) {

  pendingAdminData = data;

  initTractMap();



  els.mapChart.classList.add("hidden");

  els.tractMap.classList.remove("hidden");



  requestAnimationFrame(() => tractMap.resize());



  const source = tractMap?.getSource("admin-areas");

  if (!source || !geojson) return;



  setMapLayerVisibility(false);

  tractMap.getSource("selected-county")?.setData({

    type: "FeatureCollection",

    features: [],

  });



  const valueMap = new Map(data.map((row) => [String(row.GEOID), row.value]));



  const mapGeojson = {

    ...geojson,

    features: geojson.features.map((feature) => {

      const fid = adminFeatureId(feature);

      const val = valueMap.has(fid) ? valueMap.get(fid) : null;

      return {

        ...feature,

        id: fid,

        properties: {

          ...feature.properties,

          id: fid,

          value: val,

        },

      };

    }),

  };



  source.setData(mapGeojson);

  tractMap.removeFeatureState({ source: "admin-areas" });



  adminMapRows = new Map(data.map((row) => [String(row.GEOID), row]));

  data.forEach((row) => {

    tractMap.setFeatureState(

      { source: "admin-areas", id: String(row.GEOID) },

      { value: row.value },

    );

  });



  const values = data.map((row) => row.value).filter(Number.isFinite);

  if (!values.length) return;



  let [cmin, cmax] = mapColorRange();

  if (cmin === cmax) cmax = cmin + 1;



  const [start, low, middle, high, end] = tractColorRamp();

  const midpoint = cmin + (cmax - cmin) / 2;



  const valExpr = ["coalesce", ["feature-state", "value"], ["get", "value"]];

  const filterPositive = isZeroIgnoredVariable(state.variable);



  const fillExpression = resolveAlertsAwareFill(getTractStepFillExpression(cmin, cmax));

  tractMap.setPaintProperty("admin-fill", "fill-color", fillExpression);



  updateInteractiveColorbar();

  mapCompare?.update();
  bivariateMap?.update();



  const fitKey = [

    state.geography,

    state.selectedStates.join(","),

    state.countyKey,

  ].join("|");



  if (fitKey !== lastAdminFitKey) {

    if (pendingUrlCamera) {
      tractMap.jumpTo({ center: [pendingUrlCamera.lng, pendingUrlCamera.lat], zoom: pendingUrlCamera.z });
      pendingUrlCamera = null;
    } else if (state.selectedStates.length || state.countyKey !== "All counties") {

      const visibleIds = new Set(data.map((row) => String(row.GEOID)));

      const bounds = new maplibregl.LngLatBounds();

      mapGeojson.features

        .filter((feature) => visibleIds.has(String(feature.id)))

        .forEach((feature) => extendMapBounds(feature.geometry?.coordinates, bounds));



      if (!bounds.isEmpty()) {

        tractMap.fitBounds(bounds, { padding: MAP_FIT_PADDING, maxZoom: 9, duration: 650 });

      }

    } else {

      if (state.geography === "global") {

        tractMap.jumpTo({ center: [10, 20], zoom: 1.35 });

      } else {

        tractMap.jumpTo({ center: DEFAULT_MAP_CENTER, zoom: 3.5 });

      }

    }

    lastAdminFitKey = fitKey;

  }

}



function visibleTractStateFips() {

  if (!tractMap?.getSource("us-tracts")) return [];



  return [...new Set(

    tractMap

      .querySourceFeatures("us-tracts", { sourceLayer: "tracts" })

      .map((feature) => String(feature.id).padStart(11, "0").slice(0, 2))

      .filter(Boolean),

  )];

}



async function loadVisibleTractStateData() {

  if (state.geography !== "tract" || currentEventConfig()) return;



  const variable = state.variable;

  if (!variable || isGlobalVariable(variable)) return;

  if (activeNationwideTractVariable === variable) return;

  if (nationwideTractLoadPromises.has(variable)) {

    return nationwideTractLoadPromises.get(variable);

  }



  const stateFipsList = Object.keys(TRACT_STATES);

  const nationwideLoad = (async () => {

    let completed = 0;



    for (

      let start = 0;

      start < stateFipsList.length;

      start += TRACT_DOWNLOAD_CONCURRENCY

    ) {

      if (state.variable !== variable || state.geography !== "tract") {

        return;

      }

      const batch = stateFipsList.slice(

        start,

        start + TRACT_DOWNLOAD_CONCURRENCY,

      );

      await Promise.all(batch.map((stateFips) =>

        loadTractStateData(stateFips, { variable, updateUi: false })

      ));

      if (state.variable !== variable || state.geography !== "tract") {

        return;

      }

      completed += batch.length;



      if (

        isAnnualMode(state.dataMode) &&

        state.geography === "tract" &&

        state.variable === variable

      ) {

        refreshTractMapValues();

        render();

        els.status.textContent =

          `Loading ${variableLabel(variable)} nationwide... ${completed} of ${stateFipsList.length} states loaded.`;

      }

    }



    if (

      isAnnualMode(state.dataMode) &&

      state.geography === "tract" &&

      state.variable === variable

    ) {

      activeNationwideTractVariable = variable;

      refreshTractMapValues();

      render();

    }

  })().finally(() => {

    nationwideTractLoadPromises.delete(variable);

  });



  nationwideTractLoadPromises.set(variable, nationwideLoad);

  return nationwideLoad;

}



async function loadTractStateData(

  stateFips,

  { variable = state.variable, updateUi = true } = {},

) {

  if (currentEventConfig()) return;

  if (!variable || isGlobalVariable(variable)) return;

  const cacheKey = `${stateFips}|${variable}`;



  if (tractVariableRowsCache.has(cacheKey)) {

    const cachedRows = tractVariableRowsCache.get(cacheKey);

    if (cachedRows?.length && (variable in cachedRows[0])) {

      tractRowsByState.set(stateFips, cachedRows);

      if (updateUi) refreshTractMapValues();

      return;

    }

  }

  if (tractLoadPromises.has(cacheKey)) return tractLoadPromises.get(cacheKey);



  const loadPromise = (async () => {

    try {

      if (updateUi) {

        els.status.textContent =

          `Loading ${variableLabel(variable)} for ${TRACT_STATES[stateFips] || "the selected state"} census tracts...`;

      }

      const [metadata, valueRows] = await Promise.all([

        loadTractMetadata(stateFips),

        loadParquet(`data/tract_variables/${stateFips}/${variable}.parquet`),

      ]);

      const normalizedRows = valueRows.map((row) => {

        const geoid = String(row.GEOID ?? "").padStart(11, "0");

        return normalizeRow({

          ...(metadata.get(geoid) || {}),

          GEOID: geoid,

          year: row.year,

          [variable]: row.value,

        });

      });



      tractVariableRowsCache.set(cacheKey, normalizedRows);

      if (isAnnualMode(state.dataMode) && state.variable === variable) {

        tractRowsByState.set(stateFips, normalizedRows);

        if (mapCompare && mapCompare.isActive()) {
          const cmpVar = mapCompare.getCompareVariable();
          if (cmpVar && cmpVar !== variable) {
            ensureTractVariableLoaded(cmpVar).then(() => {
              mapCompare.update();
            });
          }
        }
        if (bivariateMap && bivariateMap.isActive()) {
          const bivVar = bivariateMap.getYVariable();
          if (bivVar && bivVar !== variable) {
            ensureTractVariableLoaded(bivVar).then(() => {
              bivariateMap.applyClassification();
            });
          }
        }

        if (updateUi) {

          refreshTractMapValues();

          render();

        }

      }

      return normalizedRows;

    } catch (error) {

      console.error(`Could not load ${variable} tract data for state ${stateFips}.`, error);

      if (updateUi && isAnnualMode(state.dataMode) && state.variable === variable) {

        els.status.innerHTML = `<div class="error">${escapeHtml(error.message)}</div>`;

      }

      return [];

    } finally {

      tractLoadPromises.delete(cacheKey);

    }

  })();



  tractLoadPromises.set(cacheKey, loadPromise);

  return loadPromise;

}

const tractSecondVarPromises = new Map();

async function ensureTractVariableLoaded(variable) {
  if (state.geography !== "tract" || !variable || isGlobalVariable(variable)) return;

  if (!tractRowsByState.size) {
    try {
      await loadVisibleTractStateData();
    } catch {}
  }

  const states = [...tractRowsByState.keys()];
  if (!states.length) return;

  const statesNeedingLoad = states.filter((stFips) => {
    const rows = tractRowsByState.get(stFips);
    return rows && rows.length && !(variable in rows[0]);
  });

  if (!statesNeedingLoad.length) return;

  await Promise.all(
    statesNeedingLoad.map(async (stFips) => {
      const cacheKey = `${stFips}|${variable}`;
      if (tractSecondVarPromises.has(cacheKey)) {
        return tractSecondVarPromises.get(cacheKey);
      }

      const p = (async () => {
        try {
          let valueRows = tractVariableRowsCache.get(cacheKey);
          if (!valueRows) {
            valueRows = await loadParquet(`data/tract_variables/${stFips}/${variable}.parquet`);
            if (valueRows?.length) {
              tractVariableRowsCache.set(cacheKey, valueRows);
            }
          }
          if (!valueRows || !valueRows.length) return;

          const stateRows = tractRowsByState.get(stFips);
          if (stateRows && stateRows.length) {
            const valMapByYear = new Map();
            const valMapLatest = new Map();
            valueRows.forEach((vr) => {
              const gid = String(vr.GEOID ?? "").padStart(11, "0");
              const yr = Number(vr.year);
              const v = vr[variable] !== undefined ? vr[variable] : vr.value;
              valMapByYear.set(`${gid}|${yr}`, v);
              valMapLatest.set(gid, v);
            });

            stateRows.forEach((sr) => {
              const gid = String(sr.GEOID ?? "").padStart(11, "0");
              const yr = Number(sr.year);
              let v = valMapByYear.get(`${gid}|${yr}`);
              if (v === undefined) {
                v = valMapLatest.get(gid);
              }
              if (v !== undefined) {
                sr[variable] = v;
              }
            });
          }
        } catch (err) {
          console.warn(`Could not load second tract variable ${variable} for state ${stFips}:`, err);
        } finally {
          tractSecondVarPromises.delete(cacheKey);
        }
      })();

      tractSecondVarPromises.set(cacheKey, p);
      return p;
    })
  );
}



async function loadTractMetadata(stateFips) {

  if (tractMetadataByState.has(stateFips)) {

    return tractMetadataByState.get(stateFips);

  }



  const rows = await loadParquet(

    `data/tract_variables/${stateFips}/metadata.parquet`,

  );

  const metadata = new Map(rows.map((row) => {

    const geoid = String(row.GEOID ?? "").padStart(11, "0");

    return [geoid, { ...row, GEOID: geoid }];

  }));

  tractMetadataByState.set(stateFips, metadata);

  return metadata;

}



function tractColorRamp() {

  const ramps = {

    Viridis: ["#440154", "#3b528b", "#21918c", "#5ec962", "#fde725"],

    Plasma: ["#0d0887", "#7e03a8", "#cc4778", "#f89540", "#f0f921"],

    RdBu: ["#b2182b", "#ef8a62", "#f7f7f7", "#67a9cf", "#2166ac"],

    Cividis: ["#00204c", "#424e6c", "#7a7c78", "#b7b96a", "#fee838"],

    Blues: ["#eff6ff", "#bfdbfe", "#60a5fa", "#2563eb", "#172554"],

    Reds: ["#fff1f2", "#fecdd3", "#fb7185", "#dc2626", "#7f1d1d"],

    YlOrRd: ["#ffffcc", "#fed976", "#fd8d3c", "#e31a1c", "#800026"],

    Jet: ["#00007f", "#007fff", "#7fff7f", "#ff7f00", "#7f0000"],

  };



  return ramps[state.colorScale] || ramps.Viridis;

}



function refreshTractMapValues() {

  if (!tractMap?.getSource("us-tracts") || state.geography !== "tract") return;



  const values = [];



  // Feature state persists in MapLibre. Clear every tract we have previously

  // loaded before applying the newly selected variable/year, otherwise a tract

  // with no value can incorrectly keep a value from the previous variable.

  const loadedGeoids = new Set();

  tractMetadataByState.forEach((metadata) => {

    metadata.forEach((row, geoid) => loadedGeoids.add(geoid));

  });

  tractRowsByState.forEach((stateRows) => {

    stateRows.forEach((row) => loadedGeoids.add(String(row.GEOID).padStart(11, "0")));

  });

  loadedGeoids.forEach((geoid) => {

      tractMap.setFeatureState(

        {

          source: "us-tracts",

          sourceLayer: "tracts",

          id: Number(geoid),

        },

        { value: null },

      );

  });



  tractRowsByState.forEach((stateRows) => {

    const currentRows = stateRows.filter(

      (row) =>

        Number(row.year) === Number(state.year) &&

        rowMatchesStates(row) &&

        rowMatchesDrawnArea(row) &&

        validNumber(row[state.variable]),

    );



    currentRows.forEach((row) => {

      const value = toNumber(row[state.variable]);

      const geoid = String(row.GEOID).padStart(11, "0");



      tractMap.setFeatureState(

        {

          source: "us-tracts",

          sourceLayer: "tracts",

          id: Number(geoid),

        },

        { value },

      );



      values.push(value);

    });

  });



  if (!values.length) {

    const emptyExpr = resolveAlertsAwareFill(getTractStepFillExpression(0, 1));

    tractMap.setPaintProperty("tract-fill", "fill-color", emptyExpr);

    if (tractMap.getLayer("admin-fill")) {

      tractMap.setPaintProperty("admin-fill", "fill-color", emptyExpr);

    }

    updateInteractiveColorbar();

    return;

  }

  const rangeValues = isZeroIgnoredVariable(state.variable)

    ? values.filter((v) => v > 0)

    : values;

  let [cmin, cmax] = colorRange(rangeValues.length ? rangeValues : values, state.scaleMode);

  if (cmin === cmax) cmax = cmin + 1;



  const [start, low, middle, high, end] = tractColorRamp();

  const midpoint = cmin + (cmax - cmin) / 2;



  const fillExpression = resolveAlertsAwareFill(getTractStepFillExpression(cmin, cmax));

  tractMap.setPaintProperty("tract-fill", "fill-color", fillExpression);

  if (tractMap.getLayer("admin-fill")) {

    tractMap.setPaintProperty("admin-fill", "fill-color", fillExpression);

  }



  updateInteractiveColorbar();

  mapCompare?.update();
  bivariateMap?.update();



  const event = currentEventConfig();

  els.status.textContent = event

    ? `Showing ${event.name} ${event.loadingLabel || (event.kind === "nfip" ? "NFIP claims" : "structure damage")} for ${values.length.toLocaleString()} census tracts.`

    : `Loaded tract data for ${tractRowsByState.size} state${tractRowsByState.size === 1 ? "" : "s"}.`;

}



function addTractLegend() {

  if (tractLegend) return;

  tractLegend = document.createElement("div");

  tractLegend.className = "tract-legend";

  tractMap.getContainer().appendChild(tractLegend);

}



function updateTractLegend(minimum, midpoint, maximum, colors) {

  if (!tractLegend) return;

  const zeroNote = isZeroIgnoredVariable(state.variable)

    ? `<div class="tract-legend-zero" style="display:flex;align-items:center;gap:6px;margin-top:6px;font-size:11px;color:var(--text-muted, #64748b);">

        <span style="display:inline-block;width:12px;height:12px;background:#94a3b8;border-radius:2px;border:1px solid rgba(0,0,0,0.15);"></span>

        <span>0 or no reported impact</span>

       </div>`

    : "";

  tractLegend.innerHTML = `

    <strong>${escapeHtml(variableLabel(state.variable))}</strong>

    <div class="tract-legend-bar-container">

      <div class="tract-legend-bar" style="--gradient-colors: ${colors.join(', ')};"></div>

      <div class="tract-legend-labels">

        <span>${escapeHtml(formatValue(maximum, state.variable))}</span>

        <span>${escapeHtml(formatValue((maximum + midpoint) / 2, state.variable))}</span>

        <span>${escapeHtml(formatValue(midpoint, state.variable))}</span>

        <span>${escapeHtml(formatValue((midpoint + minimum) / 2, state.variable))}</span>

        <span>${escapeHtml(formatValue(minimum, state.variable))}</span>

      </div>

    </div>

    ${zeroNote}

  `;

}



// --- Interactive Moveable-Bands Colorbar ---



let activeColorbarHandle = null;

let colorbarInitialized = false;



function attachColorbarToMap() {

  const bar = document.getElementById("interactiveColorbar");

  if (!bar) return;

  const container = tractMap?.getContainer() || document.getElementById("tractMap") || document.getElementById("mapSection");

  if (container && bar.parentElement !== container) {

    container.appendChild(bar);

  }

}



function getPlotlySteppedColorscale() {

  const colors = tractColorRamp();

  const [f0, f1, f2, f3] = state.bandFractions;

  return [

    [0.0, colors[0]],

    [f0, colors[0]],

    [f0, colors[1]],

    [f1, colors[1]],

    [f1, colors[2]],

    [f2, colors[2]],

    [f2, colors[3]],

    [f3, colors[3]],

    [f3, colors[4]],

    [1.0, colors[4]],

  ];

}



function getTractStepFillExpression(cmin, cmax) {

  const range = cmax - cmin;

  const colors = tractColorRamp();

  const [t0, t1, t2, t3] = state.bandFractions.map((f) => cmin + f * range);

  const valExpr = ["coalesce", ["feature-state", "value"], ["get", "value"]];

  const stepExpr = [

    "step",

    valExpr,

    colors[0],

    t0, colors[1],

    t1, colors[2],

    t2, colors[3],

    t3, colors[4],

  ];



  const filterPositive = isZeroIgnoredVariable(state.variable);

  return filterPositive

    ? [

        "case",

        ["==", valExpr, null], "#94a3b8",

        ["<=", valExpr, 0], "#94a3b8",

        stepExpr,

      ]

    : [

        "case",

        ["==", valExpr, null], "#94a3b8",

        stepExpr,

      ];

}



let bandClassificationRaf = null;



function applyBandClassificationToMap(immediate = false) {

  if (immediate) {

    if (bandClassificationRaf) {

      cancelAnimationFrame(bandClassificationRaf);

      bandClassificationRaf = null;

    }

    _applyBandClassificationInternal();

    return;

  }

  if (!bandClassificationRaf) {

    bandClassificationRaf = requestAnimationFrame(() => {

      bandClassificationRaf = null;

      _applyBandClassificationInternal();

    });

  }

}



function resolveAlertsAwareFill(choroplethExpr) {
  if (isLiveRiskMode() || (typeof weatherAlertsLayer !== "undefined" && weatherAlertsLayer.isEnabled())) {
    return isDarkMode() ? "#1e293b" : "#e2e8f0";
  }
  return choroplethExpr;
}

function syncColorbarAlertsMode() {
  const cb = document.getElementById("interactiveColorbar");
  if (!cb) return;
  const muted = isLiveRiskMode() || (typeof weatherAlertsLayer !== "undefined" && weatherAlertsLayer.isEnabled());
  cb.classList.toggle("alerts-muted", muted);
}

function _applyBandClassificationInternal() {

  if (bivariateMap && bivariateMap.isActive()) {
    bivariateMap.applyClassification();
    return;
  }

  let [cmin, cmax] = mapColorRange();

  if (cmin === cmax) cmax = cmin + 1;



  const fillExpr = resolveAlertsAwareFill(getTractStepFillExpression(cmin, cmax));

  if (tractMap?.getLayer("tract-fill")) {

    tractMap.setPaintProperty("tract-fill", "fill-color", fillExpr);

  }

  if (tractMap?.getLayer("admin-fill")) {

    tractMap.setPaintProperty("admin-fill", "fill-color", fillExpr);

  }

  if (els.mapChart?.data?.length && !els.mapChart.classList.contains("hidden")) {

    Plotly.restyle(els.mapChart, { colorscale: [getPlotlySteppedColorscale()] }, [0]);

  }

  if (mapCompare && mapCompare.isActive()) {

    mapCompare.updateColorbar();

  }

}



function updateInteractiveColorbar() {

  attachColorbarToMap();

  const bar = document.getElementById("interactiveColorbar");

  if (!bar) return;

  if (bivariateMap && bivariateMap.isActive()) {
    bivariateMap.updateLegend();
    return;
  }



  if (!colorbarInitialized) {

    initInteractiveColorbar();

    colorbarInitialized = true;

  }



  const titleEl = document.getElementById("colorbarTitle");

  if (titleEl) {

    if (mapCompare && mapCompare.isActive()) {
      const leftName = variableLabel(state.variable);
      const rightVar = mapCompare.getCompareVariable();
      const rightName = rightVar ? variableLabel(rightVar) : "";
      titleEl.innerHTML = `<div class="split-title-line"><span class="compare-pill-badge left-badge">Left</span><span class="split-cb-name" title="${escapeHtml(leftName)}">${escapeHtml(leftName)}</span></div><div class="split-title-line"><span class="compare-pill-badge right-badge">Right</span><span class="split-cb-name" title="${escapeHtml(rightName)}">${escapeHtml(rightName)}</span></div>`;
    } else {
      titleEl.textContent = variableLabel(state.variable);
    }

  }



  let [cmin, cmax] = mapColorRange();

  if (cmin === cmax) cmax = cmin + 1;



  renderColorbarBandsAndHandles(cmin, cmax);

}



let cbDomElements = null;

function getCbDomElements() {

  if (cbDomElements && cbDomElements.bar?.isConnected) return cbDomElements;

  cbDomElements = {

    bar: document.getElementById("interactiveColorbar"),

    track: document.getElementById("colorbarTrack"),

    maxEl: document.getElementById("colorbarLimitMax"),

    minEl: document.getElementById("colorbarLimitMin"),

    titleEl: document.getElementById("colorbarTitle"),

    zeroNotice: document.getElementById("colorbarZeroNotice"),

    bands: [0, 1, 2, 3, 4].map((i) => document.getElementById(`colorBand${i}`)),

    handles: [0, 1, 2, 3].map((i) => document.getElementById(`colorbarHandle${i}`)),

    tags: [0, 1, 2, 3].map((i) => document.getElementById(`handleTag${i}`)),

  };

  return cbDomElements;

}



function renderColorbarBandsAndHandles(cmin, cmax, fast = false) {

  const { maxEl, minEl, bands, handles, tags, zeroNotice } = getCbDomElements();



  const mobile = isMobile() && !(mapCompare && mapCompare.isActive()) && !(bivariateMap && bivariateMap.isActive());

  const [f0, f1, f2, f3] = state.bandFractions;

  const range = cmax - cmin;



  if (!fast) {

    if (maxEl) maxEl.textContent = formatValue(cmax, state.variable);

    if (minEl) minEl.textContent = formatValue(cmin, state.variable);



    const colors = tractColorRamp();

    colors.forEach((col, idx) => {

      if (bands[idx]) bands[idx].style.backgroundColor = col;

    });



    if (zeroNotice) {

      zeroNotice.classList.toggle("hidden", !isZeroIgnoredVariable(state.variable));

    }



    const t0 = cmin + f0 * range;

    const t1 = cmin + f1 * range;

    const t2 = cmin + f2 * range;

    const t3 = cmin + f3 * range;

    if (bands[0]) bands[0].title = `Band 1: ${formatValue(cmin, state.variable)} – ${formatValue(t0, state.variable)}`;

    if (bands[1]) bands[1].title = `Band 2: ${formatValue(t0, state.variable)} – ${formatValue(t1, state.variable)}`;

    if (bands[2]) bands[2].title = `Band 3: ${formatValue(t1, state.variable)} – ${formatValue(t2, state.variable)}`;

    if (bands[3]) bands[3].title = `Band 4: ${formatValue(t2, state.variable)} – ${formatValue(t3, state.variable)}`;

    if (bands[4]) bands[4].title = `Band 5: ${formatValue(t3, state.variable)} – ${formatValue(cmax, state.variable)}`;

  }



  if (mobile) {

    if (bands[0]) bands[0].style.width = `${f0 * 100}%`;

    if (bands[1]) bands[1].style.width = `${(f1 - f0) * 100}%`;

    if (bands[2]) bands[2].style.width = `${(f2 - f1) * 100}%`;

    if (bands[3]) bands[3].style.width = `${(f3 - f2) * 100}%`;

    if (bands[4]) bands[4].style.width = `${(1.0 - f3) * 100}%`;

    if (!fast) {

      bands.forEach((b) => {

        if (b) b.style.height = "100%";

      });

    }

  } else {

    if (bands[0]) bands[0].style.height = `${f0 * 100}%`;

    if (bands[1]) bands[1].style.height = `${(f1 - f0) * 100}%`;

    if (bands[2]) bands[2].style.height = `${(f2 - f1) * 100}%`;

    if (bands[3]) bands[3].style.height = `${(f3 - f2) * 100}%`;

    if (bands[4]) bands[4].style.height = `${(1.0 - f3) * 100}%`;

    if (!fast) {

      bands.forEach((b) => {

        if (b) b.style.width = "100%";

      });

    }

  }



  // Update handles
  const isSplit = mapCompare && mapCompare.isActive();

  if (!isSplit) {
    for (let i = 0; i < 4; i++) {
      const rh = document.getElementById(`compareHandle${i}`);
      if (rh) {
        rh.classList.add("hidden");
        rh.style.removeProperty("display");
        rh.style.removeProperty("bottom");
        rh.style.removeProperty("top");
        rh.style.removeProperty("left");
        rh.style.display = "none";
      }
    }
  }

  state.bandFractions.forEach((f, idx) => {

    const handle = handles[idx];

    const tag = tags[idx];

    if (handle) {

      if (mobile) {

        handle.classList.remove("hidden");

        handle.style.removeProperty("display");

        handle.style.removeProperty("bottom");

        handle.style.left = `${f * 100}%`;

        if (!fast) {

          handle.style.bottom = "auto";

          handle.style.top = "";

        }

      } else {

        if (isSplit) {

          handle.classList.remove("hidden");

          handle.style.setProperty("bottom", `${f * 100}%`, "important");

          handle.style.setProperty("top", "auto", "important");

          handle.style.setProperty("display", "flex", "important");

          handle.style.left = "";

        } else {

          handle.classList.remove("hidden");

          handle.style.removeProperty("display");

          handle.style.bottom = `${f * 100}%`;

          handle.style.top = "auto";

          if (!fast) {

            handle.style.left = "-6px";

          }

        }

      }

    }

    if (tag) {

      const val = cmin + f * range;

      tag.textContent = formatValue(val, state.variable);

    }

  });

  if (mapCompare && mapCompare.isActive()) {
    mapCompare.updateColorbar(cmin, cmax);
  }

}



function initInteractiveColorbar() {

  const splitLeftEq = document.getElementById("splitLeftEqualBtn");
  const splitLeftQn = document.getElementById("splitLeftQuantBtn");
  if (splitLeftEq) {
    splitLeftEq.addEventListener("click", () => {
      document.getElementById("colorbarEqualBtn")?.click();
    });
  }
  if (splitLeftQn) {
    splitLeftQn.addEventListener("click", () => {
      document.getElementById("colorbarQuantileBtn")?.click();
    });
  }

  const equalBtn = document.getElementById("colorbarEqualBtn");

  const quantBtn = document.getElementById("colorbarQuantileBtn");

  const minBtn = document.getElementById("colorbarMinimizeBtn");

  const bar = document.getElementById("interactiveColorbar");



  if (minBtn && bar) {

    minBtn.addEventListener("click", () => {

      bar.classList.toggle("minimized");

      minBtn.textContent = bar.classList.contains("minimized") ? "+" : "−";

    });

  }



  const expandBtn = document.getElementById("colorbarExpandBtn");

  if (expandBtn && bar) {

    expandBtn.addEventListener("click", () => {

      bar.classList.remove("minimized");

      bar.classList.toggle("expanded");

      const isExp = bar.classList.contains("expanded");

      expandBtn.textContent = isExp ? "⤡" : "⤢";

      expandBtn.title = isExp ? "Restore default size" : "Expand size";

      bar.style.removeProperty("--colorbar-width");

      bar.style.removeProperty("--colorbar-track-height");

      bar.style.removeProperty("width");

      bar.style.removeProperty("height");

      let [cmin, cmax] = mapColorRange();

      if (cmin === cmax) cmax = cmin + 1;

      renderColorbarBandsAndHandles(cmin, cmax);

    });

  }



  const grip = document.getElementById("colorbarResizeGrip");

  if (grip && bar) {

    let isResizing = false;

    let startX = 0, startY = 0, startW = 0, startH = 0;

    let resizeRafId = null;



    const onGripDown = (e) => {

      e.preventDefault();

      e.stopPropagation();

      try { grip.setPointerCapture(e.pointerId); } catch {}

      isResizing = true;

      grip.classList.add("resizing");

      bar.classList.add("is-resizing");

      startX = e.clientX;

      startY = e.clientY;

      const rect = bar.getBoundingClientRect();

      startW = rect.width;

      const trackEl = document.getElementById("colorbarTrackContainer");

      startH = trackEl ? trackEl.getBoundingClientRect().height : 370;

    };



    const onGripMove = (e) => {

      if (!isResizing) return;

      const dx = startX - e.clientX;

      const dy = startY - e.clientY;

      const newW = Math.max(220, Math.min(580, Math.round(startW + dx)));

      const newH = Math.max(200, Math.min(800, Math.round(startH + dy)));

      if (!resizeRafId) {

        resizeRafId = requestAnimationFrame(() => {

          resizeRafId = null;

          if (mapCompare && mapCompare.isActive()) {

            bar.style.setProperty("--colorbar-split-width", `${newW}px`);

          } else {

            bar.style.setProperty("--colorbar-width", `${newW}px`);

          }

          bar.style.setProperty("--colorbar-track-height", `${newH}px`);

          let [cmin, cmax] = mapColorRange();

          if (cmin === cmax) cmax = cmin + 1;

          renderColorbarBandsAndHandles(cmin, cmax, true);

        });

      }

    };



    const onGripUp = (e) => {

      if (isResizing) {

        if (resizeRafId) {

          cancelAnimationFrame(resizeRafId);

          resizeRafId = null;

        }

        try { grip.releasePointerCapture(e.pointerId); } catch {}

        isResizing = false;

        grip.classList.remove("resizing");

        bar.classList.remove("is-resizing");

        let [cmin, cmax] = mapColorRange();

        if (cmin === cmax) cmax = cmin + 1;

        renderColorbarBandsAndHandles(cmin, cmax, false);

      }

    };



    grip.addEventListener("pointerdown", onGripDown);

    grip.addEventListener("pointermove", onGripMove);

    grip.addEventListener("pointerup", onGripUp);

    grip.addEventListener("pointercancel", onGripUp);

  }



  if (equalBtn) {

    equalBtn.addEventListener("click", () => {

      state.bandFractions = [0.20, 0.40, 0.60, 0.80];

      let [cmin, cmax] = mapColorRange();

      if (cmin === cmax) cmax = cmin + 1;

      renderColorbarBandsAndHandles(cmin, cmax, false);

      applyBandClassificationToMap(true);

    });

  }



  if (quantBtn) {

    quantBtn.addEventListener("click", () => {

      let values = [];

      if (state.geography === "tract") {

        tractRowsByState.forEach((stRows) => {

          stRows.forEach((r) => {

            if (Number(r.year) === Number(state.year) && validNumber(r[state.variable])) {

              values.push(toNumber(r[state.variable]));

            }

          });

        });

      } else {

        values = filtered().map((r) => r.value).filter(validNumber);

      }



      if (isZeroIgnoredVariable(state.variable)) {

        values = values.filter((v) => v > 0);

      }



      values.sort((a, b) => a - b);

      if (values.length >= 5) {

        let [cmin, cmax] = mapColorRange();

        if (cmin === cmax) cmax = cmin + 1;

        const range = cmax - cmin;

        const q0 = quantile(values, 0.20);

        const q1 = quantile(values, 0.40);

        const q2 = quantile(values, 0.60);

        const q3 = quantile(values, 0.80);



        let f0 = Math.max(0.04, Math.min(0.82, (q0 - cmin) / range));

        let f1 = Math.max(f0 + 0.05, Math.min(0.87, (q1 - cmin) / range));

        let f2 = Math.max(f1 + 0.05, Math.min(0.92, (q2 - cmin) / range));

        let f3 = Math.max(f2 + 0.05, Math.min(0.97, (q3 - cmin) / range));



        state.bandFractions = [f0, f1, f2, f3];

        renderColorbarBandsAndHandles(cmin, cmax, false);

        applyBandClassificationToMap(true);

      }

    });

  }



  let activeTrackRect = null;

  let activeMobile = false;

  let activeCmin = 0;

  let activeCmax = 1;

  let dragRafId = null;



  const onPointerMove = (e) => {

    if (activeColorbarHandle === null || !activeTrackRect) return;

    try { e.preventDefault(); } catch {}



    let raw;

    if (activeMobile) {

      const dist = e.clientX - activeTrackRect.left;

      raw = dist / activeTrackRect.width;

    } else {

      const dist = activeTrackRect.bottom - e.clientY;

      raw = dist / activeTrackRect.height;

    }



    const MIN_BOUND = 0.03;

    const MAX_BOUND = 0.97;

    const MIN_GAP = 0.05;



    const i = activeColorbarHandle;

    const minPossible = MIN_BOUND + i * MIN_GAP;

    const maxPossible = MAX_BOUND - (3 - i) * MIN_GAP;

    state.bandFractions[i] = Math.max(minPossible, Math.min(maxPossible, raw));



    // Push / bump adjacent handles forward (upward)

    for (let k = i + 1; k < 4; k++) {

      if (state.bandFractions[k] < state.bandFractions[k - 1] + MIN_GAP) {

        state.bandFractions[k] = state.bandFractions[k - 1] + MIN_GAP;

      }

    }



    // Push / bump adjacent handles backward (downward)

    for (let k = i - 1; k >= 0; k--) {

      if (state.bandFractions[k] > state.bandFractions[k + 1] - MIN_GAP) {

        state.bandFractions[k] = state.bandFractions[k + 1] - MIN_GAP;

      }

    }



    if (!dragRafId) {

      dragRafId = requestAnimationFrame(() => {

        dragRafId = null;

        renderColorbarBandsAndHandles(activeCmin, activeCmax, true);

        applyBandClassificationToMap(false);

      });

    }

  };



  const onPointerUp = (e) => {

    if (activeColorbarHandle !== null) {

      const idx = activeColorbarHandle;

      const h = document.getElementById(`colorbarHandle${idx}`);

      window.removeEventListener("pointermove", onPointerMove);

      window.removeEventListener("pointerup", onPointerUp);

      window.removeEventListener("pointercancel", onPointerUp);

      if (h) {

        h.removeEventListener("pointermove", onPointerMove);

        try { h.releasePointerCapture(e.pointerId); } catch {}

        h.classList.remove("dragging");

        h.style.zIndex = "";

      }

      const tag = document.getElementById(`splitLeftTag${idx}`);

      if (tag) tag.classList.remove("dragging");



      if (dragRafId) {

        cancelAnimationFrame(dragRafId);

        dragRafId = null;

      }



      activeColorbarHandle = null;

      activeTrackRect = null;

      bar?.classList.remove("is-dragging");



      let [cmin, cmax] = mapColorRange();

      if (cmin === cmax) cmax = cmin + 1;



      renderColorbarBandsAndHandles(cmin, cmax, false);

      applyBandClassificationToMap(true);

    }

  };



  function startLeftDrag(idx, e) {

    const targetHandle = document.getElementById(`colorbarHandle${idx}`);

    if (!targetHandle) return;

    try { targetHandle.setPointerCapture(e.pointerId); } catch {}



    activeColorbarHandle = idx;

    targetHandle.classList.add("dragging");

    targetHandle.style.zIndex = "50";

    bar?.classList.add("is-dragging");



    const track = document.getElementById("colorbarTrack");

    if (track) {

      activeTrackRect = track.getBoundingClientRect();

    }



    const tag = document.getElementById(`splitLeftTag${idx}`);

    if (tag) tag.classList.add("dragging");



    activeMobile = isMobile() && !(mapCompare && mapCompare.isActive()) && !(bivariateMap && bivariateMap.isActive());

    let [cmin, cmax] = mapColorRange();

    if (cmin === cmax) cmax = cmin + 1;

    activeCmin = cmin;

    activeCmax = cmax;



    window.addEventListener("pointermove", onPointerMove, { passive: false });

    window.addEventListener("pointerup", onPointerUp);

    window.addEventListener("pointercancel", onPointerUp);

    targetHandle.addEventListener("pointermove", onPointerMove, { passive: false });

  }



  for (let i = 0; i < 4; i++) {

    const handle = document.getElementById(`colorbarHandle${i}`);

    if (handle) {

      handle.addEventListener("pointerdown", (e) => {

        e.preventDefault();

        e.stopPropagation();

        const track = document.getElementById("colorbarTrack");

        if (track) activeTrackRect = track.getBoundingClientRect();

        if (activeTrackRect) {

          const isSplit = mapCompare && mapCompare.isActive();

          let touchFraction;

          if (isSplit || !isMobile()) {

            const dist = activeTrackRect.bottom - e.clientY;

            touchFraction = Math.max(0, Math.min(1, dist / activeTrackRect.height));

          } else {

            const dist = e.clientX - activeTrackRect.left;

            touchFraction = Math.max(0, Math.min(1, dist / activeTrackRect.width));

          }

          const fractions = state.bandFractions || [0.2, 0.4, 0.6, 0.8];

          let targetIdx = i;

          let minDist = Math.abs(fractions[i] - touchFraction);

          for (let j = 0; j < 4; j++) {

            const d = Math.abs(fractions[j] - touchFraction);

            if (d < minDist) {

              minDist = d;

              targetIdx = j;

            }

          }

          startLeftDrag(targetIdx, e);

        } else {

          startLeftDrag(i, e);

        }

      });

    }



    const splitTag = document.getElementById(`splitLeftTag${i}`);

    if (splitTag) {

      splitTag.addEventListener("pointerdown", (e) => {

        e.preventDefault();

        e.stopPropagation();

        startLeftDrag(i, e);

      });

    }

  }



  const leftTrackDom = document.getElementById("colorbarTrack");

  if (leftTrackDom) {

    leftTrackDom.addEventListener("pointerdown", (e) => {

      e.preventDefault();

      e.stopPropagation();

      activeTrackRect = leftTrackDom.getBoundingClientRect();

      const isSplit = mapCompare && mapCompare.isActive();

      let touchFraction;

      if (isSplit || !isMobile()) {

        const dist = activeTrackRect.bottom - e.clientY;

        touchFraction = Math.max(0, Math.min(1, dist / activeTrackRect.height));

      } else {

        const dist = e.clientX - activeTrackRect.left;

        touchFraction = Math.max(0, Math.min(1, dist / activeTrackRect.width));

      }

      const fractions = state.bandFractions || [0.2, 0.4, 0.6, 0.8];

      let targetIdx = 0;

      let minDist = Math.abs(fractions[0] - touchFraction);

      for (let j = 1; j < 4; j++) {

        const d = Math.abs(fractions[j] - touchFraction);

        if (d < minDist) {

          minDist = d;

          targetIdx = j;

        }

      }

      startLeftDrag(targetIdx, e);

    });

  }

}

window.addEventListener("resize", handleViewportResize);

window.addEventListener("orientationchange", handleViewportResize);



// Critical Infrastructure Layer Overlay (HIFLD Hospitals, Fire Stations, Law Enforcement)
const infraLayer = createInfrastructureLayer({
  maplibregl,
  getMap: () => tractMap,
  isDarkMode,
  escapeHtml,
});

const weatherAlertsLayer = createWeatherAlertsLayer({
  maplibregl,
  getMap: () => tractMap,
  getCountiesGeoJson: () => (state.geography === "county" ? geojson : null),
  isDarkMode,
  escapeHtml,
  isPickModeActive: () => infraRoutePickActive || isDrawModeActive(),
});

const liveHazardsLayer = createLiveHazardsLayer({
  maplibregl,
  getMap: () => tractMap,
  isDarkMode,
  escapeHtml,
  isPickModeActive: () => infraRoutePickActive || isDrawModeActive(),
});
let infraRoutePickActive = false;
let lastInfraRoutePickTime = 0;
let handleInfraRoutePick = async () => {};
let setInfraRoutePickMode = () => {};

(function initInfrastructureUI() {
  const control = document.getElementById("infraLayerControl");
  const statusEl = document.getElementById("infraStatusText");
  const checkboxes = document.querySelectorAll(".infra-checkbox[data-infra-key]");

  if (!control || !checkboxes.length) return;

  checkboxes.forEach((cb) => {
    cb.addEventListener("change", async () => {
      const key = cb.dataset.infraKey;
      const enabled = cb.checked;
      const label = infraLayer.LAYER_CONFIG[key]?.label || key;
      cb.disabled = true;
      if (statusEl) {
        statusEl.textContent = enabled ? `Loading ${label}...` : `Removed ${label}.`;
      }
      try {
        const res = await infraLayer.setLayerEnabled(key, enabled);
        const countEl = document.getElementById(`infraCount-${key}`);
        if (countEl && res.count) {
          countEl.textContent = res.count.toLocaleString();
        }
        scheduleUrlHashSync();
        if (statusEl) {
          statusEl.textContent = enabled
            ? `Showing ${res.count.toLocaleString()} ${label.toLowerCase()} (click points for details).`
            : (infraLayer.getActiveCount() > 0
              ? `${infraLayer.getActiveCount()} infrastructure layer(s) active.`
              : "Overlay nationwide facilities on the map.");
        }
      } catch (err) {
        console.error(`Failed to toggle infrastructure layer ${key}:`, err);
        cb.checked = !enabled;
        if (statusEl) {
          statusEl.textContent = `Could not load ${label} dataset.`;
        }
      } finally {
        cb.disabled = false;
      }
    });
  });

  const roadsCb = document.getElementById("infraRoadsCheckbox");
  roadsCb?.addEventListener("change", () => {
    infraLayer.setRoadsOverlayEnabled(roadsCb.checked);
    scheduleUrlHashSync();
    if (statusEl) {
      statusEl.textContent = roadsCb.checked
        ? "Road network overlay enabled over choropleth."
        : "Road network overlay hidden.";
    }
  });

  const nfhlCb = document.getElementById("infraNfhlCheckbox");
  nfhlCb?.addEventListener("change", () => {
    const enabled = nfhlCb.checked;
    infraLayer.setFloodZonesEnabled(enabled);
    scheduleUrlHashSync();
    if (statusEl) {
      const z = tractMap ? tractMap.getZoom() : 4;
      statusEl.textContent = enabled
        ? (z < 11 ? "FEMA NFHL active — zoom in to neighborhood level (z ≥ 11) to view floodplains." : "Showing official FEMA NFHL flood hazard zones.")
        : "FEMA NFHL flood zones hidden.";
    }
  });

  const riversCb = document.getElementById("infraRiversCheckbox");
  const riversCountEl = document.getElementById("infraCount-rivers");
  riversCb?.addEventListener("change", async () => {
    const enabled = riversCb.checked;
    riversCb.disabled = true;
    if (statusEl) {
      statusEl.textContent = enabled ? "Loading US rivers & waterways..." : "Rivers overlay hidden.";
    }
    try {
      const res = await infraLayer.setRiversOverlayEnabled(enabled);
      if (riversCountEl && res.count) {
        riversCountEl.textContent = res.count.toLocaleString();
      }
      scheduleUrlHashSync();
      if (statusEl && res.enabled) {
        statusEl.textContent = `Showing ${res.count.toLocaleString()} major US rivers & local waterways.`;
      }
    } catch (err) {
      console.error("Failed to toggle rivers overlay:", err);
      riversCb.checked = !enabled;
      if (statusEl) {
        statusEl.textContent = "Could not load rivers dataset.";
      }
    } finally {
      riversCb.disabled = false;
    }
  });

  const alertsCb = document.getElementById("nwsAlertsCheckbox");
  const alertsCountEl = document.getElementById("nwsAlertsCount");
  const alertsRefreshBtn = document.getElementById("nwsAlertsRefreshBtn");
  const alertsLegendEl = document.getElementById("nwsAlertsLegend");

  const CATEGORY_COLORS = {
    "Tornado / Extreme": "#ef4444",
    "Fire Weather": "#dc2626",
    "Tropical / Surge": "#f97316",
    "Severe / Wind": "#f97316",
    "Flood": "#0ea5e9",
    "Extreme Heat": "#f59e0b",
    "Winter / Freeze": "#a855f7",
    "Severe Alert": "#f97316",
    "Advisory": "#eab308",
  };

  function renderAlertsSummary(summary, isOn) {
    if (alertsRefreshBtn) alertsRefreshBtn.classList.toggle("hidden", !isOn);
    if (!isOn || !summary) {
      if (alertsLegendEl) {
        alertsLegendEl.innerHTML = "";
        alertsLegendEl.classList.add("hidden");
      }
      return;
    }
    if (alertsCountEl) {
      alertsCountEl.textContent = summary.alertCount ? String(summary.alertCount) : "0";
    }
    if (alertsLegendEl) {
      const cats = summary.categories?.slice(0, 6) || [];
      if (cats.length) {
        alertsLegendEl.innerHTML = cats
          .map(([cat, cnt]) => `<span class="nws-legend-chip"><span class="infra-dot" style="background:${CATEGORY_COLORS[cat] || "#eab308"};"></span>${escapeHtml(cat)} (${cnt})</span>`)
          .join("");
        alertsLegendEl.classList.remove("hidden");
      } else {
        alertsLegendEl.innerHTML = '<span class="nws-legend-chip">No active land alerts</span>';
        alertsLegendEl.classList.remove("hidden");
      }
    }
  }

  async function toggleNwsAlerts(enabled, forceRefresh = false) {
    if (alertsCb) alertsCb.disabled = true;
    if (alertsRefreshBtn) alertsRefreshBtn.disabled = true;
    if (statusEl) {
      statusEl.textContent = enabled ? "Fetching live NWS weather alerts..." : "NWS weather alerts hidden.";
    }
    try {
      const res = await weatherAlertsLayer.setEnabled(enabled, { forceRefresh });
      renderAlertsSummary(res.summary, res.enabled);
      syncColorbarAlertsMode();
      _applyBandClassificationInternal();
      scheduleUrlHashSync();
      if (statusEl && res.enabled) {
        const cnt = res.summary?.alertCount || 0;
        statusEl.textContent = `Showing ${cnt} active NWS alert${cnt === 1 ? "" : "s"} (click any alert for details).`;
      }
    } catch (err) {
      console.error("NWS weather alerts error:", err);
      if (alertsCb) alertsCb.checked = !enabled;
      renderAlertsSummary(null, false);
      if (statusEl) {
        statusEl.textContent = "Could not fetch live NWS alerts.";
      }
    } finally {
      if (alertsCb) alertsCb.disabled = false;
      if (alertsRefreshBtn) alertsRefreshBtn.disabled = false;
    }
  }

  alertsCb?.addEventListener("change", () => toggleNwsAlerts(alertsCb.checked, false));
  alertsRefreshBtn?.addEventListener("click", () => {
    if (alertsCb?.checked) toggleNwsAlerts(true, true);
  });

  const liveFeedCbs = document.querySelectorAll(".live-feed-checkbox[data-live-feed]");
  const liveFeedsRefreshBtn = document.getElementById("liveFeedsRefreshBtn");

  function syncLiveRefreshBtn() {
    if (!liveFeedsRefreshBtn) return;
    liveFeedsRefreshBtn.classList.toggle("hidden", liveHazardsLayer.getActiveKeys().length === 0);
  }

  async function toggleLiveFeed(cb, enabled, forceRefresh = false) {
    const key = cb.dataset.liveFeed;
    const label = liveHazardsLayer.FEED_CONFIG[key]?.label || key;
    const countEl = document.getElementById(`liveCount-${key}`);
    cb.disabled = true;
    if (statusEl) {
      statusEl.textContent = enabled ? `Fetching live ${label}...` : `${label} hidden.`;
    }
    try {
      const res = await liveHazardsLayer.setFeedEnabled(key, enabled, { forceRefresh });
      if (countEl) {
        countEl.textContent = res.enabled ? res.count.toLocaleString() : "";
      }
      syncLiveRefreshBtn();
      scheduleUrlHashSync();
      if (statusEl && res.enabled) {
        statusEl.textContent = `Showing ${res.count.toLocaleString()} ${label} feature${res.count === 1 ? "" : "s"} (click for details).`;
      }
    } catch (err) {
      console.error(`Live feed error (${key}):`, err);
      cb.checked = !enabled;
      if (countEl) countEl.textContent = "";
      syncLiveRefreshBtn();
      if (statusEl) {
        statusEl.textContent = `Could not load ${label}.`;
      }
    } finally {
      cb.disabled = false;
    }
  }

  liveFeedCbs.forEach((cb) => {
    cb.addEventListener("change", () => toggleLiveFeed(cb, cb.checked, false));
  });

  liveFeedsRefreshBtn?.addEventListener("click", async () => {
    liveFeedsRefreshBtn.disabled = true;
    try {
      const activeCbs = Array.from(liveFeedCbs).filter((cb) => cb.checked);
      await Promise.all(activeCbs.map((cb) => toggleLiveFeed(cb, true, true)));
      if (alertsCb?.checked) await toggleNwsAlerts(true, true);
    } finally {
      liveFeedsRefreshBtn.disabled = false;
    }
  });

  const pickBtn = document.getElementById("infraRoutePickBtn");
  const clearBtn = document.getElementById("infraRouteClearBtn");
  const typeSelect = document.getElementById("infraRouteType");
  const countSelect = document.getElementById("infraRouteCount");
  const resultsEl = document.getElementById("infraRouteResults");
  const addressBox = document.getElementById("infraAddressBox");
  const addressInput = document.getElementById("infraAddressInput");
  const addressSearchBtn = document.getElementById("infraAddressSearchBtn");
  const addressSuggestionsEl = document.getElementById("infraAddressSuggestions");

  let suggestTimer = null;
  let suggestAbort = null;
  let activeSuggestIdx = -1;
  let currentSuggestions = [];

  function hideAddressSuggestions() {
    activeSuggestIdx = -1;
    currentSuggestions = [];
    if (addressSuggestionsEl) {
      addressSuggestionsEl.innerHTML = "";
      addressSuggestionsEl.classList.add("hidden");
    }
  }

  function formatPhotonLabel(props) {
    const street = [props.housenumber, props.street].filter(Boolean).join(" ");
    const primary = props.name && props.name !== street ? props.name : street;
    const locality = [props.city || props.town || props.village || props.county, props.state, props.postcode]
      .filter(Boolean)
      .join(", ");
    return {
      title: primary || locality || "Selected location",
      sub: primary && locality ? locality : (props.country || ""),
      full: [primary, locality].filter(Boolean).join(", "),
    };
  }

  async function selectSuggestedAddress(item) {
    if (!item) return;
    if (addressInput) addressInput.value = item.full || item.title;
    hideAddressSuggestions();
    if (sidebar?.classList.contains("mobile-open")) {
      toggleMobileSidebar();
    }
    await handleInfraRoutePick(item.lon, item.lat);
  }

  function renderAddressSuggestions(items) {
    if (!addressSuggestionsEl) return;
    currentSuggestions = items;
    activeSuggestIdx = -1;
    if (!items.length) {
      hideAddressSuggestions();
      return;
    }
    addressSuggestionsEl.innerHTML = "";
    items.forEach((item, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "infra-suggest-item";
      btn.setAttribute("role", "option");
      btn.dataset.idx = String(idx);
      btn.innerHTML = `
        <span class="infra-suggest-title">${escapeHtml(item.title)}</span>
        ${item.sub ? `<span class="infra-suggest-sub">${escapeHtml(item.sub)}</span>` : ""}
      `;
      btn.addEventListener("mousedown", (ev) => {
        ev.preventDefault(); // Keep focus from blurring before click fires
        selectSuggestedAddress(item);
      });
      addressSuggestionsEl.appendChild(btn);
    });
    addressSuggestionsEl.classList.remove("hidden");
  }

  async function fetchAddressSuggestions(query) {
    if (suggestAbort) suggestAbort.abort();
    suggestAbort = new AbortController();
    const timer = setTimeout(() => suggestAbort?.abort(), 4500);
    try {
      // Photon (OSM) fast type-ahead geocoder biased to US bounding box
      const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=5&lang=en&bbox=-179.15,18.91,-66.93,71.39`;
      const res = await fetch(url, { signal: suggestAbort.signal });
      if (!res.ok) return;
      const data = await res.json();
      const features = Array.isArray(data?.features) ? data.features : [];
      const items = features
        .filter((f) => Array.isArray(f?.geometry?.coordinates))
        .map((f) => {
          const [lon, lat] = f.geometry.coordinates;
          const labels = formatPhotonLabel(f.properties || {});
          return { lon, lat, ...labels };
        })
        .filter((item) => Number.isFinite(item.lon) && Number.isFinite(item.lat));
      renderAddressSuggestions(items);
    } catch (err) {
      if (err?.name !== "AbortError") {
        hideAddressSuggestions();
      }
    } finally {
      clearTimeout(timer);
    }
  }

  addressInput?.addEventListener("input", () => {
    const q = addressInput.value.trim();
    if (suggestTimer) clearTimeout(suggestTimer);
    if (q.length < 3) {
      hideAddressSuggestions();
      return;
    }
    suggestTimer = setTimeout(() => fetchAddressSuggestions(q), 280);
  });

  addressInput?.addEventListener("blur", () => {
    setTimeout(hideAddressSuggestions, 160);
  });

  setInfraRoutePickMode = (active) => {
    infraRoutePickActive = Boolean(active);
    if (pickBtn) {
      pickBtn.classList.toggle("is-picking", infraRoutePickActive);
      pickBtn.innerHTML = infraRoutePickActive ? `${iconSvg("pin", 14)}Click Map Point... (Esc)` : `${iconSvg("pin", 14)}Route from Map Point`;
    }
    if (addressBox) {
      addressBox.classList.toggle("hidden", !infraRoutePickActive);
    }
    if (!infraRoutePickActive) {
      hideAddressSuggestions();
    }
    if (tractMap) {
      tractMap.getCanvas().style.cursor = infraRoutePickActive ? "crosshair" : "";
    }
  };

  async function geocodeAddressAndRoute() {
    const query = (addressInput?.value || "").trim();
    if (!query) {
      addressInput?.focus();
      return;
    }
    if (addressSearchBtn) {
      addressSearchBtn.disabled = true;
      addressSearchBtn.textContent = "...";
    }
    if (statusEl) {
      statusEl.textContent = `Searching "${query}"...`;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&countrycodes=us&limit=1&q=${encodeURIComponent(query)}`;
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) throw new Error(`Geocoder HTTP ${res.status}`);
      const hits = await res.json();
      if (!Array.isArray(hits) || !hits.length) {
        if (statusEl) {
          statusEl.textContent = "Address not found. Try adding city, state, or ZIP.";
        }
        return;
      }
      const lon = Number(hits[0].lon);
      const lat = Number(hits[0].lat);
      if (!Number.isFinite(lon) || !Number.isFinite(lat)) {
        throw new Error("Invalid coordinates from geocoder");
      }
      if (sidebar?.classList.contains("mobile-open")) {
        toggleMobileSidebar();
      }
      await handleInfraRoutePick(lon, lat);
    } catch (err) {
      console.error("Address geocoding error:", err);
      if (statusEl) {
        statusEl.textContent = "Address lookup failed. You can still click/tap the map.";
      }
    } finally {
      clearTimeout(timer);
      if (addressSearchBtn) {
        addressSearchBtn.disabled = false;
        addressSearchBtn.textContent = "Search";
      }
    }
  }

  addressSearchBtn?.addEventListener("click", geocodeAddressAndRoute);
  addressInput?.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" && currentSuggestions.length) {
      e.preventDefault();
      activeSuggestIdx = (activeSuggestIdx + 1) % currentSuggestions.length;
      addressSuggestionsEl?.querySelectorAll(".infra-suggest-item").forEach((el, i) => {
        el.classList.toggle("is-active", i === activeSuggestIdx);
      });
      return;
    }
    if (e.key === "ArrowUp" && currentSuggestions.length) {
      e.preventDefault();
      activeSuggestIdx = (activeSuggestIdx - 1 + currentSuggestions.length) % currentSuggestions.length;
      addressSuggestionsEl?.querySelectorAll(".infra-suggest-item").forEach((el, i) => {
        el.classList.toggle("is-active", i === activeSuggestIdx);
      });
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      if (activeSuggestIdx >= 0 && currentSuggestions[activeSuggestIdx]) {
        selectSuggestedAddress(currentSuggestions[activeSuggestIdx]);
      } else {
        hideAddressSuggestions();
        geocodeAddressAndRoute();
      }
    }
  });

  pickBtn?.addEventListener("click", () => {
    const next = !infraRoutePickActive;
    if (next && state.activeTab !== "map") {
      const mapTab = els.dashboardTabs?.querySelector('.dashboard-tab[data-tab="map"]');
      mapTab?.click();
    }
    setInfraRoutePickMode(next);
    if (statusEl) {
      statusEl.textContent = next
        ? (window.innerWidth <= 900
          ? "Search an address below, or close Filters to tap the map."
          : "Click anywhere on the map or search an address below.")
        : "Overlay nationwide facilities on the map.";
    }
  });

  clearBtn?.addEventListener("click", () => {
    infraLayer.clearRoutes();
    setInfraRoutePickMode(false);
    if (resultsEl) {
      resultsEl.innerHTML = "";
      resultsEl.classList.add("hidden");
    }
    clearBtn.classList.add("hidden");
    if (statusEl) {
      statusEl.textContent = "Cleared nearest-facility routes.";
    }
  });

  handleInfraRoutePick = async (lon, lat) => {
    lastInfraRoutePickTime = Date.now();
    setInfraRoutePickMode(false);
    const chosenType = typeSelect?.value || "all";
    const count = Number(countSelect?.value) || 3;
    let types;
    if (chosenType === "all") {
      const checked = infraLayer.getActiveKeys();
      types = checked.length ? checked : ["hospitals", "fire_stations"];
    } else {
      types = [chosenType];
    }

    if (statusEl) {
      statusEl.textContent = `Routing to ${count} nearest facilities...`;
    }
    if (resultsEl) {
      resultsEl.classList.remove("hidden");
      resultsEl.innerHTML = '<div class="infra-route-loading">Calculating road routes...</div>';
    }

    try {
      const res = await infraLayer.routeToNearest(lon, lat, {
        types,
        count,
        useRoadRouting: true,
      });
      clearBtn?.classList.remove("hidden");

      if (!res.routes.length) {
        if (resultsEl) resultsEl.innerHTML = '<div class="infra-route-loading">No facilities found.</div>';
        return;
      }

      if (resultsEl) {
        resultsEl.innerHTML = "";
        res.routes.forEach((r) => {
          const item = document.createElement("button");
          item.type = "button";
          item.className = "infra-route-item";
          const timeText = r.durationMin != null ? `${Math.max(1, Math.round(r.durationMin))} min` : "Direct";
          const distText = `${r.distanceMiles.toFixed(1)} mi`;
          item.innerHTML = `
            <span class="infra-route-rank" style="background:${r.color};">#${r.rank}</span>
            <span class="infra-route-info">
              <strong class="infra-route-name">${escapeHtml(r.name)}</strong>
              <span class="infra-route-sub">${r.icon} ${escapeHtml(r.label)}${r.city ? ` • ${escapeHtml(r.city)}` : ""}</span>
            </span>
            <span class="infra-route-metrics">
              <strong>${timeText}</strong>
              <span>${distText}</span>
            </span>
          `;
          item.addEventListener("click", () => infraLayer.focusRouteTarget(r));
          resultsEl.appendChild(item);
        });
      }

      const roadCount = res.routes.filter((r) => r.isRoadRoute).length;
      if (statusEl) {
        statusEl.textContent = roadCount > 0
          ? `Showing ${res.routes.length} nearest routes (OSRM road network).`
          : `Showing ${res.routes.length} nearest paths (direct distance fallback).`;
      }
    } catch (err) {
      console.error("Failed to route to nearest facilities:", err);
      if (statusEl) statusEl.textContent = "Could not compute nearest routes.";
    }
  };
})();

initializeTheme();

init();



// Mobile Sidebar Toggle

const mobileFilterBtn = document.getElementById("mobileFilterBtn");

const closeSidebarBtn = document.getElementById("closeSidebarBtn");

const mobileOverlay = document.getElementById("mobileOverlay");

const sidebar = document.querySelector(".sidebar");



function toggleMobileSidebar() {

  sidebar.classList.toggle("mobile-open");

  mobileOverlay.classList.toggle("mobile-open");

}



if (mobileFilterBtn) {

  mobileFilterBtn.addEventListener("click", toggleMobileSidebar);

}

if (closeSidebarBtn) {

  closeSidebarBtn.addEventListener("click", toggleMobileSidebar);

}

if (mobileOverlay) {

  mobileOverlay.addEventListener("click", toggleMobileSidebar);

}

function resolveDictionaryMapTarget(rawCode) {
  const code = String(rawCode || "").trim();
  if (!code) return null;

  const ev = eventConfigFromVariable(code);
  if (ev) {
    return { kind: "event", eventId: ev.id, variable: code, hint: "Open Event on Map →" };
  }

  const nfipAlias = {
    average_payment_per_claim: "average_payment_per_claim",
    building_payments: "building_payments",
    contents_payments: "contents_payments",
    compliance_payments: "icc_payments",
    nfip_claim_count: "claim_count",
    nfip_claim_payments_per_capita: "claim_payments_per_capita",
    nfip_claims_per_1_000_residents: "claims_per_1000_residents",
    nfip_claims_per_1000_residents: "claims_per_1000_residents",
    total_claim_payments: "total_claim_payments",
  };
  if (nfipAlias[code]) {
    const curEv = currentEventConfig();
    const targetEv = curEv?.kind === "nfip" ? curEv : EVENT_CONFIGS.ian;
    if (targetEv) {
      return {
        kind: "event",
        eventId: targetEv.id,
        variable: `${targetEv.prefix}${nfipAlias[code]}`,
        hint: `Open on ${targetEv.name} →`,
      };
    }
  }

  const underwritingAlias = {
    indicative_loss_cost_rate: { variable: "fema_expected_annual_loss", mode: "fema", hint: "Open FEMA EAL on Map →" },
    peril_loss_composition: { variable: "fema_risk_score", mode: "fema", hint: "Open Risk Score on Map →" },
    fema_crs_class: { variable: "fema_flood_risk_score", mode: "fema", hint: "Open Flood Risk on Map →" },
  };
  if (underwritingAlias[code]) {
    return { kind: "annual", ...underwritingAlias[code] };
  }

  if (isGlobalVariable(code) || /^(wb_|ndgain_|emdat_|wri_|inform_|cereal_yield_)/.test(code)) {
    return { kind: "global", mode: "global", variable: code, hint: "Open Global Map →" };
  }

  if (
    code === "ag_loss_cost_rate" ||
    code === "total_agriculture_eal" ||
    code === "fema_drought_total_exposure" ||
    code.includes("_agriculture_")
  ) {
    return { kind: "annual", mode: "agriculture", geography: "county", variable: code, hint: "Open Ag Risk Map →" };
  }

  const isKnownVar =
    Object.prototype.hasOwnProperty.call(labels, code) ||
    (Array.isArray(variables) && variables.includes(code)) ||
    code.startsWith("fema_");
  if (!isKnownVar) return null;

  const cat = getVariableCategory(code);
  if (cat === "fema" || cat === "census") {
    return { kind: "annual", mode: cat, variable: code, hint: "Open on Map →" };
  }

  return null;
}

function pickAutoColorScale(variable) {
  const name = String(variable || "").toLowerCase();
  if (/anomaly/.test(name)) return "RdBu";
  if (/(^ca_wf_|^camp_fire_|wildfire|heat_wave|drought|earthquake|^usgs_eq_)/.test(name)) return "YlOrRd";
  if (/^emdat_/.test(name)) return "Reds";
  if (/(_nfip_|^nfip_|flood|hurricane|precip|^wri_|drinking_water)/.test(name)) return "Blues";
  if (/(^fema_risk_score|^fema_expected_annual_loss|^fema_eal_score|tornado|strong_wind|hail|social_vulnerability|^inform_|homeowners_insurance|ag_loss_cost_rate|agriculture_eal)/.test(name)) {
    return "Plasma";
  }
  return "Viridis";
}

function triggerAutoQuantile() {
  const applyQuant = () => {
    const btn = document.getElementById("colorbarQuantileBtn");
    if (btn) btn.click();
  };
  requestAnimationFrame(() => {
    applyQuant();
    // If annual tract parquets are still streaming in, re-apply quantiles shortly after first states arrive
    if (state.geography === "tract" && !currentEventConfig() && tractRowsByState.size === 0) {
      setTimeout(applyQuant, 650);
    }
  });
}

async function openVariableOnMapFromDictionary(rawCode) {
  const target = resolveDictionaryMapTarget(rawCode);
  if (!target) return;

  try {
    const prevMode = state.dataMode;
    if (prevMode === "live_risk") {
      clearLiveRiskLayers();
    }
    stopYearAnimation();

    const nextColorScale = pickAutoColorScale(target.variable);
    state.colorScale = nextColorScale;
    if (els.colorScaleSelect) els.colorScaleSelect.value = nextColorScale;

    if (target.kind === "event") {
      if (state.dataMode !== target.eventId) {
        await loadSpecificEvent(target.eventId);
        syncGeographySelectLocking();
      }
      state.variable = target.variable;
      state.colorScale = nextColorScale;
      if (els.colorScaleSelect) els.colorScaleSelect.value = nextColorScale;
      state.activeTab = "map";
      if (els.variableSelect) els.variableSelect.value = target.variable;
      syncAnalysisVariableOptions();
      cachedColorRangeKey = null;
      render();
      triggerAutoQuantile();
      return;
    }

    if (target.kind === "global") {
      state.dataMode = "global";
      state.geography = "global";
      state.variable = target.variable;
      state.activeTab = "map";
      if (els.dataModeSelect) els.dataModeSelect.value = "global";
      if (els.geographySelect) {
        els.geographySelect.disabled = false;
        els.geographySelect.value = "global";
      }
      syncGeographySelectLocking();
      tractRowsByState.clear();
      activeNationwideTractVariable = null;
      tractMap?.removeFeatureState({ source: "us-tracts", sourceLayer: "tracts" });
      await loadGeography({ preserveVariable: true });
      triggerAutoQuantile();
      return;
    }

    // Annual Census / FEMA / Agriculture
    const targetMode = target.mode;
    const prevGeo = state.geography;
    let nextGeo = target.geography || (prevGeo === "state" || prevGeo === "tract" ? prevGeo : "county");
    if (targetMode === "agriculture") nextGeo = "county";
    if (nextGeo === "global") nextGeo = "county";

    state.dataMode = targetMode;
    state.geography = nextGeo;
    state.variable = target.variable;
    state.activeTab = "map";
    if (els.dataModeSelect) els.dataModeSelect.value = targetMode;
    if (els.geographySelect) {
      els.geographySelect.disabled = false;
      els.geographySelect.value = nextGeo;
    }
    syncGeographySelectLocking();
    cachedColorRangeKey = null;

    if (!isAnnualMode(prevMode) || prevGeo === "global" || prevGeo !== nextGeo) {
      tractRowsByState.clear();
      activeNationwideTractVariable = null;
      tractMap?.removeFeatureState({ source: "us-tracts", sourceLayer: "tracts" });
      await loadGeography({ preserveVariable: true });
      if (state.variable !== target.variable && state.geography === "tract") {
        // Variable only available at county level (e.g. state/county-only metric)
        state.geography = "county";
        state.variable = target.variable;
        if (els.geographySelect) els.geographySelect.value = "county";
        await loadGeography({ preserveVariable: true });
      }
      triggerAutoQuantile();
      return;
    }

    if (state.geography === "tract") {
      tractRowsByState.clear();
      activeNationwideTractVariable = null;
      tractMap?.removeFeatureState({ source: "us-tracts", sourceLayer: "tracts" });
    }
    setGroupedVariableOptions(els.variableSelect, variables, state.variable);
    syncAnalysisVariableOptions();
    syncYearAnimationControls({ preserveYear: true });
    render();
    triggerAutoQuantile();
  } catch (err) {
    console.error("Failed to open dictionary variable on map:", err);
    if (els.status) {
      els.status.textContent = `Could not open variable ${rawCode} on map.`;
    }
  }
}

const methodologyModal = createMethodologyModal({
  escapeHtml,
  getLabels: () => labels,
  getMetadataOverrides: () => variableMetadataOverrides,
  getVariableMetadata: (code) => ({
    ...defaultMetadata(code),
    ...(variableMetadataOverrides[code] || {}),
  }),
  getActiveVariable: () => state.variable,
  canNavigateToVariable: (item) => resolveDictionaryMapTarget(item?.code),
  onSelectVariable: (code) => openVariableOnMapFromDictionary(code),
});

document.getElementById("methodologyBtn")?.addEventListener("click", () => {
  methodologyModal.toggle();
});

// Global Keyboard Shortcuts & Cheat Sheet (?)
function toggleShortcutsModal(forceClose = false) {
  let backdrop = document.getElementById("shortcutsModalBackdrop");
  if (!backdrop) {
    if (forceClose) return;
    backdrop = document.createElement("div");
    backdrop.id = "shortcutsModalBackdrop";
    backdrop.className = "shortcuts-modal-backdrop hidden";
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");
    backdrop.setAttribute("aria-label", "Keyboard Shortcuts");
    backdrop.innerHTML = `
      <div class="shortcuts-modal">
        <div class="shortcuts-modal-header">
          <h3>Keyboard Shortcuts</h3>
          <button type="button" id="shortcutsCloseBtn" class="shortcuts-close-btn" aria-label="Close shortcuts">&times;</button>
        </div>
        <div class="shortcuts-grid">
          <div class="shortcut-row"><kbd>Space</kbd><span>Play / Pause year animation</span></div>
          <div class="shortcut-row"><kbd>&larr;</kbd> <kbd>&rarr;</kbd><span>Step year backward / forward</span></div>
          <div class="shortcut-row"><kbd>/</kbd><span>Focus county search</span></div>
          <div class="shortcut-row"><kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd><span>Switch Map / Time Series / Stats</span></div>
          <div class="shortcut-row"><kbd>S</kbd><span>Toggle Split Map</span></div>
          <div class="shortcut-row"><kbd>B</kbd><span>Toggle Bivariate Mode</span></div>
          <div class="shortcut-row"><kbd>D</kbd><span>Toggle Draw Polygon Tool</span></div>
          <div class="shortcut-row"><kbd>E</kbd><span>Open Export Map</span></div>
          <div class="shortcut-row"><kbd>I</kbd><span>Toggle Infrastructure menu</span></div>
          <div class="shortcut-row"><kbd>W</kbd><span>Toggle Live NWS Weather Alerts</span></div>
          <div class="shortcut-row"><kbd>M</kbd><span>Open Methodology &amp; Data Dictionary</span></div>
          <div class="shortcut-row"><kbd>T</kbd><span>Toggle Dark / Light mode</span></div>
          <div class="shortcut-row"><kbd>L</kbd><span>Copy shareable view link</span></div>
          <div class="shortcut-row"><kbd>Esc</kbd><span>Exit active mode or close modal</span></div>
          <div class="shortcut-row"><kbd>?</kbd><span>Show / hide this shortcut guide</span></div>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);
    backdrop.addEventListener("click", (ev) => {
      if (ev.target === backdrop) toggleShortcutsModal(true);
    });
    backdrop.querySelector("#shortcutsCloseBtn")?.addEventListener("click", () => {
      toggleShortcutsModal(true);
    });
  }

  if (forceClose) {
    backdrop.classList.add("hidden");
  } else {
    backdrop.classList.toggle("hidden");
  }
}

document.addEventListener("keydown", (e) => {
  const target = e.target;
  const tag = target?.tagName?.toUpperCase() || "";
  const isTyping = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable;

  const isModalOpen = (id) => {
    const el = document.getElementById(id);
    return Boolean(el && !el.classList.contains("hidden") && !el.hasAttribute("hidden"));
  };
  const riskCardOpen = isModalOpen("riskCardBackdrop");
  const exportModalOpen = isModalOpen("exportModalBackdrop");
  const methModalOpen = methodologyModal.isOpen();
  const shortcutsOpen = isModalOpen("shortcutsModalBackdrop");

  if (e.key === "Escape") {
    if (methModalOpen) {
      e.preventDefault();
      methodologyModal.close();
      return;
    }
    if (shortcutsOpen) {
      e.preventDefault();
      toggleShortcutsModal(true);
      return;
    }
    if (riskCardOpen || exportModalOpen) {
      return; // Let respective modal Escape handlers close them
    }
    if (isTyping) {
      target.blur();
      return;
    }
    if (sidebar?.classList.contains("mobile-open")) {
      toggleMobileSidebar();
      return;
    }
    if (isDrawModeActive()) {
      lastDrawFinishTime = Date.now();
      mapDraw?.changeMode("simple_select");
      updateDrawSelection();
      updateDrawButtonUI(drawnAreaActive);
      return;
    }
    if (mapCompare && mapCompare.isActive()) {
      mapCompare.disable();
      return;
    }
    if (bivariateMap && bivariateMap.isActive()) {
      bivariateMap.disable();
      return;
    }
    return;
  }

  if (isTyping || e.ctrlKey || e.metaKey || e.altKey) return;

  if (e.key === "?") {
    e.preventDefault();
    toggleShortcutsModal();
    return;
  }

  if (riskCardOpen || exportModalOpen || methModalOpen || shortcutsOpen) return;

  if (e.key === "/") {
    e.preventDefault();
    if (sidebar && !sidebar.classList.contains("mobile-open") && window.innerWidth <= 900) {
      toggleMobileSidebar();
    }
    els.countySearch?.focus();
    els.countySearch?.select?.();
    return;
  }

  if (e.code === "Space") {
    if (tag === "BUTTON" || target?.closest?.("button")) return;
    if (state.activeTab === "map" && els.yearPlayButton && !els.yearPlayButton.disabled) {
      e.preventDefault();
      toggleYearAnimation();
    }
    return;
  }

  if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
    if (state.activeTab === "map" && els.yearSlider && !els.yearSlider.disabled && availableYears.length > 1) {
      e.preventDefault();
      stopYearAnimation();
      const delta = e.key === "ArrowRight" ? 1 : -1;
      const nextIdx = Math.max(0, Math.min(availableYears.length - 1, currentYearIndex() + delta));
      if (nextIdx !== currentYearIndex()) {
        els.yearSlider.value = String(nextIdx);
        updateYearFromSlider();
      }
    }
    return;
  }

  const keyLower = e.key.toLowerCase();

  if (keyLower === "1" || keyLower === "2" || keyLower === "3" || keyLower === "4") {
    const tabMap = { "1": "map", "2": "trend", "3": "stats", "4": "catmodel" };
    const tabName = tabMap[keyLower];
    const tabBtn = els.dashboardTabs?.querySelector(`.dashboard-tab[data-tab="${tabName}"]`);
    if (tabBtn && !tabBtn.disabled) {
      e.preventDefault();
      tabBtn.click();
    }
    return;
  }

  if (keyLower === "s") {
    const btn = document.getElementById("toggleCompareBtn");
    if (btn && !btn.disabled) {
      e.preventDefault();
      btn.click();
    }
    return;
  }

  if (keyLower === "b") {
    const btn = document.getElementById("toggleBivariateBtn");
    if (btn && !btn.disabled) {
      e.preventDefault();
      btn.click();
    }
    return;
  }

  if (keyLower === "d") {
    if (els.drawPolygonBtn && !els.drawPolygonBtn.disabled) {
      e.preventDefault();
      els.drawPolygonBtn.click();
    }
    return;
  }

  if (keyLower === "e") {
    const btn = document.getElementById("exportMapBtn");
    if (btn && !btn.disabled) {
      e.preventDefault();
      btn.click();
    }
    return;
  }

  if (keyLower === "i") {
    e.preventDefault();
    if (!isLiveRiskMode() && els.dataModeSelect) {
      els.dataModeSelect.value = "live_risk";
      els.dataModeSelect.dispatchEvent(new Event("change"));
    }
    const sec = document.getElementById("infraLayerControl");
    if (sidebar && !sidebar.classList.contains("mobile-open") && window.innerWidth <= 900) {
      toggleMobileSidebar();
    }
    setTimeout(() => {
      sec?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      sec?.querySelector(".infra-checkbox")?.focus();
    }, 50);
    return;
  }

  if (keyLower === "w") {
    if (!isLiveRiskMode() && els.dataModeSelect) {
      e.preventDefault();
      els.dataModeSelect.value = "live_risk";
      els.dataModeSelect.dispatchEvent(new Event("change"));
      return;
    }
    const alertsCbEl = document.getElementById("nwsAlertsCheckbox");
    if (alertsCbEl && !alertsCbEl.disabled) {
      e.preventDefault();
      alertsCbEl.checked = !alertsCbEl.checked;
      alertsCbEl.dispatchEvent(new Event("change"));
    }
    return;
  }

  if (keyLower === "m") {
    e.preventDefault();
    methodologyModal.toggle();
    return;
  }

  if (keyLower === "t") {
    if (els.themeToggle) {
      e.preventDefault();
      els.themeToggle.click();
    }
    return;
  }

  if (keyLower === "l") {
    e.preventDefault();
    const nextHash = buildUrlHashString();
    if (nextHash) history.replaceState(null, "", nextHash);
    navigator.clipboard?.writeText(window.location.href).then(() => {
      if (els.status) els.status.textContent = "Shareable view link copied to clipboard!";
    }).catch(() => {});
  }
});
