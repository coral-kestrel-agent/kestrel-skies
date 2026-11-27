// random.js — a tiny seeded random number generator (mulberry32) plus the
// helpers built on it. The whole world is generated from one seed, so a
// mission flies the same every time and the screenshot scenes are exact.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Rng {
  constructor(seed) {
    this.next = mulberry32(seed);
  }

  float() {
    return this.next();
  }

  range(min, max) {
    return min + (max - min) * this.next();
  }

  int(min, max) {
    return Math.floor(this.range(min, max + 1));
  }

  pick(list) {
    return list[Math.floor(this.next() * list.length) % list.length];
  }

  chance(p) {
    return this.next() < p;
  }
}

// Smooth 1D value noise from the same generator family: hash the integer
// lattice, then ease between neighbours. Used for cloud shapes, gusting
// wind and terrain undulation so nothing ever pops.
export function noise1(seed, x) {
  const xi = Math.floor(x);
  const xf = x - xi;
  const a = hash01(seed, xi);
  const b = hash01(seed, xi + 1);
  const t = xf * xf * (3 - 2 * xf);
  return a + (b - a) * t;
}

function hash01(seed, n) {
  let h = (seed ^ Math.imul(n, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}
