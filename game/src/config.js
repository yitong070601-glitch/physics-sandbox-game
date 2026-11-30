// Topple Yard — a physics sandbox. Constants and tool definitions.
// One file, one job: the numbers every other module agrees on.
export const STEP = 1 / 60;
export const SUBSTEPS = 3; // substeps per frame: a fast particle moves at
// most ~8 px per substep, so it cannot tunnel through the ground line or
// another particle (both need a jump of 10 px to skip past).
export const MAX_STEP_MOVE = 8;
export const GRAVITY = 1500; // px / s^2, applied while gravity is on
export const GROUND_Y = 640;
export const WORLD_W = 1280;
export const WORLD_H = 800;
export const ITERATIONS = 8;
export const DAMPING = 0.992;
export const AIR_DRAG = 0.999;

// Break strain: how far a joint may stretch past its rest length before
// it snaps. Wood snaps easier than rope; steel (car chassis) barely snaps.
export const BREAK_WOOD = 0.4;
export const BREAK_ROPE = 0.45;
export const BREAK_STEEL = 0.9;

// Tools on the build toolbar, in order. Keys 1-8 select them.
export const TOOLS = [
  { id: 'block', key: '1', label: 'Block', color: '#e0653a', hint: 'Click to drop a wooden block' },
  { id: 'plank', key: '2', label: 'Plank', color: '#d9a441', hint: 'Drag to lay a plank between two points' },
  { id: 'wheel', key: '3', label: 'Wheel', color: '#334155', hint: 'Click to drop a wheel (motorised when part of a car)' },
  { id: 'ball', key: '4', label: 'Ball', color: '#3b82f6', hint: 'Click to drop a heavy ball' },
  { id: 'rope', key: '5', label: 'Rope', color: '#92400e', hint: 'Drag from a point to hang a rope' },
  { id: 'bomb', key: '6', label: 'Bomb', color: '#111827', hint: 'Click to detonate — blasts parts apart' },
  { id: 'grab', key: '7', label: 'Grab', color: '#0e7490', hint: 'Drag parts around with the mouse' },
  { id: 'erase', key: '8', label: 'Erase', color: '#9ca3af', hint: 'Click or drag to remove parts' },
];

export const PRESETS = [
  { id: 'tower', label: 'Tower' },
  { id: 'bridge', label: 'Bridge' },
  { id: 'car', label: 'Car' },
  { id: 'dominoes', label: 'Dominoes' },
  { id: 'wrecker', label: 'Wrecking Ball' },
  { id: 'ramp', label: 'Ramp Jump' },
];
