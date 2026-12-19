import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const TAU = Math.PI * 2;
export const sample = (fn, n = 64) => Array.from({length: n + 1}, (_, i) => fn(i / n));

// A fitted grid with physical UV coordinates, also used for rolled cut edges.
export function skin(point, cols, rows, uv = (u, v) => [u, v]) {
  const xyz = [], tex = [], faces = [];
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      const u = i / cols, v = j / rows, p = point(u, v);
      xyz.push(p.x, p.y, p.z);
      tex.push(...uv(u, v, p));
      if (i < cols && j < rows) {
        const a = j * (cols + 1) + i, b = a + cols + 1;
        faces.push(a, b + 1, a + 1, a, b, b + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(xyz, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(tex, 2));
  g.setIndex(faces);
  g.computeVertexNormals();
  return g;
}

export function add(parent, geometry, material) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function piping(parent, points, radius, material, closed = false) {
  const curve = new THREE.CatmullRomCurve3(closed ? points.slice(0, -1) : points, closed);
  return add(parent, new THREE.TubeGeometry(curve, points.length + 6, radius, 8, closed), material);
}

// Pack the static detail within each animation group, never across joints.
export function consolidate(group, disposables) {
  const batches = new Map();
  for (const obj of [...group.children]) {
    if (!obj.isMesh || obj.isInstancedMesh) continue;
    obj.updateMatrix();
    const g = obj.geometry;
    if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
    if (obj.material.vertexColors && !g.hasAttribute("color")) {
      g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*3).fill(1),3));
    }
    g.applyMatrix4(obj.matrix);
    if (!batches.has(obj.material)) batches.set(obj.material, []);
    batches.get(obj.material).push(g);
    group.remove(obj);
  }
  for (const [mat, batch] of batches) {
    const merged = batch.length === 1 ? batch[0] : mergeGeometries(batch);
    if (batch.length > 1) batch.forEach(g => g.dispose());
    disposables.push(merged);
    add(group, merged, mat);
  }
}

// Each thread arches gently above the leather and turns down at both ends.
// The local X axis spans the needle holes and Z is the exterior normal.
export function seamBuilder(parent, mats, disposables) {
  const spans = [], holes = [];
  function stitch(point, normal, pitch = 0.041, radius = 0.004) {
    const path = new THREE.CatmullRomCurve3(sample(point, 112));
    path.arcLengthDivisions = 480;
    const count = Math.max(1, Math.round(path.getLength() / pitch));
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      const a = path.getPointAt(t - 0.39 / count), b = path.getPointAt(t + 0.39 / count);
      const mid = path.getPointAt(t), x = b.clone().sub(a);
      const length = x.length();
      x.normalize();
      const y = normal(path.getUtoTmapping(t)).cross(x).normalize();
      const z = x.clone().cross(y);
      const frame = new THREE.Matrix4().makeBasis(x, y, z);
      spans.push(frame.clone().scale(V(length, radius, radius)).setPosition(mid));
      for (const p of [a, b]) {
        holes.push(frame.clone().scale(V(radius * 1.08, radius * 1.2, radius * 0.55)).setPosition(p));
      }
    }
  }
  function finish() {
    const curve = new THREE.CubicBezierCurve3(
      V(-0.5, 0, -0.65), V(-0.39, 0, 1.65), V(0.39, 0, 1.65), V(0.5, 0, -0.65)
    );
    // Build the strand at its physical aspect ratio before scaling per instance.
    for (const p of [curve.v0, curve.v1, curve.v2, curve.v3]) p.x *= 8;
    const strand = new THREE.TubeGeometry(curve, 6, 1, 7);
    strand.scale(1 / 8, 1, 1);
    const uv = strand.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i));
    const instances = (geo, mat, transforms) => {
      const mesh = new THREE.InstancedMesh(geo, mat, transforms.length);
      transforms.forEach((m, i) => mesh.setMatrixAt(i, m));
      mesh.receiveShadow = true;
      parent.add(mesh);
      disposables.push(geo, mesh);
    };
    instances(strand, mats.thread, spans);
    instances(new THREE.CircleGeometry(1, 8).translate(0, 0, 0.35), mats.recess, holes);
  }
  return { stitch, finish };
}

// Sweep a rounded rectangular section along a textile or leather strip.
// The flat face tracks the tongue normal, including around the bow.
export function ribbon(parent, path, face, width, depth, material, repeats = 0.048, segments = 40) {
  const frames = [];
  let previous;
  for (let j = 0; j <= segments; j++) {
    const t = j / segments, tangent = path.getTangentAt(t);
    let across = tangent.clone().cross(face(t));
    if (across.lengthSq() < 0.001 && previous) across = previous.clone().projectOnPlane(tangent);
    if (previous && previous.dot(across) < 0) across.negate();
    previous = across.normalize();
    frames.push({ p: path.getPointAt(t), across: previous, normal: previous.clone().cross(tangent) });
  }
  const round = x => Math.sign(x) * Math.pow(Math.abs(x), 0.57);
  const length = path.getLength();
  const g = skin((u, v) => {
    const f = frames[Math.round(v * segments)];
    const w = typeof width === "function" ? width(v) : width;
    const d = typeof depth === "function" ? depth(v) : depth;
    return f.p.clone().addScaledVector(f.across, round(Math.cos(TAU * u)) * w / 2)
      .addScaledVector(f.normal, round(Math.sin(TAU * u)) * d / 2);
  }, 16, segments, (u, v) => [u, v * length / repeats]);
  add(parent, g, material);
  return frames;
}
