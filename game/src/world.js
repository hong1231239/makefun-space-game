// Kestrel Reach — the game's rules and state, with no drawing and no browser in it.
// The ship, the ten sites, the rocks, the radiation zone, fuel, hull, credits and the
// expedition clock. step() advances one fixed step and returns what happened as bit
// flags, so the caller can react (sound, announcements) without the world knowing
// about screens or sound. Nothing here allocates after createWorld returns.

import {
  DEPOTS, EXPEDITION_SECONDS, FUEL, HOME, HULL, RADIATION, RANKS, RESCUE,
  ROCK_COUNT, SHIP, SITES, STEP, SURVEY, WORLD,
} from './config.js';
import { range } from './random.js';

export const EVENT_SURVEYED = 1;
export const EVENT_HIT = 2;
export const EVENT_OVER = 4;
export const EVENT_RESCUE = 8;
export const EVENT_LOW_FUEL = 16;
export const EVENT_SCAN = 32;

const TWO_PI = Math.PI * 2;

function dist(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return Math.sqrt(dx * dx + dy * dy);
}

function clamp(value, low, high) {
  return value < low ? low : value > high ? high : value;
}

/** Rank title for a final score. */
export function rankFor(score) {
  for (const rank of RANKS) if (score >= rank.min) return rank.title;
  return RANKS[RANKS.length - 1].title;
}

export function createWorld(random) {
  // --- sector layout (fixed for this seed) ---------------------------------
  const sites = SITES.map((def) => ({
    ...def,
    x: def.x,
    y: def.y,
    progress: 0,
    surveyed: false,
  }));
  // Jitter each site a little, keeping it clear of home base and of the others.
  for (const site of sites) {
    for (let tries = 0; tries < 12; tries += 1) {
      const x = clamp(site.x + range(random, -70, 70), 120, WORLD.width - 120);
      const y = clamp(site.y + range(random, -70, 70), 120, WORLD.height - 120);
      let clear = dist(x, y, HOME.x, HOME.y) > 260;
      for (const other of sites) {
        if (other !== site && dist(x, y, other.x, other.y) < 300) clear = false;
      }
      if (clear) {
        site.x = x;
        site.y = y;
        break;
      }
    }
  }
  const beltSites = sites.filter((s) => s.kind === 'belt');
  const comet = sites.find((s) => s.kind === 'comet');
  const cometOrbit = { cx: comet.x, cy: comet.y, radius: 130, angle: random() * TWO_PI };

  const rocks = [];
  for (let i = 0; i < ROCK_COUNT; i += 1) {
    const verts = [];
    const points = 7 + Math.floor(random() * 4);
    for (let p = 0; p < points; p += 1) verts.push(range(random, 0.7, 1.15));
    // Belt rocks orbit their field's centre, so a belt stays a belt instead of
    // dissolving across the sector; a few loners drift free.
    let belt = null;
    if (i < 9 && beltSites[0]) belt = beltSites[0];
    else if (i < 18 && beltSites[1]) belt = beltSites[1];
    if (belt) {
      const orbitR = range(random, 60, 180);
      const angle = random() * TWO_PI;
      rocks.push({
        orbit: { cx: belt.x, cy: belt.y, radius: orbitR, angle, speed: range(random, -0.12, 0.12) },
        x: belt.x + Math.cos(angle) * orbitR,
        y: belt.y + Math.sin(angle) * orbitR,
        vx: 0, vy: 0,
        radius: range(random, 9, 22),
        rot: random() * TWO_PI,
        vr: range(random, -0.4, 0.4),
        verts,
      });
    } else {
      rocks.push({
        orbit: null,
        x: range(random, 150, WORLD.width - 150),
        y: range(random, 150, WORLD.height - 150),
        vx: range(random, -10, 10),
        vy: range(random, -10, 10),
        radius: range(random, 9, 22),
        rot: random() * TWO_PI,
        vr: range(random, -0.4, 0.4),
        verts,
      });
    }
  }

  const stars = [];
  for (let i = 0; i < 240; i += 1) {
    stars.push({
      x: random() * WORLD.width,
      y: random() * WORLD.height,
      layer: i % 3,
      size: range(random, 0.6, 2.1),
      tw: random() * TWO_PI,
    });
  }
  const nebulae = [
    { x: 620, y: 300, radius: 420, color: '91, 63, 168' },
    { x: 2050, y: 1150, radius: 460, color: '15, 118, 110' },
    { x: 1400, y: 700, radius: 380, color: '124, 45, 18' },
  ];

  // --- mutable state ---------------------------------------------------------
  const ship = { x: HOME.x + 90, y: HOME.y, vx: 0, vy: 0, angle: 0, invulnerable: 0 };
  const state = {
    ship, sites, rocks, stars, nebulae, comet,
    fuel: FUEL.max,
    hull: HULL.max,
    credits: 0,
    score: 0,
    surveyed: 0,
    timeLeft: EXPEDITION_SECONDS,
    elapsed: 0,
    log: [],
    docked: null,
    scanning: null,
    inRadiation: false,
    rescueTimer: 0,
    lowFuelWarned: false,
    over: false,
    overReason: '',
  };

  function addLog(text, kind) {
    state.log.push({ text, kind: kind || 'info' });
    if (state.log.length > 6) state.log.shift();
  }

  function reset() {
    ship.x = HOME.x + 90;
    ship.y = HOME.y;
    ship.vx = 0;
    ship.vy = 0;
    ship.angle = 0;
    ship.invulnerable = 0;
    for (const site of sites) {
      site.progress = 0;
      site.surveyed = false;
    }
    state.fuel = FUEL.max;
    state.hull = HULL.max;
    state.credits = 0;
    state.score = 0;
    state.surveyed = 0;
    state.timeLeft = EXPEDITION_SECONDS;
    state.elapsed = 0;
    state.log.length = 0;
    state.docked = null;
    state.scanning = null;
    state.inRadiation = false;
    state.rescueTimer = 0;
    state.lowFuelWarned = false;
    state.over = false;
    state.overReason = '';
    addLog('Expedition launched. Chart the Reach, pilot.', 'info');
    addLog('Survey sites by holding close and steady.', 'info');
  }

  /** Thrust vector (-1..1 each axis) that steers the ship toward a point. */
  function steerTo(tx, ty) {
    const dx = tx - ship.x;
    const dy = ty - ship.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < 40) return { tx: 0, ty: 0, arrived: true };
    // Desired velocity toward the target, capped; thrust is the gap to it.
    const want = Math.min(SHIP.maxSpeed * 0.8, d * 1.2);
    const wvx = (dx / d) * want;
    const wvy = (dy / d) * want;
    return {
      tx: clamp((wvx - ship.vx) / SHIP.accel, -1, 1),
      ty: clamp((wvy - ship.vy) / SHIP.accel, -1, 1),
      arrived: false,
    };
  }

  function damageHull(amount, events) {
    state.hull = Math.max(0, state.hull - amount);
    if (state.hull === 0) {
      state.over = true;
      state.overReason = 'destroyed';
      return events | EVENT_OVER;
    }
    return events;
  }

  /**
   * One fixed step. `thrust` is {tx, ty} in -1..1 (from keys or the autopilot).
   * With `harmless` set (the title screen's backdrop) the ship drifts, rocks move
   * and nothing costs, breaks or scores.
   */
  function step(dt, thrust, harmless) {
    let events = 0;
    state.elapsed += dt;

    // Comet drifts on its slow orbit; belt rocks circle their field, loners drift.
    cometOrbit.angle += 0.05 * dt;
    comet.x = cometOrbit.cx + Math.cos(cometOrbit.angle) * cometOrbit.radius;
    comet.y = cometOrbit.cy + Math.sin(cometOrbit.angle) * cometOrbit.radius;
    for (const rock of rocks) {
      if (rock.orbit) {
        rock.orbit.angle += rock.orbit.speed * dt;
        rock.x = rock.orbit.cx + Math.cos(rock.orbit.angle) * rock.orbit.radius;
        rock.y = rock.orbit.cy + Math.sin(rock.orbit.angle) * rock.orbit.radius;
      } else {
        rock.x += rock.vx * dt;
        rock.y += rock.vy * dt;
        if (rock.x < 40) rock.vx = Math.abs(rock.vx);
        if (rock.x > WORLD.width - 40) rock.vx = -Math.abs(rock.vx);
        if (rock.y < 40) rock.vy = Math.abs(rock.vy);
        if (rock.y > WORLD.height - 40) rock.vy = -Math.abs(rock.vy);
      }
      rock.rot += rock.vr * dt;
    }

    if (harmless) {
      // Gentle drift near home base for the title backdrop.
      const cx = HOME.x + 260;
      const cy = HOME.y - 60;
      const dx = cx - ship.x;
      const dy = cy - ship.y;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      ship.vx += (dx / d) * 26 * dt;
      ship.vy += (dy / d) * 26 * dt;
      ship.vx *= Math.exp(-0.4 * dt);
      ship.vy *= Math.exp(-0.4 * dt);
      ship.x += ship.vx * dt;
      ship.y += ship.vy * dt;
      if (Math.abs(ship.vx) + Math.abs(ship.vy) > 4) ship.angle = Math.atan2(ship.vy, ship.vx);
      return 0;
    }

    if (state.over) return 0;

    // --- docking -------------------------------------------------------------
    let docked = null;
    if (dist(ship.x, ship.y, HOME.x, HOME.y) < HOME.radius + 50) docked = 'home';
    else {
      for (const depot of DEPOTS) {
        if (dist(ship.x, ship.y, depot.x, depot.y) < depot.radius + 50) docked = depot.name;
      }
    }
    state.docked = docked;

    // --- thrust and fuel -------------------------------------------------------
    const thrusting = (thrust.tx !== 0 || thrust.ty !== 0) && state.fuel > 0;
    if (thrusting) {
      ship.vx += thrust.tx * SHIP.accel * dt;
      ship.vy += thrust.ty * SHIP.accel * dt;
      state.fuel = Math.max(0, state.fuel - FUEL.burn * dt);
      if (state.fuel < FUEL.low && !state.lowFuelWarned) {
        state.lowFuelWarned = true;
        addLog('Warning: fuel low. Dock at a station to refuel.', 'warn');
        events |= EVENT_LOW_FUEL;
      }
    }
    if (state.fuel >= FUEL.low) state.lowFuelWarned = false;
    const drag = Math.exp(-SHIP.drag * dt);
    ship.vx *= drag;
    ship.vy *= drag;
    const speed = Math.sqrt(ship.vx * ship.vx + ship.vy * ship.vy);
    if (speed > SHIP.maxSpeed) {
      ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
      ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
    }
    // Docked ships hold still.
    if (docked) {
      ship.vx *= Math.exp(-4 * dt);
      ship.vy *= Math.exp(-4 * dt);
    }
    ship.x = clamp(ship.x + ship.vx * dt, 24, WORLD.width - 24);
    ship.y = clamp(ship.y + ship.vy * dt, 24, WORLD.height - 24);
    if (speed > 12) ship.angle = Math.atan2(ship.vy, ship.vx);
    if (ship.invulnerable > 0) ship.invulnerable = Math.max(0, ship.invulnerable - dt);

    // --- refuel and repair while docked ---------------------------------------
    if (docked) {
      if (state.fuel < FUEL.max && state.credits > 0) {
        const want = Math.min(FUEL.refillRate * dt, FUEL.max - state.fuel);
        const afford = Math.min(want, state.credits / FUEL.price);
        state.fuel += afford;
        state.credits -= afford * FUEL.price;
      }
      if (docked === 'home' && state.hull < HULL.max && state.credits > 0) {
        const want = Math.min(HULL.repairRate * dt, HULL.max - state.hull);
        const afford = Math.min(want, state.credits / HULL.repairPrice);
        state.hull += afford;
        state.credits -= afford * HULL.repairPrice;
      }
    }

    // --- stranded with no fuel --------------------------------------------------
    if (state.fuel <= 0 && !docked) {
      state.rescueTimer += dt;
      if (state.rescueTimer >= RESCUE.delay) {
        if (state.credits >= RESCUE.cost) {
          state.credits -= RESCUE.cost;
          state.fuel = RESCUE.fuel;
          ship.x = HOME.x + 90;
          ship.y = HOME.y;
          ship.vx = 0;
          ship.vy = 0;
          state.rescueTimer = 0;
          addLog(`Rescue tug hauled you home (-${RESCUE.cost} cr).`, 'warn');
          events |= EVENT_RESCUE;
        } else {
          state.over = true;
          state.overReason = 'stranded';
          addLog('Stranded, out of fuel and credits.', 'bad');
          return events | EVENT_OVER;
        }
      }
    } else {
      state.rescueTimer = 0;
    }

    // --- radiation ---------------------------------------------------------------
    const inZone = dist(ship.x, ship.y, RADIATION.x, RADIATION.y) < RADIATION.radius;
    if (inZone && !state.inRadiation) addLog('Warning: radiation — hull taking damage.', 'warn');
    state.inRadiation = inZone;
    if (inZone) {
      events = damageHull(HULL.radiation * dt, events);
      if (state.over) return events;
    }

    // --- asteroids -----------------------------------------------------------------
    for (const rock of rocks) {
      const d = dist(ship.x, ship.y, rock.x, rock.y);
      if (d < rock.radius + SHIP.radius && ship.invulnerable === 0) {
        const push = 190;
        const nx = (ship.x - rock.x) / (d || 1);
        const ny = (ship.y - rock.y) / (d || 1);
        ship.vx = nx * push + rock.vx;
        ship.vy = ny * push + rock.vy;
        ship.invulnerable = 1.3;
        events = damageHull(HULL.asteroidHit, events);
        addLog('Hull strike! Asteroid impact.', 'bad');
        events |= EVENT_HIT;
        if (state.over) return events;
        break;
      }
    }

    // --- surveying -------------------------------------------------------------------
    state.scanning = null;
    let nearest = null;
    let nearestD = Infinity;
    for (const site of sites) {
      if (site.surveyed) continue;
      const d = dist(ship.x, ship.y, site.x, site.y);
      // A site only counts if the ship is inside that site's own survey zone
      // (radius + range): a big site can be in range while a smaller, nearer
      // one is out of its own zone, and the nearer one must not block the scan.
      if (d < site.radius + SURVEY.range && d < nearestD) {
        nearestD = d;
        nearest = site;
      }
    }
    if (nearest && speed < SURVEY.maxSpeed) {
      nearest.progress += dt;
      state.scanning = nearest;
      events |= EVENT_SCAN;
      if (nearest.progress >= nearest.survey) {
        nearest.surveyed = true;
        nearest.progress = nearest.survey;
        state.credits += nearest.value;
        state.surveyed += 1;
        addLog(`Charted ${nearest.name} — +${nearest.value} cr. ${nearest.blurb}`, 'good');
        events |= EVENT_SURVEYED;
      }
    }

    // Score is what you keep plus the chart bonus: spending on fuel, repairs and
    // rescues lowers it, so flying efficiently matters.
    state.score = Math.max(0, Math.floor(state.credits) + SURVEY.chartBonus * state.surveyed);

    // --- clock -------------------------------------------------------------------------
    state.timeLeft -= dt;
    if (state.timeLeft <= 60 && state.timeLeft + dt > 60) addLog('One minute left on the expedition.', 'warn');
    if (state.timeLeft <= 30 && state.timeLeft + dt > 30) addLog('Thirty seconds. Make it count.', 'warn');
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      state.over = true;
      state.overReason = 'time';
      return events | EVENT_OVER;
    }
    return events;
  }

  reset();
  return { state, reset, step, steerTo };
}

// Re-export STEP for callers that step the world by hand.
export { STEP };
