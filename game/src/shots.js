// Kestrel Reach — screenshot scenes.
//
// ?shot=start|play|discover|end (with &seed=N) stages one scene instead of
// running the game loop, so the four hand-in screenshots are repeatable.
// Each scene drives the same autopilot the stress test uses (perfect knowledge,
// nearest unsurveyed site, home for repairs, nearest refuel point when low),
// so the staged states are states a real run can reach.
//
//   start    — the title screen over a fresh sector.
//   play     — mid-expedition, five sites charted, ship near the Aurora Veil.
//   discover — the ship holding a survey on the Aurora Veil at about half done.
//   end      — a full autopilot expedition, played out to the end.
//
// stageShot returns { screen, best }: the screen the renderer should paint and
// the best score to show. The caller paints the scene twice and sets
// window.__shotReady, so the screenshot catches a settled frame.

import { DEPOTS, HOME, STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** The longest a staged run may play: the 360 s expedition plus slack. */
const MAX_STEPS = Math.floor(400 / STEP);

/** The richest site, and the one the discover scene is built around. */
const VEIL_NAME = 'Aurora Veil';

/** Nearest place that sells fuel: home base, or the closer depot. */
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

/**
 * Where the autopilot wants to go next: home when the hull is hurting and
 * there are credits to pay for repairs, the nearest refuel point when fuel is
 * low, otherwise the nearest site still uncharted (home once all ten are done).
 */
function pickTarget(world) {
  const state = world.state;
  if (state.over) return null;
  if (state.hull < 35 && state.credits > 0) return HOME;
  if (state.fuel < 35 && state.credits > 0) return nearestRefuel(world);
  let nearest = null;
  let nearestD = Infinity;
  for (const site of state.sites) {
    if (site.surveyed) continue;
    const d = Math.hypot(site.x - state.ship.x, site.y - state.ship.y);
    if (d < nearestD) {
      nearestD = d;
      nearest = site;
    }
  }
  return nearest || HOME;
}

/**
 * One autopilot step: sit still while docked and still buying fuel or repairs,
 * otherwise steer toward the target the picker (or an override) names.
 */
function autopilotStep(world, override) {
  const state = world.state;
  let thrust = { tx: 0, ty: 0 };
  if (state.docked && (state.fuel < 85 || (state.docked === 'home' && state.hull < 85)) && state.credits > 0) {
    thrust = { tx: 0, ty: 0 };
  } else {
    const target = override ? override(world) : pickTarget(world);
    if (target) {
      const steer = world.steerTo(target.x, target.y);
      thrust = { tx: steer.tx, ty: steer.ty };
    }
  }
  world.step(STEP, thrust, false);
}

/** Step the autopilot until `stop` is true, the run ends, or time runs out. */
function runUntil(world, stop, override) {
  for (let i = 0; i < MAX_STEPS; i += 1) {
    if (world.state.over) break;
    if (stop(world.state)) break;
    autopilotStep(world, override);
  }
}

/**
 * Stage one named scene on the given world and report the screen to paint.
 * Unknown names fall back to the title scene.
 */
export function stageShot(name, world) {
  if (name === 'play') {
    runUntil(world, (state) => state.surveyed >= 5);
    // Fly on for a moment after the fifth survey: the scan ring has cleared
    // and the ship is already under way to the next site when the shot lands.
    for (let i = 0; i < 90 && !world.state.over; i += 1) autopilotStep(world);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'discover') {
    const veil = world.state.sites.find((site) => site.name === VEIL_NAME);
    // Chart four sites first, then fly straight for the Veil and hold the
    // survey until it is just past half done.
    runUntil(
      world,
      (state) => state.scanning === veil && veil.progress >= veil.survey * 0.55,
      (w) => (w.state.surveyed < 4 ? pickTarget(w) : veil),
    );
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'end') {
    runUntil(world, () => false);
    return { screen: SCREEN_OVER, best: world.state.score };
  }
  return { screen: SCREEN_TITLE, best: 0 };
}
