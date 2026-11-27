// input.js — keyboard and mouse state for the pilot.
// Keyboard: arrows pitch and roll (A/D roll too, W/S pitch), SHIFT/CTRL
// (or E/Q) work the throttle, Space is the airbrake.
// Mouse: moving the pointer away from the canvas centre steers the plane
// (horizontal = roll, vertical = pitch) and the wheel trims the throttle.
// Both feed one normalised stick so the flight model never cares which
// device the pilot is using.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.mouseX = 0;          // -1..1 across the canvas
    this.mouseY = 0;          // -1..1 down the canvas
    this.mouseActive = false; // true once the pointer has moved
    this.pressed = new Set(); // keys that went down this frame (edge events)
    this.throttleTrim = 0;    // accumulated mouse-wheel throttle steps

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());

    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouseX = ((e.clientX - r.left) / r.width) * 2 - 1;
      this.mouseY = ((e.clientY - r.top) / r.height) * 2 - 1;
      this.mouseActive = true;
    });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.throttleTrim += e.deltaY < 0 ? 0.06 : -0.06;
    }, { passive: false });
  }

  // Call once per frame after reading: clears the edge-event set.
  endFrame() {
    this.pressed.clear();
  }

  wasPressed(code) {
    return this.pressed.has(code);
  }

  // Normalised stick: x = roll demand (-1 left .. 1 right),
  // y = pitch demand (-1 nose down .. 1 nose up).
  stick() {
    let x = 0;
    let y = 0;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) x -= 1;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) x += 1;
    if (this.keys.has('ArrowUp') || this.keys.has('KeyW')) y += 1;
    if (this.keys.has('ArrowDown') || this.keys.has('KeyS')) y -= 1;
    if (x === 0 && y === 0 && this.mouseActive) {
      const dead = 0.08;
      const mx = Math.abs(this.mouseX) < dead ? 0 : this.mouseX;
      const my = Math.abs(this.mouseY) < dead ? 0 : this.mouseY;
      x = clamp(mx * 1.15, -1, 1);
      y = clamp(-my * 1.15, -1, 1);
    }
    return { x, y };
  }

  // Throttle demand this frame: +1 while the raise key is held, -1 lower.
  throttleAxis() {
    let t = 0;
    if (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.keys.has('KeyE')) t += 1;
    if (this.keys.has('ControlLeft') || this.keys.has('KeyQ')) t -= 1;
    return t;
  }

  airbrake() {
    return this.keys.has('Space');
  }
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}
