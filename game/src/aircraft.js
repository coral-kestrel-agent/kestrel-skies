// aircraft.js — the Kestrel, a high-wing bush plane, and how it flies.
// The model is honest arcade physics: the throttle sets a target speed the
// engine chases, pitch trades speed for height, a banked wing turns the
// plane at g*tan(roll)/v (so fast turns are wide and slow turns wallow),
// and below the stall speed the nose drops whether you like it or not.
// Turning also bleeds lift, so a steep turn held without back-stick sinks:
// throttle and turn discipline are the game.

import { PLANE } from './config.js';

const DEG = Math.PI / 180;

export class Plane {
  constructor(start) {
    this.reset(start);
  }

  reset(start) {
    this.x = start.x;
    this.alt = start.alt;       // metres above the valley datum
    this.z = start.z;
    this.heading = 0;           // radians, 0 = north (+z), + = turning east
    this.pitch = 0;             // radians
    this.roll = 0;              // radians, + = right wing down
    this.speed = start.speed;   // m/s
    this.throttle = 0.55;
    this.verticalSpeed = 0;     // m/s, for the VSI and the landing judge
    this.stalled = false;
    this.propPhase = 0;
    this.shake = 0;             // 0..1 camera shake from damage or stall
  }

  // stick: {x: -1..1 roll demand, y: -1..1 pitch demand (up = climb)}
  // throttleAxis: -1..1 held demand; wind: {x, z} m/s push.
  update(dt, stick, throttleAxis, airbrake, wind) {
    // Throttle and speed.
    this.throttle = clamp(this.throttle + throttleAxis * dt * 0.55, 0, 1);
    let target = PLANE.minSpeed + this.throttle * (PLANE.maxSpeed - PLANE.minSpeed);
    if (airbrake) target = Math.min(target, 34);
    const enginePull = (target - this.speed) * PLANE.accelLag;
    const gravityTrade = -Math.sin(this.pitch) * 9.8 * 0.62;
    const brakeDrag = airbrake ? -6.5 : 0;
    this.speed = clamp(this.speed + (enginePull + gravityTrade + brakeDrag) * dt, 11, 122);

    // Attitude: the stick moves pitch and roll toward demanded angles.
    const wantRoll = stick.x * PLANE.maxRollDeg * DEG;
    const wantPitch = stick.y * (stick.y > 0 ? PLANE.maxPitchDeg : -PLANE.minPitchDeg) * DEG;
    this.roll += clamp(wantRoll - this.roll, -PLANE.rollRateDeg * DEG * dt, PLANE.rollRateDeg * DEG * dt);
    this.pitch += clamp(wantPitch - this.pitch, -PLANE.pitchRateDeg * DEG * dt, PLANE.pitchRateDeg * DEG * dt);

    // Stall: too slow and the wing lets go — nose drops, buffet starts.
    this.stalled = this.speed < PLANE.stallSpeed && this.alt > 4;
    if (this.stalled) {
      this.pitch += (-16 * DEG - this.pitch) * Math.min(1, dt * 2.2);
      this.shake = Math.max(this.shake, 0.35);
    }

    // Turn from the bank, the real formula: rate = g * tan(roll) / v.
    const turnRate = (9.81 * Math.tan(this.roll)) / Math.max(this.speed, 13);
    this.heading += turnRate * dt;

    // Lift: what the wing makes, less what the bank tilts away.
    const lift = this.speed >= PLANE.stallSpeed ? 1 : 0.35 + 0.65 * (this.speed / PLANE.stallSpeed);
    const climb = Math.sin(this.pitch) * this.speed * lift;
    const bankSink = (1 - Math.cos(this.roll)) * this.speed * 0.30;
    const stallSink = this.stalled ? (PLANE.stallSpeed - this.speed) * 0.5 : 0;
    this.verticalSpeed = climb - bankSink - stallSink + (wind.up || 0);
    this.alt += this.verticalSpeed * dt;

    // Travel along the heading, pushed by the wind.
    const forward = Math.cos(this.pitch * 0.6) * this.speed;
    this.x += (Math.sin(this.heading) * forward + wind.x) * dt;
    this.z += (Math.cos(this.heading) * forward + (wind.z || 0)) * dt;

    this.propPhase += dt * (6 + this.throttle * 30 + this.speed * 0.12);
    this.shake = Math.max(0, this.shake - dt * 1.6);
  }

  headingDeg() {
    let d = (this.heading / DEG) % 360;
    return d < 0 ? d + 360 : d;
  }

  speedKt() {
    return this.speed * 1.94384;
  }

  altitudeFt() {
    return this.alt * 3.28084;
  }
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// Draws the Kestrel from behind-quarter chase view at screen point (sx, sy)
// with the given pixel scale. The airframe banks and pitches with the
// flight model; the prop is a blurred disc with two blade streaks.
export function drawPlane(ctx, sx, sy, s, plane, opts = {}) {
  const roll = plane.roll;
  const pitchLift = -Math.sin(plane.pitch) * 14 * s;
  ctx.save();
  ctx.translate(sx, sy + pitchLift);
  ctx.rotate(roll * 0.55);
  ctx.scale(s, s);

  // Shadow of the wing line and tail, then the lit side of the fuselage.
  drawAirframe(ctx, plane.propPhase, opts.parked === true);
  ctx.restore();
}

function drawAirframe(ctx, propPhase, parked) {
  // Tail plane and fin (furthest from the camera, drawn first).
  ctx.fillStyle = '#c8452c';
  roundedRect(ctx, -26, -16, 52, 9, 4);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-3, -14);
  ctx.lineTo(0, -34);
  ctx.lineTo(5, -14);
  ctx.closePath();
  ctx.fillStyle = '#d9512f';
  ctx.fill();
  ctx.fillStyle = '#f3ede0';
  ctx.fillRect(-1.2, -33, 2.6, 12);

  // Main wing: a long tapered bar with a sunlit top edge.
  const wingGrad = ctx.createLinearGradient(0, -12, 0, 2);
  wingGrad.addColorStop(0, '#f6f1e3');
  wingGrad.addColorStop(0.55, '#e5dcc4');
  wingGrad.addColorStop(1, '#b9ac8d');
  ctx.fillStyle = wingGrad;
  roundedRect(ctx, -64, -11, 128, 12, 6);
  ctx.fill();
  ctx.fillStyle = '#c8452c';
  roundedRect(ctx, -64, -11, 13, 12, 6);
  ctx.fill();
  roundedRect(ctx, 51, -11, 13, 12, 6);
  ctx.fill();
  // Wing struts down to the fuselage.
  ctx.strokeStyle = '#8d8272';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-20, 0);
  ctx.lineTo(-9, 14);
  ctx.moveTo(20, 0);
  ctx.lineTo(9, 14);
  ctx.stroke();

  // Fuselage: rounded body tapering to the tail (up-screen).
  const bodyGrad = ctx.createLinearGradient(-13, 0, 13, 0);
  bodyGrad.addColorStop(0, '#d8d2c2');
  bodyGrad.addColorStop(0.5, '#fbf7ea');
  bodyGrad.addColorStop(1, '#cfc7b2');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-6, -26);
  ctx.quadraticCurveTo(-11, 2, -10, 18);
  ctx.quadraticCurveTo(-9, 30, 0, 31);
  ctx.quadraticCurveTo(9, 30, 10, 18);
  ctx.quadraticCurveTo(11, 2, 6, -26);
  ctx.quadraticCurveTo(0, -30, -6, -26);
  ctx.fill();
  // cheatline stripe
  ctx.fillStyle = '#c8452c';
  ctx.fillRect(-10.4, 6, 20.8, 4.4);

  // Canopy with a sky glint.
  const glass = ctx.createLinearGradient(-6, -16, 6, 4);
  glass.addColorStop(0, '#9fd4e8');
  glass.addColorStop(0.5, '#3d6f8e');
  glass.addColorStop(1, '#274b63');
  ctx.fillStyle = glass;
  roundedRect(ctx, -6.4, -15, 12.8, 17, 5.5);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.ellipse(-2.6, -9, 1.7, 5.4, 0.25, 0, Math.PI * 2);
  ctx.fill();

  // Prop disc at the nose (bottom of the chase view) with blade streaks.
  const spin = parked ? 0.5 : 1;
  ctx.save();
  ctx.translate(0, 33);
  ctx.fillStyle = `rgba(40,36,30,${0.16 * spin})`;
  ctx.beginPath();
  ctx.ellipse(0, 0, 17, 4.6, 0, 0, Math.PI * 2);
  ctx.fill();
  if (!parked) {
    ctx.rotate(Math.sin(propPhase) * 0.4);
    ctx.fillStyle = 'rgba(30,28,24,0.5)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 16.4, 1.7, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#3a3733';
  ctx.beginPath();
  ctx.ellipse(0, 0, 3.4, 2.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Navigation lights: red left, green right, white tail.
  lightDot(ctx, -64, -5, '#ff4d42');
  lightDot(ctx, 64, -5, '#51ff7e');
  lightDot(ctx, 0, -33, '#ffffff');
}

function lightDot(ctx, x, y, colour) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.arc(x, y, 2.1, 0, Math.PI * 2);
  ctx.fill();
}

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
