// Topple Yard boot and game loop: input is wired to the toolbar, the
// world advances in fixed 1/60 s steps while running, and the renderer
// paints what is there. ?shot=name stages a frozen scene for screenshots
// instead of running the loop, paints it twice and sets __shotReady.
import { GROUND_Y, PRESETS, STEP, TOOLS, WORLD_H, WORLD_W } from './config.js';
import { createRandom } from './random.js';
import { clearPhysics, createPhysics, sceneStats, stepPhysics } from './physics.js';
import { PRESET_BUILDERS, createWorld, presetTower } from './world.js';
import { createInput } from './input.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const rng = createRandom(seed);
void rng;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const phys = createPhysics();
clearPhysics(phys);
const world = createWorld(phys);
const renderer = createRenderer(canvas);
renderer.resize();
window.addEventListener('resize', () => renderer.resize());

let running = true;
let last = performance.now();
let accumulator = 0;
let frames = 0;
let fps = 0;
let fpsTime = performance.now();

function announce(message) {
  status.textContent = message;
}

function refreshToolbar() {
  document.querySelectorAll('#tools button').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tool === input.state.tool);
  });
  const def = TOOLS.find((t) => t.id === input.state.tool);
  document.getElementById('hint').textContent = def ? `${def.label}: ${def.hint}` : '';
}

function buildToolbar() {
  const toolsEl = document.getElementById('tools');
  for (const t of TOOLS) {
    const btn = document.createElement('button');
    btn.dataset.tool = t.id;
    btn.title = `${t.label} (${t.key}) — ${t.hint}`;
    btn.innerHTML = `<span class="dot" style="background:${t.color}"></span>${t.label}<kbd>${t.key}</kbd>`;
    btn.addEventListener('click', () => input.setTool(t.id));
    toolsEl.appendChild(btn);
  }
  const presetsEl = document.getElementById('presets');
  for (const p of PRESETS) {
    const btn = document.createElement('button');
    btn.textContent = p.label;
    btn.addEventListener('click', () => applyPreset(p.id));
    presetsEl.appendChild(btn);
  }
}

function applyPreset(id) {
  const build = PRESET_BUILDERS[id];
  if (!build) return;
  build(world);
  running = true;
  document.getElementById('runBtn').textContent = 'Pause';
  announce(`Preset: ${id}. ${world.message}`);
}

function toggleRun() {
  running = !running;
  document.getElementById('runBtn').textContent = running ? 'Pause' : 'Run';
  announce(running ? 'Running.' : 'Paused.');
}

function toggleGravity() {
  phys.gravityOn = !phys.gravityOn;
  document.getElementById('gravBtn').textContent = phys.gravityOn ? 'Gravity: On' : 'Gravity: Off';
  announce(phys.gravityOn ? 'Gravity on.' : 'Gravity off.');
}

function clearAll() {
  clearPhysics(phys);
  world.parts.length = 0;
  world.wheels.length = 0;
  world.flashes.length = 0;
  world.message = 'Empty yard — pick a tool and build something.';
  announce('Cleared.');
}

const input = createInput(canvas, world, {
  onTool: () => refreshToolbar(),
  onBuild: (what) => {
    announce(`Placed ${what}.`);
  },
  onToggleRun: toggleRun,
  onToggleGravity: toggleGravity,
  onClear: clearAll,
  onPreset: applyPreset,
  getTransform: () => renderer.getTransform(),
});

buildToolbar();
refreshToolbar();
document.getElementById('runBtn').addEventListener('click', toggleRun);
document.getElementById('gravBtn').addEventListener('click', toggleGravity);
document.getElementById('clearBtn').addEventListener('click', clearAll);
document.getElementById('titleBtn').addEventListener('click', () => {
  clearAll();
  presetTower(world);
  world.message = 'Topple Yard — build it, run it, break it.';
});

function draw() {
  const stats = sceneStats(phys);
  renderer.draw(world, { ...stats, fps }, running, phys.gravityOn, input.state.tool, input.state.preview);
}

if (shot) {
  stageShot(shot, world);
  let painted = 0;
  const paint = () => {
    draw();
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  };
  requestAnimationFrame(paint);
} else {
  presetTower(world);
  world.message = 'Topple Yard — build it, run it, break it.';
  const loop = (now) => {
    const frame = Math.min(0.25, (now - last) / 1000);
    last = now;
    frames++;
    if (now - fpsTime >= 1000) {
      fps = frames;
      frames = 0;
      fpsTime = now;
    }
    if (running) {
      accumulator += frame;
      let steps = 0;
      while (accumulator >= STEP && steps < 5) {
        stepPhysics(phys, world.wheels);
        for (const f of world.flashes) f.age++;
        accumulator -= STEP;
        steps++;
      }
      if (steps === 5) accumulator = 0;
    }
    draw();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

// Exposed for Playwright checks: live state without touching the DOM.
window.__topple = {
  stats: () => sceneStats(phys),
  world: () => ({ parts: world.parts.length, wheels: world.wheels.length }),
  wheels: () => world.wheels.map((w) => ({ x: Math.round(w.center.x), y: Math.round(w.center.y) })),
  dump: () => phys.particles.map((p) => [Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10]),
  setTool: (id) => input.setTool(id),
  preset: applyPreset,
  running: () => running,
};
