// Topple Yard renderer: paints the sky, ground, ramps, parts and joints
// on the canvas, plus the in-canvas HUD chips. Joints glow red as their
// strain grows, so a structure about to snap warns you first.
import { GROUND_Y, TOOLS, WORLD_H, WORLD_W } from './config.js';

const TOOL_COLORS = Object.fromEntries(TOOLS.map((t) => [t.id, t.color]));

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  // The world is 1280x800; the canvas is whatever the page gives it, so
  // the world is scaled to fit (never cropped) and centred. Mouse input
  // divides by the same transform — see getTransform.
  let view = { s: 1, ox: 0, oy: 0 };

  function resize() {
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(320, Math.floor(rect.width));
    canvas.height = Math.max(320, Math.floor(rect.height));
    const s = Math.min(canvas.width / WORLD_W, canvas.height / WORLD_H);
    view = { s, ox: (canvas.width - WORLD_W * s) / 2, oy: (canvas.height - WORLD_H * s) / 2 };
  }

  function getTransform() {
    return view;
  }

  function drawSky() {
    const g = ctx.createLinearGradient(0, 0, 0, WORLD_H);
    g.addColorStop(0, '#bcd9ee');
    g.addColorStop(0.55, '#dcecf7');
    g.addColorStop(1, '#f2e8d5');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    // A few flat cartoon clouds.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (const [cx, cy, s] of [[180, 90, 1], [520, 60, 0.7], [900, 110, 0.9], [1150, 70, 0.6]]) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, 46 * s, 16 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - 28 * s, cy + 6 * s, 30 * s, 12 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 30 * s, cy + 6 * s, 32 * s, 13 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Distant hills.
    ctx.fillStyle = '#a8c69a';
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    ctx.quadraticCurveTo(300, GROUND_Y - 120, 640, GROUND_Y);
    ctx.quadraticCurveTo(980, GROUND_Y - 150, 1280, GROUND_Y);
    ctx.closePath();
    ctx.fill();
  }

  function drawGround(phys) {
    for (const s of phys.segments) {
      ctx.strokeStyle = '#7a5c3e';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
      ctx.strokeStyle = '#5da24a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1 - 5);
      ctx.lineTo(s.x2, s.y2 - 5);
      ctx.stroke();
    }
  }

  function drawPart(part) {
    const pts = part.particles;
    if (pts.length === 0) return;
    if (part.kind === 'block') {
      // A block whose joints snapped stretches into a long spike; draw the
      // debris as separate chunks instead of a glitch triangle.
      const w = part.w || 64;
      const edges = [0, 1, 2, 3].map((i) => {
        const a = pts[i];
        const b = pts[(i + 1) % 4];
        return Math.hypot(b.x - a.x, b.y - a.y);
      });
      const stretched = Math.max(...edges) > w * 1.7 || Math.min(...edges) < w * 0.35;
      if (stretched) {
        ctx.fillStyle = TOOL_COLORS.block;
        for (const p of pts) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
          ctx.fill();
        }
        return;
      }
      // Draw the quad a little larger than the physics body (5 px a side)
      // so stacked blocks meet visually with no gaps between rows.
      const cx = (pts[0].x + pts[2].x) / 2;
      const cy = (pts[0].y + pts[2].y) / 2;
      const grown = pts.slice(0, 4).map((p) => {
        const dx = p.x - cx;
        const dy = p.y - cy;
        const d = Math.hypot(dx, dy) || 1;
        return { x: p.x + (dx / d) * 5, y: p.y + (dy / d) * 5 };
      });
      ctx.fillStyle = TOOL_COLORS.block;
      ctx.strokeStyle = '#8a3a1d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(grown[0].x, grown[0].y);
      for (let i = 1; i < 4; i++) ctx.lineTo(grown[i].x, grown[i].y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Wood grain: a diagonal line across the block.
      ctx.strokeStyle = 'rgba(138,58,29,0.5)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(grown[0].x, grown[0].y);
      ctx.lineTo(grown[2].x, grown[2].y);
      ctx.stroke();
    } else if (part.kind === 'plank' || part.kind === 'domino') {
      const a = pts[0];
      const b = pts[pts.length - 1];
      ctx.strokeStyle = TOOL_COLORS.plank;
      ctx.lineWidth = part.kind === 'domino' ? 12 : 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.strokeStyle = '#8a6d2b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    } else if (part.kind === 'wheel') {
      const c = pts[0];
      const r = part.r || 26;
      ctx.fillStyle = '#1f2937';
      ctx.beginPath();
      ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = TOOL_COLORS.wheel === '#334155' ? '#475569' : TOOL_COLORS.wheel;
      ctx.beginPath();
      ctx.arc(c.x, c.y, r - 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 3;
      for (let i = 1; i < pts.length; i++) {
        ctx.beginPath();
        ctx.moveTo(c.x, c.y);
        ctx.lineTo(pts[i].x, pts[i].y);
        ctx.stroke();
      }
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(c.x, c.y, 6, 0, Math.PI * 2);
      ctx.fill();
      if (part.wheel && part.wheel.motor) {
        ctx.fillStyle = '#f59e0b';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('MOTOR', c.x, c.y - r - 8);
      }
    } else if (part.kind === 'ball') {
      const p = pts[0];
      const r = part.r || 18;
      const g = ctx.createRadialGradient(p.x - r * 0.3, p.y - r * 0.3, r * 0.1, p.x, p.y, r);
      g.addColorStop(0, '#93c5fd');
      g.addColorStop(1, '#1d4ed8');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1e3a8a';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (part.kind === 'rope') {
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
    }
  }

  function drawConstraints(phys) {
    for (const c of phys.constraints) {
      if (c.broken || c.kind === 'rope') continue;
      const strain = Math.min(1, c.strain / c.breakStrain);
      const red = Math.round(120 + 135 * strain);
      const green = Math.round(160 - 120 * strain);
      ctx.strokeStyle = `rgb(${red},${green},60)`;
      ctx.lineWidth = strain > 0.7 ? 3 : 1.5;
      ctx.beginPath();
      ctx.moveTo(c.a.x, c.a.y);
      ctx.lineTo(c.b.x, c.b.y);
      ctx.stroke();
    }
  }

  function drawFlashes(flashes) {
    for (const f of flashes) {
      const t = f.age / 24;
      if (t >= 1) continue;
      ctx.strokeStyle = `rgba(249,115,22,${1 - t})`;
      ctx.lineWidth = 6 * (1 - t) + 2;
      ctx.beginPath();
      ctx.arc(f.x, f.y, 20 + t * 150, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = `rgba(253,224,71,${0.8 * (1 - t)})`;
      ctx.beginPath();
      ctx.arc(f.x, f.y, 26 * (1 - t) + 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPreview(preview) {
    if (!preview) return;
    ctx.strokeStyle = 'rgba(14,116,144,0.9)';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(preview.x1, preview.y1);
    ctx.lineTo(preview.x2, preview.y2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawHud(world, stats, running, gravityOn, tool) {
    ctx.textAlign = 'left';
    ctx.font = 'bold 15px sans-serif';
    const chips = [
      `Parts ${stats.parts}`,
      `Joints ${stats.joints}`,
      `Snapped ${stats.broken}`,
      `Moving ${stats.moving}`,
    ];
    let x = 12;
    for (const chip of chips) {
      const w = ctx.measureText(chip).width + 18;
      ctx.fillStyle = 'rgba(15,23,42,0.78)';
      ctx.beginPath();
      ctx.roundRect(x, 12, w, 26, 13);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(chip, x + 9, 30);
      x += w + 8;
    }
    const badge = running ? 'RUNNING — Space to pause' : 'PAUSED — Space to run';
    ctx.font = 'bold 14px sans-serif';
    const bw = ctx.measureText(badge).width + 18;
    ctx.fillStyle = running ? 'rgba(5,150,105,0.85)' : 'rgba(217,119,6,0.9)';
    ctx.beginPath();
    ctx.roundRect(WORLD_W - bw - 12, 12, bw, 26, 13);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillText(badge, WORLD_W - bw - 3, 30);
    if (!gravityOn) {
      ctx.font = 'bold 14px sans-serif';
      ctx.fillStyle = 'rgba(14,116,144,0.9)';
      ctx.fillText('ZERO-G — gravity off (G to restore)', 12, WORLD_H - 16);
    }
    const toolDef = TOOLS.find((t) => t.id === tool);
    if (toolDef) {
      ctx.font = '13px sans-serif';
      ctx.fillStyle = 'rgba(15,23,42,0.75)';
      ctx.fillText(`Tool: ${toolDef.label} — ${toolDef.hint}`, 12, WORLD_H - 16);
    }
    if (world.message) {
      ctx.font = 'bold 15px sans-serif';
      ctx.fillStyle = 'rgba(15,23,42,0.85)';
      ctx.textAlign = 'center';
      ctx.fillText(world.message, WORLD_W / 2, 56);
      ctx.textAlign = 'left';
    }
  }

  function draw(world, stats, running, gravityOn, tool, preview) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.s, 0, 0, view.s, view.ox, view.oy);
    drawSky();
    drawGround(world.phys);
    drawConstraints(world.phys);
    for (const part of world.parts) drawPart(part);
    drawFlashes(world.flashes);
    drawPreview(preview);
    drawHud(world, stats, running, gravityOn, tool);
  }

  return { draw, resize, getTransform };
}
