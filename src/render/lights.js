import * as THREE from 'three';

// A fixed pool of point lights shared by every sodium lamp and fire in the map.
// Each frame the pool is assigned to the sources nearest the camera focus, which
// keeps the shader light count constant (no recompiles) and the frame rate steady.

export function createLightPool(scene, size = 10) {
  const lights = [];
  for (let i = 0; i < size; i++) {
    const l = new THREE.PointLight(0xffae42, 0, 20, 1.7);
    l.castShadow = false;
    scene.add(l);
    lights.push(l);
  }
  // The closest lamp casts shadows for long, moody shapes under the light
  lights[0].castShadow = true;
  lights[0].shadow.mapSize.set(512, 512);
  lights[0].shadow.bias = -0.002;
  lights[0].shadow.camera.near = 0.5;
  lights[0].shadow.camera.far = 22;

  let sources = [];
  const sorted = [];
  let t = 0;

  return {
    setSources(list) {
      sources = list;
    },
    update(fx, fz, dt) {
      t += dt;
      sorted.length = 0;
      for (const s of sources) {
        const dx = s.x - fx, dz = s.z - fz;
        s._d = dx * dx + dz * dz;
        if (s._d < 50 * 50) sorted.push(s);
      }
      sorted.sort((a, b) => a._d - b._d);
      for (let i = 0; i < lights.length; i++) {
        const l = lights[i];
        const s = sorted[i];
        if (!s) {
          l.intensity = 0;
          continue;
        }
        l.position.set(s.x, s.y, s.z);
        l.color.setHex(s.colour);
        l.distance = s.range;
        let k = s.intensity;
        if (s.flicker) {
          // Dying ballast: mostly on, with stutters and blackouts
          const n = Math.sin(t * 23 + s.phase) * Math.sin(t * 7.3 + s.phase * 2);
          if (n > 0.55) k *= 0.15;
          else if (Math.sin(t * 0.7 + s.phase) > 0.93) k *= 0.05;
        }
        if (s.fire) k *= 0.8 + Math.sin(t * 13 + s.phase) * 0.12 + Math.sin(t * 31 + s.phase) * 0.08;
        // Fade out lights near the edge of the pool range so swaps aren't visible
        const fade = THREE.MathUtils.clamp((50 - Math.sqrt(s._d)) / 10, 0, 1);
        l.intensity = k * fade;
      }
    },
    flickerEmissive: null,
    dispose() {
      for (const l of lights) {
        scene.remove(l);
        l.dispose();
      }
    },
  };
}
