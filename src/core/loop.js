// Fixed-timestep loop: physics/game logic at a steady rate, rendering every frame
// with an interpolation factor so motion stays smooth on high-refresh displays.

export const STEP = 1 / 60;
const MAX_FRAME = 0.25;

export function createLoop({ update, render }) {
  let last = 0;
  let acc = 0;
  let running = false;
  let rafId = 0;

  function frame(now) {
    if (!running) return;
    rafId = requestAnimationFrame(frame);
    const t = now / 1000;
    let dt = last ? t - last : STEP;
    last = t;
    if (dt > MAX_FRAME) dt = MAX_FRAME;
    acc += dt;
    let steps = 0;
    while (acc >= STEP && steps < 8) {
      update(STEP);
      acc -= STEP;
      steps++;
    }
    if (steps === 8) acc = 0;
    render(acc / STEP, dt);
  }

  return {
    start() {
      if (running) return;
      running = true;
      last = 0;
      acc = 0;
      rafId = requestAnimationFrame(frame);
    },
    stop() {
      running = false;
      cancelAnimationFrame(rafId);
    },
    get running() {
      return running;
    },
  };
}
