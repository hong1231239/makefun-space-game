// Kestrel Reach — everything the player sees, drawn on one 1280x720 canvas.
//
// The sector is 2560x1440; the camera shows a 1280x720 window centred on the
// ship and clamped to the sector edges, the same window the input handler maps
// clicks through. Drawing is in two layers: the world (nebulae, stars, the
// radiation zone, stations, sites, rocks, the ship) translated by the camera,
// then screen-space chrome (HUD, ship log, sector map, and the title / paused /
// game-over panels) on top.
//
// Screens: title, play, paused, over. The HUD shows on play, paused and over;
// the title screen paints only the world behind its panel.

import {
  DEPOTS, FONT, FUEL, HULL, HOME, PALETTE, RADIATION, SHIP, SURVEY, VIEW, WORLD,
} from './config.js';
import { rankFor } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** The HUD bars at the top left. */
const BAR_X = 16;
const BAR_WIDTH = 230;
const BAR_HEIGHT = 20;

/** The ship log and the sector map at the bottom. */
const LOG_X = 16;
const LOG_Y = 576;
const LOG_WIDTH = 440;
const LOG_HEIGHT = 128;
const MAP_WIDTH = 200;
const MAP_HEIGHT = 112;

const TWO_PI = Math.PI * 2;

function clamp(value, low, high) {
  return value < low ? low : value > high ? high : value;
}

/** mm:ss for the expedition clock, never below 0:00. */
function formatTime(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  /** One line of text, with font, colour, alignment and weight in one place. */
  function label(text, x, y, size, color, align, weight) {
    ctx.font = `${weight || 400} ${size}px ${FONT}`;
    ctx.fillStyle = color;
    ctx.textAlign = align || 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
  }

  /** A translucent panel with a faint cyan edge, for HUD blocks and screens. */
  function panel(x, y, w, h) {
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }

  /** A labelled resource bar: dark track, coloured fill, value written inside. */
  function bar(x, y, fraction, fill, text) {
    ctx.fillStyle = PALETTE.barBack;
    ctx.fillRect(x, y, BAR_WIDTH, BAR_HEIGHT);
    ctx.fillStyle = fill;
    ctx.fillRect(x + 2, y + 2, Math.max(0, (BAR_WIDTH - 4) * clamp(fraction, 0, 1)), BAR_HEIGHT - 4);
    ctx.strokeStyle = 'rgba(232, 236, 241, 0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, BAR_WIDTH - 1, BAR_HEIGHT - 1);
    label(text, x + 8, y + BAR_HEIGHT / 2, 13, PALETTE.text, 'left', 700);
  }

  /** Shorten a log line with an ellipsis until it fits the log panel. */
  function truncate(text, maxWidth) {
    if (ctx.measureText(text).width <= maxWidth) return text;
    let cut = text.length;
    while (cut > 1 && ctx.measureText(`${text.slice(0, cut)}…`).width > maxWidth) cut -= 1;
    return `${text.slice(0, cut)}…`;
  }

  // --- world layer -----------------------------------------------------------

  function drawNebulae(state) {
    for (const nebula of state.nebulae) {
      const gradient = ctx.createRadialGradient(
        nebula.x, nebula.y, 0, nebula.x, nebula.y, nebula.radius,
      );
      gradient.addColorStop(0, `rgba(${nebula.color}, 0.22)`);
      gradient.addColorStop(1, `rgba(${nebula.color}, 0)`);
      ctx.fillStyle = gradient;
      ctx.fillRect(nebula.x - nebula.radius, nebula.y - nebula.radius, nebula.radius * 2, nebula.radius * 2);
    }
  }

  function drawStars(state) {
    for (const star of state.stars) {
      const twinkle = 0.65 + 0.35 * Math.sin(state.elapsed * 1.6 + star.tw);
      const alpha = (0.35 + 0.25 * star.layer) * twinkle;
      ctx.fillStyle = `rgba(223, 230, 242, ${alpha.toFixed(3)})`;
      ctx.fillRect(star.x, star.y, star.size, star.size);
    }
  }

  function drawRadiation(state) {
    const zone = RADIATION;
    const gradient = ctx.createRadialGradient(zone.x, zone.y, 0, zone.x, zone.y, zone.radius);
    gradient.addColorStop(0, 'rgba(229, 83, 75, 0.14)');
    gradient.addColorStop(1, 'rgba(229, 83, 75, 0)');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(zone.x, zone.y, zone.radius, 0, TWO_PI);
    ctx.fill();
    ctx.setLineDash([9, 8]);
    ctx.strokeStyle = 'rgba(229, 83, 75, 0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(zone.x, zone.y, zone.radius, 0, TWO_PI);
    ctx.stroke();
    ctx.setLineDash([]);
    label('RADIATION', zone.x, zone.y - zone.radius - 12, 12, PALETTE.danger, 'center', 700);
  }

  /** Home base and fuel depots: dashed docking ring, marker, name and service. */
  function drawStations(state) {
    // Home base — refuel and repair.
    ctx.setLineDash([6, 7]);
    ctx.strokeStyle = 'rgba(74, 222, 128, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(HOME.x, HOME.y, HOME.radius + 50, 0, TWO_PI);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = PALETTE.good;
    ctx.beginPath();
    ctx.arc(HOME.x, HOME.y, 13, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = 'rgba(232, 236, 241, 0.75)';
    ctx.fillRect(HOME.x - 26, HOME.y - 5, 14, 10);
    ctx.fillRect(HOME.x + 12, HOME.y - 5, 14, 10);
    label(HOME.name, HOME.x, HOME.y + HOME.radius + 50 + 16, 14, PALETTE.text, 'center', 600);
    label('REFUEL · REPAIR', HOME.x, HOME.y + HOME.radius + 50 + 34, 11, PALETTE.muted, 'center', 600);

    for (const depot of DEPOTS) {
      ctx.setLineDash([6, 7]);
      ctx.strokeStyle = 'rgba(242, 201, 76, 0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(depot.x, depot.y, depot.radius + 50, 0, TWO_PI);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.arc(depot.x, depot.y, 9, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = 'rgba(232, 236, 241, 0.75)';
      ctx.fillRect(depot.x - 18, depot.y - 4, 10, 8);
      ctx.fillRect(depot.x + 8, depot.y - 4, 10, 8);
      label(depot.name, depot.x, depot.y + depot.radius + 50 + 16, 14, PALETTE.text, 'center', 600);
      label('REFUEL', depot.x, depot.y + depot.radius + 50 + 34, 11, PALETTE.muted, 'center', 600);
    }
  }

  /** The survey ring, body and label for one site, by its kind. */
  function drawSite(state, site) {
    if (!site.surveyed) {
      ctx.setLineDash([7, 8]);
      ctx.strokeStyle = site.dark;
      ctx.globalAlpha = 0.65;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(site.x, site.y, site.radius + SURVEY.range, 0, TWO_PI);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.setLineDash([]);
    }

    if (site.kind === 'planet') {
      ctx.fillStyle = site.color;
      ctx.beginPath();
      ctx.arc(site.x, site.y, site.radius, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = site.dark;
      ctx.beginPath();
      ctx.arc(site.x - site.radius * 0.3, site.y - site.radius * 0.2, site.radius * 0.22, 0, TWO_PI);
      ctx.arc(site.x + site.radius * 0.28, site.y + site.radius * 0.3, site.radius * 0.15, 0, TWO_PI);
      ctx.arc(site.x + site.radius * 0.05, site.y - site.radius * 0.45, site.radius * 0.12, 0, TWO_PI);
      ctx.fill();
      if (site.radius >= 50) {
        // Big planets wear a tilted ring.
        ctx.save();
        ctx.translate(site.x, site.y);
        ctx.rotate(-0.35);
        ctx.scale(1, 0.32);
        ctx.strokeStyle = 'rgba(232, 236, 241, 0.55)';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(0, 0, site.radius * 1.45, 0, TWO_PI);
        ctx.stroke();
        ctx.restore();
      }
    } else if (site.kind === 'moon') {
      ctx.fillStyle = site.color;
      ctx.beginPath();
      ctx.arc(site.x, site.y, site.radius, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = site.dark;
      ctx.beginPath();
      ctx.arc(site.x - site.radius * 0.3, site.y - site.radius * 0.15, site.radius * 0.2, 0, TWO_PI);
      ctx.arc(site.x + site.radius * 0.25, site.y + site.radius * 0.25, site.radius * 0.14, 0, TWO_PI);
      ctx.arc(site.x + site.radius * 0.1, site.y - site.radius * 0.5, site.radius * 0.11, 0, TWO_PI);
      ctx.fill();
    } else if (site.kind === 'belt') {
      // A broken world: a faint disc and a scatter of rubble dots.
      ctx.fillStyle = site.dark;
      ctx.globalAlpha = 0.25;
      ctx.beginPath();
      ctx.arc(site.x, site.y, site.radius, 0, TWO_PI);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = site.color;
      for (let i = 0; i < 8; i += 1) {
        const angle = (i / 8) * TWO_PI + site.x * 0.01;
        const r = site.radius * (0.3 + 0.6 * ((i * 37) % 10) / 10);
        ctx.beginPath();
        ctx.arc(site.x + Math.cos(angle) * r, site.y + Math.sin(angle) * r, 4 + (i % 3) * 2, 0, TWO_PI);
        ctx.fill();
      }
    } else if (site.kind === 'station') {
      ctx.fillStyle = site.color;
      ctx.beginPath();
      ctx.arc(site.x, site.y, 13, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = 'rgba(232, 236, 241, 0.8)';
      ctx.fillRect(site.x - 34, site.y - 6, 22, 12);
      ctx.fillRect(site.x + 12, site.y - 6, 22, 12);
      ctx.strokeStyle = site.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(site.x, site.y - 13);
      ctx.lineTo(site.x, site.y - 28);
      ctx.stroke();
      ctx.fillStyle = site.color;
      ctx.beginPath();
      ctx.arc(site.x, site.y - 30, 4, 0, TWO_PI);
      ctx.fill();
    } else if (site.kind === 'ruin') {
      // Crystalline peaks, older than any chart.
      ctx.fillStyle = site.color;
      ctx.strokeStyle = site.dark;
      ctx.lineWidth = 2;
      const peaks = [
        { dx: -26, h: 44, w: 22 },
        { dx: 0, h: 62, w: 26 },
        { dx: 26, h: 38, w: 20 },
      ];
      for (const peak of peaks) {
        ctx.beginPath();
        ctx.moveTo(site.x + peak.dx - peak.w / 2, site.y + site.radius * 0.6);
        ctx.lineTo(site.x + peak.dx, site.y + site.radius * 0.6 - peak.h);
        ctx.lineTo(site.x + peak.dx + peak.w / 2, site.y + site.radius * 0.6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    } else if (site.kind === 'comet') {
      // A bright head with a fading tail trailing behind it.
      const tail = ctx.createLinearGradient(
        site.x, site.y, site.x - 70, site.y - 28,
      );
      tail.addColorStop(0, site.color);
      tail.addColorStop(1, 'rgba(125, 249, 255, 0)');
      ctx.strokeStyle = tail;
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(site.x, site.y);
      ctx.lineTo(site.x - 70, site.y - 28);
      ctx.stroke();
      ctx.fillStyle = site.color;
      ctx.beginPath();
      ctx.arc(site.x, site.y, site.radius * 0.8, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.arc(site.x, site.y, site.radius * 0.4, 0, TWO_PI);
      ctx.fill();
    } else {
      // Anomaly: the Aurora Veil — a glowing core wrapped in slow arcs.
      const glow = ctx.createRadialGradient(
        site.x, site.y, 0, site.x, site.y, site.radius * 1.4,
      );
      glow.addColorStop(0, 'rgba(45, 212, 191, 0.5)');
      glow.addColorStop(1, 'rgba(45, 212, 191, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(site.x, site.y, site.radius * 1.4, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = site.color;
      ctx.beginPath();
      ctx.arc(site.x, site.y, site.radius * 0.55, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = site.color;
      ctx.lineWidth = 3;
      const spin = state.elapsed * 0.5;
      ctx.beginPath();
      ctx.arc(site.x, site.y, site.radius * 0.85, spin, spin + 4.4);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(site.x, site.y, site.radius * 1.1, spin + Math.PI, spin + Math.PI + 3.6);
      ctx.stroke();
    }

    // A survey in progress: a bright arc and a percentage above the site.
    if (state.scanning === site) {
      const fraction = clamp(site.progress / site.survey, 0, 1);
      ctx.strokeStyle = '#7df9ff';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(site.x, site.y, site.radius + SURVEY.range * 0.55, -Math.PI / 2, -Math.PI / 2 + fraction * TWO_PI);
      ctx.stroke();
      label(
        `SCANNING ${Math.round(fraction * 100)}%`,
        site.x, site.y - site.radius - 32, 15, '#7df9ff', 'center', 700,
      );
    }

    // Label: surveyed sites get a gold check and a gold name; the rest show
    // their name and what a full survey pays.
    if (site.surveyed) {
      label('✓', site.x, site.y - site.radius - 12, 20, PALETTE.gold, 'center', 700);
      label(site.name, site.x, site.y + site.radius + 16, 14, PALETTE.gold, 'center', 600);
    } else {
      label(site.name, site.x, site.y + site.radius + 16, 14, PALETTE.text, 'center', 600);
      label(`◆ ${site.value} cr`, site.x, site.y + site.radius + 34, 12, PALETTE.muted, 'center', 400);
    }
  }

  function drawRocks(state) {
    for (const rock of state.rocks) {
      ctx.save();
      ctx.translate(rock.x, rock.y);
      ctx.rotate(rock.rot);
      ctx.fillStyle = '#8b93a3';
      ctx.strokeStyle = '#5d6572';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i < rock.verts.length; i += 1) {
        const angle = (i / rock.verts.length) * TWO_PI;
        const r = rock.radius * rock.verts[i];
        if (i === 0) ctx.moveTo(Math.cos(angle) * r, Math.sin(angle) * r);
        else ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawShip(state, thrusting) {
    const ship = state.ship;
    // A fresh hit makes the ship blink while it is invulnerable.
    if (ship.invulnerable > 0 && Math.floor(state.elapsed * 10) % 2 === 0) return;
    ctx.save();
    ctx.translate(ship.x, ship.y);
    ctx.rotate(ship.angle);
    if (thrusting && state.fuel > 0) {
      const flicker = 20 + 6 * Math.sin(state.elapsed * 40);
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(-10, 5);
      ctx.lineTo(-10, -5);
      ctx.lineTo(-10 - flicker, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.ship;
    ctx.strokeStyle = PALETTE.shipDark;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(17, 0);
    ctx.lineTo(-11, 10);
    ctx.lineTo(-5, 0);
    ctx.lineTo(-11, -10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  /** The autopilot destination marker, when the player clicked somewhere. */
  function drawTarget(autoTarget) {
    if (!autoTarget) return;
    ctx.setLineDash([5, 5]);
    ctx.strokeStyle = 'rgba(125, 249, 255, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(autoTarget.x, autoTarget.y, 14, 0, TWO_PI);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(autoTarget.x - 20, autoTarget.y);
    ctx.lineTo(autoTarget.x + 20, autoTarget.y);
    ctx.moveTo(autoTarget.x, autoTarget.y - 20);
    ctx.lineTo(autoTarget.x, autoTarget.y + 20);
    ctx.stroke();
  }

  // --- screen-space chrome ---------------------------------------------------

  function drawHud(state, muted) {
    bar(BAR_X, 16, state.fuel / FUEL.max, PALETTE.fuel, `FUEL ${Math.ceil(state.fuel)}`);
    const hullFill = state.hull <= 30 ? PALETTE.hullLow : PALETTE.hull;
    bar(BAR_X, 44, state.hull / HULL.max, hullFill, `HULL ${Math.ceil(state.hull)}`);
    if (muted) label('MUTED', BAR_X, 78, 12, PALETTE.muted, 'left', 600);

    label(`◆ ${Math.floor(state.credits)}`, VIEW.width / 2, 30, 28, PALETTE.gold, 'center', 700);
    label(`Sites ${state.surveyed}`, VIEW.width / 2, 60, 15, PALETTE.muted, 'center', 400);

    const timeColor = state.timeLeft <= 60 ? PALETTE.danger : PALETTE.text;
    label(formatTime(state.timeLeft), VIEW.width - 16, 30, 28, timeColor, 'right', 700);
    label('EXPEDITION', VIEW.width - 16, 60, 11, PALETTE.muted, 'right', 600);

    // One status line under the credits: docked, low fuel, or out of fuel.
    let status = '';
    let statusColor = PALETTE.good;
    if (state.docked === 'home') {
      status = 'DOCKED — REFUELLING, REPAIRING';
    } else if (state.docked) {
      status = 'DOCKED — REFUELLING';
    } else if (state.fuel <= 0) {
      status = 'OUT OF FUEL — RESCUE INCOMING';
      statusColor = PALETTE.danger;
    } else if (state.fuel < FUEL.low) {
      status = 'LOW FUEL — DOCK TO REFUEL';
      statusColor = PALETTE.danger;
    }
    if (status) {
      const blink = statusColor === PALETTE.danger
        ? 0.55 + 0.45 * Math.sin(state.elapsed * 6)
        : 1;
      ctx.globalAlpha = blink;
      label(status, VIEW.width / 2, 92, 14, statusColor, 'center', 700);
      ctx.globalAlpha = 1;
    }

    drawLog(state);
    drawMinimap(state);
  }

  function drawLog(state) {
    panel(LOG_X, LOG_Y, LOG_WIDTH, LOG_HEIGHT);
    label('SHIP LOG', LOG_X + 10, LOG_Y + 14, 11, PALETTE.muted, 'left', 700);
    const colors = {
      good: PALETTE.good,
      warn: PALETTE.gold,
      bad: PALETTE.danger,
      info: PALETTE.muted,
    };
    state.log.forEach((entry, i) => {
      label(
        truncate(entry.text, LOG_WIDTH - 20),
        LOG_X + 10, LOG_Y + 34 + i * 17, 13,
        colors[entry.kind] || PALETTE.muted, 'left', 400,
      );
    });
  }

  function drawMinimap(state) {
    const mapX = VIEW.width - MAP_WIDTH - 16;
    const mapY = VIEW.height - MAP_HEIGHT - 16;
    label('SECTOR MAP', mapX, mapY - 10, 11, PALETTE.muted, 'left', 700);
    panel(mapX, mapY, MAP_WIDTH, MAP_HEIGHT);
    const sx = MAP_WIDTH / WORLD.width;
    const sy = MAP_HEIGHT / WORLD.height;
    const px = (x) => mapX + x * sx;
    const py = (y) => mapY + y * sy;

    ctx.strokeStyle = 'rgba(229, 83, 75, 0.6)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(px(RADIATION.x), py(RADIATION.y), RADIATION.radius * sx, 0, TWO_PI);
    ctx.stroke();

    for (const site of state.sites) {
      ctx.fillStyle = site.surveyed ? PALETTE.gold : site.color;
      ctx.beginPath();
      ctx.arc(px(site.x), py(site.y), site.surveyed ? 4 : 3, 0, TWO_PI);
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.good;
    ctx.fillRect(px(HOME.x) - 3, py(HOME.y) - 3, 6, 6);
    ctx.fillStyle = PALETTE.gold;
    for (const depot of DEPOTS) ctx.fillRect(px(depot.x) - 2, py(depot.y) - 2, 4, 4);

    // The ship, as a white triangle pointing along its heading.
    ctx.save();
    ctx.translate(px(state.ship.x), py(state.ship.y));
    ctx.rotate(state.ship.angle);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.lineTo(-4, 4);
    ctx.lineTo(-4, -4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // --- screens ---------------------------------------------------------------

  function drawTitle(best) {
    ctx.fillStyle = 'rgba(4, 6, 13, 0.35)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const x = 310;
    const y = 200;
    panel(x, y, 660, 340);
    label('KESTREL REACH', VIEW.width / 2, y + 68, 46, PALETTE.text, 'center', 700);
    const lines = [
      'Chart the unmapped Kestrel Reach before the window closes.',
      'Fly with WASD / arrows, or click anywhere to autopilot there.',
      'Hold close to a site to survey it. Fuel and hull cost credits.',
      'Asteroids hurt. Radiation hurts more. The Veil pays best.',
    ];
    lines.forEach((line, i) => {
      label(line, VIEW.width / 2, y + 128 + i * 28, 17, PALETTE.muted, 'center', 400);
    });
    label(`Best ${best}`, VIEW.width / 2, y + 252, 16, PALETTE.muted, 'center', 400);
    label('Press Space or click to launch', VIEW.width / 2, y + 300, 22, PALETTE.gold, 'center', 600);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(4, 6, 13, 0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(400, 270, 480, 180);
    label('Paused', VIEW.width / 2, 330, 36, PALETTE.text, 'center', 700);
    label('Press P or Space to resume', VIEW.width / 2, 386, 17, PALETTE.muted, 'center', 400);
    label('M — mute', VIEW.width / 2, 416, 14, PALETTE.dim, 'center', 400);
  }

  function drawOver(state, best) {
    ctx.fillStyle = 'rgba(4, 6, 13, 0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const x = 310;
    const y = 180;
    panel(x, y, 660, 360);
    label('Expedition Over', VIEW.width / 2, y + 56, 40, PALETTE.text, 'center', 700);
    const reason = state.overReason === 'destroyed'
      ? 'The Meridian was lost to the Reach.'
      : state.overReason === 'stranded'
        ? 'Stranded, out of fuel and credits.'
        : 'The expedition window has closed.';
    label(reason, VIEW.width / 2, y + 108, 17, PALETTE.muted, 'center', 400);
    label(`Score ${state.score}`, VIEW.width / 2, y + 152, 24, PALETTE.gold, 'center', 700);
    label(
      `Sites charted ${state.surveyed} / 10  ·  Credits ${Math.floor(state.credits)}`,
      VIEW.width / 2, y + 190, 17, PALETTE.text, 'center', 400,
    );
    label(`Rank: ${rankFor(state.score)}`, VIEW.width / 2, y + 222, 17, PALETTE.text, 'center', 400);
    label(`Best ${best}`, VIEW.width / 2, y + 266, 16, PALETTE.muted, 'center', 400);
    label('Press Space or click to fly again', VIEW.width / 2, y + 312, 20, PALETTE.gold, 'center', 600);
  }

  // --- entry point -----------------------------------------------------------

  function draw(state, screen, best, opts) {
    const options = opts || {};
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);

    const camX = clamp(state.ship.x - VIEW.width / 2, 0, WORLD.width - VIEW.width);
    const camY = clamp(state.ship.y - VIEW.height / 2, 0, WORLD.height - VIEW.height);
    ctx.save();
    ctx.translate(-camX, -camY);
    drawNebulae(state);
    drawStars(state);
    drawRadiation(state);
    drawStations(state);
    for (const site of state.sites) drawSite(state, site);
    drawRocks(state);
    drawShip(state, options.thrusting);
    drawTarget(options.autoTarget);
    ctx.restore();

    // A red frame while the ship is in the radiation zone or nearly wrecked.
    if (state.inRadiation || state.hull <= 30) {
      const pulse = 0.45 + 0.25 * Math.sin(state.elapsed * 6);
      ctx.strokeStyle = `rgba(229, 83, 75, ${pulse.toFixed(2)})`;
      ctx.lineWidth = 3;
      ctx.strokeRect(2, 2, VIEW.width - 4, VIEW.height - 4);
    }

    if (screen !== SCREEN_TITLE) drawHud(state, options.muted);
    if (screen === SCREEN_TITLE) drawTitle(best);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawOver(state, best);
  }

  return { draw };
}
