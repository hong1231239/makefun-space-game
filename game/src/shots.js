// The screenshot scenes behind ?shot=start|play|discover|end. Each one plays the real
// rules forward from a fresh world for a fixed stretch, steered by a simple autopilot
// (fly to the nearest unsurveyed site, refuel and repair at home when low, hold still
// while a scan runs), so the frame is what a real game looks like and the same seed
// always gives the same frame.

import { DEPOTS, HOME, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 42;
const DISCOVER_LIMIT_SECONDS = 240;
const END_LIMIT_SECONDS = 420;

/** The nearest place to refuel (home base or a depot) from the ship's position. */
function nearestRefuel(world) {
  const ship = world.state.ship;
  let best = HOME;
  let bestD = Math.hypot(HOME.x - ship.x, HOME.y - ship.y);
  for (const depot of DEPOTS) {
    const d = Math.hypot(depot.x - ship.x, depot.y - ship.y);
    if (d < bestD) {
      bestD = d;
      best = depot;
    }
  }
  return best;
}

/** Pick where the autopilot wants to go next, or null to hold still. */
function pickTarget(world) {
  const state = world.state;
  if (state.over) return null;
  // Hurt: only Meridian Station repairs hull, so head home.
  if (state.hull < 35 && state.credits > 0) return HOME;
  // Low on fuel: head for the nearest refuel point.
  if (state.fuel < 35 && state.credits > 0) return nearestRefuel(world);
  let nearest = null;
  let nearestD = Infinity;
  for (const site of state.sites) {
    if (site.surveyed) continue;
    const dx = site.x - state.ship.x;
    const dy = site.y - state.ship.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < nearestD) {
      nearestD = d;
      nearest = site;
    }
  }
  if (!nearest) return HOME;
  return nearest;
}

/** One autopilot decision: a thrust vector for this step. */
function autopilot(world) {
  const state = world.state;
  if (state.over) return { tx: 0, ty: 0 };
  // Docked and still topping up: wait.
  if (state.docked && (state.fuel < 85 || (state.docked === 'home' && state.hull < 85)) && state.credits > 0) {
    return { tx: 0, ty: 0 };
  }
  const target = pickTarget(world);
  if (!target) return { tx: 0, ty: 0 };
  const steer = world.steerTo(target.x, target.y);
  return { tx: steer.tx, ty: steer.ty };
}

function runFor(world, seconds, stopWhen) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const thrust = autopilot(world);
    const events = world.step(STEP, thrust, false);
    if (events & EVENT_OVER) break;
    if (stopWhen && stopWhen(world.state)) break;
  }
}

/**
 * Set `world` to the named scene (start, play, discover or end; any other name is
 * start) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'discover' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) world.step(STEP, { tx: 0, ty: 0 }, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    runFor(world, PLAY_SECONDS);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'discover') {
    // Stop mid-scan at a big prize (the Ruin or the Veil), progress past halfway.
    runFor(world, DISCOVER_LIMIT_SECONDS, (state) => {
      const site = state.scanning;
      return !!site && site.value >= 400 && site.progress / site.survey > 0.55;
    });
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  runFor(world, END_LIMIT_SECONDS);
  const over = world.state.over;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
