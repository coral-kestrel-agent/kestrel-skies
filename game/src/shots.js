// shots.js — deterministic screenshot scenes.
// The game reads ?shot=<name>&seed=<n> and poses itself: a composed,
// frozen frame of real gameplay (same world, same rings, same HUD) that
// the screenshot script captures. The four scenes are the ones named in
// shots.json at the repository root; playing normally never sees them.

export function readShotRequest() {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  if (!shot) return null;
  return { shot, seed: Number(params.get('seed') || 1) };
}

// Each scene: which mission, where the plane sits, what state the sortie
// is in. Positions are chosen against the missions' real ring layouts.
export const SHOT_SCENES = {
  chase: {
    mission: 'valley',
    plane: { x: 64, alt: 178, z: 3020, speed: 52, throttle: 0.62, roll: -0.1, pitch: 0.03, heading: 0.02, verticalSpeed: 1.1 },
    progress: { passed: 3, score: 1450, combo: 3, fuel: 78, hull: 100 },
    state: 'flying',
  },
  landing: {
    mission: 'landing',
    plane: { x: -6, alt: 54, z: 9560, speed: 33, throttle: 0.3, roll: 0.02, pitch: -0.06, heading: 0, verticalSpeed: -1.4 },
    progress: { passed: 4, score: 940, combo: 2, fuel: 63, hull: 100 },
    state: 'flying',
  },
  storm: {
    mission: 'storm',
    plane: { x: 150, alt: 262, z: 4280, speed: 55, throttle: 0.7, roll: 0.22, pitch: 0.02, heading: -0.05, verticalSpeed: -0.6 },
    progress: { passed: 5, score: 1980, combo: 2, fuel: 41, hull: 72 },
    state: 'flying',
    warning: 'CROSSWIND GUSTS',
  },
  complete: {
    mission: 'valley',
    plane: { x: 3, alt: 0, z: 10520, speed: 0, throttle: 0, roll: 0, pitch: 0, heading: 0, verticalSpeed: 0 },
    progress: { passed: 11, score: 3260, combo: 0, fuel: 34, hull: 88 },
    state: 'complete',
    result: {
      success: true,
      title: 'SORTIE COMPLETE',
      rows: [
        ['Rings threaded', '11 of 14', 1650],
        ['Centre bonuses', '', 610],
        ['Fuel rings', '2', 80],
        ['Landing at Kestrel Field', 'GREASED — 63 kt, gentle sink', 520],
        ['Fuel remaining bonus', '34%', 400],
      ],
      total: 3260,
      grade: 'A',
    },
  },
};
