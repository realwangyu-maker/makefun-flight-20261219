// Skylark Run course definition: the valley, the eight golden rings and the
// landing strip. World axes: x = east, y = up, z = north (the course runs
// toward +z). All distances are metres; the plane starts at z = 0.

export const RUNWAY = { x: 0, z0: 5050, z1: 5650, halfWidth: 20, y: 42 };
export const START = { x: 0, y: 205, z: -60, speed: 56, throttle: 0.62 };

// Ring centres wander across the valley and climb/dip so each one asks for a
// different bank and pitch. Radius is generous early, tighter later.
export const RINGS = [
  { x: 0,    y: 205, z: 520,  r: 40 },
  { x: -130, y: 240, z: 1040, r: 38 },
  { x: 120,  y: 185, z: 1560, r: 36 },
  { x: 40,   y: 285, z: 2080, r: 35 },
  { x: -170, y: 215, z: 2600, r: 34 },
  { x: -40,  y: 160, z: 3120, r: 33 },
  { x: 160,  y: 255, z: 3640, r: 32 },
  { x: 30,   y: 190, z: 4180, r: 34 },
];

// The river meanders down the valley floor.
export function riverX(z) {
  return 95 * Math.sin(z * 0.00085) + 45 * Math.sin(z * 0.0021 + 1.7);
}

function smoothstep(a, b, v) {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// Deterministic ridge noise: layered sines, no tables to load.
function ridge(x, z) {
  return (
    Math.sin(x * 0.0042 + z * 0.0016) * 0.55 +
    Math.sin(x * 0.0013 - z * 0.0031 + 2.1) * 0.75 +
    Math.sin((x + z) * 0.0067) * 0.28 +
    Math.sin(z * 0.0009 - x * 0.0022 + 4.4) * 0.6
  );
}

// Ground height anywhere in the valley. Flat meadow near the river, walls
// rising to snow ridges on both sides, flattened again around the runway.
export function terrainHeight(x, z) {
  const wall = smoothstep(240, 980, Math.abs(x));
  let h = 34 + wall * wall * 430 + wall * ridge(x, z) * 95;
  h += smoothstep(150, 420, Math.abs(x)) * 26 * Math.sin(z * 0.004 + x * 0.01);
  // Carve the river channel.
  const dRiver = Math.abs(x - riverX(z));
  h -= 16 * Math.exp(-(dRiver * dRiver) / (2 * 46 * 46));
  // Gentle undulation on the valley floor so it never looks like a table.
  h += (1 - wall) * 7 * Math.sin(z * 0.0035 + x * 0.02);
  // Flatten the airfield plateau.
  const nearStrip =
    smoothstep(340, 130, Math.abs(x - RUNWAY.x)) *
    smoothstep(RUNWAY.z0 - 520, RUNWAY.z0 - 90, z) *
    (1 - smoothstep(RUNWAY.z1 + 60, RUNWAY.z1 + 480, z));
  return h * (1 - nearStrip) + RUNWAY.y * nearStrip;
}

// True when (x, z) is over the paved strip itself.
export function onRunway(x, z) {
  return Math.abs(x - RUNWAY.x) <= RUNWAY.halfWidth && z >= RUNWAY.z0 && z <= RUNWAY.z1;
}

// Small deterministic hash so trees/geese sit in the same place every frame.
export function hash2(a, b) {
  let n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

// Grade a landing from sink rate, speed, alignment and lateral offset.
// Returns { label, points, soft } — points feed the final score.
export function gradeLanding({ sink, speed, headingErr, offset }) {
  const soft = sink > -4.5 && speed < 62 && Math.abs(offset) < 13;
  let points = 400;
  points -= Math.max(0, (-sink - 1.5)) * 55;
  points -= Math.max(0, speed - 46) * 6;
  points -= Math.abs(headingErr) * 260;
  points -= Math.abs(offset) * 7;
  points = Math.max(60, Math.round(points));
  const label =
    points >= 360 ? 'Feather landing' :
    points >= 280 ? 'Smooth arrival' :
    points >= 190 ? 'Firm, but fair' :
    points >= 120 ? 'Heavy thump' : 'Any landing you walk away from…';
  return { label, points, soft };
}

// Final score: rings dominate, then landing quality, fuel kept and pace.
export function finalScore({ rings, landingPoints, fuel, seconds }) {
  const ringPoints = rings * 250;
  const fuelPoints = Math.round(Math.max(0, fuel) * 3);
  const timePoints = Math.max(0, Math.round(600 - seconds * 3));
  return {
    ringPoints,
    landingPoints,
    fuelPoints,
    timePoints,
    total: ringPoints + landingPoints + fuelPoints + timePoints,
  };
}
