// hud.js — the cockpit the pilot actually reads.
// Amber-on-dark instruments in the old bush-plane style: a compass tape
// across the top, round airspeed and altimeter dials with needles and
// digital readouts, an attitude ball, fuel and hull bars, and the mission
// panel. Everything the bounty asks the HUD to show — altitude, speed and
// heading — is up in every frame of flight.

import { COLOURS } from './config.js';

const PANEL = 'rgba(8,14,20,0.58)';
const EDGE = 'rgba(255,184,77,0.5)';
const TEXT = '#f5ead2';

export function drawHud(ctx, w, h, s) {
  // s: { plane, mission, score, combo, ringsPassed, ringsTotal, fuel, hull,
  //      timeLeft, nextRing, message, warnings[], theme }
  drawCompass(ctx, w, s.plane.headingDeg());
  drawMissionPanel(ctx, s);
  drawScorePanel(ctx, w, s);
  drawAirspeed(ctx, 86, h - 92, 62, s.plane);
  drawAltimeter(ctx, w - 86, h - 92, 62, s.plane);
  drawAttitude(ctx, w / 2, h - 88, 40, s.plane);
  drawBars(ctx, w / 2, h - 14, s);
  drawReticle(ctx, w, h, s);
  if (s.message) drawMessage(ctx, w, h, s.message);
  drawWarnings(ctx, w, s);
}

function drawCompass(ctx, w, headingDeg) {
  const cx = w / 2;
  const y = 16;
  const width = 340;
  panel(ctx, cx - width / 2, y, width, 40, 9);
  ctx.save();
  ctx.beginPath();
  ctx.rect(cx - width / 2 + 6, y + 3, width - 12, 34);
  ctx.clip();
  ctx.textAlign = 'center';
  const pxPerDeg = 3.1;
  // Walk absolute headings around the current one so a labelled tick is
  // always on the tape, wherever the nose points.
  const first = Math.floor((headingDeg - 62) / 5) * 5;
  for (let i = 0; i <= 25; i++) {
    const deg = ((first + i * 5) % 360 + 360) % 360;
    const delta = ((deg - headingDeg + 540) % 360) - 180;
    const x = cx + delta * pxPerDeg;
    if (deg % 15 !== 0) {
      ctx.fillStyle = 'rgba(245,234,210,0.5)';
      ctx.fillRect(x - 0.5, y + 30, 1, 5);
      continue;
    }
    const label = cardinal(deg);
    ctx.fillStyle = label ? '#ffd98a' : 'rgba(245,234,210,0.75)';
    ctx.font = label ? '700 15px system-ui, sans-serif' : '600 11px system-ui, sans-serif';
    ctx.fillText(label || String(deg / 10).padStart(2, '0'), x, y + 26);
    ctx.fillRect(x - 0.5, y + 30, 1, 5);
  }
  ctx.restore();
  // The lubber line: heading is read against this fixed amber caret.
  ctx.fillStyle = COLOURS.instrument;
  ctx.beginPath();
  ctx.moveTo(cx - 6, y);
  ctx.lineTo(cx + 6, y);
  ctx.lineTo(cx, y + 8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = TEXT;
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${String(Math.round(headingDeg)).padStart(3, '0')}°`, cx, y + 52);
}

function cardinal(deg) {
  return { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' }[deg] || '';
}

function drawMissionPanel(ctx, s) {
  panel(ctx, 16, 16, 252, 100, 9);
  ctx.textAlign = 'left';
  ctx.fillStyle = COLOURS.instrument;
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText(s.mission.name.toUpperCase(), 28, 40);
  ctx.fillStyle = TEXT;
  ctx.font = '13px system-ui, sans-serif';
  wrapText(ctx, s.mission.goal, 28, 60, 230, 15);
  if (s.timeLeft != null) {
    ctx.fillStyle = s.timeLeft < 20 ? COLOURS.bad : TEXT;
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText(`FUEL FOR ${Math.max(0, Math.ceil(s.timeLeft))}s OF FLIGHT`, 28, 108);
  }
}

function drawScorePanel(ctx, w, s) {
  panel(ctx, w - 196, 16, 180, 74, 9);
  ctx.textAlign = 'right';
  ctx.fillStyle = COLOURS.instrument;
  ctx.font = '700 21px system-ui, sans-serif';
  ctx.fillText(String(s.score).padStart(6, '0'), w - 28, 44);
  ctx.fillStyle = TEXT;
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(`RINGS ${s.ringsPassed}/${s.ringsTotal}`, w - 28, 64);
  if (s.combo > 1) {
    ctx.fillStyle = COLOURS.good;
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText(`COMBO x${s.combo}`, w - 28, 82);
  }
}

function drawAirspeed(ctx, x, y, r, plane) {
  dial(ctx, x, y, r, 'AIRSPEED', 'KT');
  const kt = plane.speedKt();
  // Dial spans 0..140 kt over 270 degrees from -225 to 45.
  needle(ctx, x, y, r, -225 + clamp(kt / 140, 0, 1) * 270);
  // Stall band in red, cruise band in green.
  arcBand(ctx, x, y, r, -225 + (55 / 140) * 270, -225 + (58 / 140) * 270, COLOURS.bad);
  arcBand(ctx, x, y, r, -225 + (70 / 140) * 270, -225 + (120 / 140) * 270, COLOURS.good);
  digital(ctx, x, y, r, String(Math.round(kt)));
}

function drawAltimeter(ctx, x, y, r, plane) {
  dial(ctx, x, y, r, 'ALTIMETER', 'FT');
  const ft = plane.altitudeFt();
  needle(ctx, x, y, r, -225 + ((ft % 1000) / 1000) * 270);
  needleThin(ctx, x, y, r, -225 + clamp(ft / 10000, 0, 1) * 270);
  digital(ctx, x, y, r, String(Math.round(ft)));
  ctx.fillStyle = TEXT;
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const vsi = Math.round(plane.verticalSpeed * 196.85);
  ctx.fillText(`VSI ${vsi > 0 ? '+' : ''}${vsi}`, x, y + r + 14);
}

function dial(ctx, x, y, r, label, unit) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.strokeStyle = EDGE;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = 'rgba(245,234,210,0.8)';
  ctx.font = '600 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, x, y - r * 0.52);
  ctx.fillText(unit, x, y + r * 0.78);
  // Tick ring.
  ctx.strokeStyle = 'rgba(245,234,210,0.55)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i <= 10; i++) {
    const a = (-225 + i * 27) * Math.PI / 180;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.82, y + Math.sin(a) * r * 0.82);
    ctx.lineTo(x + Math.cos(a) * r * 0.94, y + Math.sin(a) * r * 0.94);
    ctx.stroke();
  }
}

function needle(ctx, x, y, r, deg) {
  const a = deg * Math.PI / 180;
  ctx.strokeStyle = COLOURS.instrument;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - Math.cos(a) * r * 0.18, y - Math.sin(a) * r * 0.18);
  ctx.lineTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8);
  ctx.stroke();
  ctx.fillStyle = '#f5ead2';
  ctx.beginPath();
  ctx.arc(x, y, 3.4, 0, Math.PI * 2);
  ctx.fill();
}

function needleThin(ctx, x, y, r, deg) {
  const a = deg * Math.PI / 180;
  ctx.strokeStyle = 'rgba(245,234,210,0.75)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62);
  ctx.stroke();
}

function arcBand(ctx, x, y, r, fromDeg, toDeg, colour) {
  ctx.strokeStyle = colour;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.9, fromDeg * Math.PI / 180, toDeg * Math.PI / 180);
  ctx.stroke();
}

function digital(ctx, x, y, r, text) {
  ctx.fillStyle = '#0c1116';
  const wdt = ctx.measureText(text).width + 16;
  ctx.font = '700 15px ui-monospace, monospace';
  const w2 = Math.max(40, ctx.measureText(text).width + 14);
  ctx.fillRect(x - w2 / 2, y + r * 0.3, w2, 19);
  ctx.strokeStyle = 'rgba(255,184,77,0.35)';
  ctx.strokeRect(x - w2 / 2, y + r * 0.3, w2, 19);
  ctx.fillStyle = COLOURS.instrument;
  ctx.textAlign = 'center';
  ctx.fillText(text, x, y + r * 0.3 + 14.5);
  void wdt;
}

function drawAttitude(ctx, x, y, r, plane) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-plane.roll);
  const pitchPx = Math.sin(plane.pitch) * r * 1.4;
  ctx.fillStyle = '#7db8d6';
  ctx.fillRect(-r, -r + pitchPx - r, r * 2, r * 2);
  ctx.fillStyle = '#8a6b42';
  ctx.fillRect(-r, pitchPx, r * 2, r * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-r, pitchPx - 1, r * 2, 2);
  ctx.restore();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.strokeStyle = EDGE;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = COLOURS.instrument;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(x - r * 0.55, y);
  ctx.lineTo(x - r * 0.18, y);
  ctx.lineTo(x, y + r * 0.16);
  ctx.lineTo(x + r * 0.18, y);
  ctx.lineTo(x + r * 0.55, y);
  ctx.stroke();
}

function drawBars(ctx, cx, y, s) {
  bar(ctx, cx - 252, y - 16, 118, 'FUEL', s.fuel / 100, s.fuel < 22 ? COLOURS.bad : '#ffc93c');
  bar(ctx, cx + 134, y - 16, 118, 'HULL', s.hull / 100, s.hull < 35 ? COLOURS.bad : COLOURS.good);
}

function bar(ctx, x, y, wdt, label, frac, colour) {
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(245,234,210,0.85)';
  ctx.font = '700 10px system-ui, sans-serif';
  ctx.fillText(label, x, y - 3);
  ctx.fillStyle = 'rgba(8,14,20,0.6)';
  ctx.fillRect(x, y, wdt, 9);
  ctx.fillStyle = colour;
  ctx.fillRect(x, y, wdt * clamp(frac, 0, 1), 9);
  ctx.strokeStyle = 'rgba(245,234,210,0.35)';
  ctx.strokeRect(x, y, wdt, 9);
}

function drawReticle(ctx, w, h, s) {
  const cx = w / 2;
  const cy = h * 0.44;
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy, 13, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = COLOURS.instrument;
  ctx.beginPath();
  ctx.arc(cx, cy, 2, 0, Math.PI * 2);
  ctx.fill();

  // Next-ring cue: an arrow at the reticle pointing at the gate, with range.
  if (s.nextRingScreen) {
    const p = s.nextRingScreen;
    const dx = p.x - cx;
    const dy = p.y - cy;
    const d = Math.hypot(dx, dy);
    if (d > 60) {
      const a = Math.atan2(dy, dx);
      const ax = cx + Math.cos(a) * 34;
      const ay = cy + Math.sin(a) * 34;
      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(a);
      ctx.fillStyle = '#39d0ff';
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(-6, -6);
      ctx.lineTo(-6, 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = 'rgba(245,234,210,0.9)';
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${Math.round(s.nextRingDist)}m`, cx, cy + 34);
  }
}

function drawMessage(ctx, w, h, message) {
  ctx.textAlign = 'center';
  ctx.font = '800 30px system-ui, sans-serif';
  ctx.fillStyle = message.colour || '#ffffff';
  ctx.globalAlpha = clamp(message.life, 0, 1);
  ctx.fillText(message.text, w / 2, h * 0.3);
  ctx.globalAlpha = 1;
}

function drawWarnings(ctx, w, s) {
  let y = 118;
  ctx.textAlign = 'center';
  for (const warn of s.warnings) {
    ctx.font = '800 17px system-ui, sans-serif';
    ctx.fillStyle = warn.colour;
    if (!warn.blink || Math.floor(performance.now() / 380) % 2 === 0) {
      ctx.fillText(warn.text, w / 2, y);
    }
    y += 22;
  }
}

export function panel(ctx, x, y, wdt, hgt, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + wdt, y, x + wdt, y + hgt, r);
  ctx.arcTo(x + wdt, y + hgt, x, y + hgt, r);
  ctx.arcTo(x, y + hgt, x, y, r);
  ctx.arcTo(x, y, x + wdt, y, r);
  ctx.closePath();
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

export function wrapText(ctx, text, x, y, maxW, lineH) {
  const words = text.split(' ');
  let line = '';
  let yy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, yy);
      line = word;
      yy += lineH;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, yy);
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}
