// The four enemy kinds: their stats and how each one moves. Rendering lives in render.js —
// this module owns behaviour only. Every kind hunts the player differently, so positioning
// (not just aim) is the skill the game asks for.

import { COLORS, FIELD } from './config.js';

export const KIND_DRIFTER = 'drifter';
export const KIND_WEAVER = 'weaver';
export const KIND_STINGER = 'stinger';
export const KIND_BULWARK = 'bulwark';

export const ENEMY_TYPES = {
  [KIND_DRIFTER]: { hp: 2, radius: 15, speed: 118, score: 100, color: COLORS.drifter },
  [KIND_WEAVER]: { hp: 1, radius: 12, speed: 168, score: 150, color: COLORS.weaver },
  [KIND_STINGER]: { hp: 3, radius: 14, speed: 132, score: 200, color: COLORS.stinger },
  [KIND_BULWARK]: { hp: 16, radius: 34, speed: 44, score: 400, color: COLORS.bulwark },
};

/** Create an enemy of `kind` at a position, with a little per-instance variation. */
export function createEnemy(kind, x, y, random) {
  const type = ENEMY_TYPES[kind];
  return {
    kind,
    x,
    y,
    vx: 0,
    vy: 0,
    hp: type.hp,
    maxHp: type.hp,
    radius: type.radius,
    speed: type.speed * random.range(0.88, 1.12),
    color: type.color,
    score: type.score,
    age: 0,
    phase: random.range(0, Math.PI * 2),
    fireTimer: random.range(2.2, 4.2),
    lungeTimer: random.range(1.2, 2.4),
    lunging: 0,
    telegraph: false,
    grazed: false,
    dead: false,
  };
}

/** A spawn point just outside a random edge of the field. */
export function spawnPoint(random) {
  const edge = random.int(0, 3);
  const margin = 46;
  if (edge === 0) return { x: random.range(0, FIELD.width), y: -margin };
  if (edge === 1) return { x: random.range(0, FIELD.width), y: FIELD.height + margin };
  if (edge === 2) return { x: -margin, y: random.range(0, FIELD.height) };
  return { x: FIELD.width + margin, y: random.range(0, FIELD.height) };
}

function steer(enemy, dt, tx, ty, speed, turn) {
  const dx = tx - enemy.x;
  const dy = ty - enemy.y;
  const dist = Math.hypot(dx, dy) || 1;
  const want = { x: (dx / dist) * speed, y: (dy / dist) * speed };
  const blend = Math.min(1, turn * dt);
  enemy.vx += (want.x - enemy.vx) * blend;
  enemy.vy += (want.y - enemy.vy) * blend;
  enemy.x += enemy.vx * dt;
  enemy.y += enemy.vy * dt;
}

/**
 * Advance one enemy. `ctx` carries the player, the seeded random and a `fireBolt(x, y, vx, vy)`
 * callback the bulwark uses. Enemies never leave the field once they have entered it.
 */
export function updateEnemy(enemy, dt, ctx) {
  enemy.age += dt;
  const { player, random } = ctx;
  const dx = player.x - enemy.x;
  const dy = player.y - enemy.y;
  const dist = Math.hypot(dx, dy) || 1;

  if (enemy.kind === KIND_DRIFTER) {
    steer(enemy, dt, player.x, player.y, enemy.speed, 2.2);
  } else if (enemy.kind === KIND_WEAVER) {
    // Crosses toward the player while swinging side to side: hard to lead, easy to dodge late.
    const perp = { x: -dy / dist, y: dx / dist };
    const swing = Math.sin(enemy.age * 4.4 + enemy.phase) * 130;
    steer(enemy, dt, player.x + perp.x * swing, player.y + perp.y * swing, enemy.speed, 3.4);
  } else if (enemy.kind === KIND_STINGER) {
    if (enemy.lunging > 0) {
      enemy.lunging -= dt;
      enemy.x += enemy.vx * dt;
      enemy.y += enemy.vy * dt;
    } else {
      enemy.lungeTimer -= dt;
      // The half-second before a lunge is telegraphed; the renderer flashes the stinger.
      enemy.telegraph = dist < 320 && enemy.lungeTimer < 0.45;
      if (dist < 300 && enemy.lungeTimer <= 0) {
        // Telegraph, then lunge straight at where the player is now.
        enemy.lunging = 0.55;
        enemy.vx = (dx / dist) * 430;
        enemy.vy = (dy / dist) * 430;
        enemy.lungeTimer = random.range(1.6, 2.8);
      } else if (dist > 190) {
        steer(enemy, dt, player.x, player.y, enemy.speed, 2.6);
      } else {
        // Orbit at striking distance, looking for the lunge.
        const perp = { x: -dy / dist, y: dx / dist };
        steer(enemy, dt, enemy.x + perp.x * 120, enemy.y + perp.y * 120, enemy.speed * 0.9, 3);
      }
    }
  } else if (enemy.kind === KIND_BULWARK) {
    steer(enemy, dt, player.x, player.y, enemy.speed, 1.4);
    enemy.fireTimer -= dt;
    if (enemy.fireTimer <= 0 && dist < 560 && player.alive) {
      enemy.fireTimer = random.range(2.4, 3.6);
      const speed = 215;
      ctx.fireBolt(enemy.x, enemy.y, (dx / dist) * speed, (dy / dist) * speed);
    }
  }

  // Keep them in the arena once inside: a soft wall push at the borders.
  const m = enemy.radius;
  if (enemy.x < m) enemy.vx += (m - enemy.x) * 6 * dt * 10;
  if (enemy.x > FIELD.width - m) enemy.vx -= (enemy.x - (FIELD.width - m)) * 6 * dt * 10;
  if (enemy.y < m) enemy.vy += (m - enemy.y) * 6 * dt * 10;
  if (enemy.y > FIELD.height - m) enemy.vy -= (enemy.y - (FIELD.height - m)) * 6 * dt * 10;
  enemy.x = Math.min(FIELD.width + 60, Math.max(-60, enemy.x));
  enemy.y = Math.min(FIELD.height + 60, Math.max(-60, enemy.y));
}
