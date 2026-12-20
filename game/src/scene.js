// Skylark Run renderer: a small software 3D pipeline on a 2D canvas.
// The camera chases the plane; terrain is a heightfield mesh drawn far-to-near
// with height/slope/river colouring and distance fog, then pines, geese,
// rings, the runway and finally the player's own aircraft.

import { RINGS, RUNWAY, terrainHeight, riverX, hash2 } from './missions.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;

// Smoothed chase camera, eased toward the plane's heading each frame.
const cam = { x: 0, y: 220, z: -90, yaw: 0, pitch: 0, ready: false };

export function updateCamera(plane, dt) {
  if (!cam.ready) {
    cam.yaw = plane.yaw;
    cam.pitch = plane.pitch * 0.55;
    cam.ready = true;
  }
  // Shortest-arc easing so the view never spins the long way round.
  let dy = plane.yaw - cam.yaw;
  while (dy > Math.PI) dy -= Math.PI * 2;
  while (dy < -Math.PI) dy += Math.PI * 2;
  const k = 1 - Math.exp(-dt * 3.2);
  cam.yaw += dy * k;
  cam.pitch += (plane.pitch * 0.55 - cam.pitch) * k;
  const back = 30, up = 10.5;
  cam.x = plane.x - Math.sin(cam.yaw) * back;
  cam.z = plane.z - Math.cos(cam.yaw) * back;
  cam.y = plane.y + up - Math.sin(cam.pitch) * back * 0.6;
  return cam;
}

export function resetCamera() {
  cam.ready = false;
}

// Project a world point. Returns {x, y, depth} in screen pixels, or null
// when the point is behind the camera.
export function project(px, py, pz, w, h) {
  const dx = px - cam.x, dy = py - cam.y, dz = pz - cam.z;
  const sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw);
  const right = dx * cy - dz * sy;
  const fwd = dx * sy + dz * cy;
  const sp = Math.sin(cam.pitch), cp = Math.cos(cam.pitch);
  const up = dy * cp - fwd * sp;
  const depth = dy * sp + fwd * cp;
  if (depth < 2) return null;
  const f = h * 0.95;
  return { x: w / 2 + (right / depth) * f, y: h / 2 - (up / depth) * f, depth, f };
}

function fogMix(rgb, depth) {
  const t = clamp((depth - 500) / 2100, 0, 0.82);
  const fog = [196, 220, 240];
  return `rgb(${Math.round(lerp(rgb[0], fog[0], t))},${Math.round(lerp(rgb[1], fog[1], t))},${Math.round(lerp(rgb[2], fog[2], t))})`;
}

// Colour for one terrain quad from its centre height and steepness.
function groundColour(x, z, hgt, slope) {
  const dRiver = Math.abs(x - riverX(z));
  if (dRiver < 34 && hgt < 60) return [64, 138, 196];           // river water
  if (dRiver < 52 && hgt < 62) return [196, 188, 150];          // gravel bank
  if (hgt > 330 - slope * 60) return [242, 246, 252];           // snow cap
  if (slope > 0.85) return [122, 116, 112];                     // bare rock
  if (hgt > 215) return [96, 128, 92];                          // high pasture
  if (hgt > 110) return [74, 138, 78];                          // pine belt green
  return [104, 172, 92];                                        // valley meadow
}

function drawSky(ctx, w, h, plane) {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#2f6fb8');
  grad.addColorStop(0.45, '#7db6e4');
  grad.addColorStop(0.72, '#c4dcf0');
  grad.addColorStop(1, '#e8f0e2');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  // Sun, fixed in the north-west sky so it parallaxes as you turn.
  const sun = project(plane.x - 2600, 1500, plane.z + 4200, w, h);
  if (sun) {
    const glow = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, 150);
    glow.addColorStop(0, 'rgba(255,248,205,0.95)');
    glow.addColorStop(0.25, 'rgba(255,240,170,0.45)');
    glow.addColorStop(1, 'rgba(255,240,170,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sun.x - 160, sun.y - 160, 320, 320);
    ctx.fillStyle = '#fff6cf';
    ctx.beginPath();
    ctx.arc(sun.x, sun.y, 26, 0, Math.PI * 2);
    ctx.fill();
  }
  // Drifting cumulus billboards, wrapped around the plane.
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  for (let i = 0; i < 14; i++) {
    const span = 5200;
    const cx = plane.x + ((hash2(i, 7) * span + 2600 - plane.x) % span + span) % span - 2600;
    const cz = plane.z + ((hash2(i, 13) * span + 2600 - plane.z) % span + span) % span - 2600;
    const p = project(cx, 560 + hash2(i, 3) * 260, cz, w, h);
    if (!p || p.depth > 4200) continue;
    const s = clamp(9000 / p.depth, 6, 90);
    for (let j = 0; j < 4; j++) {
      ctx.beginPath();
      ctx.ellipse(p.x + (j - 1.5) * s * 0.85, p.y + Math.sin(j * 2.1) * s * 0.16,
        s * (1.15 - Math.abs(j - 1.5) * 0.18), s * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawTerrain(ctx, w, h, plane) {
  const step = 115, extent = 2400;
  const gx = Math.floor((plane.x - extent) / step) * step;
  const gz = Math.floor((plane.z - extent) / step) * step;
  const quads = [];
  for (let z = gz; z < plane.z + extent; z += step) {
    for (let x = gx; x < plane.x + extent; x += step) {
      const cx = x + step / 2, cz = z + step / 2;
      const dist = Math.hypot(cx - cam.x, cz - cam.z);
      if (dist > 2650) continue;
      const corners = [
        [x, z], [x + step, z], [x + step, z + step], [x, z + step],
      ].map(([px, pz]) => [px, terrainHeight(px, pz), pz]);
      const hgt = (corners[0][1] + corners[1][1] + corners[2][1] + corners[3][1]) / 4;
      const slope = Math.max(
        Math.abs(corners[1][1] - corners[0][1]),
        Math.abs(corners[3][1] - corners[0][1]),
      ) / step;
      quads.push({ corners, cx, cz, hgt, slope, dist });
    }
  }
  quads.sort((a, b) => b.dist - a.dist);
  for (const q of quads) {
    const pts = q.corners.map(([px, py, pz]) => project(px, py, pz, w, h));
    if (pts.some((p) => !p)) continue;
    // Cheap frustum cull: skip quads entirely off one side of the screen.
    if (pts.every((p) => p.x < -80) || pts.every((p) => p.x > w + 80) ||
        pts.every((p) => p.y < -80) || pts.every((p) => p.y > h + 80)) continue;
    ctx.fillStyle = fogMix(groundColour(q.cx, q.cz, q.hgt, q.slope), q.dist);
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fill();
  }
}

function drawPines(ctx, w, h, plane) {
  const cell = 85, reach = 1500;
  const trees = [];
  const gx = Math.floor((plane.x - reach) / cell);
  const gz = Math.floor((plane.z - reach) / cell);
  for (let iz = gz; iz < gz + (reach * 2) / cell; iz++) {
    for (let ix = gx; ix < gx + (reach * 2) / cell; ix++) {
      const r = hash2(ix, iz);
      if (r < 0.45) continue;
      const x = ix * cell + hash2(iz, ix) * cell;
      const z = iz * cell + hash2(ix * 3, iz) * cell;
      const ax = Math.abs(x);
      if (ax < 95 || ax > 820) continue;                    // keep meadow + snow clear
      if (Math.abs(x - riverX(z)) < 60) continue;           // not in the river
      const y = terrainHeight(x, z);
      if (y > 300) continue;
      const dist = Math.hypot(x - cam.x, z - cam.z);
      if (dist > reach) continue;
      trees.push({ x, y, z, dist, s: 13 + r * 12 });
    }
  }
  trees.sort((a, b) => b.dist - a.dist);
  for (const t of trees) {
    const base = project(t.x, t.y, t.z, w, h);
    const top = project(t.x, t.y + t.s, t.z, w, h);
    if (!base || !top) continue;
    const halfW = Math.max(1.2, (t.s * 0.34 * top.f) / top.depth);
    ctx.fillStyle = fogMix([38, 92, 52], t.dist);
    ctx.beginPath();
    ctx.moveTo(top.x, top.y);
    ctx.lineTo(base.x - halfW, base.y);
    ctx.lineTo(base.x + halfW, base.y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = fogMix([26, 70, 40], t.dist);
    const midY = lerp(top.y, base.y, 0.55);
    ctx.beginPath();
    ctx.moveTo(top.x, midY - (base.y - top.y) * 0.28);
    ctx.lineTo(base.x - halfW * 1.25, base.y);
    ctx.lineTo(base.x + halfW * 1.25, base.y);
    ctx.closePath();
    ctx.fill();
  }
}

function drawGeese(ctx, w, h, plane, time) {
  // One skein of geese commuting up the valley, wings beating.
  const cycle = 2600;
  const gz = plane.z - 500 + ((time * 26) % cycle);
  const gx = riverX(gz) + Math.sin(time * 0.14) * 130;
  const gy = 300 + Math.sin(time * 0.5) * 14;
  ctx.strokeStyle = 'rgba(38,44,54,0.9)';
  ctx.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const side = i === 0 ? 0 : (i % 2 === 1 ? 1 : -1);
    const rank = Math.ceil(i / 2);
    const x = gx + side * rank * 17;
    const z = gz - rank * 15;
    const y = gy + Math.sin(time * 2 + i) * 2.2;
    const p = project(x, y, z, w, h);
    if (!p || p.depth > 2400) continue;
    const s = clamp(520 / p.depth, 2, 26);
    const flap = Math.sin(time * 7 + i * 0.9) * s * 0.75;
    ctx.lineWidth = Math.max(1, s * 0.16);
    ctx.beginPath();
    ctx.moveTo(p.x - s, p.y - flap);
    ctx.quadraticCurveTo(p.x - s * 0.4, p.y + s * 0.18, p.x, p.y);
    ctx.quadraticCurveTo(p.x + s * 0.4, p.y + s * 0.18, p.x + s, p.y - flap);
    ctx.stroke();
  }
}

function drawRunway(ctx, w, h) {
  const { x, z0, z1, halfWidth, y } = RUNWAY;
  const quad = (pts, fill) => {
    const sp = pts.map(([px, py, pz]) => project(px, py, pz, w, h));
    if (sp.some((p) => !p)) return;
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(sp[0].x, sp[0].y);
    for (let i = 1; i < sp.length; i++) ctx.lineTo(sp[i].x, sp[i].y);
    ctx.closePath();
    ctx.fill();
  };
  // Apron, asphalt, threshold piano keys and centreline dashes.
  quad([[x - halfWidth - 16, y - 0.4, z0 - 30], [x + halfWidth + 16, y - 0.4, z0 - 30],
        [x + halfWidth + 16, y - 0.4, z1 + 30], [x - halfWidth - 16, y - 0.4, z1 + 30]], '#8a9a72');
  quad([[x - halfWidth, y, z0], [x + halfWidth, y, z0],
        [x + halfWidth, y, z1], [x - halfWidth, y, z1]], '#3c4148');
  for (let i = -2; i <= 2; i++) {
    quad([[x + i * 7 - 2.2, y + 0.15, z0 + 14], [x + i * 7 + 2.2, y + 0.15, z0 + 14],
          [x + i * 7 + 2.2, y + 0.15, z0 + 58], [x + i * 7 - 2.2, y + 0.15, z0 + 58]], '#e8ecf0');
  }
  for (let z = z0 + 110; z < z1 - 60; z += 90) {
    quad([[x - 1.6, y + 0.15, z], [x + 1.6, y + 0.15, z],
          [x + 1.6, y + 0.15, z + 42], [x - 1.6, y + 0.15, z + 42]], '#f4f6f8');
  }
  // Edge lights and a windsock by the threshold.
  for (let z = z0; z <= z1; z += 100) {
    for (const sx of [-1, 1]) {
      const p = project(x + sx * (halfWidth + 3), y + 1.2, z, w, h);
      if (!p) continue;
      ctx.fillStyle = '#ffe9a3';
      ctx.beginPath();
      ctx.arc(p.x, p.y, clamp(90 / p.depth, 1, 4), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const sockBase = project(x + halfWidth + 26, y, z0 + 40, w, h);
  const sockTop = project(x + halfWidth + 26, y + 13, z0 + 40, w, h);
  if (sockBase && sockTop) {
    ctx.strokeStyle = '#dfe6ec';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sockBase.x, sockBase.y);
    ctx.lineTo(sockTop.x, sockTop.y);
    ctx.stroke();
    const s = clamp(600 / sockTop.depth, 2, 22);
    ctx.fillStyle = '#ff8c3a';
    ctx.beginPath();
    ctx.moveTo(sockTop.x, sockTop.y);
    ctx.lineTo(sockTop.x + s * 1.7, sockTop.y + s * 0.34);
    ctx.lineTo(sockTop.x, sockTop.y + s * 0.62);
    ctx.closePath();
    ctx.fill();
  }
}

function drawRings(ctx, w, h, nextRing, time) {
  // Far rings first so nearer hoops overlap correctly.
  const order = RINGS.map((r, i) => ({ r, i }))
    .sort((a, b) => Math.hypot(b.r.x - cam.x, b.r.z - cam.z) - Math.hypot(a.r.x - cam.x, a.r.z - cam.z));
  for (const { r, i } of order) {
    const done = i < nextRing;
    const isNext = i === nextRing;
    const centre = project(r.x, r.y, r.z, w, h);
    if (!centre) continue;
    const pulse = isNext ? 1 + Math.sin(time * 4.2) * 0.035 : 1;
    ctx.beginPath();
    let started = false;
    for (let a = 0; a <= Math.PI * 2 + 0.01; a += Math.PI / 36) {
      const p = project(r.x + Math.cos(a) * r.r * pulse, r.y + Math.sin(a) * r.r * pulse, r.z, w, h);
      if (!p) { started = false; continue; }
      if (!started) { ctx.moveTo(p.x, p.y); started = true; }
      else ctx.lineTo(p.x, p.y);
    }
    const width = clamp(340 / centre.depth, 1.4, 13);
    ctx.lineJoin = 'round';
    if (isNext) {
      ctx.strokeStyle = 'rgba(255,190,40,0.35)';
      ctx.lineWidth = width * 2.6;
      ctx.stroke();
    }
    ctx.strokeStyle = done ? 'rgba(150,220,170,0.55)' : isNext ? '#ffcf3d' : 'rgba(255,190,70,0.78)';
    ctx.lineWidth = width;
    ctx.stroke();
    // Sparkle markers around the next hoop + its number.
    if (isNext) {
      ctx.fillStyle = '#fff3c4';
      for (let k = 0; k < 8; k++) {
        const a = time * 1.6 + (k * Math.PI) / 4;
        const p = project(r.x + Math.cos(a) * r.r, r.y + Math.sin(a) * r.r, r.z, w, h);
        if (p) { ctx.beginPath(); ctx.arc(p.x, p.y, clamp(120 / p.depth, 1, 4.5), 0, Math.PI * 2); ctx.fill(); }
      }
      const label = project(r.x, r.y + r.r + 16, r.z, w, h);
      if (label) {
        ctx.font = `700 ${clamp(2600 / label.depth, 11, 30)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(20,30,20,0.55)';
        ctx.fillText(String(i + 1), label.x + 1.5, label.y + 1.5);
        ctx.fillStyle = '#ffe98a';
        ctx.fillText(String(i + 1), label.x, label.y);
      }
      // A soft light pillar so the target reads through haze.
      const top = project(r.x, r.y + 320, r.z, w, h);
      const bot = project(r.x, terrainHeight(r.x, r.z), r.z, w, h);
      if (top && bot) {
        const grad = ctx.createLinearGradient(0, top.y, 0, bot.y);
        grad.addColorStop(0, 'rgba(255,215,90,0)');
        grad.addColorStop(1, 'rgba(255,215,90,0.20)');
        ctx.fillStyle = grad;
        const half = clamp(2600 / centre.depth, 3, 26);
        ctx.fillRect(centre.x - half, top.y, half * 2, bot.y - top.y);
      }
    }
  }
}

// The player's aircraft, seen from behind-above, banking with the roll.
function drawPlane(ctx, w, h, plane, time) {
  const cx = w / 2;
  const cy = h * 0.63 + plane.pitch * h * 0.10;
  const s = Math.min(w, h) / 620;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.roll * 0.92); // roll > 0 banks right: right wing drops
  ctx.scale(s, s);
  // Shadow-side wing then lit wing.
  const wing = (dir, colour) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(dir * 14, -6);
    ctx.lineTo(dir * 168, 16);
    ctx.lineTo(dir * 172, 30);
    ctx.lineTo(dir * 18, 22);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e4572e';
    ctx.fillRect(dir > 0 ? 150 : -172, 13, 22, 15);
  };
  wing(-1, '#c8d4de');
  wing(1, '#eef3f7');
  // Tailplane and fin.
  ctx.fillStyle = '#d7e1e9';
  ctx.beginPath();
  ctx.moveTo(-58, 74); ctx.lineTo(58, 74); ctx.lineTo(46, 88); ctx.lineTo(-46, 88);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e4572e';
  ctx.beginPath();
  ctx.moveTo(-5, 44); ctx.lineTo(5, 44); ctx.lineTo(7, 86); ctx.lineTo(-7, 86);
  ctx.closePath(); ctx.fill();
  // Fuselage tapering toward the nose (away from camera).
  const body = ctx.createLinearGradient(-26, 0, 26, 0);
  body.addColorStop(0, '#b9c9d6');
  body.addColorStop(0.5, '#f7fafc');
  body.addColorStop(1, '#aebfcc');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(0, 18, 27, 78, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e4572e';
  ctx.fillRect(-27, 34, 54, 9);
  // Canopy with a sky glint.
  const glass = ctx.createLinearGradient(-16, -34, 16, 6);
  glass.addColorStop(0, '#9fd0ee');
  glass.addColorStop(1, '#2c5f86');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.ellipse(0, -16, 16, 30, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.ellipse(-6, -28, 5, 13, -0.35, 0, Math.PI * 2);
  ctx.fill();
  // Propeller blur disc at the nose.
  ctx.strokeStyle = 'rgba(30,36,44,0.30)';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.ellipse(0, -62, 52, 9, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(30,36,44,0.55)';
  ctx.lineWidth = 4;
  const pa = time * 46;
  ctx.beginPath();
  ctx.moveTo(Math.cos(pa) * -50, -62 + Math.sin(pa) * 8);
  ctx.lineTo(Math.cos(pa) * 50, -62 - Math.sin(pa) * 8);
  ctx.stroke();
  ctx.restore();
}

export function drawScene(ctx, w, h, plane, nextRing, time) {
  drawSky(ctx, w, h, plane);
  drawTerrain(ctx, w, h, plane);
  drawRunway(ctx, w, h);
  drawPines(ctx, w, h, plane);
  drawGeese(ctx, w, h, plane, time);
  drawRings(ctx, w, h, nextRing, time);
  drawPlane(ctx, w, h, plane, time);
}
