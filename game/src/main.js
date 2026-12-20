// Skylark Run — a chase-view valley flight game.
// Thread eight golden rings between snow ridges, over the river and pine
// forest, then land on the strip at the far end. Keyboard + mouse, fully
// offline: plain canvas 2D, ES modules, synthesised WebAudio sound.

import { RINGS, RUNWAY, START, terrainHeight, onRunway, gradeLanding, finalScore } from './missions.js';
import { drawScene, updateCamera, resetCamera } from './scene.js';
import { drawHud, drawOverlay, headingDeg } from './hud.js';
import { FlightAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const audio = new FlightAudio();

let W = 0, H = 0;
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const wrapAngle = (a) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

const state = {
  mode: 'title', // title | flying | paused | landed | crashed
  plane: null,
  nextRing: 0,
  seconds: 0,
  message: '',
  messageAge: 99,
  result: null,
  muted: false,
  stallBeepAt: 0,
  missedAt: -9,
};

function freshPlane() {
  return {
    x: START.x, y: START.y, z: START.z,
    yaw: 0, pitch: 0.02, roll: 0,
    speed: START.speed, throttle: START.throttle,
    fuel: 100, vy: 0, agl: 999, stalled: false,
  };
}

function reset(mode) {
  state.plane = freshPlane();
  state.nextRing = 0;
  state.seconds = 0;
  state.message = '';
  state.messageAge = 99;
  state.result = null;
  state.mode = mode;
  resetCamera();
  updateCamera(state.plane, 1);
}

function say(message) {
  state.message = message;
  state.messageAge = 0;
}

// ---- input ---------------------------------------------------------------
const keys = new Set();
const mouse = { down: false, x: 0, y: 0 };

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if (e.repeat) return;
  keys.add(k);
  audio.start();
  if (k === 'm') {
    state.muted = audio.toggleMute();
    say(state.muted ? 'Sound off' : 'Sound on');
  } else if (k === 'p' || k === 'escape') {
    if (state.mode === 'flying') state.mode = 'paused';
    else if (state.mode === 'paused') state.mode = 'flying';
  } else if (k === 'r') {
    reset('flying');
    say('Ring 1 ahead — good luck!');
    audio.click();
  } else if (k === 'enter' || k === ' ') {
    if (state.mode === 'title') startFlight();
    else if (state.mode === 'paused') state.mode = 'flying';
    else if (state.mode === 'landed' || state.mode === 'crashed') reset('flying');
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => {
  keys.clear();
  if (state.mode === 'flying') state.mode = 'paused';
});

canvas.addEventListener('pointerdown', (e) => {
  audio.start();
  mouse.down = true;
  mouse.x = e.clientX;
  mouse.y = e.clientY;
  if (state.mode === 'title') startFlight();
  else if (state.mode === 'landed' || state.mode === 'crashed') reset('flying');
});
window.addEventListener('pointerup', () => { mouse.down = false; });
window.addEventListener('pointermove', (e) => {
  if (!mouse.down) return;
  mouse.x = e.clientX;
  mouse.y = e.clientY;
});
window.addEventListener('wheel', (e) => {
  if (state.mode !== 'flying') return;
  state.plane.throttle = clamp(state.plane.throttle - Math.sign(e.deltaY) * 0.06, 0, 1);
}, { passive: true });

function startFlight() {
  reset('flying');
  say('Ring 1 ahead — good luck!');
  audio.click();
}

// ---- flight model ----------------------------------------------------------
function stepFlight(dt, time) {
  const p = state.plane;
  state.seconds += dt;

  // Controls: arrows pitch/bank, A/D bank too, W/S throttle. Holding the
  // mouse steers toward the pointer offset from screen centre.
  let pitchIn = (keys.has('arrowup') ? 1 : 0) - (keys.has('arrowdown') ? 1 : 0);
  let rollIn = (keys.has('arrowright') || keys.has('d') ? 1 : 0) -
               (keys.has('arrowleft') || keys.has('a') ? 1 : 0);
  if (mouse.down && state.mode === 'flying') {
    rollIn += clamp((mouse.x - W / 2) / (W * 0.28), -1, 1);
    pitchIn += clamp((H / 2 - mouse.y) / (H * 0.28), -1, 1);
  }
  if (keys.has('w') || keys.has('shift')) p.throttle = clamp(p.throttle + dt * 0.55, 0, 1);
  if (keys.has('s') || keys.has('control')) p.throttle = clamp(p.throttle - dt * 0.55, 0, 1);
  if (p.fuel <= 0) p.throttle = 0;

  // Attitude: pitch follows input with gentle self-levelling; roll eases
  // toward the commanded bank and springs back when released.
  p.pitch = clamp(p.pitch + pitchIn * dt * 0.85, -0.58, 0.62);
  if (pitchIn === 0) p.pitch -= p.pitch * dt * 0.55;
  const targetRoll = clamp(rollIn, -1, 1) * 1.02;
  p.roll += (targetRoll - p.roll) * (1 - Math.exp(-dt * 4.2));
  // Valley gusts nudge the wings, stronger low over the river.
  p.roll += Math.sin(time * 1.7 + p.z * 0.012) * dt * 0.05;

  // Coordinated turn: bank angle and speed set the yaw rate.
  p.yaw = wrapAngle(p.yaw + (9.81 * Math.tan(clamp(p.roll, -1.1, 1.1)) / Math.max(24, p.speed)) * dt);

  // Speed: thrust vs quadratic drag vs gravity along the flight path.
  const thrust = p.throttle * 16.5;
  const drag = 0.0032 * p.speed * p.speed + Math.abs(p.roll) * 1.1;
  p.speed = clamp(p.speed + (thrust - drag - 9.81 * Math.sin(p.pitch)) * dt, 12, 108);

  // Stall: below ~30 m/s the wing lets go — nose drops, sink builds.
  p.stalled = p.speed < 30;
  if (p.stalled) {
    p.pitch = clamp(p.pitch - dt * 0.7, -0.58, 0.62);
    if (time - state.stallBeepAt > 0.85) {
      state.stallBeepAt = time;
      audio.stall();
    }
  }

  const prevZ = p.z;
  const horiz = p.speed * Math.cos(p.pitch);
  p.x += Math.sin(p.yaw) * horiz * dt;
  p.z += Math.cos(p.yaw) * horiz * dt;
  p.vy = p.speed * Math.sin(p.pitch) - (p.stalled ? (30 - p.speed) * 0.55 : 0);
  p.vy += Math.sin(time * 0.9 + p.z * 0.008) * 0.7; // thermal bumps
  p.y += p.vy * dt;
  if (p.y > 880) { p.y = 880; p.pitch = Math.min(p.pitch, 0); }

  p.fuel = Math.max(0, p.fuel - (0.22 + p.throttle * 0.55) * dt);
  p.agl = p.y - terrainHeight(p.x, p.z);

  checkRing(prevZ, time);
  checkGround();

  // Soft valley bounds: warn rather than wall the player in.
  if ((Math.abs(p.x) > 1500 || p.z < -700 || p.z > 7200) && state.messageAge > 3) {
    say('Turning back to the valley is wise…');
  }
}

function checkRing(prevZ, time) {
  const p = state.plane;
  if (state.nextRing >= RINGS.length) return;
  const ring = RINGS[state.nextRing];
  const crossed = (prevZ - ring.z) * (p.z - ring.z) <= 0 && prevZ !== p.z;
  if (!crossed) return;
  const miss = Math.hypot(p.x - ring.x, p.y - ring.y);
  if (miss <= ring.r) {
    audio.ring(state.nextRing);
    state.nextRing += 1;
    say(state.nextRing >= RINGS.length
      ? 'All rings! Line up on the runway 🏁'
      : `Ring ${state.nextRing} of ${RINGS.length} — lovely!`);
  } else if (miss <= ring.r * 2.4 && time - state.missedAt > 2.5) {
    state.missedAt = time;
    audio.missed();
    say(`Missed ring ${state.nextRing + 1} — circle back through it`);
  }
}

function finishFlight(landed, reason) {
  const p = state.plane;
  const headingErr = Math.min(Math.abs(wrapAngle(p.yaw)), Math.abs(wrapAngle(p.yaw - Math.PI)));
  const grade = landed
    ? gradeLanding({ sink: p.vy, speed: p.speed, headingErr, offset: p.x - RUNWAY.x })
    : { label: '', points: 0, soft: false };
  state.result = {
    grade,
    reason,
    rings: state.nextRing,
    seconds: state.seconds,
    touchdownSpeed: p.speed,
    score: finalScore({
      rings: state.nextRing,
      landingPoints: grade.points,
      fuel: p.fuel,
      seconds: state.seconds,
    }),
  };
  state.mode = landed ? 'landed' : 'crashed';
  if (landed) audio.touchdown(grade.soft);
  else audio.crash();
}

function checkGround() {
  const p = state.plane;
  const ground = terrainHeight(p.x, p.z);
  if (p.y > ground + 2.2) return;
  p.y = ground + 2.2;
  const headingErr = Math.min(Math.abs(wrapAngle(p.yaw)), Math.abs(wrapAngle(p.yaw - Math.PI)));
  if (!onRunway(p.x, p.z)) {
    finishFlight(false, p.agl < -4 || p.vy < -12
      ? 'You flew into the hillside.'
      : 'That was a field, not the runway.');
  } else if (p.vy < -9) {
    finishFlight(false, 'Came down far too hard on the strip.');
  } else if (p.speed > 74) {
    finishFlight(false, 'Too hot — you ran out of runway.');
  } else if (Math.abs(p.roll) > 0.48) {
    finishFlight(false, 'A wingtip caught the tarmac.');
  } else if (headingErr > 0.5) {
    finishFlight(false, 'Landed across the strip, not along it.');
  } else {
    finishFlight(true, '');
  }
}

// After touchdown the plane rolls out and slows while the score shows.
function stepRollout(dt) {
  const p = state.plane;
  p.speed = Math.max(0, p.speed - dt * 9);
  p.z += Math.cos(p.yaw) * p.speed * dt;
  p.x += Math.sin(p.yaw) * p.speed * dt;
  p.y = RUNWAY.y + 2.2;
  p.pitch -= p.pitch * dt * 3;
  p.roll -= p.roll * dt * 3;
  p.vy = 0;
  p.agl = 2.2;
}

// ---- main loop -------------------------------------------------------------
reset('title');
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  const time = now / 1000;
  state.messageAge += dt;

  if (state.mode === 'flying') stepFlight(dt, time);
  else if (state.mode === 'landed') stepRollout(dt);
  else if (state.mode === 'title') {
    // Gentle idle bob behind the title card.
    state.plane.y = START.y + Math.sin(time * 0.8) * 3;
    state.plane.roll = Math.sin(time * 0.45) * 0.08;
    state.plane.agl = state.plane.y - terrainHeight(state.plane.x, state.plane.z);
  }

  updateCamera(state.plane, state.mode === 'paused' ? 0 : Math.max(dt, 0.001));
  drawScene(ctx, W, H, state.plane, state.nextRing, time);
  if (state.mode !== 'title') drawHud(ctx, W, H, state, time);
  if (state.mode !== 'flying') drawOverlay(ctx, W, H, state);

  audio.update(
    state.plane.throttle,
    state.plane.speed,
    state.mode === 'flying' || state.mode === 'landed',
  );
}
requestAnimationFrame(frame);

// A tiny console greeting for the curious; also handy when debugging.
console.log(`Skylark Run ready — ${RINGS.length} rings, runway heading ${Math.round(headingDeg(0))}°, good flying!`);
