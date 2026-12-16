import * as THREE from 'three';

// Pooled effects: one particle system (sparks/embers additive, smoke alpha-blended),
// tracer streaks and a couple of flash lights for muzzle flashes and explosions.

const particleVert = /* glsl */ `
  attribute float size;
  attribute vec4 tint;
  varying vec4 vTint;
  #include <fog_pars_vertex>
  void main() {
    vTint = tint;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = size * (300.0 / -mvPosition.z);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;
const particleFrag = /* glsl */ `
  varying vec4 vTint;
  uniform float softness;
  #include <fog_pars_fragment>
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c) * 2.0;
    float a = smoothstep(1.0, softness, d);
    gl_FragColor = vec4(vTint.rgb, vTint.a * a);
    #include <fog_fragment>
  }
`;

function particleSystem(scene, count, additive) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const tint = new Float32Array(count * 4);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('size', new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('tint', new THREE.BufferAttribute(tint, 4).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.ShaderMaterial({
    vertexShader: particleVert,
    fragmentShader: particleFrag,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { softness: { value: additive ? 0.0 : 0.2 } }]),
    transparent: true,
    depthWrite: false,
    fog: true,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  scene.add(points);

  const parts = [];
  for (let i = 0; i < count; i++) {
    parts.push({ alive: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, s0: 1, s1: 1, r: 1, g: 1, b: 1, a: 1, grav: 0, drag: 0 });
  }
  let cursor = 0;

  return {
    points,
    spawn(o) {
      const p = parts[cursor];
      cursor = (cursor + 1) % count;
      Object.assign(p, o);
      p.alive = true;
      p.life = 0;
    },
    update(dt) {
      for (let i = 0; i < count; i++) {
        const p = parts[i];
        if (!p.alive) {
          size[i] = 0;
          continue;
        }
        p.life += dt;
        if (p.life >= p.max) {
          p.alive = false;
          size[i] = 0;
          continue;
        }
        const k = p.life / p.max;
        p.vy -= p.grav * dt;
        const dr = 1 - p.drag * dt;
        p.vx *= dr; p.vy *= dr; p.vz *= dr;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.y < 0.03 && p.grav > 0) {
          p.y = 0.03;
          p.vy *= -0.3;
          p.vx *= 0.6;
          p.vz *= 0.6;
        }
        pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
        size[i] = p.s0 + (p.s1 - p.s0) * k;
        const fade = additive ? 1 - k : Math.sin(Math.PI * Math.min(1, k * 1.4 + 0.05));
        tint[i * 4] = p.r; tint[i * 4 + 1] = p.g; tint[i * 4 + 2] = p.b;
        tint[i * 4 + 3] = p.a * fade;
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.size.needsUpdate = true;
      geo.attributes.tint.needsUpdate = true;
    },
    dispose() {
      scene.remove(points);
      geo.dispose();
      mat.dispose();
    },
  };
}

export function createFx(scene) {
  const sparks = particleSystem(scene, 500, true);
  const smoke = particleSystem(scene, 160, false);

  // Tracers: thin boxes stretched between muzzle and impact
  const tracerMat = new THREE.MeshBasicMaterial({ color: 0xffc070, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  const enemyTracerMat = new THREE.MeshBasicMaterial({ color: 0xff5a2a, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  const tracerGeo = new THREE.BoxGeometry(1, 1, 1);
  tracerGeo.translate(0, 0, 0.5);
  const tracers = [];
  for (let i = 0; i < 48; i++) {
    const m = new THREE.Mesh(tracerGeo, tracerMat);
    m.visible = false;
    m.frustumCulled = false;
    scene.add(m);
    tracers.push({ mesh: m, life: 0, max: 0.06 });
  }
  let tCursor = 0;

  // Flash lights (muzzle, explosions)
  const flashes = [];
  // A single shared flash light: every light costs shading on every pixel
  for (let i = 0; i < 1; i++) {
    const l = new THREE.PointLight(0xffa850, 0, 10, 1.8);
    scene.add(l);
    flashes.push({ light: l, life: 0, max: 0.05, peak: 0 });
  }
  let fCursor = 0;

  const tmpV = new THREE.Vector3();

  const fx = {
    tracer(ax, ay, az, bx, by, bz, enemy = false, width = 0.05) {
      const t = tracers[tCursor];
      tCursor = (tCursor + 1) % tracers.length;
      const len = Math.hypot(bx - ax, by - ay, bz - az);
      t.mesh.position.set(ax, ay, az);
      tmpV.set(bx, by, bz);
      t.mesh.lookAt(tmpV);
      t.mesh.scale.set(width, width, len);
      t.mesh.material = enemy ? enemyTracerMat : tracerMat;
      t.mesh.visible = true;
      t.life = 0;
      t.max = 0.07;
    },
    flash(x, y, z, intensity = 14, range = 9, dur = 0.06, colour = 0xffa850) {
      const f = flashes[fCursor];
      fCursor = (fCursor + 1) % flashes.length;
      f.light.position.set(x, y, z);
      f.light.distance = range;
      f.light.color.setHex(colour);
      f.peak = intensity;
      f.life = 0;
      f.max = dur;
    },
    muzzle(x, y, z, dx, dz, big = false) {
      fx.flash(x, y, z, big ? 22 : 12, big ? 11 : 8, 0.05);
      const n = big ? 10 : 5;
      for (let i = 0; i < n; i++) {
        const sp = 4 + Math.random() * 8;
        const a = (Math.random() - 0.5) * 0.7;
        const c = Math.cos(a), s = Math.sin(a);
        sparks.spawn({
          x, y, z,
          vx: (dx * c - dz * s) * sp, vy: Math.random() * 1.5, vz: (dx * s + dz * c) * sp,
          max: 0.08 + Math.random() * 0.06, s0: big ? 0.9 : 0.6, s1: 0.1,
          r: 1.0, g: 0.75, b: 0.35, a: 1, grav: 0, drag: 6,
        });
      }
      smoke.spawn({ x: x + dx * 0.3, y, z: z + dz * 0.3, vx: dx * 1.2, vy: 0.6, vz: dz * 1.2, max: 0.7, s0: 0.5, s1: 1.6, r: 0.35, g: 0.32, b: 0.3, a: 0.25, grav: -0.2, drag: 2 });
    },
    impact(x, y, z, nx, nz, metal = false) {
      const n = metal ? 10 : 5;
      for (let i = 0; i < n; i++) {
        const sp = 2 + Math.random() * 5;
        sparks.spawn({
          x, y, z,
          vx: (nx + (Math.random() - 0.5) * 1.6) * sp, vy: Math.random() * 4, vz: (nz + (Math.random() - 0.5) * 1.6) * sp,
          max: 0.25 + Math.random() * 0.35, s0: 0.35, s1: 0.05,
          r: 1, g: metal ? 0.7 : 0.6, b: metal ? 0.3 : 0.35, a: 1, grav: 14, drag: 1,
        });
      }
      smoke.spawn({ x, y, z, vx: nx * 0.8, vy: 0.4, vz: nz * 0.8, max: 0.9, s0: 0.4, s1: 1.4, r: 0.42, g: 0.38, b: 0.33, a: 0.35, grav: -0.3, drag: 2 });
    },
    // Damaged robots trail smoke and the odd spark
    damageSmoke(x, y, z, heavy) {
      smoke.spawn({ x: x + (Math.random() - 0.5) * 0.4, y, z: z + (Math.random() - 0.5) * 0.4, vx: 0, vy: 1.2, vz: 0, max: 1.4, s0: 0.5, s1: heavy ? 2.4 : 1.4, r: 0.12, g: 0.11, b: 0.1, a: heavy ? 0.55 : 0.35, grav: -0.2, drag: 0.5 });
      if (Math.random() < 0.25) {
        sparks.spawn({ x, y, z, vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 2, vz: (Math.random() - 0.5) * 3, max: 0.4, s0: 0.3, s1: 0.05, r: 1, g: 0.7, b: 0.3, a: 1, grav: 12, drag: 0.5 });
      }
    },
    explosion(x, y, z, scale = 1) {
      fx.flash(x, y + 1, z, 60 * scale, 14 * scale, 0.25, 0xff8a30);
      for (let i = 0; i < 40 * scale; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 3 + Math.random() * 9 * scale;
        sparks.spawn({ x, y, z, vx: Math.cos(a) * sp, vy: 2 + Math.random() * 7, vz: Math.sin(a) * sp, max: 0.4 + Math.random() * 0.6, s0: 0.5, s1: 0.05, r: 1, g: 0.6 + Math.random() * 0.2, b: 0.25, a: 1, grav: 12, drag: 1 });
      }
      for (let i = 0; i < 10 * scale; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = Math.random() * 2.5;
        smoke.spawn({ x, y: y + 0.5, z, vx: Math.cos(a) * sp, vy: 1 + Math.random() * 2, vz: Math.sin(a) * sp, max: 1.6 + Math.random(), s0: 1.2 * scale, s1: 3.6 * scale, r: 0.16, g: 0.14, b: 0.12, a: 0.6, grav: -0.3, drag: 1 });
      }
      // Fireball core
      for (let i = 0; i < 8 * scale; i++) {
        sparks.spawn({ x: x + (Math.random() - 0.5), y: y + 0.4, z: z + (Math.random() - 0.5), vx: (Math.random() - 0.5) * 2, vy: 1.5, vz: (Math.random() - 0.5) * 2, max: 0.35, s0: 2.6 * scale, s1: 0.5, r: 1, g: 0.5, b: 0.15, a: 0.8, grav: 0, drag: 2 });
      }
    },
    blood(x, y, z) {
      // Robots leak dark oil instead
      for (let i = 0; i < 4; i++) {
        sparks.spawn({ x, y, z, vx: (Math.random() - 0.5) * 3, vy: Math.random() * 3, vz: (Math.random() - 0.5) * 3, max: 0.3, s0: 0.25, s1: 0.05, r: 1, g: 0.85, b: 0.5, a: 1, grav: 12, drag: 1 });
      }
    },
    update(dt) {
      sparks.update(dt);
      smoke.update(dt);
      for (const t of tracers) {
        if (!t.mesh.visible) continue;
        t.life += dt;
        if (t.life >= t.max) t.mesh.visible = false;
      }
      for (const f of flashes) {
        if (f.life >= f.max) {
          f.light.intensity = 0;
          continue;
        }
        f.life += dt;
        f.light.intensity = f.peak * (1 - f.life / f.max);
      }
    },
    dispose() {
      sparks.dispose();
      smoke.dispose();
      for (const t of tracers) scene.remove(t.mesh);
      for (const f of flashes) {
        scene.remove(f.light);
        f.light.dispose();
      }
      tracerMat.dispose();
      enemyTracerMat.dispose();
      tracerGeo.dispose();
    },
  };
  return fx;
}
