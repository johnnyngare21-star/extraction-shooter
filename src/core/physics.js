import RAPIER from '@dimforge/rapier3d-compat';

// Thin wrapper over a Rapier world: static geometry, kinematic characters and
// raycasts for hitscan and line of sight. Everything moves on the XZ plane.

export const GROUP = {
  WORLD: 0x0001,
  PLAYER: 0x0002,
  ENEMY: 0x0004,
};

// Rapier interaction groups: high 16 bits = membership, low 16 bits = filter.
export const groups = (member, filter) => ((member & 0xffff) << 16) | (filter & 0xffff);

export const MASK = {
  world: groups(GROUP.WORLD, 0xffff),
  player: groups(GROUP.PLAYER, GROUP.WORLD | GROUP.ENEMY),
  enemy: groups(GROUP.ENEMY, GROUP.WORLD | GROUP.PLAYER | GROUP.ENEMY),
  // Ray filters (membership bits don't matter for queries except the test against filter)
  rayFromPlayer: groups(0xffff, GROUP.WORLD | GROUP.ENEMY),
  rayFromEnemy: groups(0xffff, GROUP.WORLD | GROUP.PLAYER),
  rayWorld: groups(0xffff, GROUP.WORLD),
  moveEnemy: groups(GROUP.ENEMY, GROUP.WORLD | GROUP.PLAYER),
  movePlayer: groups(GROUP.PLAYER, GROUP.WORLD | GROUP.ENEMY),
};

export function createPhysics() {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  const controller = world.createCharacterController(0.02);
  controller.setSlideEnabled(true);
  controller.enableAutostep(0.3, 0.2, false);
  controller.setApplyImpulsesToDynamicBodies(false);

  // Map collider handle -> owner object (enemy, player, prop) for hit resolution
  const owners = new Map();
  const ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 });

  function addBox(cx, cy, cz, hx, hy, hz, rotY = 0, owner = null) {
    const desc = RAPIER.ColliderDesc.cuboid(hx, hy, hz)
      .setTranslation(cx, cy, cz)
      .setCollisionGroups(MASK.world);
    if (rotY) desc.setRotation(quatY(rotY));
    const c = world.createCollider(desc);
    if (owner) owners.set(c.handle, owner);
    return c;
  }

  function addCylinder(cx, cy, cz, r, hy, owner = null) {
    const desc = RAPIER.ColliderDesc.cylinder(hy, r).setTranslation(cx, cy, cz).setCollisionGroups(MASK.world);
    const c = world.createCollider(desc);
    if (owner) owners.set(c.handle, owner);
    return c;
  }

  function addCharacter(x, z, radius, halfHeight, mask, owner) {
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, halfHeight + radius, z),
    );
    const collider = world.createCollider(
      RAPIER.ColliderDesc.capsule(halfHeight, radius).setCollisionGroups(mask),
      body,
    );
    owners.set(collider.handle, owner);
    return { body, collider };
  }

  function moveCharacter(ch, dx, dz, moveMask) {
    controller.computeColliderMovement(ch.collider, { x: dx, y: 0, z: dz }, undefined, moveMask);
    const m = controller.computedMovement();
    const t = ch.body.translation();
    // Nothing in this game is dynamic, so positions are set directly and step()
    // only refreshes collider poses and the query structures (no solver run).
    ch.body.setTranslation({ x: t.x + m.x, y: t.y, z: t.z + m.z }, false);
    return m;
  }

  function removeCharacter(ch) {
    owners.delete(ch.collider.handle);
    world.removeRigidBody(ch.body);
  }

  function removeCollider(c) {
    owners.delete(c.handle);
    world.removeCollider(c, false);
  }

  // Returns { point:{x,y,z}, normal, dist, owner, collider } or null
  function raycast(ox, oy, oz, dx, dy, dz, maxDist, filter, exclude) {
    ray.origin.x = ox; ray.origin.y = oy; ray.origin.z = oz;
    ray.dir.x = dx; ray.dir.y = dy; ray.dir.z = dz;
    const hit = world.castRayAndGetNormal(ray, maxDist, true, undefined, filter, exclude);
    if (!hit) return null;
    const d = hit.timeOfImpact;
    return {
      point: { x: ox + dx * d, y: oy + dy * d, z: oz + dz * d },
      normal: hit.normal,
      dist: d,
      collider: hit.collider,
      owner: owners.get(hit.collider.handle) || null,
    };
  }

  // Clear line between two points against static world only
  function lineOfSight(ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const len = Math.hypot(dx, dy, dz);
    if (len < 0.001) return true;
    const hit = raycast(ax, ay, az, dx / len, dy / len, dz / len, len, MASK.rayWorld);
    return !hit;
  }

  function step() {
    world.propagateModifiedBodyPositionsToColliders();
    world.updateSceneQueries();
  }

  function dispose() {
    owners.clear();
    world.free();
  }

  return {
    world,
    addBox,
    addCylinder,
    addCharacter,
    moveCharacter,
    removeCharacter,
    removeCollider,
    raycast,
    lineOfSight,
    step,
    dispose,
    owners,
  };
}

function quatY(a) {
  return { x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) };
}
