// config.js — every tuning constant for Kestrel Skies in one place.
// Physics works in metres and seconds; the HUD converts to knots and feet
// because that is what a pilot reads.

export const WORLD = {
  length: 12400,          // metres of flyable valley, z from 0 to length
  halfWidth: 3400,        // terrain is generated out to +/- this in x
  viewDistance: 5200,     // metres ahead the renderer bothers with
  groundBase: 0,          // valley floor height
};

export const RUNWAY = {
  x: 0,                   // centred on the valley axis
  zStart: 10200,
  zEnd: 11800,
  width: 46,
  headingDeg: 0,
};

export const PLANE = {
  minSpeed: 19,           // m/s, idle throttle on the ground roll
  maxSpeed: 108,          // m/s at full throttle, level
  stallSpeed: 27,         // m/s; below this the wing stops holding the nose up
  accelLag: 0.55,         // how fast speed chases the throttle setting (per second)
  maxPitchDeg: 26,
  minPitchDeg: -30,
  maxRollDeg: 62,
  rollRateDeg: 130,       // deg per second at full stick
  pitchRateDeg: 62,
  startAltitude: 265,     // metres above the valley floor at spawn
  startSpeed: 46,         // m/s at spawn
  radius: 7,              // collision bubble around the airframe, metres
};

export const FUEL = {
  start: 100,
  drainAtFullThrottle: 0.45,   // units per second
  drainAtIdle: 0.12,
  ringRefill: 26,              // a gold fuel ring gives this back
  lowWarning: 22,
};

export const HULL = {
  start: 100,
  ringClipDamage: 14,
  grazeDamage: 22,
};

export const SCORE = {
  ringBase: 100,
  centreBonus: 150,       // scaled by how close to the ring centre you pass
  fuelRing: 40,
  guideRing: 50,
  landingBase: 400,
};

export const COLOURS = {
  // One art direction for every mission: warm light, deep teal shadows,
  // amber instruments. Missions restyle the sky, never the cockpit.
  skyTopDay: '#2e6fb7',
  skyHorizonDay: '#cfe8f5',
  skyTopDusk: '#2c3550',
  skyHorizonDusk: '#e8a06a',
  skyTopStorm: '#232a36',
  skyHorizonStorm: '#5d6d7e',
  sunDay: '#fff3c4',
  sunDusk: '#ffb36b',
  groundFar: '#7fae5a',
  groundNear: '#5d9440',
  instrument: '#ffb84d',
  instrumentDim: '#8a6a35',
  good: '#7ee787',
  warn: '#ffd54d',
  bad: '#ff6b5e',
};
