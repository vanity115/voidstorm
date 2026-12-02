// The juice: particles, shockwave rings, floating score text and screen shake. Purely visual —
// nothing here touches the rules — but it is most of what makes a hit feel like a hit. The
// renderer owns one of these and asks it to update and draw each frame.

/** Create the effects system. `random` is the world's seeded source, so scenes stay reproducible. */
export function createEffects(random) {
  const particles = [];
  const rings = [];
  const texts = [];
  let shakeMag = 0;

  function burst(x, y, color, count, speed, life, size) {
    for (let i = 0; i < count; i += 1) {
      const angle = random.range(0, Math.PI * 2);
      const v = random.range(speed * 0.25, speed);
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v,
        life: random.range(life * 0.5, life),
        maxLife: life,
        size: random.range(size * 0.5, size),
        color,
        drag: 2.6,
      });
    }
  }

  return {
    /** A radial explosion of sparks in an enemy's colour. */
    explosion(x, y, color, big) {
      burst(x, y, color, big ? 46 : 22, big ? 460 : 340, big ? 0.8 : 0.55, big ? 4.5 : 3.4);
      rings.push({ x, y, r: 6, vr: big ? 470 : 320, life: 0.3, maxLife: 0.3, color });
      if (big) shakeMag = Math.max(shakeMag, 9);
    },
    /** A few sparks where a bullet lands or a ship is scratched. */
    sparks(x, y, color, count = 6) {
      burst(x, y, color, count, 240, 0.3, 2.6);
    },
    /** One engine-trail mote behind the player's ship. */
    trail(x, y, vx, vy, color) {
      particles.push({
        x,
        y,
        vx: vx + random.range(-16, 16),
        vy: vy + random.range(-16, 16),
        life: random.range(0.2, 0.38),
        maxLife: 0.38,
        size: random.range(2, 4.4),
        color,
        drag: 1.2,
      });
    },
    /** A dash afterimage: a fading copy of the ship at a past position. */
    ghost(list, x, y, angle) {
      list.push({ x, y, angle, life: 0.28, maxLife: 0.28 });
    },
    /** Floating score text that rises and fades. */
    addText(x, y, str, color, size = 17) {
      texts.push({ x, y, str, color, size, life: 0.9, maxLife: 0.9 });
    },
    shake(amount) {
      shakeMag = Math.max(shakeMag, amount);
    },
    /** The current camera offset from shake; decays as it is read each frame. */
    shakeOffset() {
      if (shakeMag < 0.15) {
        shakeMag = 0;
        return { x: 0, y: 0 };
      }
      const offset = {
        x: random.range(-shakeMag, shakeMag),
        y: random.range(-shakeMag, shakeMag),
      };
      shakeMag *= 0.86;
      return offset;
    },
    update(dt) {
      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const p = particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          particles.splice(i, 1);
          continue;
        }
        const drag = Math.max(0, 1 - p.drag * dt);
        p.vx *= drag;
        p.vy *= drag;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      for (let i = rings.length - 1; i >= 0; i -= 1) {
        const ring = rings[i];
        ring.life -= dt;
        ring.r += ring.vr * dt;
        if (ring.life <= 0) rings.splice(i, 1);
      }
      for (let i = texts.length - 1; i >= 0; i -= 1) {
        const text = texts[i];
        text.life -= dt;
        text.y -= 44 * dt;
        if (text.life <= 0) texts.splice(i, 1);
      }
    },
    /** Particles and rings, drawn in field space under the entities they belong to. */
    drawUnder(ctx) {
      for (const ring of rings) {
        const a = Math.max(0, ring.life / ring.maxLife);
        ctx.save();
        ctx.globalAlpha = a * 0.6;
        ctx.strokeStyle = ring.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      for (const p of particles) {
        const a = Math.max(0, p.life / p.maxLife);
        ctx.save();
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * a + 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    },
    /** Floating texts, drawn last so scores read over the action. */
    drawTexts(ctx) {
      ctx.save();
      ctx.textAlign = 'center';
      for (const text of texts) {
        const a = Math.max(0, text.life / text.maxLife);
        ctx.globalAlpha = Math.min(1, a * 1.6);
        ctx.font = `700 ${text.size}px "Segoe UI", system-ui, sans-serif`;
        ctx.fillStyle = text.color;
        ctx.fillText(text.str, text.x, text.y);
      }
      ctx.restore();
    },
    clear() {
      particles.length = 0;
      rings.length = 0;
      texts.length = 0;
      shakeMag = 0;
    },
  };
}
