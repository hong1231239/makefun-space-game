// Drawing only: the world's state and the current screen in, pixels out. The camera
// follows the ship through the 2560x1440 sector and shows a 1280x720 window of it,
// scaled to fit the browser window. Flat vector art, canvas text for the HUD, the
// discovery log and the minimap. Text that holds a number is rebuilt only when the
// number changes, so a frame allocates nothing.

import {
  DEPOTS, FUEL, HOME, HULL, PALETTE, RADIATION, VIEW, WORLD,
} from './config.js';
import { FONT } from './config.js';
import { rankFor } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const MINIMAP = { width: 208, height: 117, x: VIEW.width - 224, y: VIEW.height - 133 };
const LOG_LINES = 6;

function hashString(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const camera = { x: 0, y: 0 };
  const creditsLabel = cachedLabel('◈ ');
  const sitesLabel = cachedLabel('Sites ');
  const scoreLabel = cachedLabel('Score ');
  const bestLabel = cachedLabel('Best ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / VIEW.width, height / VIEW.height);
    view.x = (width - VIEW.width * view.scale) / 2;
    view.y = (height - VIEW.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, baseline) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = baseline || 'alphabetic';
    context.fillText(value, x, y);
  }

  function bar(x, y, width, height, frac, color, label) {
    context.fillStyle = PALETTE.barBack;
    context.fillRect(x, y, width, height);
    context.fillStyle = color;
    context.fillRect(x, y, Math.max(0, Math.min(1, frac)) * width, height);
    context.strokeStyle = 'rgba(255,255,255,0.25)';
    context.strokeRect(x + 0.5, y + 0.5, width, height);
    text(label, x + 6, y + height / 2 + 1, 12, PALETTE.text, 'left', 'middle');
  }

  function drawStars(state) {
    for (const star of state.stars) {
      const px = (star.x - camera.x * (0.3 + star.layer * 0.35)) % VIEW.width;
      const py = (star.y - camera.y * (0.3 + star.layer * 0.35)) % VIEW.height;
      const x = px < 0 ? px + VIEW.width : px;
      const y = py < 0 ? py + VIEW.height : py;
      const twinkle = 0.55 + 0.45 * Math.sin(state.elapsed * 1.5 + star.tw);
      context.globalAlpha = twinkle * (0.35 + star.layer * 0.3);
      context.fillStyle = star.layer === 2 ? '#cfe8ff' : '#ffffff';
      context.fillRect(x, y, star.size, star.size);
    }
    context.globalAlpha = 1;
  }

  function drawNebulae(state) {
    for (const neb of state.nebulae) {
      const x = neb.x - camera.x;
      const y = neb.y - camera.y;
      const grad = context.createRadialGradient(x, y, 0, x, y, neb.radius);
      grad.addColorStop(0, `rgba(${neb.color}, 0.20)`);
      grad.addColorStop(1, `rgba(${neb.color}, 0)`);
      context.fillStyle = grad;
      context.fillRect(x - neb.radius, y - neb.radius, neb.radius * 2, neb.radius * 2);
    }
  }

  function drawSiteBody(site, state) {
    const x = site.x - camera.x;
    const y = site.y - camera.y;
    if (x < -160 || x > VIEW.width + 160 || y < -160 || y > VIEW.height + 160) return;
    const r = site.radius;
    if (site.kind === 'planet' || site.kind === 'moon') {
      const grad = context.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
      grad.addColorStop(0, site.color);
      grad.addColorStop(0.75, site.color);
      grad.addColorStop(1, site.dark);
      context.fillStyle = grad;
      context.beginPath();
      context.arc(x, y, r, 0, Math.PI * 2);
      context.fill();
      // Surface blotches, placed deterministically from the site's name.
      let seed = hashString(site.name);
      const next = () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      context.fillStyle = site.dark;
      for (let i = 0; i < 5; i += 1) {
        const bx = x + (next() - 0.5) * r * 1.2;
        const by = y + (next() - 0.5) * r * 1.2;
        context.globalAlpha = 0.35;
        context.beginPath();
        context.arc(bx, by, r * (0.12 + next() * 0.16), 0, Math.PI * 2);
        context.fill();
      }
      context.globalAlpha = 1;
      if (site.name === 'Ember World') {
        context.strokeStyle = 'rgba(232, 236, 241, 0.5)';
        context.lineWidth = 5;
        context.beginPath();
        context.ellipse(x, y, r * 1.5, r * 0.36, -0.35, 0, Math.PI * 2);
        context.stroke();
      }
      context.strokeStyle = 'rgba(255,255,255,0.18)';
      context.lineWidth = 1.5;
      context.beginPath();
      context.arc(x, y, r, 0, Math.PI * 2);
      context.stroke();
    } else if (site.kind === 'station') {
      context.fillStyle = site.dark;
      context.fillRect(x - 26, y - 6, 52, 12);
      context.fillStyle = site.color;
      context.beginPath();
      context.arc(x, y, 13, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = site.color;
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(x, y - 13);
      context.lineTo(x + 16, y - 30);
      context.stroke();
      context.fillStyle = (Math.floor(state.elapsed * 2) % 2 === 0) ? '#ff5d5d' : '#7a2020';
      context.beginPath();
      context.arc(x + 16, y - 30, 3, 0, Math.PI * 2);
      context.fill();
    } else if (site.kind === 'ruin') {
      context.strokeStyle = site.color;
      context.lineWidth = 2;
      context.shadowColor = site.color;
      context.shadowBlur = 18;
      for (let i = 0; i < 3; i += 1) {
        const ox = (i - 1) * 20;
        context.beginPath();
        context.moveTo(x + ox - 11, y + 16);
        context.lineTo(x + ox, y - 26 - i * 6);
        context.lineTo(x + ox + 11, y + 16);
        context.closePath();
        context.stroke();
      }
      context.shadowBlur = 0;
    } else if (site.kind === 'comet') {
      const tail = 70;
      const grad = context.createLinearGradient(x, y, x - tail, y + tail * 0.4);
      grad.addColorStop(0, 'rgba(125, 249, 255, 0.7)');
      grad.addColorStop(1, 'rgba(125, 249, 255, 0)');
      context.strokeStyle = grad;
      context.lineWidth = 10;
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x - tail, y + tail * 0.4);
      context.stroke();
      context.fillStyle = '#eafcff';
      context.beginPath();
      context.arc(x, y, 10, 0, Math.PI * 2);
      context.fill();
    } else if (site.kind === 'belt') {
      context.strokeStyle = 'rgba(169, 124, 80, 0.55)';
      context.setLineDash([8, 8]);
      context.lineWidth = 2;
      context.beginPath();
      context.arc(x, y, r + 110, 0, Math.PI * 2);
      context.stroke();
      context.setLineDash([]);
    } else if (site.kind === 'anomaly') {
      const grad = context.createRadialGradient(x, y, 0, x, y, r + 26);
      grad.addColorStop(0, 'rgba(45, 212, 191, 0.5)');
      grad.addColorStop(0.6, 'rgba(167, 139, 250, 0.22)');
      grad.addColorStop(1, 'rgba(45, 212, 191, 0)');
      context.fillStyle = grad;
      context.beginPath();
      context.arc(x, y, r + 26, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = 'rgba(45, 212, 191, 0.8)';
      context.lineWidth = 2;
      const a0 = state.elapsed * 0.6;
      context.beginPath();
      context.arc(x, y, r * 0.6, a0, a0 + Math.PI * 1.2);
      context.stroke();
      context.beginPath();
      context.arc(x, y, r * 0.85, a0 + Math.PI, a0 + Math.PI * 2.1);
      context.stroke();
    }
    // Surveyed marker: a small gold check above the site.
    if (site.surveyed) {
      context.strokeStyle = PALETTE.gold;
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(x - 8, y - r - 14);
      context.lineTo(x - 2, y - r - 7);
      context.lineTo(x + 9, y - r - 20);
      context.stroke();
    }
    // Name label.
    text(site.name, x, y + r + 20, 14, site.surveyed ? PALETTE.gold : PALETTE.text, 'center');
    if (!site.surveyed) text(`◈ ${site.value} cr`, x, y + r + 38, 12, PALETTE.muted, 'center');
  }

  function drawBase(base, state, isHome) {
    const x = base.x - camera.x;
    const y = base.y - camera.y;
    if (x < -120 || x > VIEW.width + 120 || y < -120 || y > VIEW.height + 120) return;
    context.strokeStyle = isHome ? PALETTE.good : PALETTE.gold;
    context.lineWidth = 2;
    context.setLineDash([6, 6]);
    context.beginPath();
    context.arc(x, y, base.radius + 50, 0, Math.PI * 2);
    context.stroke();
    context.setLineDash([]);
    context.fillStyle = isHome ? '#1d4d2b' : '#4d3d1d';
    context.fillRect(x - 24, y - 7, 48, 14);
    context.fillStyle = isHome ? PALETTE.good : PALETTE.gold;
    context.beginPath();
    context.arc(x, y, 12, 0, Math.PI * 2);
    context.fill();
    text(base.name, x, y + base.radius + 66, 14, PALETTE.text, 'center');
    text(isHome ? 'REFUEL · REPAIR' : 'REFUEL', x, y + base.radius + 84, 11, PALETTE.muted, 'center');
  }

  function drawRocks(state) {
    context.fillStyle = '#8d94a3';
    for (const rock of state.rocks) {
      const x = rock.x - camera.x;
      const y = rock.y - camera.y;
      if (x < -60 || x > VIEW.width + 60 || y < -60 || y > VIEW.height + 60) continue;
      context.save();
      context.translate(x, y);
      context.rotate(rock.rot);
      context.beginPath();
      for (let i = 0; i < rock.verts.length; i += 1) {
        const a = (i / rock.verts.length) * Math.PI * 2;
        const rr = rock.radius * rock.verts[i];
        if (i === 0) context.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else context.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      context.closePath();
      context.fill();
      context.strokeStyle = 'rgba(0,0,0,0.35)';
      context.lineWidth = 1.5;
      context.stroke();
      context.restore();
    }
  }

  function drawShip(state, ui) {
    const ship = state.ship;
    const x = ship.x - camera.x;
    const y = ship.y - camera.y;
    // Autopilot path.
    if (ui.autoTarget) {
      context.strokeStyle = 'rgba(125, 249, 255, 0.45)';
      context.setLineDash([5, 7]);
      context.lineWidth = 1.5;
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(ui.autoTarget.x - camera.x, ui.autoTarget.y - camera.y);
      context.stroke();
      context.setLineDash([]);
      context.strokeStyle = PALETTE.ship;
      context.beginPath();
      context.arc(ui.autoTarget.x - camera.x, ui.autoTarget.y - camera.y, 10, 0, Math.PI * 2);
      context.stroke();
    }
    const blink = ship.invulnerable > 0 && Math.floor(ship.invulnerable * 10) % 2 === 0;
    if (blink) return;
    context.save();
    context.translate(x, y);
    context.rotate(ship.angle);
    // Engine flame while thrusting.
    if (ui.thrusting) {
      const flick = 14 + Math.sin(state.elapsed * 40) * 6;
      const grad = context.createLinearGradient(-12, 0, -12 - flick, 0);
      grad.addColorStop(0, 'rgba(255, 190, 80, 0.95)');
      grad.addColorStop(1, 'rgba(255, 80, 40, 0)');
      context.fillStyle = grad;
      context.beginPath();
      context.moveTo(-12, -6);
      context.lineTo(-12 - flick, 0);
      context.lineTo(-12, 6);
      context.closePath();
      context.fill();
    }
    context.fillStyle = PALETTE.ship;
    context.beginPath();
    context.moveTo(18, 0);
    context.lineTo(-12, -11);
    context.lineTo(-6, 0);
    context.lineTo(-12, 11);
    context.closePath();
    context.fill();
    context.fillStyle = '#0b2530';
    context.beginPath();
    context.arc(4, 0, 4, 0, Math.PI * 2);
    context.fill();
    context.restore();
    // Radiation warning glow at the screen edge.
    if (state.inRadiation) {
      context.strokeStyle = `rgba(229, 83, 75, ${0.35 + 0.2 * Math.sin(state.elapsed * 6)})`;
      context.lineWidth = 6;
      context.strokeRect(3, 3, VIEW.width - 6, VIEW.height - 6);
    }
  }

  function drawSurvey(state) {
    const site = state.scanning;
    if (!site) return;
    const x = site.x - camera.x;
    const y = site.y - camera.y;
    const frac = site.progress / site.survey;
    context.strokeStyle = 'rgba(125, 249, 255, 0.25)';
    context.lineWidth = 5;
    context.beginPath();
    context.arc(x, y, site.radius + 34, 0, Math.PI * 2);
    context.stroke();
    context.strokeStyle = PALETTE.ship;
    context.lineWidth = 5;
    context.beginPath();
    context.arc(x, y, site.radius + 34, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
    context.stroke();
    text(`SCANNING ${Math.floor(frac * 100)}%`, x, y - site.radius - 48, 15, PALETTE.ship, 'center');
  }

  function drawHud(state, ui) {
    context.textBaseline = 'top';
    bar(20, 18, 220, 20, state.fuel / FUEL.max, state.fuel < FUEL.low ? PALETTE.hullLow : PALETTE.fuel, `FUEL ${Math.ceil(state.fuel)}`);
    bar(20, 46, 220, 20, state.hull / HULL.max, state.hull < 30 ? PALETTE.hullLow : PALETTE.hull, `HULL ${Math.ceil(state.hull)}`);
    text(creditsLabel(Math.floor(state.credits)), VIEW.width / 2, 20, 26, PALETTE.gold, 'center');
    text(sitesLabel(state.surveyed), VIEW.width / 2, 48, 16, PALETTE.muted, 'center');
    const secs = Math.max(0, Math.ceil(state.timeLeft));
    const mm = String(Math.floor(secs / 60));
    const ss = String(secs % 60).padStart(2, '0');
    text(`${mm}:${ss}`, VIEW.width - 20, 20, 28, secs <= 60 ? PALETTE.danger : PALETTE.text, 'right');
    text('EXPEDITION', VIEW.width - 20, 50, 12, PALETTE.muted, 'right');
    if (state.docked) {
      text(state.docked === 'home' ? 'DOCKED — REFUELLING · REPAIRING' : `DOCKED AT ${state.docked.toUpperCase()} — REFUELLING`, VIEW.width / 2, 76, 14, PALETTE.good, 'center');
    }
    if (state.fuel <= 0 && !state.docked && !state.over) {
      const left = Math.max(0, 4 - state.rescueTimer);
      text(`OUT OF FUEL — rescue in ${Math.ceil(left)}s (-30 cr)`, VIEW.width / 2, 76, 15, PALETTE.danger, 'center');
    }
    if (ui.muted) text('MUTED (M)', VIEW.width - 20, VIEW.height - 24, 12, PALETTE.dim, 'right');
  }

  function drawLog(state) {
    const x = 20;
    const width = 430;
    const lineH = 20;
    const height = 12 + state.log.length * lineH + 10;
    const y = VIEW.height - height - 16;
    context.fillStyle = 'rgba(4, 8, 18, 0.55)';
    context.fillRect(x, y, width, height);
    context.strokeStyle = 'rgba(255,255,255,0.08)';
    context.strokeRect(x + 0.5, y + 0.5, width, height);
    text('SHIP LOG', x + 12, y + 12, 11, PALETTE.dim, 'left', 'top');
    for (let i = 0; i < state.log.length; i += 1) {
      const entry = state.log[i];
      const color = entry.kind === 'good' ? PALETTE.good : entry.kind === 'bad' ? PALETTE.danger : entry.kind === 'warn' ? PALETTE.gold : PALETTE.muted;
      text(entry.text.length > 62 ? entry.text.slice(0, 62) + '…' : entry.text, x + 12, y + 30 + i * lineH, 13, color, 'left', 'top');
    }
  }

  function drawMinimap(state) {
    const sx = MINIMAP.width / WORLD.width;
    const sy = MINIMAP.height / WORLD.height;
    context.fillStyle = 'rgba(4, 8, 18, 0.7)';
    context.fillRect(MINIMAP.x, MINIMAP.y, MINIMAP.width, MINIMAP.height);
    context.strokeStyle = 'rgba(255,255,255,0.2)';
    context.strokeRect(MINIMAP.x + 0.5, MINIMAP.y + 0.5, MINIMAP.width, MINIMAP.height);
    context.strokeStyle = 'rgba(229, 83, 75, 0.5)';
    context.beginPath();
    context.arc(MINIMAP.x + RADIATION.x * sx, MINIMAP.y + RADIATION.y * sy, RADIATION.radius * sx, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = PALETTE.good;
    context.fillRect(MINIMAP.x + HOME.x * sx - 3, MINIMAP.y + HOME.y * sy - 3, 6, 6);
    for (const depot of DEPOTS) {
      context.fillStyle = PALETTE.gold;
      context.fillRect(MINIMAP.x + depot.x * sx - 2, MINIMAP.y + depot.y * sy - 2, 4, 4);
    }
    for (const site of state.sites) {
      context.fillStyle = site.surveyed ? PALETTE.gold : site.color;
      context.beginPath();
      context.arc(MINIMAP.x + site.x * sx, MINIMAP.y + site.y * sy, site.surveyed ? 2.5 : 3.5, 0, Math.PI * 2);
      context.fill();
      if (site.surveyed) {
        context.strokeStyle = PALETTE.gold;
        context.beginPath();
        context.arc(MINIMAP.x + site.x * sx, MINIMAP.y + site.y * sy, 5.5, 0, Math.PI * 2);
        context.stroke();
      }
    }
    const px = MINIMAP.x + state.ship.x * sx;
    const py = MINIMAP.y + state.ship.y * sy;
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.moveTo(px, py - 5);
    context.lineTo(px - 4, py + 4);
    context.lineTo(px + 4, py + 4);
    context.closePath();
    context.fill();
    text('SECTOR MAP', MINIMAP.x, MINIMAP.y - 16, 11, PALETTE.dim, 'left');
  }

  function drawPanel(title, lines, prompt) {
    const width = 660;
    const lineH = 30;
    const height = 120 + lines.length * lineH + 64;
    const x = (VIEW.width - width) / 2;
    const y = (VIEW.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1.5;
    context.strokeRect(x + 0.5, y + 0.5, width, height);
    context.textBaseline = 'alphabetic';
    text(title, VIEW.width / 2, y + 72, 44, PALETTE.text, 'center');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], VIEW.width / 2, y + 122 + i * lineH, 19, PALETTE.muted, 'center');
    }
    text(prompt, VIEW.width / 2, y + height - 34, 22, PALETTE.gold, 'center');
  }

  function drawWorld(state, ui) {
    // Camera follows the ship, clamped to the sector.
    camera.x = Math.max(0, Math.min(WORLD.width - VIEW.width, state.ship.x - VIEW.width / 2));
    camera.y = Math.max(0, Math.min(WORLD.height - VIEW.height, state.ship.y - VIEW.height / 2));
    context.fillStyle = PALETTE.space;
    context.fillRect(0, 0, VIEW.width, VIEW.height);
    drawNebulae(state);
    drawStars(state);
    // Radiation zone.
    const rx = RADIATION.x - camera.x;
    const ry = RADIATION.y - camera.y;
    const pulse = 0.10 + 0.05 * Math.sin(state.elapsed * 2);
    const rgrad = context.createRadialGradient(rx, ry, 0, rx, ry, RADIATION.radius);
    rgrad.addColorStop(0, `rgba(229, 83, 75, ${pulse})`);
    rgrad.addColorStop(1, 'rgba(229, 83, 75, 0)');
    context.fillStyle = rgrad;
    context.fillRect(rx - RADIATION.radius, ry - RADIATION.radius, RADIATION.radius * 2, RADIATION.radius * 2);
    context.strokeStyle = 'rgba(229, 83, 75, 0.4)';
    context.setLineDash([10, 8]);
    context.beginPath();
    context.arc(rx, ry, RADIATION.radius, 0, Math.PI * 2);
    context.stroke();
    context.setLineDash([]);
    text('RADIATION', rx, ry - RADIATION.radius - 8, 12, 'rgba(229, 83, 75, 0.8)', 'center');
    for (const site of state.sites) drawSiteBody(site, state);
    for (const depot of DEPOTS) drawBase(depot, state, false);
    drawBase(HOME, state, true);
    drawRocks(state);
    drawShip(state, ui);
    drawSurvey(state);
  }

  /** Paint one frame: the sector, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best, ui) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawWorld(state, ui);
    if (screen === SCREEN_TITLE) {
      const lines = [
        'Chart the unmapped Kestrel Reach before the window closes.',
        'Fly with WASD / arrows, or click anywhere to autopilot there.',
        'Hold close to a site to survey it. Fuel and hull cost credits.',
        'Asteroids hurt. Radiation hurts more. The Veil pays best.',
        '',
        bestLabel(best),
      ];
      drawPanel('KESTREL REACH', lines, 'Press Space or click to launch');
      return;
    }
    drawHud(state, ui);
    drawLog(state);
    drawMinimap(state);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The Reach will wait for you.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      const reason = state.overReason === 'destroyed'
        ? 'Your ship was destroyed.'
        : state.overReason === 'stranded'
          ? 'Stranded, out of fuel and credits.'
          : 'The expedition window has closed.';
      const lines = [
        reason,
        scoreLabel(state.score),
        `Sites charted ${state.surveyed} / ${state.sites.length}   ·   Credits ${Math.floor(state.credits)}`,
        `Rank: ${rankFor(state.score)}`,
        '',
        bestLabel(best),
      ];
      drawPanel('Expedition Over', lines, 'Press Space or click to fly again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
