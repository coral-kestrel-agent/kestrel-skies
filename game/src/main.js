// main.js — Kestrel Skies: the game loop and the sortie itself.
// States: menu (pick a mission over a living valley), flying, paused,
// complete (debrief), crashed. This file owns scoring, ring judging,
// fuel and hull, landings and crashes; the modules it imports own the
// world, the aeroplane, the camera, the instruments and the sound.

import { Input } from './input.js';
import { Sound } from './audio.js';
import { World } from './world.js';
import { Plane } from './aircraft.js';
import { Renderer } from './render.js';
import { drawHud, panel, wrapText, clamp } from './hud.js';
import { MISSIONS, missionById } from './missions.js';
import { readShotRequest, SHOT_SCENES } from './shots.js';
import { noise1 } from './random.js';
import { WORLD, RUNWAY, FUEL, HULL, SCORE } from './config.js';

const canvas = document.getElementById('game');
const renderer = new Renderer(canvas);
const input = new Input(canvas);
const sound = new Sound();

let W = 1280;
let H = 800;

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  W = Math.floor(window.innerWidth * dpr);
  H = Math.floor(window.innerHeight * dpr);
  renderer.resize(W, H);
}
window.addEventListener('resize', resize);
resize();

// A click anywhere wakes the sound; on the menu it also picks the card
// under the pointer and flies it. Card geometry mirrors drawMenu().
canvas.addEventListener('click', (e) => {
  sound.unlock();
  if (game.state !== 'menu') return;
  const r = canvas.getBoundingClientRect();
  const px = (e.clientX - r.left) * (W / r.width);
  const py = (e.clientY - r.top) * (H / r.height);
  const cardW = Math.min(360, W * 0.28);
  const cardH = H * 0.30;
  const gap = 22;
  const x0 = (W - (cardW * 3 + gap * 2)) / 2;
  const y0 = H * 0.40;
  if (py < y0 || py > y0 + cardH) return;
  const idx = Math.floor((px - x0) / (cardW + gap));
  if (idx >= 0 && idx < MISSIONS.length && px - x0 - idx * (cardW + gap) <= cardW) {
    game.menuIndex = idx;
    startMission(MISSIONS[idx]);
  }
});

const game = {
  state: 'menu',
  menuIndex: 0,
  mission: MISSIONS[0],
  world: null,
  plane: null,
  rings: [],
  particles: [],
  score: 0,
  combo: 0,
  ringsPassed: 0,
  ringsScored: 0,     // rings that count toward the mission par
  fuel: FUEL.start,
  hull: HULL.start,
  time: 0,
  missionTime: 0,
  message: null,
  result: null,
  crashReason: '',
  muted: false,
  shotMode: false,
};

function startMission(mission) {
  game.mission = mission;
  game.world = new World(mission.seed, mission.theme);
  game.rings = mission.build();
  game.plane = new Plane(mission.start);
  game.particles = [];
  game.score = 0;
  game.combo = 0;
  game.ringsPassed = 0;
  game.ringsScored = 0;
  game.fuel = FUEL.start;
  game.hull = HULL.start;
  game.missionTime = 0;
  game.message = { text: mission.name.toUpperCase(), colour: '#ffffff', life: 2.4 };
  game.result = null;
  game.state = 'flying';
}

// The menu idles over the selected mission's valley: a slow camera flight
// with the plane wandering the course, so the title screen is the game.
const menuPlane = new Plane({ x: 0, alt: 240, z: 0, speed: 42 });
let menuWorld = null;
let menuTheme = '';

function ensureMenuWorld() {
  const m = MISSIONS[game.menuIndex];
  if (menuTheme !== m.theme) {
    menuWorld = new World(m.seed + 7, m.theme);
    menuTheme = m.theme;
  }
}

function updateMenu(dt) {
  ensureMenuWorld();
  menuPlane.z += menuPlane.speed * dt;
  menuPlane.x = Math.sin(menuPlane.z * 0.0006) * 320;
  menuPlane.alt = 235 + Math.sin(menuPlane.z * 0.0009) * 45;
  menuPlane.roll = Math.sin(menuPlane.z * 0.0006 + 1.2) * 0.18;
  menuPlane.propPhase += dt * 20;
  if (menuPlane.z > WORLD.length - 1500) menuPlane.z = 0;

  if (input.wasPressed('ArrowUp')) game.menuIndex = (game.menuIndex + MISSIONS.length - 1) % MISSIONS.length;
  if (input.wasPressed('ArrowDown')) game.menuIndex = (game.menuIndex + 1) % MISSIONS.length;
  if (input.wasPressed('Digit1')) game.menuIndex = 0;
  if (input.wasPressed('Digit2')) game.menuIndex = 1;
  if (input.wasPressed('Digit3')) game.menuIndex = 2;
  if (input.wasPressed('Enter')) {
    sound.unlock();
    startMission(MISSIONS[game.menuIndex]);
  }
}

function windAt(t) {
  const m = game.mission;
  const gust = noise1(m.seed, t * 0.16) * 2 - 1;
  const gustZ = noise1(m.seed + 40, t * 0.11) * 2 - 1;
  const up = m.theme === 'storm' ? (noise1(m.seed + 80, t * 0.5) * 2 - 1) * 2.4 : (noise1(m.seed + 80, t * 0.3) * 2 - 1) * 0.5;
  return {
    x: m.wind.baseX + gust * m.wind.gust,
    z: gustZ * m.wind.gust * 0.4,
    up,
    gustLevel: Math.abs(gust),
  };
}

function updateFlying(dt) {
  const plane = game.plane;
  const wind = windAt(game.missionTime);
  game.missionTime += dt;

  // Mouse-wheel throttle steps land here, once.
  if (input.throttleTrim !== 0) {
    plane.throttle = clamp(plane.throttle + input.throttleTrim, 0, 1);
    input.throttleTrim = 0;
  }
  const starved = game.fuel <= 0;
  const prevZ = plane.z;
  const prevAlt = plane.alt;
  plane.update(dt, input.stick(), starved ? 0 : input.throttleAxis(), input.airbrake(), wind);
  if (starved) plane.throttle = Math.max(0, plane.throttle - dt * 0.4);

  // Fuel burns with the throttle; the estimate feeds the HUD warning.
  const drain = FUEL.drainAtIdle + plane.throttle * (FUEL.drainAtFullThrottle - FUEL.drainAtIdle);
  game.fuel = Math.max(0, game.fuel - drain * dt);

  judgeRings(prevZ, prevAlt);
  updateParticles(dt);
  if (game.message) {
    game.message.life -= dt;
    if (game.message.life <= 0) game.message = null;
  }

  // Ground contact: a landing, a field arrival, or a crash.
  const ground = game.world.heightAt(plane.x, plane.z);
  if (plane.alt <= ground + 2.1) {
    plane.alt = ground + 2.1;
    resolveGroundContact(ground);
    return;
  }
  if (game.hull <= 0) {
    crash('The airframe gave up — too much damage.');
    return;
  }
  // Flew the whole valley without landing: the sortie is over either way.
  if (plane.z > WORLD.length + 500) {
    finishSortie(false, 'You overflew Kestrel Field and ran out of valley.');
  }

  sound.update({ throttle: plane.throttle, speed: plane.speed, flying: true });
}

function judgeRings(prevZ, prevAlt) {
  const plane = game.plane;
  for (const ring of game.rings) {
    if (ring.state !== 'pending') continue;
    if (prevZ < ring.z && plane.z >= ring.z) {
      // Where the flight path pierced the ring's plane.
      const t = (ring.z - prevZ) / Math.max(0.001, plane.z - prevZ);
      const px = plane.x; // lateral drift inside one frame is negligible
      const pAlt = prevAlt + (plane.alt - prevAlt) * t;
      const dist = Math.hypot(px - ring.x, pAlt - ring.alt);
      if (dist <= ring.r) {
        passRing(ring, dist);
      } else if (dist <= ring.r + 9) {
        clipRing(ring);
      } else {
        missRing(ring);
      }
    } else if (ring.z < plane.z - 90 && (ring.kind === 'ring' || ring.kind === 'drop')) {
      ring.state = 'missed';
      game.combo = 0;
    }
    // Mark the next gate for the HUD cue and the render pulse.
    ring.next = false;
  }
  const next = game.rings.find((r) => r.state === 'pending' && r.z > plane.z - 20);
  if (next) next.next = true;
}

function passRing(ring, dist) {
  const plane = game.plane;
  ring.state = 'passed';
  game.ringsPassed += 1;
  const centre = 1 - dist / ring.r;
  if (ring.kind === 'fuel') {
    game.fuel = Math.min(100, game.fuel + FUEL.ringRefill);
    game.score += SCORE.fuelRing;
    setMessage('FUEL +26', '#ffc93c');
    sound.fuelChime();
  } else if (ring.kind === 'guide') {
    game.score += SCORE.guideRing;
    setMessage('ON THE APPROACH', '#69e58a');
    sound.ringChime(centre);
  } else if (ring.kind === 'drop') {
    game.score += 350;
    setMessage('SUPPLIES AWAY! +350', '#ff9f43');
    sound.ringChime(1);
  } else {
    game.combo += 1;
    game.ringsScored += 1;
    const gained = Math.round((SCORE.ringBase + SCORE.centreBonus * centre) * (1 + (game.combo - 1) * 0.12));
    game.score += gained;
    setMessage(centre > 0.75 ? `DEAD CENTRE +${gained}` : `RING +${gained}`, '#7ee787');
    sound.ringChime(centre);
  }
  burst(ring.x, ring.alt, ring.z, ring.kind === 'fuel' ? '#ffc93c' : '#39d0ff');
  void plane;
}

function clipRing(ring) {
  ring.state = 'clipped';
  game.combo = 0;
  game.hull = Math.max(0, game.hull - HULL.ringClipDamage);
  game.plane.shake = 0.8;
  setMessage('CLIPPED THE RING — HULL DAMAGED', '#ffa94d');
  sound.thunk();
  burst(ring.x, ring.alt, ring.z, '#ffa94d', 16);
}

function missRing(ring) {
  if (ring.kind === 'ring' || ring.kind === 'drop') {
    ring.state = 'missed';
    game.combo = 0;
    setMessage('MISSED', 'rgba(255,107,94,0.9)');
  } else {
    ring.state = 'missed';
  }
}

function resolveGroundContact(ground) {
  const plane = game.plane;
  const onRunway = Math.abs(plane.x - RUNWAY.x) <= RUNWAY.width / 2 + 4
    && plane.z >= RUNWAY.zStart - 30 && plane.z <= RUNWAY.zEnd;
  const sink = plane.verticalSpeed;
  const kt = plane.speedKt();

  if (onRunway) {
    const headingErr = Math.min(plane.headingDeg(), 360 - plane.headingDeg());
    if (kt > 98 || sink < -4.2 || headingErr > 14) {
      crash(`The landing broke her: ${Math.round(kt)} kt, sink ${Math.abs(sink).toFixed(1)} m/s, ${Math.round(headingErr)}° off the centreline.`);
      return;
    }
    // A real touchdown: graded on softness, speed and straightness.
    const softBonus = Math.round(clamp(1 - Math.abs(sink + 1.1) / 2.6, 0, 1) * 220);
    const speedBonus = Math.round(clamp(1 - Math.abs(kt - 64) / 42, 0, 1) * 180);
    const straightBonus = Math.round(clamp(1 - headingErr / 14, 0, 1) * 120);
    const landingScore = SCORE.landingBase + softBonus + speedBonus + straightBonus;
    game.score += landingScore;
    const grade = sink > -1.6 ? 'GREASED' : sink > -2.8 ? 'FIRM' : 'HARD';
    sound.touchdown();
    burst(plane.x, plane.alt, plane.z, '#e8e4da', 20);
    finishSortie(true, `Touchdown: ${grade} — ${Math.round(kt)} kt, sink ${Math.abs(sink).toFixed(1)} m/s. +${landingScore}`);
    return;
  }

  // Off-field: only a gentle, slow arrival walks away from it.
  if (sink > -2.1 && kt < 62 && ground < 30) {
    game.score += 120;
    finishSortie(true, 'A rough field landing in the valley — the Kestrel is muddy but whole. +120');
    return;
  }
  crash(sink <= -4 ? 'You flew her into the ground — the descent was too steep to survive.'
    : 'Terrain. The valley floor came up faster than the Kestrel could climb.');
}

function finishSortie(success, note) {
  const m = game.mission;
  const fuelBonus = success ? Math.round(game.fuel * 4) : 0;
  game.score += fuelBonus;
  const rows = [
    ['Rings threaded', `${game.ringsScored} scored, ${game.ringsPassed} total`, null],
    ['Landing', note, null],
    ['Hull remaining', `${Math.round(game.hull)}%`, null],
    ['Fuel remaining bonus', `${Math.round(game.fuel)}%`, fuelBonus],
  ];
  const par = m.par.rings;
  const grade = !success ? '—'
    : game.ringsScored >= par && game.hull > 60 ? 'A'
    : game.ringsScored >= Math.max(1, par - 3) ? 'B' : 'C';
  game.result = { success, title: success ? 'SORTIE COMPLETE' : 'SORTIE OVER', rows, total: game.score, grade, note };
  game.state = 'complete';
  sound.update({ throttle: 0, speed: 0, flying: false });
}

function crash(reason) {
  game.crashReason = reason;
  game.state = 'crashed';
  game.plane.shake = 1;
  burst(game.plane.x, game.plane.alt, game.plane.z, '#ff7a3c', 46);
  burst(game.plane.x, game.plane.alt, game.plane.z, '#5a5a5a', 30);
  sound.crash();
  sound.update({ throttle: 0, speed: 0, flying: false });
}

function setMessage(text, colour) {
  game.message = { text, colour, life: 1.6 };
}

function burst(x, alt, z, colour, n = 22) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const sp = 6 + (i % 5) * 3;
    game.particles.push({
      x, alt, z,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.6, vz: ((i * 37) % 11) - 5,
      life: 0.9, maxLife: 0.9, size: 3.2, colour,
    });
  }
}

function updateParticles(dt) {
  for (const p of game.particles) {
    p.x += p.vx * dt;
    p.alt += p.vy * dt;
    p.z += p.vz * dt;
    p.vy -= 4 * dt;
    p.life -= dt;
  }
  game.particles = game.particles.filter((p) => p.life > 0);
}

function warnings() {
  const list = [];
  const plane = game.plane;
  if (plane.stalled) list.push({ text: 'STALL', colour: '#ff6b5e', blink: true });
  if (game.fuel <= 0) list.push({ text: 'ENGINE STARVED — GLIDE', colour: '#ff6b5e', blink: true });
  else if (game.fuel < FUEL.lowWarning) list.push({ text: 'LOW FUEL', colour: '#ffd54d', blink: true });
  if (game.hull < 35 && game.hull > 0) list.push({ text: 'HULL CRITICAL', colour: '#ff6b5e', blink: false });
  if (game.mission.theme === 'storm') {
    const w = windAt(game.missionTime);
    if (w.gustLevel > 0.55) list.push({ text: 'CROSSWIND GUSTS', colour: '#ffd54d', blink: false });
  }
  return list;
}

function hudState() {
  const plane = game.plane;
  const next = game.rings.find((r) => r.state === 'pending' && r.z > plane.z - 20);
  let nextRingScreen = null;
  let nextRingDist = 0;
  if (next) {
    nextRingScreen = renderer.project(next.x, next.alt, next.z);
    nextRingDist = Math.hypot(next.x - plane.x, next.z - plane.z);
  }
  const drain = FUEL.drainAtIdle + plane.throttle * (FUEL.drainAtFullThrottle - FUEL.drainAtIdle);
  return {
    plane,
    mission: game.mission,
    score: game.score,
    combo: game.combo,
    ringsPassed: game.ringsPassed,
    ringsTotal: game.rings.length,
    fuel: game.fuel,
    hull: game.hull,
    timeLeft: game.fuel > 0 ? game.fuel / drain : 0,
    nextRingScreen,
    nextRingDist,
    message: game.message,
    warnings: warnings(),
  };
}

function drawMenu() {
  ensureMenuWorld();
  renderer.draw({ world: menuWorld, plane: menuPlane, rings: [], particles: [], time: game.time, planeOpts: {} });
  const ctx = renderer.ctx;
  // Title block.
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(8,14,20,0.45)';
  ctx.fillRect(0, 0, W, H * 0.30);
  ctx.fillStyle = '#ffd98a';
  ctx.font = `800 ${Math.round(H * 0.075)}px system-ui, sans-serif`;
  ctx.fillText('KESTREL SKIES', W / 2, H * 0.13);
  ctx.fillStyle = '#f5ead2';
  ctx.font = `600 ${Math.round(H * 0.021)}px system-ui, sans-serif`;
  ctx.fillText('A bush-pilot flight game — rings, weather and short-field landings', W / 2, H * 0.175);
  ctx.fillStyle = 'rgba(245,234,210,0.85)';
  ctx.font = `${Math.round(H * 0.017)}px system-ui, sans-serif`;
  ctx.fillText('Pick a sortie. Every one ends on the runway at Kestrel Field.', W / 2, H * 0.205);

  // Mission cards.
  const cardW = Math.min(360, W * 0.28);
  const cardH = H * 0.30;
  const gap = 22;
  const totalW = cardW * 3 + gap * 2;
  const x0 = (W - totalW) / 2;
  const y0 = H * 0.40;
  MISSIONS.forEach((m, i) => {
    const x = x0 + i * (cardW + gap);
    const selected = i === game.menuIndex;
    panel(ctx, x, y0, cardW, cardH, 12);
    if (selected) {
      ctx.strokeStyle = '#ffb84d';
      ctx.lineWidth = 2.4;
      ctx.strokeRect(x + 1, y0 + 1, cardW - 2, cardH - 2);
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = selected ? '#ffd98a' : '#f5ead2';
    ctx.font = '700 19px system-ui, sans-serif';
    ctx.fillText(`${i + 1}. ${m.name}`, x + 18, y0 + 34);
    ctx.fillStyle = 'rgba(245,234,210,0.9)';
    ctx.font = '13.5px system-ui, sans-serif';
    wrapText(ctx, m.brief, x + 18, y0 + 62, cardW - 36, 19);
    ctx.fillStyle = '#7ee787';
    ctx.font = '700 12.5px system-ui, sans-serif';
    ctx.fillText(`GOAL — ${m.goal.toUpperCase()}`, x + 18, y0 + cardH - 20);
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(8,14,20,0.55)';
  ctx.fillRect(0, H - 64, W, 64);
  ctx.fillStyle = '#f5ead2';
  ctx.font = '600 14.5px system-ui, sans-serif';
  ctx.fillText('↑↓ pick · ENTER fly · Arrows/WASD steer · SHIFT/CTRL throttle · SPACE airbrake · mouse steers too, wheel trims throttle · P pause · M sound', W / 2, H - 26);
}

function drawDebrief(result) {
  const ctx = renderer.ctx;
  const pw = Math.min(620, W * 0.8);
  const ph = 168 + result.rows.length * 52;
  const x = (W - pw) / 2;
  const y = Math.max(40, H * 0.16);
  panel(ctx, x, y, pw, ph, 14);
  panel(ctx, x, y, pw, ph, 14); // twice: the debrief must read over a bright scene
  ctx.textAlign = 'center';
  ctx.fillStyle = result.success ? '#7ee787' : '#ff6b5e';
  ctx.font = '800 30px system-ui, sans-serif';
  ctx.fillText(result.title, W / 2, y + 48);
  ctx.fillStyle = '#f5ead2';
  ctx.font = '14px system-ui, sans-serif';
  ctx.textAlign = 'left';
  let yy = y + 88;
  for (const [label, detail, pts] of result.rows) {
    ctx.fillStyle = '#ffd98a';
    ctx.font = '700 14.5px system-ui, sans-serif';
    ctx.fillText(label, x + 28, yy);
    ctx.fillStyle = 'rgba(245,234,210,0.88)';
    ctx.font = '13.5px system-ui, sans-serif';
    wrapText(ctx, detail, x + 28, yy + 19, pw - 160, 16);
    if (pts != null) {
      ctx.textAlign = 'right';
      ctx.fillStyle = '#7ee787';
      ctx.font = '700 15px system-ui, sans-serif';
      ctx.fillText(`+${pts}`, x + pw - 28, yy);
      ctx.textAlign = 'left';
    }
    yy += 52;
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd98a';
  ctx.font = '800 24px system-ui, sans-serif';
  ctx.fillText(`TOTAL ${result.total}`, W / 2 - 60, y + ph - 44);
  if (result.grade && result.grade !== '—') {
    ctx.fillStyle = '#7ee787';
    ctx.fillText(`GRADE ${result.grade}`, W / 2 + 110, y + ph - 44);
  }
  ctx.fillStyle = 'rgba(245,234,210,0.85)';
  ctx.font = '600 13.5px system-ui, sans-serif';
  ctx.fillText('R — fly it again · ESC — mission menu', W / 2, y + ph - 18);
}

function drawCrashed() {
  const ctx = renderer.ctx;
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, H * 0.85);
  g.addColorStop(0, 'rgba(60,10,5,0.25)');
  g.addColorStop(1, 'rgba(60,10,5,0.72)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff6b5e';
  ctx.font = '800 40px system-ui, sans-serif';
  ctx.fillText('CRASHED', W / 2, H * 0.36);
  ctx.fillStyle = '#f5ead2';
  ctx.font = '16px system-ui, sans-serif';
  ctx.textAlign = 'left';
  wrapText(ctx, game.crashReason, W / 2 - 300, H * 0.44, 600, 22);
  ctx.textAlign = 'center';
  ctx.font = '700 19px system-ui, sans-serif';
  ctx.fillText(`SCORE ${game.score}`, W / 2, H * 0.56);
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillText('R — fly it again · ESC — mission menu', W / 2, H * 0.62);
}

// Screenshot scenes: pose the real game and hold it there.
function applyShotScene() {
  const req = readShotRequest();
  if (!req) return false;
  const scene = SHOT_SCENES[req.shot];
  if (!scene) return false;
  const mission = missionById(scene.mission);
  startMission(mission);
  game.shotMode = true;
  Object.assign(game.plane, scene.plane);
  // Mark earlier rings as flown so the board state matches the story.
  let counted = 0;
  for (const ring of game.rings) {
    if (ring.z < scene.plane.z && counted < scene.progress.passed + 6) {
      ring.state = 'passed';
      counted += 1;
    }
  }
  game.ringsPassed = scene.progress.passed;
  game.ringsScored = scene.progress.passed;
  game.score = scene.progress.score;
  game.combo = scene.progress.combo;
  game.fuel = scene.progress.fuel;
  game.hull = scene.progress.hull;
  game.message = null;
  if (scene.state === 'complete') {
    game.result = scene.result;
    game.state = 'complete';
    game.planeOpts = { parked: true };
  } else {
    game.state = 'flying';
  }
  return true;
}

const shotActive = applyShotScene();

let lastTs = 0;
function frame(ts) {
  const dt = Math.min(0.033, lastTs ? (ts - lastTs) / 1000 : 0.016);
  lastTs = ts;
  game.time += dt;

  if (shotActive) {
    // Frozen sortie: prop still turns, clouds and lights still live.
    game.plane.propPhase += dt * 22;
    renderer.draw({
      world: game.world, plane: game.plane, rings: game.rings,
      particles: [], time: game.time, planeOpts: game.planeOpts || {},
    });
    if (game.state === 'complete') drawDebrief(game.result);
    else drawHud(renderer.ctx, W, H, hudState());
    input.endFrame();
    requestAnimationFrame(frame);
    return;
  }

  if (game.state === 'menu') {
    updateMenu(dt);
    drawMenu();
  } else if (game.state === 'flying') {
    if (input.wasPressed('KeyP')) game.state = 'paused';
    else {
      updateFlying(dt);
      renderer.draw({ world: game.world, plane: game.plane, rings: game.rings, particles: game.particles, time: game.time, planeOpts: {} });
      drawHud(renderer.ctx, W, H, hudState());
    }
  } else if (game.state === 'paused') {
    renderer.draw({ world: game.world, plane: game.plane, rings: game.rings, particles: game.particles, time: game.time, planeOpts: {} });
    drawHud(renderer.ctx, W, H, hudState());
    const ctx = renderer.ctx;
    ctx.fillStyle = 'rgba(5,8,12,0.5)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd98a';
    ctx.font = '800 34px system-ui, sans-serif';
    ctx.fillText('PAUSED', W / 2, H / 2);
    if (input.wasPressed('KeyP') || input.wasPressed('Enter')) game.state = 'flying';
  } else if (game.state === 'complete' || game.state === 'crashed') {
    updateParticles(dt);
    renderer.draw({
      world: game.world, plane: game.plane, rings: game.rings, particles: game.particles,
      time: game.time, planeOpts: game.state === 'complete' ? { parked: true } : {},
    });
    if (game.state === 'complete') drawDebrief(game.result);
    else drawCrashed();
    if (input.wasPressed('KeyR')) startMission(game.mission);
    if (input.wasPressed('Escape')) game.state = 'menu';
  }

  if (input.wasPressed('KeyM')) {
    game.muted = !game.muted;
    sound.setMuted(game.muted);
  }
  if (input.wasPressed('KeyR') && game.state === 'flying') startMission(game.mission);

  input.endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
