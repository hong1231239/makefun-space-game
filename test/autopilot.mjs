// Autopilot stress test for Kestrel Reach (Node, no DOM): plays many seeded games
// with the same autopilot the screenshot scenes use, and reports whether the game is
// completable, winnable and free of crashes or dead-ends. Run: node test/autopilot.mjs
import { createRandom } from '../game/src/random.js';
import { createWorld, EVENT_OVER, EVENT_RESCUE } from '../game/src/world.js';
import { DEPOTS, HOME, STEP } from '../game/src/config.js';

const GAMES = 200;
const MAX_STEPS = Math.floor(400 / STEP);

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

function pickTarget(world) {
  const state = world.state;
  if (state.over) return null;
  if (state.hull < 35 && state.credits > 0) return HOME;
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
  return nearest || HOME;
}

function playGame(seed) {
  const world = createWorld(createRandom(seed));
  let rescued = 0;
  let steps = 0;
  for (steps = 0; steps < MAX_STEPS; steps += 1) {
    const state = world.state;
    if (state.over) break;
    let thrust = { tx: 0, ty: 0 };
    if (state.docked && (state.fuel < 85 || (state.docked === 'home' && state.hull < 85)) && state.credits > 0) {
      thrust = { tx: 0, ty: 0 };
    } else {
      const target = pickTarget(world);
      if (target) {
        const steer = world.steerTo(target.x, target.y);
        thrust = { tx: steer.tx, ty: steer.ty };
      }
    }
    const events = world.step(STEP, thrust, false);
    if (events & EVENT_RESCUE) rescued += 1;
    if (events & EVENT_OVER) break;
  }
  const s = world.state;
  return {
    seed,
    surveyed: s.surveyed,
    score: s.score,
    credits: s.credits,
    over: s.over,
    reason: s.overReason,
    rescued,
    fuel: Math.round(s.fuel),
    hull: Math.round(s.hull),
    steps,
    shipX: Math.round(s.ship.x),
    shipY: Math.round(s.ship.y),
  };
}

const results = [];
let errors = 0;
for (let seed = 1; seed <= GAMES; seed += 1) {
  try {
    results.push(playGame(seed));
  } catch (err) {
    errors += 1;
    console.error(`seed ${seed} threw:`, err.message);
  }
}

const surveyed = results.map((r) => r.surveyed).sort((a, b) => a - b);
const scores = results.map((r) => r.score).sort((a, b) => a - b);
const mean = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;
const reasons = {};
for (const r of results) reasons[r.reason || 'not-over'] = (reasons[r.reason || 'not-over'] || 0) + 1;
const allSurveyed = results.filter((r) => r.surveyed === 10).length;
const ge8 = results.filter((r) => r.surveyed >= 8).length;
const ge5 = results.filter((r) => r.surveyed >= 5).length;
const rescued = results.filter((r) => r.rescued > 0).length;

console.log(`games: ${results.length}, errors: ${errors}`);
console.log(`surveyed: min ${surveyed[0]}, median ${surveyed[Math.floor(surveyed.length / 2)]}, max ${surveyed[surveyed.length - 1]}, mean ${mean(surveyed).toFixed(1)}`);
console.log(`score: min ${scores[0]}, median ${scores[Math.floor(scores.length / 2)]}, max ${scores[scores.length - 1]}, mean ${mean(scores).toFixed(0)}`);
console.log(`all 10 surveyed: ${allSurveyed}/${results.length}; >=8: ${ge8}; >=5: ${ge5}`);
console.log('end reasons:', JSON.stringify(reasons));
console.log(`games that needed a rescue: ${rescued}`);
console.log('worst 5 games:', JSON.stringify(results.filter((r) => r.surveyed <= 4).slice(0, 5)));
console.log('best 3 games:', JSON.stringify(results.sort((a, b) => b.score - a.score).slice(0, 3)));

// Determinism: seed 1 twice must end identically.
const a = playGame(1);
const b = playGame(1);
const deterministic = a.surveyed === b.surveyed && a.score === b.score && a.shipX === b.shipX && a.shipY === b.shipY;
console.log(`determinism seed=1: ${deterministic ? 'OK' : 'MISMATCH'} (score ${a.score}, surveyed ${a.surveyed}, ship ${a.shipX},${a.shipY})`);

const ok = errors === 0 && deterministic && ge5 >= GAMES * 0.95 && allSurveyed >= 1;
console.log(ok ? 'AUTOPILOT TEST: PASS' : 'AUTOPILOT TEST: FAIL');
process.exit(ok ? 0 : 1);
