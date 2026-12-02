// Everything painted: the starfield and nebula, the ships, the HUD and the screens. The
// renderer owns the canvas and the field-to-window transform; it reads the world, never
// changes it. Shapes are drawn pointing +x and rotated to their heading.

import { BANNER_TIME, COLORS, COMBO, FIELD, LIVES, PLAYER } from './config.js';
import { KIND_BULWARK, KIND_DRIFTER, KIND_STINGER, KIND_WEAVER } from './enemies.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';

/** A deterministic starfield: positions and twinkle phases from a fixed seed. */
function makeStars(count) {
  const stars = [];
  let s = 987654321;
  const rnd = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < count; i += 1) {
    stars.push({ x: rnd() * FIELD.width, y: rnd() * FIELD.height, r: rnd() * 1.5 + 0.4, phase: rnd() * 9 });
  }
  return stars;
}

/** The nebula backdrop, painted once to an offscreen canvas (gradients are not free). */
function makeBackdrop() {
  const off = document.createElement('canvas');
  off.width = FIELD.width;
  off.height = FIELD.height;
  const ctx = off.getContext('2d');
  const base = ctx.createLinearGradient(0, 0, 0, FIELD.height);
  base.addColorStop(0, '#04061a');
  base.addColorStop(0.55, '#081026');
  base.addColorStop(1, '#03040e');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  const blobs = [
    [300, 180, 420, 'rgba(88, 40, 180, 0.20)'],
    [1020, 560, 480, 'rgba(20, 110, 160, 0.16)'],
    [880, 120, 300, 'rgba(200, 40, 140, 0.10)'],
    [180, 640, 320, 'rgba(30, 80, 200, 0.12)'],
  ];
  for (const [x, y, r, color] of blobs) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  return off;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const stars = makeStars(130);
  const backdrop = makeBackdrop();
  const view = { scale: 1, ox: 0, oy: 0, cssW: 0, cssH: 0 };

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    view.cssW = window.innerWidth;
    view.cssH = window.innerHeight;
    canvas.width = Math.round(view.cssW * dpr);
    canvas.height = Math.round(view.cssH * dpr);
    view.scale = Math.min(view.cssW / FIELD.width, view.cssH / FIELD.height);
    view.ox = (view.cssW - FIELD.width * view.scale) / 2;
    view.oy = (view.cssH - FIELD.height * view.scale) / 2;
    canvas.dataset.dpr = String(dpr);
  }
  window.addEventListener('resize', resize);
  resize();

  function drawBackground(time) {
    ctx.drawImage(backdrop, 0, 0);
    // A slow-scrolling grid gives the arena its sense of motion.
    ctx.save();
    ctx.strokeStyle = 'rgba(90, 180, 255, 0.055)';
    ctx.lineWidth = 1;
    const gap = 80;
    const off = (time * 14) % gap;
    ctx.beginPath();
    for (let x = -off; x <= FIELD.width; x += gap) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, FIELD.height);
    }
    for (let y = -off; y <= FIELD.height; y += gap) {
      ctx.moveTo(0, y);
      ctx.lineTo(FIELD.width, y);
    }
    ctx.stroke();
    ctx.restore();
    for (const star of stars) {
      const twinkle = 0.45 + 0.55 * Math.abs(Math.sin(time * 0.7 + star.phase));
      ctx.save();
      ctx.globalAlpha = twinkle * 0.85;
      ctx.fillStyle = '#cfe9ff';
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // The arena rim.
    ctx.save();
    ctx.strokeStyle = 'rgba(89, 247, 255, 0.25)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, FIELD.width - 2, FIELD.height - 2);
    ctx.restore();
  }

  /** The player's dart, pointing +x in local space. Used for the ship, ghosts and life icons. */
  function shipPath(c) {
    c.beginPath();
    c.moveTo(19, 0);
    c.lineTo(-6, 6);
    c.lineTo(-13, 13);
    c.lineTo(-10, 2);
    c.lineTo(-14, 0);
    c.lineTo(-10, -2);
    c.lineTo(-13, -13);
    c.lineTo(-6, -6);
    c.closePath();
  }

  function drawPlayer(player, time) {
    // Dash afterimages first, under the ship.
    for (const ghost of player.ghosts) {
      ctx.save();
      ctx.translate(ghost.x, ghost.y);
      ctx.rotate(ghost.angle);
      ctx.globalAlpha = (ghost.life / ghost.maxLife) * 0.45;
      ctx.strokeStyle = COLORS.player;
      ctx.lineWidth = 2;
      shipPath(ctx);
      ctx.stroke();
      ctx.restore();
    }
    if (!player.alive) return;
    if (player.invuln > 0 && Math.floor(time * 14) % 2 === 0) return; // the invulnerability blink
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(player.angle);
    // Engine flame, flickering.
    const flame = 11 + Math.sin(time * 42) * 4 + Math.hypot(player.vx, player.vy) / 90;
    const flameGrad = ctx.createLinearGradient(-14, 0, -14 - flame, 0);
    flameGrad.addColorStop(0, 'rgba(160, 240, 255, 0.95)');
    flameGrad.addColorStop(1, 'rgba(60, 120, 255, 0)');
    ctx.fillStyle = flameGrad;
    ctx.beginPath();
    ctx.moveTo(-13, 3.5);
    ctx.lineTo(-14 - flame, 0);
    ctx.lineTo(-13, -3.5);
    ctx.closePath();
    ctx.fill();
    // Hull.
    const hull = ctx.createLinearGradient(0, -13, 0, 13);
    hull.addColorStop(0, '#bffbff');
    hull.addColorStop(0.5, COLORS.player);
    hull.addColorStop(1, COLORS.playerAccent);
    ctx.shadowColor = COLORS.player;
    ctx.shadowBlur = 16;
    ctx.fillStyle = hull;
    shipPath(ctx);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(234, 255, 255, 0.85)';
    ctx.lineWidth = 1.4;
    shipPath(ctx);
    ctx.stroke();
    // Cockpit.
    ctx.fillStyle = COLORS.playerCore;
    ctx.beginPath();
    ctx.ellipse(4, 0, 4.6, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Dash readiness ring.
    if (player.dashCd > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(89, 247, 255, 0.35)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(player.x, player.y, PLAYER.radius + 8, -Math.PI / 2, -Math.PI / 2 + (1 - player.dashCd / 1.05) * Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawEnemy(enemy, time) {
    ctx.save();
    ctx.translate(enemy.x, enemy.y);
    ctx.shadowColor = enemy.color;
    ctx.shadowBlur = 13;
    ctx.fillStyle = enemy.color;
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 1.3;
    if (enemy.kind === KIND_DRIFTER) {
      ctx.rotate(Math.atan2(enemy.vy, enemy.vx));
      ctx.beginPath();
      ctx.moveTo(17, 0);
      ctx.lineTo(-12, 11);
      ctx.lineTo(-6, 0);
      ctx.lineTo(-12, -11);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.arc(2, 0, 3.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (enemy.kind === KIND_WEAVER) {
      ctx.rotate(enemy.age * 2.2 + enemy.phase);
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(10, 0);
      ctx.lineTo(0, 14);
      ctx.lineTo(-10, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(10, 30, 20, 0.85)';
      ctx.beginPath();
      ctx.arc(0, 0, 4.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (enemy.kind === KIND_STINGER) {
      ctx.rotate(Math.atan2(enemy.vy, enemy.vx));
      if (enemy.telegraph && Math.floor(time * 16) % 2 === 0) {
        // The pre-lunge flash: bright and unmistakable for the half-second it lasts.
        ctx.fillStyle = '#ffe9c4';
      }
      if (enemy.lunging > 0) {
        ctx.strokeStyle = 'rgba(255, 200, 120, 0.8)';
        ctx.beginPath();
        ctx.moveTo(-16, -6);
        ctx.lineTo(-34, -6);
        ctx.moveTo(-16, 6);
        ctx.lineTo(-34, 6);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(20, 0);
      ctx.lineTo(-8, 5);
      ctx.lineTo(-16, 13);
      ctx.lineTo(-12, 0);
      ctx.lineTo(-16, -13);
      ctx.lineTo(-8, -5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.arc(5, 0, 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (enemy.kind === KIND_BULWARK) {
      ctx.rotate(enemy.age * 0.55);
      ctx.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2;
        const px = Math.cos(a) * enemy.radius;
        const py = Math.sin(a) * enemy.radius;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.rotate(-enemy.age * 1.3);
      ctx.strokeStyle = enemy.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i < 3; i += 1) {
        const a = (i / 3) * Math.PI * 2;
        ctx.arc(0, 0, enemy.radius * 0.62, a, a + 1.2);
      }
      ctx.stroke();
      ctx.fillStyle = '#efe6ff';
      ctx.beginPath();
      ctx.arc(0, 0, 7 + Math.sin(time * 5) * 1.4, 0, Math.PI * 2);
      ctx.fill();
      // Health arc.
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, enemy.radius + 7, -Math.PI / 2, -Math.PI / 2 + (enemy.hp / enemy.maxHp) * Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawProjectiles(state) {
    ctx.save();
    ctx.lineCap = 'round';
    for (const bullet of state.bullets) {
      ctx.strokeStyle = COLORS.bullet;
      ctx.shadowColor = COLORS.player;
      ctx.shadowBlur = 8;
      ctx.lineWidth = 4.4;
      ctx.beginPath();
      ctx.moveTo(bullet.x - bullet.vx * 0.016, bullet.y - bullet.vy * 0.016);
      ctx.lineTo(bullet.x, bullet.y);
      ctx.stroke();
    }
    ctx.restore();
    for (const bolt of state.bolts) {
      ctx.save();
      const g = ctx.createRadialGradient(bolt.x, bolt.y, 0, bolt.x, bolt.y, bolt.r * 2.1);
      g.addColorStop(0, '#fff3d6');
      g.addColorStop(0.35, COLORS.bolt);
      g.addColorStop(1, 'rgba(255, 120, 40, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(bolt.x, bolt.y, bolt.r * 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawAim(aim) {
    ctx.save();
    ctx.strokeStyle = 'rgba(174, 252, 255, 0.8)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(aim.x, aim.y, 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(aim.x - 14, aim.y);
    ctx.lineTo(aim.x - 5, aim.y);
    ctx.moveTo(aim.x + 5, aim.y);
    ctx.lineTo(aim.x + 14, aim.y);
    ctx.moveTo(aim.x, aim.y - 14);
    ctx.lineTo(aim.x, aim.y - 5);
    ctx.moveTo(aim.x, aim.y + 5);
    ctx.lineTo(aim.x, aim.y + 14);
    ctx.stroke();
    ctx.restore();
  }

  function text(str, x, y, size, color, align = 'center', weight = 700) {
    ctx.save();
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
    ctx.restore();
  }

  function drawHud(state, world) {
    // Score, top centre, with the combo beneath it.
    text('SCORE', FIELD.width / 2, 34, 15, COLORS.dim);
    text(String(state.score).padStart(6, '0'), FIELD.width / 2, 72, 38, COLORS.text);
    const mult = world.multiplier();
    if (state.combo > 0) {
      text(`COMBO ×${mult}`, FIELD.width / 2, 100, 19, mult >= 4 ? COLORS.gold : COLORS.player);
      const frac = Math.max(0, state.comboTimer / COMBO.window);
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(FIELD.width / 2 - 55, 108, 110, 5);
      ctx.fillStyle = mult >= 4 ? COLORS.gold : COLORS.player;
      ctx.fillRect(FIELD.width / 2 - 55, 108, 110 * frac, 5);
      ctx.restore();
    }
    // Wave, top right.
    text('WAVE', FIELD.width - 26, 34, 15, COLORS.dim, 'right');
    text(String(state.wave), FIELD.width - 26, 72, 38, COLORS.text, 'right');
    // Lives, top left, as little ships.
    text('LIVES', 26, 34, 15, COLORS.dim, 'left');
    for (let i = 0; i < LIVES; i += 1) {
      ctx.save();
      ctx.translate(40 + i * 34, 56);
      ctx.rotate(-Math.PI / 2);
      ctx.globalAlpha = i < state.lives ? 1 : 0.16;
      ctx.fillStyle = COLORS.player;
      shipPath(ctx);
      ctx.fill();
      ctx.restore();
    }
    // Bottom corners: dash state and graze tally.
    const dashReady = state.player.dashCd <= 0;
    text(dashReady ? 'DASH READY' : 'DASH …', 26, FIELD.height - 20, 14, dashReady ? COLORS.player : COLORS.dim, 'left', 600);
    text(`GRAZE ${state.graze}`, FIELD.width - 26, FIELD.height - 20, 14, COLORS.dim, 'right', 600);
  }

  function drawBanner(state) {
    const a = Math.min(1, state.phaseTimer / 0.5, (BANNER_TIME - state.phaseTimer) / 0.3 + 0.4);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, a));
    text(`WAVE ${state.wave}`, FIELD.width / 2, FIELD.height / 2 - 30, 64, COLORS.text);
    text(state.wave === 1 ? 'SURVIVE THE STORM' : 'THE STORM GROWS', FIELD.width / 2, FIELD.height / 2 + 18, 20, COLORS.player);
    ctx.restore();
  }

  function overlay(alpha) {
    ctx.save();
    ctx.fillStyle = `rgba(2, 4, 12, ${alpha})`;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.restore();
  }

  function drawTitle(state, best, time) {
    overlay(0.34);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.shadowColor = COLORS.player;
    ctx.shadowBlur = 34;
    ctx.font = `800 96px ${FONT}`;
    ctx.fillStyle = '#eaffff';
    ctx.fillText('VOIDSTORM', FIELD.width / 2, 268);
    ctx.shadowBlur = 0;
    ctx.font = `600 21px ${FONT}`;
    ctx.fillStyle = COLORS.player;
    ctx.fillText('N E O N   A R E N A   P R O T O C O L', FIELD.width / 2, 312);
    ctx.restore();
    text('WASD / ARROWS — FLY        MOUSE — AIM        HOLD CLICK / SPACE — FIRE', FIELD.width / 2, 420, 18, COLORS.text);
    text('SHIFT / RIGHT CLICK — DASH (INVULNERABLE)        CHAIN KILLS TO RAISE THE COMBO', FIELD.width / 2, 452, 18, COLORS.text);
    text('GRAZE DANGER FOR BONUS POINTS — DO NOT GET HIT, THE COMBO RESETS', FIELD.width / 2, 484, 18, COLORS.dim);
    const pulse = 0.65 + 0.35 * Math.sin(time * 3.4);
    ctx.save();
    ctx.globalAlpha = pulse;
    text('CLICK OR PRESS ENTER TO LAUNCH', FIELD.width / 2, 580, 24, COLORS.gold);
    ctx.restore();
    if (best > 0) text(`BEST ${best.toLocaleString('en-US')}`, FIELD.width / 2, 626, 18, COLORS.dim);
    text('M — SOUND ON/OFF', FIELD.width / 2, FIELD.height - 24, 13, COLORS.dim, 'center', 600);
  }

  function drawOver(state, best) {
    overlay(0.55);
    ctx.save();
    const w = 600;
    const h = 380;
    const x = (FIELD.width - w) / 2;
    const y = (FIELD.height - h) / 2;
    ctx.fillStyle = 'rgba(6, 10, 26, 0.92)';
    ctx.strokeStyle = COLORS.danger;
    ctx.lineWidth = 2;
    ctx.shadowColor = COLORS.danger;
    ctx.shadowBlur = 22;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 14);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    text('GAME OVER', FIELD.width / 2, 318, 56, COLORS.danger);
    text('FINAL SCORE', FIELD.width / 2, 372, 16, COLORS.dim);
    text(state.score.toLocaleString('en-US'), FIELD.width / 2, 424, 52, COLORS.text);
    text(`WAVE REACHED  ${state.wave}`, FIELD.width / 2, 478, 20, COLORS.text);
    text(`KILLS  ${state.kills}        GRAZES  ${state.graze}`, FIELD.width / 2, 512, 20, COLORS.text);
    text(`BEST  ${Math.max(best, state.score).toLocaleString('en-US')}`, FIELD.width / 2, 546, 20, COLORS.gold);
    const pulse = 0.65 + 0.35 * Math.sin(state.time * 3.4);
    ctx.save();
    ctx.globalAlpha = pulse;
    text('PRESS ENTER TO FLY AGAIN', FIELD.width / 2, 668, 22, COLORS.player);
    ctx.restore();
  }

  /**
   * Paint one frame. `screen` is one of the SCREEN_* constants; `aim` is the current aim
   * point in field coordinates (the reticle is drawn during play).
   */
  function draw(state, screen, best, aim, world) {
    const dpr = Number(canvas.dataset.dpr || 1);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#02030a';
    ctx.fillRect(0, 0, view.cssW, view.cssH);
    const shake = state.effects.shakeOffset();
    ctx.translate(view.ox + shake.x * view.scale, view.oy + shake.y * view.scale);
    ctx.scale(view.scale, view.scale);

    drawBackground(state.time);
    state.effects.drawUnder(ctx);
    for (const enemy of state.enemies) drawEnemy(enemy, state.time);
    drawProjectiles(state);
    if (screen !== SCREEN_TITLE) drawPlayer(state.player, state.time);
    state.effects.drawTexts(ctx);

    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) {
      drawHud(state, world);
      if (state.phase === 'banner' && screen === SCREEN_PLAY) drawBanner(state);
      if (aim) drawAim(aim);
    }
    if (screen === SCREEN_TITLE) drawTitle(state, best, state.time);
    if (screen === SCREEN_PAUSED) {
      overlay(0.5);
      text('PAUSED', FIELD.width / 2, FIELD.height / 2, 52, COLORS.text);
      text('P OR ENTER TO RESUME', FIELD.width / 2, FIELD.height / 2 + 44, 18, COLORS.dim);
    }
    if (screen === SCREEN_OVER) {
      drawHud(state, world);
      drawOver(state, best);
    }
  }

  return { draw, view };
}
