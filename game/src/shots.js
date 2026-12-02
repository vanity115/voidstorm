// The screenshot scenes behind ?shot=title|play|frenzy|over. Each scene is a real game,
// played by an autopilot — never a posed diorama. Because a run is deterministic from its
// seed, staging scouts a run first, remembering the single busiest step, then replays a
// fresh world to exactly that step: the screenshot is the best frame the game really had.

import { FIELD, PLAYER, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld } from './world.js';
import { KIND_BULWARK } from './enemies.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const TITLE_SECONDS = 5;
const PLAY_SCOUT_SECONDS = 45;
const PLAY_MIN_SECONDS = 9;
const FRENZY_SCOUT_SECONDS = 110;
const OVER_PLAY_SECONDS = 20;
const OVER_LIMIT_SECONDS = 90;

/** A competent pilot: keeps its distance, strafes, leads its shots, dashes out of trouble. */
function autopilot(state) {
  const p = state.player;
  let nearest = null;
  let nearestDist = Infinity;
  for (const e of state.enemies) {
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d < nearestDist) {
      nearestDist = d;
      nearest = e;
    }
  }
  let move = { x: 0, y: 0 };
  let aim = { x: p.x + 120, y: p.y };
  if (nearest) {
    const dx = p.x - nearest.x;
    const dy = p.y - nearest.y;
    const d = Math.hypot(dx, dy) || 1;
    const radial = nearestDist < 215 ? 1 : nearestDist > 320 ? -0.35 : 0;
    move = {
      x: (dx / d) * radial + (-dy / d) * 0.75,
      y: (dy / d) * radial + (dx / d) * 0.75,
    };
    const lead = nearestDist / PLAYER.bulletSpeed;
    aim = { x: nearest.x + nearest.vx * lead, y: nearest.y + nearest.vy * lead };
  }
  // Keep off the walls.
  if (p.x < 130) move.x += 0.9;
  if (p.x > FIELD.width - 130) move.x -= 0.9;
  if (p.y < 130) move.y += 0.9;
  if (p.y > FIELD.height - 130) move.y -= 0.9;
  const len = Math.hypot(move.x, move.y);
  if (len > 0.01) {
    move.x /= len;
    move.y /= len;
  }
  return { move, aim, fire: nearest !== null, dash: nearestDist < 100 };
}

/** A doomed pilot: flies straight at the nearest enemy and never fires. Death is certain. */
function kamikaze(state) {
  const p = state.player;
  let nearest = null;
  let nearestDist = Infinity;
  for (const e of state.enemies) {
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d < nearestDist) {
      nearestDist = d;
      nearest = e;
    }
  }
  if (!nearest) return { move: { x: 0, y: 0 }, aim: { x: p.x, y: p.y - 100 }, fire: false, dash: false };
  const d = Math.hypot(nearest.x - p.x, nearest.y - p.y) || 1;
  return {
    move: { x: (nearest.x - p.x) / d, y: (nearest.y - p.y) / d },
    aim: { x: nearest.x, y: nearest.y },
    fire: false,
    dash: false,
  };
}

/** How busy a frame looks: a crowd, shots in the air, a bulwark on the field. */
function density(state, minEnemies) {
  if (state.phase !== 'active' || state.over || state.enemies.length < minEnemies) return -1;
  let score = state.enemies.length * 3 + state.bullets.length + state.bolts.length * 2;
  if (state.enemies.some((e) => e.kind === KIND_BULWARK)) score += 6;
  if (state.combo >= 10) score += 4;
  return score;
}

/**
 * Scout a fresh run from `seed` for up to `limitSeconds`, returning the step count of the
 * busiest frame at or after `minSeconds` (and, when `minWave` is set, at that wave or later).
 */
function scout(seed, limitSeconds, minSeconds, minWave, minEnemies) {
  const world = createWorld(createRandom(seed));
  world.reset();
  const limit = Math.round(limitSeconds / STEP);
  const minStep = Math.round(minSeconds / STEP);
  let bestStep = minStep;
  let bestScore = -Infinity;
  for (let i = 1; i <= limit; i += 1) {
    world.step(STEP, autopilot(world.state), false);
    if (world.state.over) break;
    if (i >= minStep && (minWave === 0 || world.state.wave >= minWave)) {
      const score = density(world.state, minEnemies);
      if (score > bestScore) {
        bestScore = score;
        bestStep = i;
      }
    }
  }
  return bestStep;
}

/** Replay a fresh run from `seed` for exactly `steps` steps and return its world. */
function replay(seed, steps) {
  const world = createWorld(createRandom(seed));
  world.reset();
  for (let i = 0; i < steps; i += 1) world.step(STEP, autopilot(world.state), false);
  return world;
}

/**
 * Stage the named scene from `seed` and return { world, screen, best }: the world to draw,
 * the screen to draw over it and the best score to show. Any name other than play, frenzy
 * or over stages the title.
 */
export function stageShot(name, seed) {
  if (name === 'play' || name === 'frenzy') {
    const steps = name === 'play'
      ? scout(seed, PLAY_SCOUT_SECONDS, PLAY_MIN_SECONDS, 0, 3)
      : scout(seed, FRENZY_SCOUT_SECONDS, PLAY_MIN_SECONDS, 3, 5);
    const world = replay(seed, steps);
    return { world, screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'over') {
    const world = createWorld(createRandom(seed));
    world.reset();
    const playSteps = Math.round(OVER_PLAY_SECONDS / STEP);
    for (let i = 0; i < playSteps; i += 1) world.step(STEP, autopilot(world.state), false);
    const limit = Math.round(OVER_LIMIT_SECONDS / STEP);
    for (let i = 0; i < limit && !world.state.over; i += 1) {
      world.step(STEP, kamikaze(world.state), false);
    }
    // Let the last explosion bloom before the panel reads.
    for (let i = 0; i < Math.round(0.4 / STEP); i += 1) world.step(STEP, autopilot(world.state), false);
    return { world, screen: SCREEN_OVER, best: world.state.score };
  }
  // Title: the attract drift, run forward a few seconds so the arena is alive.
  const world = createWorld(createRandom(seed));
  const steps = Math.round(TITLE_SECONDS / STEP);
  for (let i = 0; i < steps; i += 1) world.step(STEP, null, true);
  return { world, screen: SCREEN_TITLE, best: 0 };
}
