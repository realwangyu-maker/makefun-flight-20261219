// Skylark Run cockpit HUD: compass tape, ALT/SPD/HDG readouts, airspeed and
// altitude dials, attitude indicator, throttle/fuel bars, ring progress and
// a target arrow that clamps to the screen edge when the goal is off-view.

import { RINGS, RUNWAY } from './missions.js';
import { project } from './scene.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const INK = '#eaf6ff';
const AMBER = '#ffd76a';
const PANEL = 'rgba(8, 22, 38, 0.55)';
const EDGE = 'rgba(170, 220, 255, 0.55)';

function panel(ctx, x, y, w, h, r = 10) {
  ctx.fillStyle = PANEL;
  ctx.strokeStyle = EDGE;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
  ctx.stroke();
}

function text(ctx, str, x, y, size, colour = INK, align = 'center', weight = 600) {
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillText(str, x + 1, y + 1);
  ctx.fillStyle = colour;
  ctx.fillText(str, x, y);
}

export function headingDeg(yaw) {
  return ((yaw * 180) / Math.PI % 360 + 360) % 360;
}

function compass(ctx, w, plane) {
  const cw = Math.min(460, w * 0.52), x0 = w / 2 - cw / 2, y = 16;
  panel(ctx, x0, y, cw, 40);
  const hdg = headingDeg(plane.yaw);
  const pxPerDeg = cw / 110;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x0 + 2, y + 2, cw - 4, 36, 8);
  ctx.clip();
  const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  for (let d = -60; d <= 60; d += 5) {
    const deg = ((Math.round(hdg / 5) * 5 + d) % 360 + 360) % 360;
    const x = w / 2 + (d - (hdg % 5)) * pxPerDeg;
    const major = deg % 45 === 0;
    ctx.strokeStyle = major ? AMBER : 'rgba(220,240,255,0.7)';
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(x, y + 26);
    ctx.lineTo(x, y + (major ? 14 : 20));
    ctx.stroke();
    if (major) text(ctx, names[deg], x, y + 9, 11, AMBER);
    else if (deg % 15 === 0) text(ctx, String(deg / 10), x, y + 9, 9, 'rgba(220,240,255,0.8)');
  }
  ctx.restore();
  // Lubber line + digital heading.
  ctx.fillStyle = '#ff8c5a';
  ctx.beginPath();
  ctx.moveTo(w / 2 - 6, y + 40);
  ctx.lineTo(w / 2 + 6, y + 40);
  ctx.lineTo(w / 2, y + 50);
  ctx.closePath();
  ctx.fill();
  text(ctx, `HDG ${String(Math.round(hdg)).padStart(3, '0')}°`, w / 2, y + 64, 14, INK);
}

function dial(ctx, cx, cy, r, value, min, max, label, unit, colour) {
  panel(ctx, cx - r - 8, cy - r - 8, (r + 8) * 2, (r + 8) * 2, 14);
  ctx.strokeStyle = 'rgba(220,240,255,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r, Math.PI * 0.75, Math.PI * 2.25);
  ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.strokeStyle = i % 5 === 0 ? INK : 'rgba(220,240,255,0.5)';
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 7), cy + Math.sin(a) * (r - 7));
    ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    ctx.stroke();
  }
  const t = clamp((value - min) / (max - min), 0, 1);
  const a = Math.PI * 0.75 + t * Math.PI * 1.5;
  ctx.strokeStyle = colour;
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(a) * r * 0.18, cy - Math.sin(a) * r * 0.18);
  ctx.lineTo(cx + Math.cos(a) * r * 0.86, cy + Math.sin(a) * r * 0.86);
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(cx, cy, 4, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, label, cx, cy + r * 0.52, 10, 'rgba(220,240,255,0.85)');
  text(ctx, `${Math.round(value)} ${unit}`, cx, cy + r * 0.52 + 15, 13, colour);
}

function attitude(ctx, cx, cy, r, plane) {
  panel(ctx, cx - r - 8, cy - r - 8, (r + 8) * 2, (r + 8) * 2, 14);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-plane.roll); // horizon tilts opposite the bank, as in a real AI
  const pitchPx = clamp(plane.pitch, -0.7, 0.7) * r * 1.15;
  ctx.fillStyle = '#4d94d6';
  ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#8a6b46';
  ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-r * 1.6, pitchPx);
  ctx.lineTo(r * 1.6, pitchPx);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 1.2;
  for (const off of [-0.45, -0.22, 0.22, 0.45]) {
    ctx.beginPath();
    ctx.moveTo(-r * 0.34, pitchPx + off * r);
    ctx.lineTo(r * 0.34, pitchPx + off * r);
    ctx.stroke();
  }
  ctx.restore();
  // Fixed aircraft symbol.
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy);
  ctx.lineTo(cx - r * 0.2, cy);
  ctx.lineTo(cx - r * 0.2, cy + r * 0.14);
  ctx.moveTo(cx + r * 0.62, cy);
  ctx.lineTo(cx + r * 0.2, cy);
  ctx.lineTo(cx + r * 0.2, cy + r * 0.14);
  ctx.stroke();
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.arc(cx, cy, 3, 0, Math.PI * 2);
  ctx.fill();
}

function bar(ctx, x, y, w, label, frac, colour, warn) {
  text(ctx, label, x, y + 7, 11, 'rgba(220,240,255,0.9)', 'left');
  const bx = x + 52, bw = w - 52;
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath();
  ctx.roundRect(bx, y, bw, 14, 6);
  ctx.fill();
  ctx.fillStyle = warn ? '#ff6b57' : colour;
  if (frac > 0.01) {
    ctx.beginPath();
    ctx.roundRect(bx, y, bw * clamp(frac, 0, 1), 14, 6);
    ctx.fill();
  }
  text(ctx, `${Math.round(clamp(frac, 0, 1) * 100)}%`, bx + bw / 2, y + 7, 11, '#0b1c2c');
}

function ringPips(ctx, w, nextRing, time) {
  const n = RINGS.length, gap = 34, x0 = w / 2 - ((n - 1) * gap) / 2, y = 108;
  for (let i = 0; i < n; i++) {
    const x = x0 + i * gap;
    const done = i < nextRing, isNext = i === nextRing;
    ctx.beginPath();
    ctx.arc(x, y, isNext ? 12 + Math.sin(time * 4.2) * 1.6 : 10, 0, Math.PI * 2);
    ctx.fillStyle = done ? 'rgba(110,220,150,0.9)' : isNext ? 'rgba(255,205,60,0.95)' : 'rgba(16,36,56,0.55)';
    ctx.fill();
    ctx.strokeStyle = done ? '#b8f0cc' : AMBER;
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, done ? '✓' : String(i + 1), x, y + 0.5, 12, done || isNext ? '#17301c' : INK);
  }
  const label = nextRing < n ? `RING ${nextRing + 1} OF ${n}` : 'ALL RINGS — LAND ON THE RUNWAY';
  text(ctx, label, w / 2, y + 26, 13, nextRing < n ? INK : '#9fe8b4');
}

// Arrow/marker toward the current goal; clamps to an inset rectangle and
// rotates to point off-screen when the goal is outside the view.
function targetMarker(ctx, w, h, plane, nextRing, time) {
  const goal = nextRing < RINGS.length
    ? RINGS[nextRing]
    : { x: RUNWAY.x, y: RUNWAY.y + 26, z: RUNWAY.z0 + 160 };
  const dist = Math.hypot(goal.x - plane.x, goal.y - plane.y, goal.z - plane.z);
  let p = project(goal.x, goal.y, goal.z, w, h);
  const margin = 74;
  let off = false;
  if (!p) {
    // Behind us: aim the arrow by relative bearing instead.
    const bearing = Math.atan2(goal.x - plane.x, goal.z - plane.z) - plane.yaw;
    p = { x: w / 2 + Math.sin(bearing) * w * 0.4, y: h + 60 };
    off = true;
  }
  const cx = clamp(p.x, margin, w - margin);
  const cy = clamp(p.y, margin + 40, h - margin - 30);
  if (cx !== p.x || cy !== p.y) off = true;
  const ang = Math.atan2(p.y - cy, p.x - cx);
  ctx.save();
  ctx.translate(cx, cy);
  if (off) {
    ctx.rotate(ang);
    ctx.fillStyle = AMBER;
    ctx.beginPath();
    ctx.moveTo(20, 0); ctx.lineTo(-8, -11); ctx.lineTo(-3, 0); ctx.lineTo(-8, 11);
    ctx.closePath();
    ctx.fill();
    ctx.rotate(-ang);
  } else {
    const r = 17 + Math.sin(time * 4.2) * 2.5;
    ctx.strokeStyle = AMBER;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = AMBER;
    ctx.beginPath();
    ctx.arc(0, 0, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  text(ctx, dist >= 1000 ? `${(dist / 1000).toFixed(1)} km` : `${Math.round(dist)} m`, 0, 34, 13, AMBER);
  ctx.restore();
}

export function drawHud(ctx, w, h, state, time) {
  const { plane, nextRing, message, messageAge, muted, seconds } = state;
  compass(ctx, w, plane);
  ringPips(ctx, w, nextRing, time);
  targetMarker(ctx, w, h, plane, nextRing, time);

  const dialR = clamp(Math.min(w, h) * 0.085, 44, 66);
  dial(ctx, dialR + 26, h - dialR - 64, dialR, plane.speed * 3.6, 0, 360, 'SPD', 'km/h', '#8fd8ff');
  dial(ctx, w - dialR - 26, h - dialR - 64, dialR, plane.y, 0, 700, 'ALT', 'm', '#a8ecb0');
  attitude(ctx, dialR * 2 + 96, h - dialR - 64, dialR * 0.92, plane);

  // Digital ALT / SPD / vertical-speed block, top-left.
  panel(ctx, 18, 16, 168, 86);
  const vs = plane.vy;
  text(ctx, `ALT  ${Math.round(plane.y)} m`, 34, 36, 16, INK, 'left');
  text(ctx, `SPD  ${Math.round(plane.speed * 3.6)} km/h`, 34, 58, 16, INK, 'left');
  text(ctx, `V/S  ${vs >= 0 ? '+' : ''}${vs.toFixed(1)} m/s`, 34, 80, 15,
    vs < -7 ? '#ff9a86' : 'rgba(220,240,255,0.9)', 'left');

  // Clock + mute, top-right.
  panel(ctx, w - 186, 16, 168, 52);
  const mm = String(Math.floor(seconds / 60)).padStart(2, '0');
  const ss = String(Math.floor(seconds % 60)).padStart(2, '0');
  text(ctx, `TIME ${mm}:${ss}`, w - 102, 33, 15, INK);
  text(ctx, muted ? 'SOUND OFF (M)' : 'SOUND ON (M)', w - 102, 54, 11, 'rgba(220,240,255,0.8)');

  // Throttle and fuel, bottom centre-right.
  const bw = 240, bx = w - bw - 26, by = h - dialR * 2 - 128;
  panel(ctx, bx - 14, by - 12, bw + 28, 76);
  bar(ctx, bx, by, bw, 'THR', plane.throttle, '#ffb84d', false);
  bar(ctx, bx, by + 28, bw, 'FUEL', plane.fuel / 100, '#7dd87d', plane.fuel < 22);

  // Centre flight-path marker.
  ctx.strokeStyle = 'rgba(255,240,190,0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 13, 0, Math.PI * 2);
  ctx.moveTo(w / 2 - 26, h / 2); ctx.lineTo(w / 2 - 15, h / 2);
  ctx.moveTo(w / 2 + 15, h / 2); ctx.lineTo(w / 2 + 26, h / 2);
  ctx.stroke();

  if (plane.stalled) {
    const blink = Math.sin(time * 9) > -0.2;
    if (blink) text(ctx, '⚠ STALL — NOSE DOWN, ADD POWER', w / 2, h * 0.30, 22, '#ff8a70');
  } else if (plane.fuel <= 0) {
    text(ctx, 'FUEL EMPTY — GLIDE TO THE STRIP', w / 2, h * 0.30, 20, '#ff8a70');
  } else if (plane.agl < 26 && nextRing >= RINGS.length) {
    text(ctx, 'FLARE GENTLY…', w / 2, h * 0.30, 18, '#b8f0cc');
  }

  if (message && messageAge < 2.6) {
    const a = clamp(1 - Math.max(0, messageAge - 1.9) / 0.7, 0, 1);
    ctx.globalAlpha = a;
    text(ctx, message, w / 2, h * 0.20, 30, AMBER, 'center', 800);
    ctx.globalAlpha = 1;
  }
}

// Title / pause / end-of-flight overlays.
export function drawOverlay(ctx, w, h, state) {
  const { mode, result } = state;
  ctx.fillStyle = 'rgba(6, 16, 30, 0.52)';
  ctx.fillRect(0, 0, w, h);
  const cx = w / 2;
  if (mode === 'title') {
    text(ctx, 'SKYLARK RUN', cx, h * 0.24, clamp(w * 0.075, 40, 84), AMBER, 'center', 900);
    text(ctx, 'Thread the eight golden rings down the valley,', cx, h * 0.24 + 58, 19, INK);
    text(ctx, 'then put her down gently on the far runway.', cx, h * 0.24 + 84, 19, INK);
    const lines = [
      '↑ ↓  pitch        ← → or A D  bank (banking turns you)',
      'W / S  throttle up / down        hold mouse & move  steer',
      'P pause · R restart · M mute',
      'Watch your speed: too slow and she stalls. Fuel is finite.',
    ];
    lines.forEach((line, i) => text(ctx, line, cx, h * 0.52 + i * 30, 16, 'rgba(226,242,255,0.92)'));
    const pulse = 0.75 + Math.sin(performance.now() / 380) * 0.25;
    ctx.globalAlpha = pulse;
    text(ctx, 'Press ENTER or click to take off', cx, h * 0.52 + 142, 22, '#9fe8b4', 'center', 800);
    ctx.globalAlpha = 1;
  } else if (mode === 'paused') {
    text(ctx, 'PAUSED', cx, h * 0.42, 52, AMBER, 'center', 900);
    text(ctx, 'P or ENTER to resume · R to restart', cx, h * 0.42 + 52, 18, INK);
  } else if (mode === 'landed' || mode === 'crashed') {
    const won = mode === 'landed';
    text(ctx, won ? result.grade.label.toUpperCase() : 'DOWN IN THE VALLEY', cx, h * 0.20,
      clamp(w * 0.05, 30, 56), won ? '#9fe8b4' : '#ff9a86', 'center', 900);
    if (!won) text(ctx, result.reason, cx, h * 0.20 + 46, 18, INK);
    const s = result.score;
    const rows = [
      [`Rings threaded  ${result.rings} / ${RINGS.length}`, s.ringPoints],
      [won ? 'Landing quality' : 'Landing quality (none)', s.landingPoints],
      ['Fuel remaining bonus', s.fuelPoints],
      ['Pace bonus', s.timePoints],
    ];
    const bw = Math.min(470, w * 0.86);
    panel(ctx, cx - bw / 2, h * 0.32, bw, 196, 16);
    rows.forEach(([label, pts], i) => {
      text(ctx, label, cx - bw / 2 + 26, h * 0.32 + 36 + i * 34, 17, INK, 'left');
      text(ctx, String(pts), cx + bw / 2 - 26, h * 0.32 + 36 + i * 34, 17, AMBER, 'right');
    });
    ctx.strokeStyle = EDGE;
    ctx.beginPath();
    ctx.moveTo(cx - bw / 2 + 20, h * 0.32 + 152);
    ctx.lineTo(cx + bw / 2 - 20, h * 0.32 + 152);
    ctx.stroke();
    text(ctx, 'TOTAL', cx - bw / 2 + 26, h * 0.32 + 174, 20, INK, 'left', 800);
    text(ctx, String(s.total), cx + bw / 2 - 26, h * 0.32 + 174, 24, AMBER, 'right', 900);
    text(ctx, `Flight time ${result.seconds.toFixed(1)} s · touchdown ${Math.round(result.touchdownSpeed * 3.6)} km/h`,
      cx, h * 0.32 + 228, 15, 'rgba(226,242,255,0.9)');
    const pulse = 0.75 + Math.sin(performance.now() / 380) * 0.25;
    ctx.globalAlpha = pulse;
    text(ctx, 'Press R or ENTER to fly again', cx, h * 0.32 + 268, 20, '#9fe8b4', 'center', 800);
    ctx.globalAlpha = 1;
  }
}
