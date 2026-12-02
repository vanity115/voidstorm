// The simulation: player, bullets, bolts, enemies, waves, combo and score. Fixed-step and
// fully deterministic from the seed — the same inputs always replay the same run. Rendering
// and input live elsewhere; this module is rules only, plus the effects and sounds the rules
// trigger.

import { BANNER_TIME, COLORS, COMBO, FIELD, GRAZE_POINTS, GRAZE_RANGE, LIVES, PLAYER } from './config.js';
import { createEffects } from './effects.js';
import {
  KIND_BULWARK,
  KIND_DRIFTER,
  KIND_STINGER,
  KIND_WEAVER,
  createEnemy,
  spawnPoint,
  updateEnemy,
} from './enemies.js';

export const EVENT_HIT = 1;
export const EVENT_OVER = 2;
export const EVENT_WAVE = 4;

const NO_SFX = { shoot() {}, explosion() {}, hurt() {}, dash() {}, graze() {}, waveStart() {} };

/** The roster for wave `n`: more of everything, new kinds arriving on a schedule. */
function waveRoster(n, random) {
  const roster = [];
  const add = (kind, count) => {
    for (let i = 0; i < count; i += 1) roster.push(kind);
  };
  add(KIND_DRIFTER, 4 + n * 2);
  if (n >= 2) add(KIND_WEAVER, 1 + n);
  if (n >= 3) add(KIND_STINGER, n - 1);
  if (n >= 4) add(KIND_BULWARK, Math.floor((n - 2) / 2));
  // Shuffle so kinds arrive interleaved, not in blocks.
  for (let i = roster.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random.next() * (i + 1));
    [roster[i], roster[j]] = [roster[j], roster[i]];
  }
  return roster;
}

export function createWorld(random, sfx = NO_SFX) {
  const effects = createEffects(random);
  const state = {
    player: null,
    bullets: [],
    bolts: [],
    enemies: [],
    effects,
    score: 0,
    lives: LIVES,
    wave: 0,
    combo: 0,
    comboTimer: 0,
    graze: 0,
    kills: 0,
    phase: 'banner',
    phaseTimer: 0,
    spawnQueue: [],
    spawnTimer: 0,
    time: 0,
    over: false,
  };

  function newPlayer() {
    return {
      x: FIELD.width / 2,
      y: FIELD.height / 2,
      vx: 0,
      vy: 0,
      angle: -Math.PI / 2,
      alive: true,
      invuln: 0,
      dashT: 0,
      dashCd: 0,
      dashDir: { x: 1, y: 0 },
      fireCd: 0,
      ghostTimer: 0,
      trailTimer: 0,
      ghosts: [],
    };
  }
  state.player = newPlayer();

  function multiplier() {
    return Math.min(COMBO.maxMultiplier, 1 + Math.floor(state.combo / COMBO.perTier));
  }

  function startWave(n) {
    state.wave = n;
    state.spawnQueue = waveRoster(n, random);
    state.spawnTimer = 0.4;
    state.phase = 'banner';
    state.phaseTimer = BANNER_TIME;
    sfx.waveStart();
  }

  function reset() {
    state.bullets.length = 0;
    state.bolts.length = 0;
    state.enemies.length = 0;
    state.score = 0;
    state.lives = LIVES;
    state.combo = 0;
    state.comboTimer = 0;
    state.graze = 0;
    state.kills = 0;
    state.time = 0;
    state.over = false;
    state.player = newPlayer();
    effects.clear();
    startWave(1);
  }

  function addScore(base, x, y, color) {
    const points = base * multiplier();
    state.score += points;
    effects.addText(x, y, `+${points}`, color, points >= 400 ? 21 : 16);
    return points;
  }

  function killEnemy(enemy) {
    enemy.dead = true;
    state.kills += 1;
    state.combo += 1;
    state.comboTimer = COMBO.window;
    const big = enemy.kind === KIND_BULWARK;
    effects.explosion(enemy.x, enemy.y, enemy.color, big);
    addScore(enemy.score, enemy.x, enemy.y - enemy.radius, big ? COLORS.gold : enemy.color);
    sfx.explosion(big);
    if (big) {
      // A dying bulwark breaks apart into two drifters.
      for (let i = 0; i < 2; i += 1) {
        const child = createEnemy(KIND_DRIFTER, enemy.x + random.range(-14, 14), enemy.y + random.range(-14, 14), random);
        child.vx = random.range(-160, 160);
        child.vy = random.range(-160, 160);
        state.enemies.push(child);
      }
    }
  }

  function hurtPlayer() {
    const player = state.player;
    if (!player.alive || player.invuln > 0 || player.dashT > 0) return 0;
    state.lives -= 1;
    state.combo = 0;
    state.comboTimer = 0;
    effects.explosion(player.x, player.y, COLORS.player, true);
    effects.shake(13);
    sfx.hurt();
    if (state.lives <= 0) {
      player.alive = false;
      state.over = true;
      effects.explosion(player.x, player.y, COLORS.danger, true);
      return EVENT_HIT | EVENT_OVER;
    }
    player.invuln = PLAYER.invulnTime;
    return EVENT_HIT;
  }

  function fireBolt(x, y, vx, vy) {
    state.bolts.push({ x, y, vx, vy, r: 7, grazed: false });
  }

  function stepPlayer(dt, control) {
    const player = state.player;
    if (!player.alive) return;
    player.invuln = Math.max(0, player.invuln - dt);
    player.dashCd = Math.max(0, player.dashCd - dt);
    player.fireCd = Math.max(0, player.fireCd - dt);

    // Face the aim point; keep the last heading when the mouse sits on the ship.
    const aimDx = control.aim.x - player.x;
    const aimDy = control.aim.y - player.y;
    if (Math.hypot(aimDx, aimDy) > 4) player.angle = Math.atan2(aimDy, aimDx);

    if (control.dash && player.dashCd <= 0 && player.dashT <= 0) {
      const dir = control.move.x !== 0 || control.move.y !== 0
        ? control.move
        : { x: Math.cos(player.angle), y: Math.sin(player.angle) };
      player.dashDir = dir;
      player.dashT = PLAYER.dashTime;
      player.dashCd = PLAYER.dashCooldown;
      player.ghostTimer = 0;
      sfx.dash();
    }

    if (player.dashT > 0) {
      player.dashT -= dt;
      player.vx = player.dashDir.x * PLAYER.dashSpeed;
      player.vy = player.dashDir.y * PLAYER.dashSpeed;
      player.ghostTimer -= dt;
      if (player.ghostTimer <= 0) {
        player.ghostTimer = 0.03;
        effects.ghost(player.ghosts, player.x, player.y, player.angle);
      }
    } else {
      player.vx = control.move.x * PLAYER.speed;
      player.vy = control.move.y * PLAYER.speed;
    }
    player.x = Math.min(FIELD.width - PLAYER.radius, Math.max(PLAYER.radius, player.x + player.vx * dt));
    player.y = Math.min(FIELD.height - PLAYER.radius, Math.max(PLAYER.radius, player.y + player.vy * dt));

    // Engine trail: a mote every other step while the ship lives.
    player.trailTimer -= dt;
    if (player.trailTimer <= 0) {
      player.trailTimer = 0.03;
      const tailX = player.x - Math.cos(player.angle) * (PLAYER.radius + 4);
      const tailY = player.y - Math.sin(player.angle) * (PLAYER.radius + 4);
      effects.trail(tailX, tailY, -player.vx * 0.25, -player.vy * 0.25, COLORS.playerAccent);
    }

    if (control.fire && player.fireCd <= 0) {
      player.fireCd = 1 / PLAYER.fireRate;
      const noseX = player.x + Math.cos(player.angle) * (PLAYER.radius + 6);
      const noseY = player.y + Math.sin(player.angle) * (PLAYER.radius + 6);
      state.bullets.push({
        x: noseX,
        y: noseY,
        vx: Math.cos(player.angle) * PLAYER.bulletSpeed,
        vy: Math.sin(player.angle) * PLAYER.bulletSpeed,
        r: PLAYER.bulletRadius,
      });
      effects.sparks(noseX, noseY, COLORS.bullet, 2);
      sfx.shoot();
    }

    for (let i = player.ghosts.length - 1; i >= 0; i -= 1) {
      player.ghosts[i].life -= dt;
      if (player.ghosts[i].life <= 0) player.ghosts.splice(i, 1);
    }
  }

  function stepCombat(dt) {
    const player = state.player;
    let events = 0;

    for (let i = state.bullets.length - 1; i >= 0; i -= 1) {
      const bullet = state.bullets[i];
      bullet.x += bullet.vx * dt;
      bullet.y += bullet.vy * dt;
      if (bullet.x < -50 || bullet.x > FIELD.width + 50 || bullet.y < -50 || bullet.y > FIELD.height + 50) {
        state.bullets.splice(i, 1);
      }
    }
    for (let i = state.bolts.length - 1; i >= 0; i -= 1) {
      const bolt = state.bolts[i];
      bolt.x += bolt.vx * dt;
      bolt.y += bolt.vy * dt;
      if (bolt.x < -50 || bolt.x > FIELD.width + 50 || bolt.y < -50 || bolt.y > FIELD.height + 50) {
        state.bolts.splice(i, 1);
        continue;
      }
      if (player.alive) {
        const dist = Math.hypot(bolt.x - player.x, bolt.y - player.y);
        if (dist < bolt.r + PLAYER.radius) {
          state.bolts.splice(i, 1);
          events |= hurtPlayer();
        } else if (!bolt.grazed && dist < GRAZE_RANGE + bolt.r) {
          bolt.grazed = true;
          state.graze += 1;
          state.score += GRAZE_POINTS * multiplier();
          effects.addText(player.x, player.y - 26, 'GRAZE', COLORS.gold, 13);
          sfx.graze();
        }
      }
    }

    const ctx = { player, random, fireBolt };
    for (const enemy of state.enemies) updateEnemy(enemy, dt, ctx);

    // Bullets against enemies.
    for (let bi = state.bullets.length - 1; bi >= 0; bi -= 1) {
      const bullet = state.bullets[bi];
      let consumed = false;
      for (const enemy of state.enemies) {
        if (enemy.dead) continue;
        const dist = Math.hypot(bullet.x - enemy.x, bullet.y - enemy.y);
        if (dist < bullet.r + enemy.radius) {
          consumed = true;
          enemy.hp -= 1;
          effects.sparks(bullet.x, bullet.y, enemy.color, 5);
          if (enemy.hp <= 0) killEnemy(enemy);
          break;
        }
      }
      if (consumed) state.bullets.splice(bi, 1);
    }

    // Enemies against the player: a dash cuts through, anything else costs a life.
    if (player.alive) {
      for (const enemy of state.enemies) {
        if (enemy.dead) continue;
        const dist = Math.hypot(enemy.x - player.x, enemy.y - player.y);
        if (dist < enemy.radius + PLAYER.radius) {
          if (player.dashT > 0) {
            enemy.hp -= 2;
            effects.sparks(enemy.x, enemy.y, enemy.color, 10);
            if (enemy.hp <= 0) killEnemy(enemy);
          } else {
            events |= hurtPlayer();
            enemy.dead = true;
            effects.explosion(enemy.x, enemy.y, enemy.color, false);
          }
        } else if (!enemy.grazed && dist < enemy.radius + GRAZE_RANGE) {
          enemy.grazed = true;
          state.graze += 1;
          state.score += GRAZE_POINTS * multiplier();
          effects.addText(player.x, player.y - 26, 'GRAZE', COLORS.gold, 13);
          sfx.graze();
        }
      }
    }

    for (let i = state.enemies.length - 1; i >= 0; i -= 1) {
      if (state.enemies[i].dead) state.enemies.splice(i, 1);
    }
    return events;
  }

  function stepSpawning(dt) {
    if (state.phase === 'banner') {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) state.phase = 'active';
      return 0;
    }
    if (state.spawnQueue.length > 0) {
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0) {
        state.spawnTimer = Math.max(0.32, 1.05 - state.wave * 0.06);
        let point = spawnPoint(random);
        // Never materialise on top of the player: try a few points, keep the farthest.
        for (let tries = 0; tries < 3; tries += 1) {
          const dist = Math.hypot(point.x - state.player.x, point.y - state.player.y);
          if (dist > 220) break;
          point = spawnPoint(random);
        }
        state.enemies.push(createEnemy(state.spawnQueue.shift(), point.x, point.y, random));
      }
      return 0;
    }
    if (state.enemies.length === 0 && state.player.alive) {
      const bonus = 100 * state.wave;
      state.score += bonus;
      effects.addText(FIELD.width / 2, FIELD.height / 2 - 60, `WAVE BONUS +${bonus}`, COLORS.gold, 22);
      startWave(state.wave + 1);
      return EVENT_WAVE;
    }
    return 0;
  }

  /** Decorative drift for the title screen: enemies wander, nobody fights. */
  function stepAttract(dt) {
    state.time += dt;
    effects.update(dt);
    const target = {
      x: FIELD.width / 2 + Math.cos(state.time * 0.31) * 280,
      y: FIELD.height / 2 + Math.sin(state.time * 0.47) * 180,
      alive: false,
    };
    if (state.enemies.length < 6 && random.chance(dt * 0.7)) {
      const point = spawnPoint(random);
      const kinds = [KIND_DRIFTER, KIND_WEAVER, KIND_STINGER, KIND_DRIFTER];
      state.enemies.push(createEnemy(kinds[Math.floor(random.next() * kinds.length)], point.x, point.y, random));
    }
    const ctx = { player: target, random, fireBolt() {} };
    for (const enemy of state.enemies) updateEnemy(enemy, dt, ctx);
    for (let i = state.enemies.length - 1; i >= 0; i -= 1) {
      const e = state.enemies[i];
      if (e.age > 14) state.enemies.splice(i, 1);
    }
  }

  /**
   * Advance the world one fixed step. `control` is { move, aim, fire, dash }; with
   * `attract` true the title-screen drift runs instead. Returns the EVENT_* bits raised.
   */
  function step(dt, control, attract = false) {
    if (attract) {
      stepAttract(dt);
      return 0;
    }
    state.time += dt;
    effects.update(dt);
    let events = stepSpawning(dt);
    stepPlayer(dt, control);
    events |= stepCombat(dt);
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) state.combo = 0;
    }
    if (state.over) events |= EVENT_OVER;
    return events;
  }

  return { state, reset, step, multiplier };
}
