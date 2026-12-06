import * as THREE from "three";

const profile = new THREE.CatmullRomCurve3([
  new THREE.Vector3(1.23, -1.02, 0.44),
  new THREE.Vector3(1.24, -1.01, 0.45),
  new THREE.Vector3(1.08, -0.99, 0.43),
  new THREE.Vector3(0.67, -0.96, 0.38),
  new THREE.Vector3(0.35, -0.94, 0.34),
  new THREE.Vector3(0.19, -0.94, 0.32),
  new THREE.Vector3(0.13, -0.96, 0.33),
  new THREE.Vector3(0.12, -0.98, 0.35),
]);

function bootPoint(angle, v, offset = 0) {
  const p = profile.getPoint(v);
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const x = (p.x + p.y) / 2 + ((p.x - p.y) / 2 + offset) * c;
  const width = p.z * (1 - 0.1 * Math.max(0, -c));
  const wrinkle = (0.009 * Math.sin(v * 48 + angle * 2.7) + 0.004 * Math.sin(v * 79 - angle * 5))
    * Math.exp(-(((v - 0.39) / 0.12) ** 2)) * (0.35 + Math.abs(s) * 0.65);
  return new THREE.Vector3(
    x + wrinkle * c,
    v * 1.58 + 0.035 * Math.max(c, 0) * (1 - v) ** 8 - v ** 8 * 0.065 * Math.max(-c, 0),
    (width + offset + wrinkle) * s,
  );
}

function surface(point, columns, rows) {
  const positions = [], uvs = [], indices = [];
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= columns; i++) {
      positions.push(...point(i / columns, j / rows).toArray());
      uvs.push(i / columns, j / rows);
      if (i < columns && j < rows) {
        const a = j * (columns + 1) + i;
        indices.push(a, a + columns + 2, a + 1, a, a + columns + 1, a + columns + 2);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function createDetailedQuadSkate(side, mats, disposables) {
  const root = new THREE.Group();
  const parts = Object.fromEntries(["boot", "sole", "plate", "trucks", "toeStop"].map(name => {
    const group = new THREE.Group();
    group.name = name;
    root.add(group);
    return [name, group];
  }));
  let target = parts.boot;
  const track = (geometry) => { disposables.push(geometry); return geometry; };
  const mesh = (geometry, material, parent = target) => {
    const result = new THREE.Mesh(track(geometry), material);
    result.castShadow = true;
    result.receiveShadow = true;
    parent.add(result);
    return result;
  };
  const tube = (points, radius, material, parent = target, closed = false) => {
    const curve = new THREE.CatmullRomCurve3(points, closed);
    const segments = Math.max(20, points.length * 3);
    const geometry = new THREE.TubeGeometry(curve, segments, radius, 10, closed);
    if (material === mats.lace) {
      const frames = curve.computeFrenetFrames(segments, closed);
      const positions = geometry.attributes.position;
      const delta = new THREE.Vector3();
      for (let i = 0; i <= segments; i++) {
        const center = curve.getPointAt(i / segments);
        for (let j = 0; j <= 10; j++) {
          const index = i * 11 + j;
          delta.fromBufferAttribute(positions, index).sub(center);
          const normal = delta.dot(frames.normals[i]) * 0.42;
          const binormal = delta.dot(frames.binormals[i]) * 1.45;
          delta.copy(center).addScaledVector(frames.normals[i], normal).addScaledVector(frames.binormals[i], binormal);
          positions.setXYZ(index, delta.x, delta.y, delta.z);
        }
      }
      geometry.computeVertexNormals();
    }
    return mesh(geometry, material, parent);
  };
  const samples = (fn, count = 48) => Array.from({ length: count + 1 }, (_, i) => fn(i / count));
  const stitches = (points) => {
    const curve = new THREE.CatmullRomCurve3(points);
    const count = Math.ceil(curve.getLength() / 0.032);
    const geometry = track(new THREE.CylinderGeometry(0.0023, 0.0023, 1, 5));
    const thread = new THREE.InstancedMesh(geometry, mats.thread, count);
    const matrix = new THREE.Matrix4(), rotation = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < count; i++) {
      const a = curve.getPointAt(i / count), b = curve.getPointAt((i + 0.57) / count);
      const direction = b.clone().sub(a);
      rotation.setFromUnitVectors(up, direction.clone().normalize());
      matrix.compose(a.add(b).multiplyScalar(0.5), rotation, new THREE.Vector3(1, direction.length(), 1));
      thread.setMatrixAt(i, matrix);
    }
    thread.instanceMatrix.needsUpdate = true;
    thread.castShadow = true;
    thread.receiveShadow = true;
    target.add(thread);
  };

  mesh(surface((u, v) => bootPoint(u * Math.PI * 2, v), 96, 64), mats.leather);
  mesh(surface((u, v) => {
    const point = bootPoint(u * Math.PI * 2, 1 - v * 0.35, -0.062);
    return point;
  }, 80, 12), mats.lining);
  mesh(surface((u, v) => bootPoint(u * Math.PI * 2, 0.90 + v * 0.10, Math.sin(v * Math.PI) * 0.027), 96, 12), mats.panel);
  const cavity = mesh(new THREE.CircleGeometry(0.31, 48), mats.lining);
  cavity.rotation.x = -Math.PI / 2;
  cavity.scale.x = 1.5;
  cavity.position.set(-0.43, 1.02, 0);
  tube(samples(t => bootPoint(t * Math.PI * 2, 1, -0.008)), 0.019, mats.trim, target, true);
  tube(samples(t => bootPoint(t * Math.PI * 2, 0.98, -0.04)), 0.031, mats.lining, target, true);
  stitches(samples(t => bootPoint(t * Math.PI * 2, 0.947, 0.025)));

  mesh(surface((u, v) => bootPoint((u - 0.5) * 0.78, 0.25 + v * 0.76, 0.024), 20, 40), mats.tongue);
  for (const sign of [-1, 1]) {
    mesh(surface((u, v) => {
      const angle = sign * (0.62 + u * 2.33);
      const top = 0.20 + 0.48 * Math.sin(u * Math.PI * 0.85) ** 0.8;
      return bootPoint(angle, 0.115 + v * top, 0.011 + Math.sin(v * Math.PI) * 0.006);
    }, 52, 24), mats.panel);
    stitches(samples(t => {
      const angle = sign * (0.62 + t * 2.33);
      return bootPoint(angle, 0.115 + 0.20 + 0.48 * Math.sin(t * Math.PI * 0.85) ** 0.8, 0.017);
    }));
    tube(samples(t => bootPoint(sign * 0.47, 0.24 + t * 0.70, 0.013)), 0.012, mats.trim);
    stitches(samples(t => bootPoint(sign * 0.56, 0.24 + t * 0.69, 0.013)));
    const panel = samples(t => bootPoint(sign * (0.74 + t * 1.82), 0.15 + Math.sin(t * Math.PI) * 0.22, 0.012));
    tube(panel, 0.004, mats.seam);
    stitches(samples(t => bootPoint(sign * (0.74 + t * 1.82), 0.17 + Math.sin(t * Math.PI) * 0.22, 0.013)));
    stitches(samples(t => bootPoint(Math.PI + sign * 0.16, 0.10 + t * 0.85, 0.014)));
  }
  tube(samples(t => bootPoint(t * Math.PI * 2, 0.065, 0.014)), 0.004, mats.seam, target, true);
  stitches(samples(t => bootPoint(t * Math.PI * 2, 0.085, 0.014)));
  mesh(surface((u, v) => bootPoint(Math.PI + (u - 0.5) * 0.24, 0.08 + v * 0.9, 0.014), 8, 40), mats.trim);
  tube([
    new THREE.Vector3(-1.005, 1.37, -0.065), new THREE.Vector3(-1.08, 1.68, -0.06),
    new THREE.Vector3(-1.08, 1.68, 0.06), new THREE.Vector3(-1.005, 1.37, 0.065),
  ], 0.022, mats.trim);

  const eyelets = [];
  const eyeletGeo = track(new THREE.TorusGeometry(0.027, 0.006, 12, 24));
  for (let row = 0; row < 8; row++) {
    const v = 0.27 + row * 0.091;
    const pair = [-1, 1].map(sign => {
      const point = bootPoint(sign * 0.43, v, 0.039);
      const eyelet = new THREE.Mesh(eyeletGeo, mats.polishedMetal);
      eyelet.castShadow = true;
      eyelet.receiveShadow = true;
      target.add(eyelet);
      eyelet.position.copy(point);
      const normal = bootPoint(sign * 0.43, v, 0.1).sub(bootPoint(sign * 0.43, v));
      normal.y = v < 0.45 ? 0.15 : 0.03;
      eyelet.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal.normalize());
      return point;
    });
    eyelets.push(pair);
    if (row > 0) {
      for (let direction = 0; direction < 2; direction++) {
        const mid = bootPoint(0, v - 0.0455, 0.055 + direction * 0.012);
        const lace = tube([eyelets[row - 1][direction], mid, pair[1 - direction]], 0.014, mats.lace);
        lace.castShadow = false;
      }
    }
  }
  const knotPoint = bootPoint(0, 0.94, 0.071);
  const knot = mesh(new THREE.SphereGeometry(0.035, 16, 12), mats.lace);
  knot.position.copy(knotPoint);
  for (const sign of [-1, 1]) {
    tube([
      knotPoint, knotPoint.clone().add(new THREE.Vector3(0.06, 0.065, sign * 0.18)),
      knotPoint.clone().add(new THREE.Vector3(0.09, -0.025, sign * 0.23)), knotPoint,
    ], 0.013, mats.lace);
    tube([
      knotPoint, knotPoint.clone().add(new THREE.Vector3(0.09, -0.12, sign * 0.14)),
      knotPoint.clone().add(new THREE.Vector3(0.11, -0.28, sign * 0.18)),
    ], 0.012, mats.lace);
    const tip = mesh(new THREE.CylinderGeometry(0.0125, 0.0125, 0.055, 12), mats.polishedMetal);
    tip.position.copy(knotPoint).add(new THREE.Vector3(0.11, -0.285, sign * 0.18));
  }

  const footprint = (scale = 1) => {
    const shape = new THREE.Shape();
    for (let i = 0; i <= 96; i++) {
      const point = bootPoint(i / 96 * Math.PI * 2, 0);
      if (i === 0) shape.moveTo(point.x * scale, -point.z * scale);
      else shape.lineTo(point.x * scale, -point.z * scale);
    }
    return shape;
  };
  const extrude = (shape, depth, bevel, material, y) => {
    const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, steps: 1 });
    geometry.rotateX(-Math.PI / 2);
    const result = mesh(geometry, material);
    result.position.y = y;
    return result;
  };
  target = parts.sole;
  extrude(footprint(1.045), 0.045, 0.012, mats.welt, -0.045);
  extrude(footprint(1.055), 0.085, 0.018, mats.rubber, -0.14);
  const heel = new THREE.Shape();
  heel.moveTo(-1.03, -0.17);
  heel.quadraticCurveTo(-1.1, 0, -1.03, 0.17);
  heel.quadraticCurveTo(-0.83, 0.36, -0.42, 0.33);
  heel.lineTo(-0.34, -0.33);
  heel.quadraticCurveTo(-0.83, -0.36, -1.03, -0.17);
  extrude(heel, 0.17, 0.018, mats.welt, -0.32);
  extrude(heel, 0.045, 0.01, mats.rubber, -0.36);
  for (const y of [-0.20, -0.25, -0.30]) {
    tube(samples(t => new THREE.Vector3(-0.69 + Math.cos(t * Math.PI * 2) * 0.35, y, Math.sin(t * Math.PI * 2) * 0.325)), 0.004, mats.seam, target, true);
  }

  target = parts.plate;
  const plate = new THREE.Shape();
  plate.moveTo(-0.91, -0.15); plate.lineTo(0.91, -0.15);
  plate.quadraticCurveTo(1.04, 0, 0.91, 0.15); plate.lineTo(-0.91, 0.15);
  plate.quadraticCurveTo(-1.04, 0, -0.91, -0.15);
  extrude(plate, 0.065, 0.025, mats.metal, -0.37);
  for (const x of [-0.73, 0.76]) {
    for (const z of [-0.11, 0.11]) {
      const bolt = mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.024, 6), mats.polishedMetal);
      bolt.position.set(x, -0.283, z);
    }
  }
  target = parts.trucks;
  for (const x of [-0.66, 0.72]) {
    const mount = mesh(new THREE.CylinderGeometry(0.11, 0.13, x > 0 ? 0.17 : 0.065, 24), mats.metal);
    mount.position.set(x, x > 0 ? -0.23 : -0.32, 0);
    const kingpin = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.31, 16), mats.metal);
    kingpin.position.set(x, -0.48, 0);
    kingpin.rotation.z = x > 0 ? -0.24 : 0.24;
    for (const y of [-0.42, -0.54]) {
      const cushion = mesh(new THREE.CylinderGeometry(0.087, 0.095, 0.07, 24), mats.trim);
      cushion.position.set(x, y, 0);
      const washer = mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.017, 24), mats.metal);
      washer.position.set(x, y - 0.04, 0);
    }
    tube([new THREE.Vector3(x - 0.14, -0.36, 0), new THREE.Vector3(x, -0.60, 0)], 0.06, mats.metal);
    const axle = mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.3, 20), mats.metal);
    axle.rotation.x = Math.PI / 2;
    axle.position.set(x, -0.64, 0);
    const hanger = mesh(new THREE.CylinderGeometry(0.067, 0.083, 0.91, 32), mats.metal);
    hanger.rotation.x = Math.PI / 2;
    hanger.position.copy(axle.position);
  }
  const stop = new THREE.Group();
  stop.position.set(1.09, -0.31, 0);
  stop.rotation.z = 0.38;
  parts.toeStop.add(stop);
  mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.26, 16), mats.metal, stop).position.y = -0.08;
  mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.045, 6), mats.metal, stop).position.y = -0.025;
  const stopPoints = [[0,-0.12],[0.1,-0.12],[0.16,-0.16],[0.20,-0.28],[0.19,-0.31],[0,-0.31]];
  mesh(new THREE.LatheGeometry(stopPoints.map(p => new THREE.Vector2(...p)), 48), mats.trim, stop);

  const wheels = [];
  const tireProfile = [[0.16,-0.145],[0.25,-0.145],[0.285,-0.141],[0.306,-0.13],[0.322,-0.115],[0.329,-0.10]];
  for (let i = 0; i <= 80; i++) {
    const y = -0.095 + i / 80 * 0.19;
    const groove = 0.0013 * Math.exp(-((Math.sin(y * Math.PI / 0.025) / 0.20) ** 2));
    tireProfile.push([0.33 - groove, y]);
  }
  tireProfile.push([0.329,0.10],[0.322,0.115],[0.306,0.13],[0.285,0.141],[0.25,0.145],[0.16,0.145],[0.16,-0.145]);
  const tireGeo = track(new THREE.LatheGeometry(tireProfile.map(p => new THREE.Vector2(...p)), 64));
  const hubGeo = track(new THREE.CylinderGeometry(0.168, 0.168, 0.245, 48));
  const ringGeo = track(new THREE.TorusGeometry(0.259, 0.0025, 4, 64));
  const bearingGeo = track(new THREE.CylinderGeometry(0.096, 0.096, 0.017, 40));
  const sealGeo = track(new THREE.CylinderGeometry(0.077, 0.077, 0.019, 40));
  const nutGeo = track(new THREE.CylinderGeometry(0.042, 0.042, 0.027, 6));
  const labelGeo = track(new THREE.RingGeometry(0.175, 0.29, 64));
  const bearingRimGeo = track(new THREE.TorusGeometry(0.085, 0.004, 8, 40));
  const insetGeo = track(new THREE.SphereGeometry(0.023, 10, 8));

  const sharedMesh = (geometry, material, parent) => {
    const result = new THREE.Mesh(geometry, material);
    result.castShadow = true;
    result.receiveShadow = true;
    parent.add(result);
    return result;
  };

  for (const x of [-0.66, 0.72]) {
    for (const sign of [-1, 1]) {
      const wheel = new THREE.Group();
      wheel.position.set(x, -0.64, sign * 0.53);
      wheel.rotation.x = Math.PI / 2;
      root.add(wheel);
      sharedMesh(tireGeo, mats.urethane, wheel);
      sharedMesh(hubGeo, mats.hub, wheel);
      for (const face of [-1, 1]) {
        const label = sharedMesh(labelGeo, mats.wheelLabel, wheel);
        label.rotation.x = -face * Math.PI / 2;
        label.position.y = face * 0.148;
        label.castShadow = false;
        label.receiveShadow = false;
        const rim = sharedMesh(bearingRimGeo, mats.polishedMetal, wheel);
        rim.rotation.x = Math.PI / 2;
        rim.position.y = face * 0.149;
        const ring = sharedMesh(ringGeo, mats.wheelLine, wheel);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = face * 0.145;
        const bearing = sharedMesh(bearingGeo, mats.metal, wheel);
        bearing.position.y = face * 0.134;
        const seal = sharedMesh(sealGeo, mats.rubber, wheel);
        seal.position.y = face * 0.143;
        const nut = sharedMesh(nutGeo, mats.polishedMetal, wheel);
        nut.position.y = face * 0.159;
        for (let i = 0; i < 8; i++) {
          const angle = i / 8 * Math.PI * 2;
          const inset = sharedMesh(insetGeo, mats.rubber, wheel);
          inset.scale.set(0.8, 0.18, 1.4);
          inset.rotation.y = -angle;
          inset.position.set(Math.cos(angle) * 0.122, face * 0.125, Math.sin(angle) * 0.122);
        }
      }
      wheel.userData.assembledPosition = wheel.position.clone();
      wheels.push(wheel);
    }
  }
  return { root, wheels, parts };
}
