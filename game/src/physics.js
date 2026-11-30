// Topple Yard physics: a hand-written Verlet engine.
// Particles carry position and previous position (velocity is implicit);
// distance constraints hold shapes together and snap under strain;
// circles collide with each other, with static segments (ground, ramps)
// and with the world walls. No library, no network.
import { AIR_DRAG, BREAK_ROPE, DAMPING, GRAVITY, GROUND_Y, ITERATIONS, MAX_STEP_MOVE, STEP, SUBSTEPS, WORLD_W } from './config.js';

let nextParticleId = 1;
let nextConstraintId = 1;

export function createPhysics() {
  return {
    particles: [],
    constraints: [],
    segments: [], // static {x1,y1,x2,y2} — ground, ramps, platforms
    brokenCount: 0,
    gravityOn: true,
    running: true,
  };
}

export function addParticle(phys, x, y, radius, invMass = 1, pinned = false) {
  const p = { id: nextParticleId++, x, y, px: x, py: y, r: radius, invMass, pinned };
  phys.particles.push(p);
  return p;
}

export function addConstraint(phys, a, b, breakStrain, kind = 'wood') {
  const rest = Math.hypot(b.x - a.x, b.y - a.y);
  const c = { id: nextConstraintId++, a, b, rest, breakStrain, kind, broken: false, strain: 0 };
  phys.constraints.push(c);
  return c;
}

export function addSegment(phys, x1, y1, x2, y2) {
  const s = { x1, y1, x2, y2 };
  phys.segments.push(s);
  return s;
}

export function removeParticle(phys, p) {
  phys.particles = phys.particles.filter((q) => q !== p);
  phys.constraints = phys.constraints.filter((c) => c.a !== p && c.b !== p);
}

export function clearPhysics(phys) {
  phys.particles.length = 0;
  phys.constraints.length = 0;
  phys.segments.length = 0;
  phys.brokenCount = 0;
  addSegment(phys, -200, GROUND_Y, WORLD_W + 200, GROUND_Y);
}

// Push every particle near (x, y) away from it: the bomb.
export function explode(phys, x, y, radius, power) {
  let hit = 0;
  for (const p of phys.particles) {
    if (p.pinned) continue;
    const dx = p.x - x;
    const dy = p.y - y;
    const d = Math.hypot(dx, dy);
    if (d < radius && d > 0.01) {
      const f = (1 - d / radius) * power;
      p.px = p.x - (dx / d) * f;
      p.py = p.y - (dy / d) * f - f * 0.35;
      hit++;
    }
  }
  // Joints caught in the blast snap.
  for (const c of phys.constraints) {
    if (c.broken) continue;
    const mx = (c.a.x + c.b.x) / 2;
    const my = (c.a.y + c.b.y) / 2;
    if (Math.hypot(mx - x, my - y) < radius * 0.75) {
      c.broken = true;
      phys.brokenCount++;
    }
  }
  return hit;
}

// A motorised wheel drives its car forward with torque: each step every
// rim particle gets a small push along the rolling direction, so the
// wheel spins up on its own. At the contact patch the ground's friction
// brakes the rim's backward slide, and the spoke joints drag the hub
// forward — the wheel rolls instead of spinning in place. Pushing the
// velocity (never the position) keeps the friction's work from being
// overwritten, and caps the spin so the car tops out at a sane speed.
export function motorTorque(phys, center, rim, torque = 0.25, maxSpeed = 3.5) {
  for (const p of rim) {
    const dx = p.x - center.x;
    const dy = p.y - center.y;
    const d = Math.hypot(dx, dy) || 1;
    // Tangential direction for rolling right: (-dy, dx) / d.
    const tx = -dy / d;
    const ty = dx / d;
    // Current tangential speed, so the push stops at the cap.
    const vx = p.x - p.px;
    const vy = p.y - p.py;
    const vt = vx * tx + vy * ty;
    if (vt < maxSpeed) {
      p.px -= tx * torque;
      p.py -= ty * torque;
    }
  }
}

function integrate(phys, dt) {
  const g = phys.gravityOn ? GRAVITY * dt * dt : 0;
  for (const p of phys.particles) {
    if (p.pinned) {
      p.px = p.x;
      p.py = p.y;
      continue;
    }
    let vx = (p.x - p.px) * DAMPING;
    let vy = (p.y - p.py) * DAMPING;
    // Cap how far a particle moves in one substep: faster than this, a
    // particle jumps clean over the ground line or another particle
    // between steps and falls through the world.
    const speed = Math.hypot(vx, vy);
    if (speed > MAX_STEP_MOVE) {
      vx = (vx / speed) * MAX_STEP_MOVE;
      vy = (vy / speed) * MAX_STEP_MOVE;
    }
    p.px = p.x;
    p.py = p.y;
    p.x += vx * AIR_DRAG;
    p.y += vy * AIR_DRAG + g;
  }
}

function solveConstraints(phys) {
  for (const c of phys.constraints) {
    if (c.broken) continue;
    const dx = c.b.x - c.a.x;
    const dy = c.b.y - c.a.y;
    const d = Math.hypot(dx, dy) || 0.0001;
    const strain = Math.abs(d - c.rest) / c.rest;
    c.strain = strain;
    if (strain > c.breakStrain) {
      c.broken = true;
      phys.brokenCount++;
      continue;
    }
    const diff = (d - c.rest) / d;
    const wSum = c.a.invMass + c.b.invMass;
    if (wSum === 0) continue;
    const wa = c.a.invMass / wSum;
    const wb = c.b.invMass / wSum;
    if (!c.a.pinned) {
      c.a.x += dx * diff * wa;
      c.a.y += dy * diff * wa;
    }
    if (!c.b.pinned) {
      c.b.x -= dx * diff * wb;
      c.b.y -= dy * diff * wb;
    }
  }
}

function collideParticles(phys) {
  const ps = phys.particles;
  for (let i = 0; i < ps.length; i++) {
    const a = ps[i];
    for (let j = i + 1; j < ps.length; j++) {
      const b = ps[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const min = a.r + b.r;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min || d2 === 0) continue;
      const d = Math.sqrt(d2);
      // Push apart, but at most 3 px per pass: shoving a squeezed
      // particle by its whole overlap in one go teleports it clean
      // through the neighbour (or the ground line) instead of out of it.
      // Deep overlaps resolve over the next passes instead.
      const sep = Math.min(min - d, 3);
      const wSum = a.invMass + b.invMass;
      if (wSum === 0) continue;
      const wa = a.invMass / wSum;
      const wb = b.invMass / wSum;
      // Push apart, then rub a little tangential velocity off: friction
      // is what lets a tower of loose blocks stand instead of sliding.
      const nx = dx / d;
      const ny = dy / d;
      if (!a.pinned) {
        a.x -= nx * sep * wa;
        a.y -= ny * sep * wa;
      }
      if (!b.pinned) {
        b.x += nx * sep * wb;
        b.y += ny * sep * wb;
      }
      const rvx = (b.x - b.px) - (a.x - a.px);
      const rvy = (b.y - b.py) - (a.y - a.py);
      const tvx = rvx - (rvx * nx + rvy * ny) * nx;
      const tvy = rvy - (rvx * nx + rvy * ny) * ny;
      const rub = 0;
      if (!a.pinned) {
        a.px -= tvx * rub * wa;
        a.py -= tvy * rub * wa;
      }
      if (!b.pinned) {
        b.px += tvx * rub * wb;
        b.py += tvy * rub * wb;
      }
    }
  }
}

function collideSegments(phys) {
  for (const p of phys.particles) {
    if (p.pinned) continue;
    for (const s of phys.segments) {
      const sx = s.x2 - s.x1;
      const sy = s.y2 - s.y1;
      const len2 = sx * sx + sy * sy || 1;
      let t = ((p.x - s.x1) * sx + (p.y - s.y1) * sy) / len2;
      t = Math.max(0, Math.min(1, t));
      const cx = s.x1 + sx * t;
      const cy = s.y1 + sy * t;
      // The segment is one-sided along its interior: its normal points
      // to the "up" side (for a left-to-right segment, (dy, -dx) points
      // up), and the distance is SIGNED along that normal. A particle
      // below the line is pushed UP through it, never further down. The
      // old radial version pushed a particle away from the closest
      // point, so a particle that slipped just below the ground line
      // was shoved deeper under it instead of back up — that is how
      // whole dominoes, whose feet spawn exactly on the line, sank and
      // flipped upside down underneath the ground.
      // At the endpoints the segment is a point, not a line, so there
      // the distance is radial and two-sided: the signed distance along
      // the normal is meaningless past an endpoint, and it used to
      // launch any particle left of a segment's start clean into the
      // air (the car jumped 70 px the moment a ramp segment existed).
      const len = Math.sqrt(len2);
      let nx, ny, d;
      if (t > 0 && t < 1) {
        nx = sy / len;
        ny = -sx / len;
        d = (p.x - cx) * nx + (p.y - cy) * ny;
      } else {
        const dx = p.x - cx;
        const dy = p.y - cy;
        d = Math.hypot(dx, dy);
        if (d >= p.r || d === 0) continue;
        nx = dx / d;
        ny = dy / d;
      }
      if (d >= p.r) continue;
      // Only when the particle is actually near the line: the signed
      // distance is large and negative for a particle far below the
      // segment's infinite line (its projection still falls inside),
      // and that is not a penetration — pushing it would shove distant
      // parts 8 px a pass toward a segment they never touch. (That
      // launched the landing tower clean up the ramp.)
      if (d <= -p.r) continue;
      // Push out of the segment, at most 8 px per pass: a squeezed particle
      // must climb out of the ground over several passes, not jump through
      // it — but the push has to beat a fast particle's per-pass fall, or
      // a tumbling part sinks straight through the ground line and is
      // lost below it (the line only catches particles within a radius).
      const push = Math.min(p.r - d, 8);
      // The velocity for friction is the PRE-push velocity: the push-out
      // itself must not become velocity. It used to be read after the
      // push, so a particle resting almost on the line (overlap ~r) was
      // launched upward at ~r px per substep by its own push-out — that
      // is why dominoes, whose feet spawn exactly on the ground line,
      // somersaulted into the air instead of toppling.
      const vx = p.x - p.px;
      const vy = p.y - p.py;
      p.x += nx * push;
      p.y += ny * push;
      // Ground friction: kill most of the slide along the segment, and
      // kill velocity INTO the segment (a resting contact). Velocity
      // away from the segment is kept. (Keeping the incoming velocity
      // made resting particles accumulate a downward speed until the
      // whole scene jittered apart.)
      const vn = Math.max(0, vx * nx + vy * ny);
      const tx = -ny;
      const ty = nx;
      const vt = (vx * tx + vy * ty) * 0.82;
      p.px = p.x - (nx * vn + tx * vt);
      p.py = p.y - (ny * vn + ty * vt);
    }
    // Walls and ceiling.
    if (p.x < p.r) { p.x = p.r; p.px = p.x; }
    if (p.x > WORLD_W - p.r) { p.x = WORLD_W - p.r; p.px = p.x; }
    if (p.y < p.r) { p.y = p.r; p.py = p.y; }
    if (p.y > GROUND_Y + 400) { p.y = GROUND_Y + 400; p.py = p.y; }
  }
}

export function stepPhysics(phys, wheels) {
  for (const w of wheels || []) {
    if (!w.motor) continue;
    motorTorque(phys, w.center, w.rim);
    // A gentle push on the hub as well, so a loaded car still climbs a
    // ramp instead of spinning its wheels against the slope.
    const vx = w.center.x - w.center.px;
    if (vx < 2.0) w.center.px -= 0.08;
  }
  const subDt = STEP / SUBSTEPS;
  const iters = Math.max(1, Math.round(ITERATIONS / SUBSTEPS));
  for (let s = 0; s < SUBSTEPS; s++) {
    integrate(phys, subDt);
    for (let i = 0; i < iters; i++) {
      solveConstraints(phys);
      collideParticles(phys);
      collideSegments(phys);
    }
  }
}

// A snapshot of how lively the scene is, for the HUD.
export function sceneStats(phys) {
  let moving = 0;
  let energy = 0;
  for (const p of phys.particles) {
    const v = Math.hypot(p.x - p.px, p.y - p.py);
    energy += v * v;
    if (v > 0.4) moving++;
  }
  return {
    parts: phys.particles.length,
    joints: phys.constraints.filter((c) => !c.broken).length,
    broken: phys.brokenCount,
    moving,
    energy: Math.round(energy),
  };
}

export { BREAK_ROPE };
