import * as THREE from 'three';

// Keyboard + mouse state. Mouse aim is resolved to a point on a horizontal
// plane at gun height so aiming works the same on any terrain.

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set(); // keys pressed since last consume
  const mouse = { x: 0, y: 0, ndcX: 0, ndcY: 0, down: false, clicked: false };
  const raycaster = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.1);
  const aim = new THREE.Vector3();
  const ndc = new THREE.Vector2();
  let wheel = 0;

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Tab' || e.code === 'F3') e.preventDefault();
    if (!keys.has(e.code)) pressed.add(e.code);
    keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => {
    keys.clear();
    mouse.down = false;
  });

  canvas.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
  });
  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 0) {
      mouse.down = true;
      mouse.clicked = true;
    }
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) mouse.down = false;
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => {
    wheel += Math.sign(e.deltaY);
  }, { passive: true });

  return {
    keys,
    mouse,
    aim,
    isDown: (code) => keys.has(code),
    // True once per physical key press
    consume(code) {
      if (pressed.has(code)) {
        pressed.delete(code);
        return true;
      }
      return false;
    },
    consumeClick() {
      const c = mouse.clicked;
      mouse.clicked = false;
      return c;
    },
    consumeWheel() {
      const w = wheel;
      wheel = 0;
      return w;
    },
    clearPresses() {
      pressed.clear();
      mouse.clicked = false;
      wheel = 0;
    },
    moveAxis() {
      let x = 0, z = 0;
      if (keys.has('KeyW') || keys.has('ArrowUp')) z -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) z += 1;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
      const l = Math.hypot(x, z);
      return l > 0 ? { x: x / l, z: z / l } : { x: 0, z: 0 };
    },
    updateAim(camera) {
      ndc.set((mouse.x / window.innerWidth) * 2 - 1, -(mouse.y / window.innerHeight) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      raycaster.ray.intersectPlane(plane, aim);
      return aim;
    },
  };
}
