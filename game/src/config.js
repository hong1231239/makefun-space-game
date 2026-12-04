// Kestrel Reach — every tuning number, colour and site in one place.
// The sector is a 2560x1440 world; the camera shows a 1280x720 window of it.
// The renderer scales that window to the browser, so no rule here depends on screen size.

export const WORLD = { width: 2560, height: 1440 };
export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** How long one expedition lasts, in seconds. When it hits zero the run ends. */
export const EXPEDITION_SECONDS = 360;

export const SHIP = {
  radius: 14,
  accel: 430,
  maxSpeed: 285,
  /** Velocity kept per second while coasting (space drag, for control). */
  drag: 0.45,
  turnRate: 9,
};

export const FUEL = {
  max: 100,
  /** Burned per second while any thrust is applied. */
  burn: 3.5,
  /** Refilled per second while docked, when the pilot can pay for it. */
  refillRate: 30,
  /** Credits charged per unit of fuel. */
  price: 1 / 3,
  /** Below this the low-fuel warning sounds and the HUD flashes. */
  low: 20,
};

export const HULL = {
  max: 100,
  /** Damage from one asteroid strike. */
  asteroidHit: 10,
  /** Damage per second inside the radiation zone. */
  radiation: 5,
  /** Repaired per second while docked at Meridian Station. */
  repairRate: 25,
  /** Credits charged per unit of hull repaired. */
  repairPrice: 1 / 4,
};

/** Rescue when stranded with no fuel: cost, and the fuel it returns you with. */
export const RESCUE = { cost: 30, fuel: 50, delay: 4 };

/** Surveying: how close and how slow the ship must be, and the chart bonus per site. */
export const SURVEY = { range: 80, maxSpeed: 150, chartBonus: 50 };

/** How many drifting rocks fill the sector. */
export const ROCK_COUNT = 24;

export const RADIATION = { x: 2280, y: 620, radius: 210 };

/** Home base: refuel and repair here. */
export const HOME = { name: 'Meridian Station', x: 300, y: 720, radius: 46 };

/** Fuel depots: refuel only, no repairs. Kept clear of the belts and the radiation. */
export const DEPOTS = [
  { name: 'Depot Alpha', x: 1300, y: 850, radius: 30 },
  { name: 'Depot Beta', x: 2000, y: 1150, radius: 30 },
];

/**
 * The ten sites worth charting. x/y are base positions; each run jitters them a little
 * (seeded), so the sector is never quite the same twice. value is the credits a full
 * survey pays; survey is how many seconds of holding still it takes.
 */
export const SITES = [
  { name: 'Vesta Prime', kind: 'planet', x: 700, y: 500, radius: 46, value: 120, survey: 3, color: '#e07840', dark: '#8a3d1c', blurb: 'A rust-red world, its canyons hiding old riverbeds.' },
  { name: 'Kestrel-2', kind: 'moon', x: 950, y: 900, radius: 26, value: 140, survey: 3, color: '#b9c0cc', dark: '#5d6572', blurb: 'A cratered moon, quiet except for the wind of dust.' },
  { name: 'The Shattered Belt', kind: 'belt', x: 1250, y: 450, radius: 60, value: 200, survey: 4, color: '#a97c50', dark: '#6b4a28', blurb: 'A broken world, its ore still rich in the rubble.' },
  { name: 'Derelict KSV-9', kind: 'station', x: 1450, y: 950, radius: 34, value: 260, survey: 4, color: '#7fa8c9', dark: '#3d5a73', blurb: 'A dead station, its logs intact, its crew gone.' },
  { name: 'Ember World', kind: 'planet', x: 1800, y: 550, radius: 52, value: 320, survey: 5, color: '#d84a3a', dark: '#7c1f14', blurb: 'Volcanoes light the night side like a furnace.' },
  { name: 'Frostmoon', kind: 'moon', x: 2050, y: 1000, radius: 28, value: 300, survey: 4, color: '#9fd4e8', dark: '#4a7d94', blurb: 'Ice plains under a thin blue sky, geysers frozen mid-burst.' },
  { name: 'The Silent Ruin', kind: 'ruin', x: 2250, y: 350, radius: 40, value: 500, survey: 6, color: '#a78bfa', dark: '#5b3fa8', blurb: 'Older than any chart. It hums when you get close.' },
  { name: 'Comet Halcyon', kind: 'comet', x: 1600, y: 1250, radius: 22, value: 380, survey: 5, color: '#7df9ff', dark: '#2a7d8f', blurb: 'A wanderer, trailing ice and light across the dark.' },
  { name: 'Ironhold Belt', kind: 'belt', x: 900, y: 1250, radius: 56, value: 240, survey: 4, color: '#b08d57', dark: '#6e5226', blurb: 'Iron-rich rock, worth the dents to get at it.' },
  { name: 'Aurora Veil', kind: 'anomaly', x: 2290, y: 700, radius: 48, value: 420, survey: 5, color: '#2dd4bf', dark: '#0f766e', blurb: 'A shining veil in the radiation. Beautiful. Dangerous.' },
];

/** Ranks shown on the end screen, by final score. */
export const RANKS = [
  { min: 2000, title: 'Legend of the Reach' },
  { min: 1200, title: 'Master Cartographer' },
  { min: 500, title: 'Seasoned Chartmaker' },
  { min: 0, title: 'Rookie Surveyor' },
];

export const PALETTE = {
  backdrop: '#04060d',
  space: '#070b18',
  nebulaA: '#5b3fa8',
  nebulaB: '#0f766e',
  nebulaC: '#7c2d12',
  ship: '#7df9ff',
  shipDark: '#2a7d8f',
  text: '#e8ecf1',
  muted: '#9aa3b2',
  dim: '#6b7280',
  gold: '#f2c94c',
  good: '#4ade80',
  danger: '#e5534b',
  panel: 'rgba(10, 15, 30, 0.82)',
  panelEdge: 'rgba(125, 249, 255, 0.25)',
  barBack: 'rgba(255, 255, 255, 0.12)',
  fuel: '#4ade80',
  hull: '#f2c94c',
  hullLow: '#e5534b',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'kestrel-reach.best';
