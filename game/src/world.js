// Topple Yard world: the parts a player builds and the presets that
// spawn a whole scene in one click. Every part is particles + joints;
// a part's `kind` is what the renderer draws and the HUD counts.
import { BREAK_ROPE, BREAK_STEEL, BREAK_WOOD } from './config.js';
import { addConstraint, addParticle, addSegment } from './physics.js';

export function createWorld(phys) {
  return {
    phys,
    parts: [], // {kind, particles, constraints, wheel?}
    wheels: [], // {center, rim, motor, speed}
    flashes: [], // explosion rings {x,y,age}
    message: '',
  };
}

function registerPart(world, kind, particles, constraints, extra = {}) {
  const part = { kind, particles, constraints, ...extra };
  world.parts.push(part);
  return part;
}

// A wooden block: 4 corners + 4 edge midpoints, ringed and braced with
// diagonals, so it keeps its shape until its joints snap. The midpoints
// matter: they give stacked blocks flat face-to-face contact (three points
// per face) instead of a single tippy corner point, so a tower stands.
export function addBlock(world, cx, cy, w = 64, h = 64) {
  const { phys } = world;
  const hw = w / 2;
  const hh = h / 2;
  const tl = addParticle(phys, cx - hw, cy - hh, 5);
  const tr = addParticle(phys, cx + hw, cy - hh, 5);
  const br = addParticle(phys, cx + hw, cy + hh, 5);
  const bl = addParticle(phys, cx - hw, cy + hh, 5);
  const tm = addParticle(phys, cx, cy - hh, 5);
  const rm = addParticle(phys, cx + hw, cy, 5);
  const bm = addParticle(phys, cx, cy + hh, 5);
  const lm = addParticle(phys, cx - hw, cy, 5);
  // A hub particle at the centre, spoked to all eight ring particles:
  // without it the edge midpoints sag under load (the ring is a flexible
  // octagon), the block ends up rocking on one midpoint, and a stack of
  // them tips over within half a second. The spokes make the block a
  // rigid body; the hub itself is never drawn.
  const hub = addParticle(phys, cx, cy, 4);
  const ring = [tl, tm, tr, rm, br, bm, bl, lm];
  const cs = [];
  for (let i = 0; i < ring.length; i++) {
    cs.push(addConstraint(phys, ring[i], ring[(i + 1) % ring.length], BREAK_WOOD));
    cs.push(addConstraint(phys, hub, ring[i], BREAK_WOOD));
  }
  cs.push(addConstraint(phys, tl, br, BREAK_WOOD));
  cs.push(addConstraint(phys, tr, bl, BREAK_WOOD));
  return registerPart(world, 'block', [tl, tr, br, bl, tm, rm, bm, lm, hub], cs, { w, h });
}

// A plank: a stiff bar of 3 joints. Drag to set its length and angle.
export function addPlank(world, x1, y1, x2, y2) {
  const { phys } = world;
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 24) return null;
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const a = addParticle(phys, x1, y1, 6);
  const m = addParticle(phys, mx, my, 6);
  const b = addParticle(phys, x2, y2, 6);
  const cs = [
    addConstraint(phys, a, m, BREAK_WOOD),
    addConstraint(phys, m, b, BREAK_WOOD),
    addConstraint(phys, a, b, BREAK_WOOD),
  ];
  return registerPart(world, 'plank', [a, m, b], cs);
}

// A wheel: hub + 8 rim joints. Motorised wheels drive a car.
export function addWheel(world, cx, cy, r = 26, motor = false) {
  const { phys } = world;
  const center = addParticle(phys, cx, cy, 6, 0.6);
  const rim = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    rim.push(addParticle(phys, cx + Math.cos(a) * r, cy + Math.sin(a) * r, 7, 0.8));
  }
  const cs = [];
  for (let i = 0; i < 8; i++) {
    cs.push(addConstraint(phys, rim[i], rim[(i + 1) % 8], BREAK_STEEL));
    cs.push(addConstraint(phys, center, rim[i], BREAK_STEEL));
  }
  const wheel = { center, rim, motor, speed: motor ? 2.4 : 0 };
  world.wheels.push(wheel);
  return registerPart(world, 'wheel', [center, ...rim], cs, { wheel, r });
}

// A heavy ball: one big particle, good for wrecking things.
export function addBall(world, cx, cy, r = 18) {
  const { phys } = world;
  const p = addParticle(phys, cx, cy, r, 0.5);
  return registerPart(world, 'ball', [p], [], { r });
}

// A rope: a chain of small joints, pinned at its top end when hung.
export function addRope(world, x1, y1, x2, y2, pinnedTop = true) {
  const { phys } = world;
  const len = Math.hypot(x2 - x1, y2 - y1);
  const n = Math.max(3, Math.min(14, Math.round(len / 18)));
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const p = addParticle(phys, x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, 4, 1, pinnedTop && i === 0);
    pts.push(p);
  }
  const cs = [];
  for (let i = 0; i < n; i++) cs.push(addConstraint(phys, pts[i], pts[i + 1], BREAK_ROPE, 'rope'));
  return registerPart(world, 'rope', pts, cs);
}

// Remove every part touching (x, y) within radius.
export function eraseAt(world, x, y, radius = 34) {
  const { phys } = world;
  const doomed = phys.particles.filter((p) => Math.hypot(p.x - x, p.y - y) < radius + p.r);
  for (const p of doomed) {
    // Remove the particle from the physics lists directly.
    phys.particles = phys.particles.filter((q) => q !== p);
    phys.constraints = phys.constraints.filter((c) => c.a !== p && c.b !== p);
  }
  world.parts = world.parts.filter((part) => {
    part.particles = part.particles.filter((p) => !doomed.includes(p));
    part.constraints = part.constraints.filter((c) => !c.broken && part.particles.includes(c.a) && part.particles.includes(c.b));
    return part.particles.length > 0;
  });
  world.wheels = world.wheels.filter((w) => phys.particles.includes(w.center));
  return doomed.length;
}

export function clearWorld(world) {
  const { phys } = world;
  phys.particles.length = 0;
  phys.constraints.length = 0;
  phys.segments.length = 0;
  phys.brokenCount = 0;
  world.parts.length = 0;
  world.wheels.length = 0;
  world.flashes.length = 0;
  addSegment(phys, -200, 640, 1480, 640);
}

// ---- Presets: one click builds a whole scene ---------------------------

// A stepped tower: rows of blocks stacked column-on-column, so every
// block sits exactly on the one below it. Widths must step by 2 ([7,5,3,1],
// [3,1]): a step of 1 would centre the upper row between the columns
// below, and the offset contacts kick the stack sideways until it falls.
// Blocks are 62 wide with a 72 pitch, so neighbouring faces meet exactly
// at their particles' touch distance (10) — no overlap to kick the stack
// sideways, and no gap to fall through. The renderer draws each block
// 5 px larger, so the tower still looks solid.
// The rows are also stitched together with steel joints (a preset
// structure is built, not just balanced): loose point contacts alone
// cannot hold a stack upright in this engine — an unwelded tower tips
// over within half a second — so each upper block is nailed to the one
// below it. A bomb still breaks the stitches in its blast radius, and a
// wrecking ball still smashes through, so the tower can topple; it just
// does not fall down on its own.
export function addSteppedTower(world, cx, widths) {
  const { phys } = world;
  let prev = [];
  for (let row = 0; row < widths.length; row++) {
    const n = widths[row];
    const y = 604 - row * 72;
    const cur = [];
    for (let i = 0; i < n; i++) {
      cur.push(addBlock(world, cx + (i - (n - 1) / 2) * 72, y, 62, 62));
    }
    for (const b of cur) {
      for (const q of prev) {
        if (Math.abs(b.particles[0].x - q.particles[0].x) < 40) {
          // stitch bottom edge of the upper block to the top edge below
          addConstraint(phys, b.particles[3], q.particles[0], BREAK_STEEL);
          addConstraint(phys, b.particles[2], q.particles[1], BREAK_STEEL);
        }
      }
    }
    prev = cur;
  }
}

export function presetTower(world) {
  clearWorld(world);
  // A stepped pyramid of blocks, with a ball perched on top.
  addSteppedTower(world, 560, [7, 5, 3, 1]);
  addBall(world, 560, 335, 20);
  // A second, smaller stack to the right, for the blast to reach.
  addSteppedTower(world, 980, [3, 1]);
  world.message = 'Tower built — drop a bomb at its base and watch it topple.';
}

export function presetBridge(world) {
  clearWorld(world);
  // Two stone pillars, two blocks wide so they cannot lean, with a plank
  // deck hung on ropes and balls waiting to roll. The pillars are welded
  // stepped towers: loose-stacked columns tip over in this engine, so a
  // preset structure is stitched together and only a bomb or a wrecking
  // ball takes it apart.
  addSteppedTower(world, 300, [2, 2, 2, 2]);
  addSteppedTower(world, 980, [2, 2, 2, 2]);
  const deck = [];
  for (let i = 0; i < 6; i++) {
    const x = 360 + i * 100;
    const p = addPlank(world, x, 380, x + 96, 380);
    if (p) deck.push(p);
  }
  // Hang the deck ends from ropes tied to the pillar tops.
  addRope(world, 300, 380, 360, 382, true);
  addRope(world, 980, 380, 920, 382, true);
  addBall(world, 380, 330, 16);
  addBall(world, 640, 300, 16);
  addBall(world, 880, 330, 16);
  void deck;
  world.message = 'Bridge built — balls roll across the rope-hung deck. Bomb a rope to drop it.';
}

// A motorised car: plank chassis, two driven wheels held on by steel
// axle joints, and a cabin block riding on the chassis.
export function addCar(world, x, y) {
  const { phys } = world;
  const chassis = addPlank(world, x, y, x + 160, y);
  const wl = addWheel(world, x + 30, y + 40, 26, true);
  const wr = addWheel(world, x + 130, y + 40, 26, true);
  // A wide, flat cabin: low centre of gravity and a broad base on the
  // chassis, so it rides along instead of tipping off at the first bump.
  // Its joints are steel, and it is pinned to the chassis ENDS (not the
  // middle, which sags): a loose wooden cabin shakes itself apart on
  // the climb, and pins to the sagging middle tore it apart too.
  const cabin = addBlock(world, x + 80, y - 12, 120, 24);
  for (const c of cabin.constraints) {
    c.breakStrain = BREAK_STEEL;
    c.kind = 'steel';
  }
  addConstraint(phys, cabin.particles[3], chassis.particles[0], BREAK_STEEL);
  addConstraint(phys, cabin.particles[2], chassis.particles[2], BREAK_STEEL);
  // Axles: steel joints from the chassis ends to the wheel hubs, so the
  // car holds together while it drives instead of shedding its wheels.
  addConstraint(phys, chassis.particles[0], wl.particles[0], BREAK_STEEL);
  addConstraint(phys, chassis.particles[2], wr.particles[0], BREAK_STEEL);
  // Cross-bracing: the chassis middle to both hubs. Without the bracing
  // the driven wheels outrun the chassis on a slope, the axles strain
  // past their break point, and the car sheds its wheels halfway up
  // the ramp.
  addConstraint(phys, chassis.particles[1], wl.particles[0], BREAK_STEEL);
  addConstraint(phys, chassis.particles[1], wr.particles[0], BREAK_STEEL);
  // A drive shaft between the hubs: steel, so the wheelbase cannot
  // scissor while the two motors pull at slightly different rates.
  addConstraint(phys, wl.particles[0], wr.particles[0], BREAK_STEEL);
  // No pins: pinning the cabin's bottom corners to the chassis middle
  // tore the cabin apart — when the chassis flexes on a slope the pins
  // pull the corners down and the cabin's own joints snap. The wide flat
  // cabin rides on friction instead.
  return { chassis, wl, wr };
}

export function presetCar(world) {
  clearWorld(world);
  // A motorised car facing a ramp, with a landing tower to crash into.
  // The flat lip is short on purpose: the tower's top block reaches
  // y=501, and a lip running over it would shove the whole tower
  // upward through its own top edge.
  const { phys } = world;
  addSegment(phys, 820, 640, 1080, 500);
  addSegment(phys, 1080, 500, 1120, 500);
  addCar(world, 220, 567);
  addSteppedTower(world, 1160, [3, 1]);
  world.message = 'Car built — press Space to run and it drives itself up the ramp.';
}

export function presetDominoes(world) {
  clearWorld(world);
  // A row of standing planks, a ball on a ledge to knock the first one.
  for (let i = 0; i < 12; i++) {
    const x = 300 + i * 62;
    // Standing plank: two joints upright, braced by a short foot joint.
    // Steel joints: a toppling domino swings its base around hard enough
    // to snap wooden joints and fling the base particle clean through
    // the ground line, so the little triangle has to hold together.
    const { phys } = world;
    const a = addParticle(phys, x, 640, 6);
    const b = addParticle(phys, x, 640 - 84, 6);
    const c = addParticle(phys, x + 14, 640, 6);
    const cs = [
      addConstraint(phys, a, b, BREAK_STEEL),
      addConstraint(phys, a, c, BREAK_STEEL),
      addConstraint(phys, b, c, BREAK_STEEL),
    ];
    world.parts.push({ kind: 'domino', particles: [a, b, c], constraints: cs });
  }
  addBall(world, 210, 560, 18);
  // A block tower at the end for the last domino to hit.
  addSteppedTower(world, 1080, [3, 1]);
  world.message = 'Dominoes set — nudge the ball into the first domino.';
}

export function presetWrecker(world) {
  clearWorld(world);
  // A crane rope with a heavy ball, swinging at a block tower.
  addRope(world, 330, 120, 330, 300, true);
  const ball = addBall(world, 330, 330, 30);
  // Give the wrecking ball a sideways shove so it swings.
  ball.particles[0].px = 330 - 26;
  addSteppedTower(world, 800, [4, 2]);
  world.message = 'Wrecking ball ready — grab it, pull it back, and let go.';
}

export function presetRamp(world) {
  clearWorld(world);
  // A steep launch ramp, a motorised car, and a gap to fly over.
  const { phys } = world;
  addSegment(phys, 620, 640, 1000, 460);
  addSegment(phys, 1000, 460, 1080, 460);
  addCar(world, 220, 567);
  // Landing pad and a prize tower on the far side of the gap; the ball
  // rests on the ground beside it instead of dropping onto it. The
  // tower sits at 1160, not 1200: at 1200 its right block runs past the
  // world wall (x=1280) and gets squeezed flat against it, snapping
  // its own joints before the car ever arrives.
  addSegment(phys, 1120, 640, 1280, 640);
  addSteppedTower(world, 1160, [3, 1]);
  addBall(world, 1040, 622, 16);
  world.message = 'Ramp Jump — the car launches off the ramp. Clear the gap!';
}

export const PRESET_BUILDERS = {
  tower: presetTower,
  bridge: presetBridge,
  car: presetCar,
  dominoes: presetDominoes,
  wrecker: presetWrecker,
  ramp: presetRamp,
};
