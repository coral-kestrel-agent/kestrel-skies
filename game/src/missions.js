// missions.js — the three sorties of Kestrel Skies.
// Each mission is data plus a ring layout: a course of rings down the
// valley with a job to do at the end. Ring kinds: 'ring' scores,
// 'fuel' scores and refills the tank, 'guide' marks the landing path,
// 'drop' is the storm mission's supply gate over the ridge camp.

function ring(x, alt, z, r, kind = 'ring') {
  return { x, alt, z, r, kind, state: 'pending' };
}

// A sweeping course: rings alternate sides of the valley on a smooth
// curve so the pilot plans the turn instead of reacting to it.
function sweepCourse(seed, count, zStart, zStep, sway, altBase, altSway, r) {
  const rings = [];
  for (let i = 0; i < count; i++) {
    const t = i / Math.max(1, count - 1);
    const x = Math.sin(i * 1.35 + seed) * sway * (0.35 + 0.65 * t);
    const alt = altBase + Math.sin(i * 0.9 + seed * 2) * altSway + t * 40;
    rings.push(ring(Math.round(x), Math.round(alt), zStart + i * zStep, r));
  }
  return rings;
}

export const MISSIONS = [
  {
    id: 'valley',
    name: 'Valley Ring Run',
    theme: 'day',
    seed: 101,
    brief: 'Thread twelve rings down the valley, mind the gold fuel rings, then put her down at Kestrel Field.',
    goal: 'Thread the rings, then land',
    par: { rings: 9 },
    requireLanding: true,
    start: { x: 0, alt: 265, z: 120, speed: 46 },
    wind: { baseX: 1.5, gust: 1.2 },
    build() {
      const rings = sweepCourse(1, 12, 950, 665, 430, 165, 75, 27);
      rings.splice(4, 0, ring(120, 150, 3450, 20, 'fuel'));
      rings.splice(9, 0, ring(-160, 190, 6550, 20, 'fuel'));
      return rings.sort((a, b) => a.z - b.z);
    },
  },
  {
    id: 'landing',
    name: 'Short Field Landing',
    theme: 'dusk',
    seed: 202,
    brief: 'Evening at Kestrel Field. The guide rings walk you down the approach — fly them or ignore them, but land soft, slow and straight.',
    goal: 'Land gently on the runway',
    par: { rings: 0 },
    requireLanding: true,
    start: { x: -140, alt: 215, z: 6100, speed: 44 },
    wind: { baseX: -2.5, gust: 1.6 },
    build() {
      const rings = [];
      const guide = [
        [-90, 175, 7050], [-45, 138, 7850], [-15, 102, 8650],
        [0, 68, 9450], [0, 38, 10050],
      ];
      for (const [x, alt, z] of guide) rings.push(ring(x, alt, z, 30, 'guide'));
      rings.push(ring(420, 190, 7600, 24));       // optional bonus rings,
      rings.push(ring(-480, 230, 8800, 24));      // off the approach path
      return rings.sort((a, b) => a.z - b.z);
    },
  },
  {
    id: 'storm',
    name: 'Storm Ridge Rescue',
    theme: 'storm',
    seed: 303,
    brief: 'A weather front is sitting on the ridge and the camp at the head of the valley needs its supplies. Ten rings, gusting crosswind, one low drop gate. Bring her home.',
    goal: 'Rings, the drop, then land',
    par: { rings: 8 },
    requireLanding: true,
    start: { x: 0, alt: 300, z: 100, speed: 48 },
    wind: { baseX: 6.5, gust: 6.0 },
    build() {
      const rings = sweepCourse(4, 10, 900, 800, 640, 210, 95, 25);
      rings.splice(5, 0, ring(60, 170, 4900, 20, 'fuel'));
      rings.push(ring(-380, 62, 9620, 32, 'drop'));
      return rings.sort((a, b) => a.z - b.z);
    },
  },
];

export function missionById(id) {
  return MISSIONS.find((m) => m.id === id) || MISSIONS[0];
}
