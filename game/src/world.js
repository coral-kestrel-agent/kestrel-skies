// world.js — the valley of Kestrel Skies, generated from one seed.
// A patchwork of fields either side of a river, a village, tree lines,
// ridge mountains closing the horizon, and Kestrel Field's runway at the
// far end. Everything is plain data (quads, points, boxes) that render.js
// projects; nothing here knows about the canvas.

import { Rng, noise1 } from './random.js';
import { WORLD, RUNWAY } from './config.js';

const FIELD_PALETTES = {
  day: ['#79a94f', '#8fbc5e', '#c9b458', '#6f9f47', '#a8c46a', '#d9c26e', '#7fae5a', '#97b95c'],
  dusk: ['#6d8f4a', '#7da457', '#b39d4e', '#628542', '#93a95e', '#c2ab60', '#729950', '#86a355'],
  storm: ['#5c7a44', '#698a50', '#9c8a48', '#54703d', '#7d9757', '#a89455', '#63804a', '#759052'],
};

export class World {
  constructor(seed, theme) {
    const rng = new Rng(seed);
    this.theme = theme;
    this.fields = this.buildFields(rng, theme);
    this.river = this.buildRiver(rng);
    this.trees = this.buildTrees(rng);
    this.houses = this.buildHouses(rng);
    this.clouds = this.buildClouds(rng, theme);
    this.ridges = this.buildRidges(rng);
  }

  // Rectangular field patches on a loose grid, skipping the river bed and
  // the runway strip. Each patch is a flat quad at ground height.
  buildFields(rng, theme) {
    const palette = FIELD_PALETTES[theme] || FIELD_PALETTES.day;
    const fields = [];
    const cellW = 340;
    const cellD = 420;
    for (let gx = -10; gx < 10; gx++) {
      for (let gz = 0; gz < 30; gz++) {
        const x0 = gx * cellW + rng.range(-30, 30);
        const z0 = gz * cellD + rng.range(-40, 40);
        const x1 = x0 + cellW * rng.range(0.86, 1.05);
        const z1 = z0 + cellD * rng.range(0.86, 1.05);
        const cx = (x0 + x1) / 2;
        if (Math.abs(cx - riverX(z0)) < 150) continue;              // the river's bed
        if (Math.abs(cx) < 190 && z1 > RUNWAY.zStart - 500 && z0 < RUNWAY.zEnd + 400) continue;
        fields.push({ x0, z0, x1, z1, colour: rng.pick(palette), shade: rng.range(0.92, 1.08) });
      }
    }
    return fields;
  }

  // The river as a chain of quads following a gentle sine down the valley.
  buildRiver(rng) {
    const quads = [];
    const step = 260;
    for (let z = -200; z < WORLD.length + 400; z += step) {
      const xa = riverX(z) - 62;
      const xb = riverX(z) + 62;
      const xc = riverX(z + step) - 62;
      const xd = riverX(z + step) + 62;
      quads.push({ pts: [[xa, z], [xb, z], [xd, z + step], [xc, z + step]], wobble: rng.range(0, 6) });
    }
    return quads;
  }

  buildTrees(rng) {
    const trees = [];
    for (let i = 0; i < 620; i++) {
      const z = rng.range(-100, WORLD.length);
      let x = rng.range(-2900, 2900);
      if (Math.abs(x - riverX(z)) < 130) x += Math.sign(x || 1) * 220;  // not in the water
      if (Math.abs(x) < 150 && z > RUNWAY.zStart - 400 && z < RUNWAY.zEnd + 300) continue;
      trees.push({ x, z, h: rng.range(9, 17), tone: rng.range(0.8, 1.15) });
    }
    return trees;
  }

  buildHouses(rng) {
    const houses = [];
    // A village clustered west of the river around z 4200, a smaller one east.
    const clusters = [
      { cx: -620, cz: 4300, n: 26, spread: 260 },
      { cx: 540, cz: 7600, n: 14, spread: 190 },
      { cx: -380, cz: 9500, n: 9, spread: 150 },
    ];
    const walls = ['#e8dcc4', '#d9c9a8', '#efe6d0', '#cdbb96'];
    const roofs = ['#a34d38', '#8c4232', '#b85c40', '#76422e'];
    for (const c of clusters) {
      for (let i = 0; i < c.n; i++) {
        houses.push({
          x: c.cx + rng.range(-c.spread, c.spread),
          z: c.cz + rng.range(-c.spread, c.spread),
          w: rng.range(14, 24),
          h: rng.range(7, 12),
          wall: rng.pick(walls),
          roof: rng.pick(roofs),
          rot: rng.range(-0.4, 0.4),
        });
      }
    }
    // The airfield buildings beside the runway: hangars and a tower.
    houses.push({ x: -120, z: 10550, w: 60, h: 16, wall: '#b9c0c4', roof: '#5d6d7e', rot: 0 });
    houses.push({ x: -150, z: 10740, w: 44, h: 13, wall: '#c8cdd0', roof: '#6b7a89', rot: 0 });
    houses.push({ x: 110, z: 10620, w: 12, h: 30, wall: '#e8e4da', roof: '#a34d38', rot: 0, tower: true });
    return houses;
  }

  buildClouds(rng, theme) {
    const clouds = [];
    const n = theme === 'storm' ? 90 : 46;
    for (let i = 0; i < n; i++) {
      clouds.push({
        x: rng.range(-4200, 4200),
        z: rng.range(-600, WORLD.length + 800),
        alt: rng.range(390, 700),
        r: rng.range(85, 250),
        tone: rng.range(0.85, 1.05),
        dark: theme === 'storm' ? rng.range(0.5, 0.9) : 0,
      });
    }
    return clouds;
  }

  // Two ridge lines (west and east) and the far wall at the valley's head,
  // each a polyline of peaks in world space.
  buildRidges(rng) {
    const make = (side) => {
      const pts = [];
      for (let z = -800; z <= WORLD.length + 1200; z += 700) {
        pts.push({ x: side * rng.range(2650, 3300), z, h: rng.range(420, 780) });
      }
      return pts;
    };
    const head = [];
    for (let x = -3400; x <= 3400; x += 620) {
      head.push({ x, z: WORLD.length + rng.range(500, 1100), h: rng.range(500, 860) });
    }
    return { west: make(-1), east: make(1), head };
  }

  // Ground height at a point: flat valley floor, rising into foothills
  // toward the ridges, with a carved pass on the storm route.
  heightAt(x, z) {
    const ax = Math.abs(x);
    let h = 0;
    if (ax > 1500) h += (ax - 1500) * 0.16;
    if (ax > 2400) h += (ax - 2400) * 0.35;
    h += noise1(77, z * 0.001 + ax * 0.0004) * 14 * Math.min(1, ax / 1200);
    // The runway bench is graded flat.
    if (Math.abs(x) < 260 && z > RUNWAY.zStart - 700 && z < RUNWAY.zEnd + 700) return 0;
    return Math.max(0, h);
  }
}

// The river's centreline, shared by generation and height checks.
export function riverX(z) {
  return Math.sin(z * 0.00045) * 620 + Math.sin(z * 0.0013) * 140;
}
