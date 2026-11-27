// render.js — the chase camera and everything it sees.
// A hand-rolled perspective projection (no library): world points are
// rotated into the plane's frame, divided by their forward distance and
// drawn far to near — sky, ridges, patchwork fields, the river, the
// runway, trees and houses, then the rings, then the Kestrel itself.
// Distance fog blends everything toward the horizon colour so the three
// mission skies (day, dusk, storm) each read as one place.

import { WORLD, RUNWAY, COLOURS } from './config.js';
import { drawPlane } from './aircraft.js';

export const SKIES = {
  day: {
    top: COLOURS.skyTopDay, horizon: COLOURS.skyHorizonDay, fog: '#cfe8f5',
    sun: COLOURS.sunDay, sunX: 0.72, sunY: 0.16, cloud: '#ffffff', cloudShade: '#c9d9e4',
    ground: '#6da34e', ambient: 1,
  },
  dusk: {
    top: COLOURS.skyTopDusk, horizon: COLOURS.skyHorizonDusk, fog: '#e0a878',
    sun: COLOURS.sunDusk, sunX: 0.24, sunY: 0.13, cloud: '#f7d3ac', cloudShade: '#c99b78',
    ground: '#5f8143', ambient: 0.82,
  },
  storm: {
    top: COLOURS.skyTopStorm, horizon: COLOURS.skyHorizonStorm, fog: '#5d6d7e',
    sun: '#9fb2c4', sunX: 0.6, sunY: 0.1, cloud: '#77879a', cloudShade: '#39434f',
    ground: '#55703f', ambient: 0.66,
  },
};

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.w = canvas.width;
    this.h = canvas.height;
  }

  resize(w, h) {
    this.canvas.width = w;
    this.canvas.height = h;
    this.w = w;
    this.h = h;
  }

  // Camera: 44 m behind the tail, 12 m above the plane, looking along the
  // heading. Everything projects through project() into screen space.
  draw(view) {
    const { world, plane, rings, particles, time } = view;
    const ctx = this.ctx;
    const { w, h } = this;
    const sky = SKIES[world.theme] || SKIES.day;
    this.sky = sky;

    const fx = Math.sin(plane.heading);
    const fz = Math.cos(plane.heading);
    this.cam = {
      x: plane.x - fx * 44,
      z: plane.z - fz * 44,
      alt: plane.alt + 12.5,
      fx, fz,
      rx: fz, rz: -fx, // right vector
    };
    this.focal = h * 1.02;
    this.horizonY = h * 0.44 + Math.sin(plane.pitch) * h * 0.42;
    this.cx = w / 2;
    this.shakeX = plane.shake > 0 ? (Math.sin(time * 91) * plane.shake * 7) : 0;
    this.shakeY = plane.shake > 0 ? (Math.cos(time * 83) * plane.shake * 5) : 0;

    ctx.save();
    ctx.translate(this.shakeX, this.shakeY);
    // The world rolls gently against the bank; the plane rolls further.
    ctx.translate(this.cx, this.horizonY);
    ctx.rotate(-plane.roll * 0.38);
    ctx.translate(-this.cx, -this.horizonY);

    this.drawSky(sky, time);
    this.drawRidges(world, sky);
    this.drawGroundBase(sky);
    this.drawFields(world, sky);
    this.drawRiver(world, sky);
    this.drawRunway(sky, time);
    this.drawProps(world, sky);
    this.drawRings(rings, time);
    this.drawClouds(world, sky);
    if (world.theme === 'storm') this.drawRain(time);
    ctx.restore();

    this.drawPlaneShadow(world, plane);
    const sway = -plane.roll * 60 + Math.sin(plane.heading * 0) * 0;
    drawPlane(ctx, this.cx + sway + this.shakeX, h * 0.665 + this.shakeY, 1.5, plane, view.planeOpts || {});
    if (particles) this.drawParticles(particles);
  }

  project(x, alt, z) {
    const dx = x - this.cam.x;
    const dz = z - this.cam.z;
    const fwd = dx * this.cam.fx + dz * this.cam.fz;
    if (fwd < 3) return null;
    const right = dx * this.cam.rx + dz * this.cam.rz;
    const s = this.focal / fwd;
    return {
      x: this.cx + right * s,
      y: this.horizonY + (this.cam.alt - alt) * s,
      s,
      fwd,
    };
  }

  drawSky(sky, time) {
    const { ctx, w, h } = this;
    const g = ctx.createLinearGradient(0, 0, 0, this.horizonY * 1.25);
    g.addColorStop(0, sky.top);
    g.addColorStop(1, sky.horizon);
    ctx.fillStyle = g;
    ctx.fillRect(-80, -80, w + 160, this.horizonY * 1.25 + 80);

    // Sun: a disc with a soft halo, fixed in the sky's own frame.
    const sx = sky.sunX * w;
    const sy = sky.sunY * h;
    const halo = ctx.createRadialGradient(sx, sy, 4, sx, sy, 150);
    halo.addColorStop(0, hexA(sky.sun, 0.85));
    halo.addColorStop(0.25, hexA(sky.sun, 0.28));
    halo.addColorStop(1, hexA(sky.sun, 0));
    ctx.fillStyle = halo;
    ctx.fillRect(sx - 160, sy - 160, 320, 320);
    ctx.fillStyle = sky.sun;
    ctx.beginPath();
    ctx.arc(sx, sy, this.h * 0.028, 0, Math.PI * 2);
    ctx.fill();
  }

  drawGroundBase(sky) {
    const { ctx, w, h } = this;
    const g = ctx.createLinearGradient(0, this.horizonY, 0, h);
    g.addColorStop(0, mix(sky.ground, sky.fog, 0.55));
    g.addColorStop(1, shade(sky.ground, 0.92));
    ctx.fillStyle = g;
    ctx.fillRect(-120, this.horizonY, w + 240, h - this.horizonY + 120);
  }

  drawRidges(world, sky) {
    const { ctx } = this;
    const drawLine = (pts, fill) => {
      const screen = [];
      for (const p of pts) {
        const pr = this.project(p.x, p.h, p.z);
        if (pr) screen.push(pr);
      }
      if (screen.length < 2) return;
      ctx.beginPath();
      ctx.moveTo(screen[0].x, this.horizonY + 4);
      for (const p of screen) ctx.lineTo(p.x, p.y);
      ctx.lineTo(screen[screen.length - 1].x, this.horizonY + 4);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      // Snow-dusted crests on the highest line.
      ctx.beginPath();
      for (let i = 0; i < screen.length; i++) {
        const p = screen[i];
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    };
    drawLine(world.ridges.head, mix('#5d7a52', sky.fog, 0.45));
    drawLine(world.ridges.west, mix('#54704a', sky.fog, 0.4));
    drawLine(world.ridges.east, mix('#54704a', sky.fog, 0.4));
  }

  drawFields(world, sky) {
    const { ctx } = this;
    for (const f of world.fields) {
      const dz = f.z0 - this.cam.z;
      if (dz < -500 || dz > WORLD.viewDistance + 600) continue;
      const corners = [
        this.project(f.x0, 0, f.z0), this.project(f.x1, 0, f.z0),
        this.project(f.x1, 0, f.z1), this.project(f.x0, 0, f.z1),
      ];
      if (corners.some((c) => !c)) continue;
      const fogF = clamp(corners[0].fwd / WORLD.viewDistance, 0, 1) * 0.6;
      ctx.beginPath();
      ctx.moveTo(corners[0].x, corners[0].y);
      for (let i = 1; i < 4; i++) ctx.lineTo(corners[i].x, corners[i].y);
      ctx.closePath();
      ctx.fillStyle = mix(shade(f.colour, f.shade * sky.ambient + 0.18), sky.fog, fogF);
      ctx.fill();
    }
  }

  drawRiver(world, sky) {
    const { ctx } = this;
    for (const q of world.river) {
      const pts = q.pts.map(([x, z]) => this.project(x, 0, z));
      if (pts.some((p) => !p)) continue;
      const fogF = clamp(pts[0].fwd / WORLD.viewDistance, 0, 1) * 0.55;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath();
      ctx.fillStyle = mix(mix('#3f7fa6', '#7db8d6', 0.25), sky.fog, fogF);
      ctx.fill();
    }
  }

  drawRunway(sky, time) {
    const { ctx } = this;
    const hw = RUNWAY.width / 2;

    // Apron and taxiway first (they sit beside the strip's west edge).
    this.groundQuad(-185, RUNWAY.zStart + 260, -52, RUNWAY.zStart + 700, '#4a4f55');
    this.groundQuad(-52, RUNWAY.zStart + 430, -hw, RUNWAY.zStart + 510, '#43484e');

    // The strip itself in 100 m slices, so it still draws when the near
    // end is behind the camera (parked on it, or on short final).
    for (let z = RUNWAY.zStart; z < RUNWAY.zEnd; z += 100) {
      this.groundQuad(RUNWAY.x - hw, z, RUNWAY.x + hw, z + 100, '#3d4147');
    }

    // Centreline dashes and threshold piano keys.
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (let z = RUNWAY.zStart + 90; z < RUNWAY.zEnd - 60; z += 130) {
      const a = this.project(RUNWAY.x, 0, z);
      const b = this.project(RUNWAY.x, 0, z + 55);
      if (a && b) ctx.fillRect(a.x - Math.max(0.7, a.s * 0.35), b.y, Math.max(1.4, a.s * 0.7), a.y - b.y);
    }
    for (let i = -3; i <= 3; i++) {
      if (i === 0) continue;
      const a = this.project(RUNWAY.x + i * 5.6, 0, RUNWAY.zStart + 26);
      const b = this.project(RUNWAY.x + i * 5.6, 0, RUNWAY.zStart + 4);
      if (a && b) ctx.fillRect(a.x - Math.max(0.6, a.s * 0.8), b.y, Math.max(1.2, a.s * 1.6), a.y - b.y);
    }
    // Edge lines from wherever the camera can see to the far end.
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    for (const side of [-1, 1]) {
      const a = this.project(RUNWAY.x + side * hw, 0, Math.max(RUNWAY.zStart, this.cam.z + 30));
      const b = this.project(RUNWAY.x + side * hw, 0, RUNWAY.zEnd);
      if (a && b) {
        ctx.lineWidth = Math.max(1, a.s * 0.5);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
    // Edge lights, blinking in pairs down the strip.
    const blink = Math.sin(time * 2.4) > -0.2;
    for (let z = RUNWAY.zStart; z <= RUNWAY.zEnd; z += 160) {
      for (const side of [-1, 1]) {
        const p = this.project(RUNWAY.x + side * (hw + 3), 1, z);
        if (!p) continue;
        ctx.fillStyle = blink ? '#ffe9a8' : '#c9a959';
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.min(7, Math.max(1, p.s * 1.1)), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // PAPI lights at the near threshold: two white, two red when on slope.
    const papi = [[-1, '#ffffff'], [-0.6, '#ffffff'], [0.6, '#ff5040'], [1, '#ff5040']];
    for (const [off, colour] of papi) {
      const p = this.project(RUNWAY.x - hw - 8 + off * 4, 1.2, RUNWAY.zStart - 12);
      if (!p) continue;
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.min(8, Math.max(1.1, p.s * 1.3)), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // One flat ground quad between two x edges and two z edges.
  groundQuad(x0, z0, x1, z1, colour) {
    const { ctx } = this;
    const corners = [
      this.project(x0, 0, z0), this.project(x1, 0, z0),
      this.project(x1, 0, z1), this.project(x0, 0, z1),
    ];
    if (corners.some((c) => !c)) return;
    ctx.beginPath();
    ctx.moveTo(corners[0].x, corners[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(corners[i].x, corners[i].y);
    ctx.closePath();
    ctx.fillStyle = colour;
    ctx.fill();
  }

  drawProps(world, sky) {
    const { ctx } = this;
    const items = [];
    for (const t of world.trees) items.push({ kind: 'tree', x: t.x, z: t.z, o: t });
    for (const hs of world.houses) items.push({ kind: 'house', x: hs.x, z: hs.z, o: hs });
    const projected = [];
    for (const it of items) {
      const p = this.project(it.x, 0, it.z);
      if (p && p.fwd < WORLD.viewDistance) projected.push({ ...it, p });
    }
    projected.sort((a, b) => b.p.fwd - a.p.fwd);
    for (const it of projected) {
      if (it.kind === 'tree') this.drawTree(it.p, it.o, sky);
      else this.drawHouse(it.p, it.o, sky);
    }
  }

  drawTree(p, t, sky) {
    const { ctx } = this;
    const hgt = t.h * p.s;
    if (hgt < 1.6) return;
    const fogF = clamp(p.fwd / WORLD.viewDistance, 0, 1) * 0.5;
    ctx.fillStyle = mix('#5a4632', sky.fog, fogF);
    ctx.fillRect(p.x - Math.max(0.5, hgt * 0.03), p.y - hgt * 0.3, Math.max(1, hgt * 0.06), hgt * 0.3);
    const green = mix(shade('#2f6b2f', t.tone), sky.fog, fogF);
    ctx.fillStyle = green;
    for (let i = 0; i < 3; i++) {
      const wdt = hgt * (0.62 - i * 0.15);
      const yBase = p.y - hgt * (0.24 + i * 0.24);
      ctx.beginPath();
      ctx.moveTo(p.x - wdt / 2, yBase);
      ctx.lineTo(p.x + wdt / 2, yBase);
      ctx.lineTo(p.x, yBase - hgt * 0.42);
      ctx.closePath();
      ctx.fill();
    }
  }

  drawHouse(p, hs, sky) {
    const { ctx } = this;
    const wpx = hs.w * p.s;
    const hpx = hs.h * p.s;
    if (wpx < 2) return;
    const fogF = clamp(p.fwd / WORLD.viewDistance, 0, 1) * 0.5;
    ctx.fillStyle = mix(hs.wall, sky.fog, fogF);
    ctx.fillRect(p.x - wpx / 2, p.y - hpx, wpx, hpx);
    ctx.fillStyle = mix(hs.roof, sky.fog, fogF);
    ctx.beginPath();
    ctx.moveTo(p.x - wpx * 0.58, p.y - hpx);
    ctx.lineTo(p.x + wpx * 0.58, p.y - hpx);
    ctx.lineTo(p.x, p.y - hpx * 1.45);
    ctx.closePath();
    ctx.fill();
    if (hs.tower) {
      ctx.fillStyle = 'rgba(160,220,245,0.9)';
      ctx.fillRect(p.x - wpx * 0.42, p.y - hpx * 1.32, wpx * 0.84, hpx * 0.2);
    }
    // One lit window sells the scale.
    ctx.fillStyle = 'rgba(255,196,90,0.95)';
    ctx.fillRect(p.x - wpx * 0.12, p.y - hpx * 0.55, Math.max(1, wpx * 0.14), Math.max(1, hpx * 0.2));
  }

  drawRings(rings, time) {
    const { ctx } = this;
    const sorted = [...rings].sort((a, b) => b.z - a.z);
    for (const ring of sorted) {
      const p = this.project(ring.x, ring.alt, ring.z);
      if (!p || p.fwd > WORLD.viewDistance) continue;
      const rx = ring.r * p.s;
      if (rx < 2) continue;
      const style = RING_STYLES[ring.kind] || RING_STYLES.ring;
      let colour = style.colour;
      let alpha = 0.95;
      if (ring.state === 'passed') { colour = '#69e58a'; alpha = 0.55; }
      if (ring.state === 'missed') { colour = '#ff6b5e'; alpha = 0.4; }
      if (ring.state === 'clipped') { colour = '#ffa94d'; alpha = 0.6; }
      const pulse = ring.state === 'pending' && ring.next ? 1 + Math.sin(time * 5) * 0.05 : 1;

      ctx.save();
      ctx.globalAlpha = alpha;
      // Glow pass, then the torus itself: a bright rim with a darker core.
      ctx.strokeStyle = colour;
      ctx.lineWidth = Math.max(2.2, rx * 0.16) * pulse;
      ctx.shadowColor = colour;
      ctx.shadowBlur = ring.state === 'pending' ? Math.min(26, rx * 0.5) : 0;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, rx * pulse, rx * 0.94 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = Math.max(1, rx * 0.045);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, rx * pulse, rx * 0.94 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
      // A whisper of fill so the gate reads as a place, not a line.
      ctx.fillStyle = hexA(colour, 0.10);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, rx * pulse, rx * 0.94 * pulse, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  drawClouds(world, sky) {
    const { ctx } = this;
    const sorted = [...world.clouds].sort((a, b) => b.z - a.z);
    for (const c of sorted) {
      const p = this.project(c.x, c.alt, c.z);
      if (!p) continue;
      const r = c.r * p.s;
      if (r < 6 || r > this.w * 1.4) continue;
      const base = c.dark ? mix(sky.cloudShade, '#20262e', c.dark * 0.6) : sky.cloud;
      const shadeC = c.dark ? sky.cloudShade : sky.cloudShade;
      const lit = c.dark ? base : mix(sky.cloud, '#ffffff', 0.5);
      // A cloud is a cluster of puffs: a shaded belly, a body, and one
      // sunlit dome on top, so it reads as volume instead of a disc.
      ctx.save();
      ctx.globalAlpha = 0.9;
      const puffs = [
        [-0.5, 0.16, 0.58, shadeC], [0.52, 0.18, 0.6, shadeC], [0.05, 0.22, 0.78, shadeC],
        [-0.34, 0.02, 0.62, base], [0.36, 0.04, 0.66, base], [0, -0.02, 0.8, base],
        [-0.12, -0.22, 0.5, lit], [0.22, -0.16, 0.42, lit],
      ];
      for (const [ox, oy, orr, col] of puffs) {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.ellipse(p.x + ox * r, p.y + oy * r * 0.55, r * orr, r * orr * 0.52, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  drawRain(time) {
    const { ctx, w, h } = this;
    ctx.save();
    ctx.strokeStyle = 'rgba(200,220,240,0.35)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (let i = 0; i < 110; i++) {
      const x = ((i * 173.3 + time * 620) % (w + 60)) - 30;
      const y = ((i * 271.7 + time * 980) % (h + 40)) - 20;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 5, y + 17);
    }
    ctx.stroke();
    ctx.restore();
  }

  drawPlaneShadow(world, plane) {
    const groundAlt = world.heightAt(plane.x, plane.z);
    const p = this.project(plane.x, groundAlt, plane.z);
    if (!p) return;
    const heightAbove = plane.alt - groundAlt;
    const a = clamp(0.4 - heightAbove * 0.0011, 0.04, 0.4);
    const r = clamp(30 * p.s * 0.5, 2, 60);
    this.ctx.fillStyle = `rgba(20,30,16,${a})`;
    this.ctx.beginPath();
    this.ctx.ellipse(p.x, p.y, r, r * 0.32, 0, 0, Math.PI * 2);
    this.ctx.fill();
  }

  drawParticles(particles) {
    const { ctx } = this;
    for (const pt of particles) {
      const p = this.project(pt.x, pt.alt, pt.z);
      if (!p) continue;
      ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.fillStyle = pt.colour;
      const r = Math.max(1, pt.size * p.s * 0.4);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

const RING_STYLES = {
  ring: { colour: '#39d0ff' },
  fuel: { colour: '#ffc93c' },
  guide: { colour: '#69e58a' },
  drop: { colour: '#ff9f43' },
};

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// Colour helpers: hex strings in, hex/rgba strings out.
export function shade(hex, f) {
  const [r, g, b] = rgb(hex);
  return `rgb(${Math.round(clamp(r * f, 0, 255))},${Math.round(clamp(g * f, 0, 255))},${Math.round(clamp(b * f, 0, 255))})`;
}

export function mix(hexA, hexB, t) {
  const a = rgb(hexA);
  const b = rgb(hexB);
  return `rgb(${Math.round(a[0] + (b[0] - a[0]) * t)},${Math.round(a[1] + (b[1] - a[1]) * t)},${Math.round(a[2] + (b[2] - a[2]) * t)})`;
}

export function hexA(hex, alpha) {
  const [r, g, b] = rgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

function rgb(hex) {
  if (hex.startsWith('rgb')) {
    return hex.match(/\d+/g).slice(0, 3).map(Number);
  }
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
