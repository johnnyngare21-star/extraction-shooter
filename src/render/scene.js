import * as THREE from 'three';

// Renderer, scene, camera and global atmosphere (fog, ambient, moon).
// The camera sits high and angled, following a target with a lead toward the aim point.

const CAM_OFFSET = new THREE.Vector3(0, 22, 13);

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  return renderer;
}

export function createStage(renderer) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.5, 140);

  const target = new THREE.Vector3();
  const lookAt = new THREE.Vector3();
  const desired = new THREE.Vector3();
  let shake = 0;

  function setAtmosphere(opts = {}) {
    const fogColour = new THREE.Color(opts.fog ?? 0x1a1410);
    scene.background = fogColour.clone();
    scene.fog = new THREE.FogExp2(fogColour, opts.fogDensity ?? 0.028);

    // Clear lights from previous map
    for (const l of scene.children.filter((c) => c.userData.globalLight)) scene.remove(l);

    const hemi = new THREE.HemisphereLight(opts.sky ?? 0x2a2e38, opts.ground ?? 0x1a120a, opts.hemi ?? 0.55);
    hemi.userData.globalLight = true;
    scene.add(hemi);

    // Dim, cold "moonlight" through smog for silhouettes and long soft shadows
    const moon = new THREE.DirectionalLight(opts.moon ?? 0x5a6478, opts.moonIntensity ?? 0.45);
    moon.position.set(-30, 50, -20);
    moon.castShadow = true;
    moon.shadow.mapSize.set(2048, 2048);
    const s = 34;
    Object.assign(moon.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 120 });
    moon.shadow.bias = -0.0008;
    moon.shadow.normalBias = 0.03;
    moon.userData.globalLight = true;
    scene.add(moon);
    scene.add(moon.target);
    moon.target.userData.globalLight = true;
    stage.moon = moon;
  }

  function follow(pos, aim, dt, snap = false) {
    // Lead a little toward the aim point so the player sees where they're shooting
    desired.copy(pos);
    if (aim) {
      desired.x += (aim.x - pos.x) * 0.22;
      desired.z += (aim.z - pos.z) * 0.22;
    }
    if (snap) target.copy(desired);
    else target.lerp(desired, 1 - Math.exp(-dt * 6));

    camera.position.copy(target).add(CAM_OFFSET);
    if (shake > 0) {
      camera.position.x += (Math.random() - 0.5) * shake;
      camera.position.y += (Math.random() - 0.5) * shake;
      camera.position.z += (Math.random() - 0.5) * shake;
      shake = Math.max(0, shake - dt * 3);
    }
    lookAt.copy(target);
    camera.lookAt(lookAt);

    if (stage.moon) {
      stage.moon.position.set(target.x - 30, 50, target.z - 20);
      stage.moon.target.position.copy(target);
    }
  }

  function addShake(amount) {
    shake = Math.min(1.2, shake + amount);
  }

  function resize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  }
  window.addEventListener('resize', resize);

  const stage = { scene, camera, setAtmosphere, follow, addShake, moon: null };
  return stage;
}
