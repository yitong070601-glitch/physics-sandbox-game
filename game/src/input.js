// Topple Yard input: mouse tools on the canvas and keyboard shortcuts.
// The toolbar (plain DOM buttons in index.html) writes the same state
// this module reads, so mouse and keyboard always agree on the tool.
import { TOOLS } from './config.js';
import { addBall, addBlock, addPlank, addRope, addWheel, eraseAt } from './world.js';
import { explode } from './physics.js';

export function createInput(canvas, world, hooks) {
  const state = {
    tool: 'block',
    mouse: { x: 0, y: 0, down: false },
    dragStart: null,
    grabbed: null,
    preview: null, // {x1,y1,x2,y2} while dragging a plank or rope
  };

  function canvasPos(event) {
    const rect = canvas.getBoundingClientRect();
    const t = hooks.getTransform ? hooks.getTransform() : { s: 1, ox: 0, oy: 0 };
    return {
      x: (event.clientX - rect.left - t.ox) / t.s,
      y: (event.clientY - rect.top - t.oy) / t.s,
    };
  }

  function nearestParticle(x, y, maxDist = 40) {
    let best = null;
    let bestD = maxDist;
    for (const p of world.phys.particles) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  function setTool(id) {
    if (!TOOLS.some((t) => t.id === id)) return;
    state.tool = id;
    state.preview = null;
    state.grabbed = null;
    hooks.onTool(id);
  }

  canvas.addEventListener('pointerdown', (event) => {
    const { x, y } = canvasPos(event);
    state.mouse = { x, y, down: true };
    canvas.setPointerCapture(event.pointerId);
    if (state.tool === 'block') {
      addBlock(world, x, y);
      hooks.onBuild('block');
    } else if (state.tool === 'wheel') {
      addWheel(world, x, y, 26, false);
      hooks.onBuild('wheel');
    } else if (state.tool === 'ball') {
      addBall(world, x, y, 18);
      hooks.onBuild('ball');
    } else if (state.tool === 'bomb') {
      const hit = explode(world.phys, x, y, 170, 14);
      world.flashes.push({ x, y, age: 0 });
      hooks.onBuild(`bomb (${hit} parts blasted)`);
    } else if (state.tool === 'erase') {
      eraseAt(world, x, y);
      hooks.onBuild('erase');
    } else if (state.tool === 'grab') {
      state.grabbed = nearestParticle(x, y, 60);
    } else if (state.tool === 'plank' || state.tool === 'rope') {
      state.dragStart = { x, y };
      state.preview = { x1: x, y1: y, x2: x, y2: y };
    }
  });

  canvas.addEventListener('pointermove', (event) => {
    const { x, y } = canvasPos(event);
    state.mouse = { x, y, down: state.mouse.down };
    if (state.dragStart && state.preview) {
      state.preview.x2 = x;
      state.preview.y2 = y;
    }
    if (state.tool === 'erase' && state.mouse.down) eraseAt(world, x, y);
    if (state.grabbed) {
      // Dragging holds the particle at the cursor: pin it there for a step.
      state.grabbed.x = x;
      state.grabbed.y = y;
      state.grabbed.px = x;
      state.grabbed.py = y;
    }
  });

  canvas.addEventListener('pointerup', (event) => {
    const { x, y } = canvasPos(event);
    state.mouse.down = false;
    if (state.dragStart) {
      const { x: x1, y: y1 } = state.dragStart;
      if (state.tool === 'plank') {
        addPlank(world, x1, y1, x, y);
        hooks.onBuild('plank');
      } else if (state.tool === 'rope') {
        addRope(world, x1, y1, x, y, true);
        hooks.onBuild('rope');
      }
      state.dragStart = null;
      state.preview = null;
    }
    state.grabbed = null;
  });

  window.addEventListener('keydown', (event) => {
    if (event.target && (event.target.tagName === 'INPUT' || event.target.tagName === 'TEXTAREA')) return;
    const tool = TOOLS.find((t) => t.key === event.key);
    if (tool) {
      setTool(tool.id);
      return;
    }
    if (event.code === 'Space') {
      event.preventDefault();
      hooks.onToggleRun();
    } else if (event.key === 'g' || event.key === 'G') {
      hooks.onToggleGravity();
    } else if (event.key === 'c' || event.key === 'C') {
      hooks.onClear();
    } else if (event.key === 'r' || event.key === 'R') {
      hooks.onPreset('tower');
    }
  });

  return { state, setTool };
}
