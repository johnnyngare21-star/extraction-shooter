import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Collects transformed primitive geometry per material and merges it into one
// mesh per material. Keeps draw calls low for a city built entirely in code.

const tmp = new THREE.Object3D();
const shared = {
  box: new THREE.BoxGeometry(1, 1, 1),
};
const cylCache = new Map();
function cylGeo(seg) {
  if (!cylCache.has(seg)) cylCache.set(seg, new THREE.CylinderGeometry(1, 1, 1, seg));
  return cylCache.get(seg);
}

export class Batch {
  // chunk: if set, geometry is also split into square XZ tiles of this size so
  // each merged mesh covers a small area and can be frustum-culled.
  constructor(chunk = 0) {
    this.lists = new Map();
    this.chunk = chunk;
  }

  addGeo(geo, mat, matrix) {
    const g = geo.clone();
    g.applyMatrix4(matrix);
    let key = mat.uuid;
    if (this.chunk) {
      const e = matrix.elements;
      key += `:${Math.floor(e[12] / this.chunk)}:${Math.floor(e[14] / this.chunk)}`;
    }
    if (!this.lists.has(key)) this.lists.set(key, { mat, geos: [] });
    this.lists.get(key).geos.push(g);
  }

  // Axis-aligned (optionally Y-rotated) box; x,y,z is the centre.
  box(mat, w, h, d, x, y, z, rotY = 0, rotX = 0, rotZ = 0) {
    tmp.position.set(x, y, z);
    tmp.rotation.set(rotX, rotY, rotZ, 'YXZ');
    tmp.scale.set(w, h, d);
    tmp.updateMatrix();
    this.addGeo(shared.box, mat, tmp.matrix);
  }

  cyl(mat, r, h, x, y, z, seg = 10, rotX = 0, rotZ = 0, rotY = 0, rTopScale = 1) {
    tmp.position.set(x, y, z);
    tmp.rotation.set(rotX, rotY, rotZ, 'YXZ');
    tmp.scale.set(r, h, r);
    tmp.updateMatrix();
    let geo = cylGeo(seg);
    if (rTopScale !== 1) {
      const key = `${seg}:${rTopScale}`;
      if (!cylCache.has(key)) cylCache.set(key, new THREE.CylinderGeometry(rTopScale, 1, 1, seg));
      geo = cylCache.get(key);
    }
    this.addGeo(geo, mat, tmp.matrix);
  }

  // Box placed relative to a local frame (origin ox,oz rotated by rot)
  boxLocal(mat, w, h, d, lx, y, lz, ox, oz, rot, extraRot = 0) {
    const c = Math.cos(rot), s = Math.sin(rot);
    this.box(mat, w, h, d, ox + lx * c + lz * s, y, oz - lx * s + lz * c, rot + extraRot);
  }

  cylLocal(mat, r, h, lx, y, lz, ox, oz, rot, seg = 10, rotX = 0, rotZ = 0) {
    const c = Math.cos(rot), s = Math.sin(rot);
    this.cyl(mat, r, h, ox + lx * c + lz * s, y, oz - lx * s + lz * c, seg, rotX, rotZ, rot);
  }

  build(parent, { castShadow = true, receiveShadow = true } = {}) {
    const meshes = [];
    for (const { mat, geos } of this.lists.values()) {
      if (!geos.length) continue;
      const merged = mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = receiveShadow;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      parent.add(mesh);
      meshes.push(mesh);
    }
    this.lists.clear();
    return meshes;
  }
}
