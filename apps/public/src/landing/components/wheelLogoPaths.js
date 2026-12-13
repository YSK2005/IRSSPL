import * as THREE from "three";

/**
 * Generates a tileable procedural chevron tire-track texture with bold
 * twin-column lugs and distressed rubber edges.
 */
function createTireTrackTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");

  ctx.clearRect(0, 0, 256, 256);

  let seed = 48271;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const rows = 4;
  const rowH = 256 / rows;
  ctx.fillStyle = "#C40018";

  for (let r = 0; r < rows; r += 1) {
    const y0 = r * rowH;
    // Left chevron lug
    ctx.beginPath();
    ctx.moveTo(20, y0 + 18);
    ctx.lineTo(117, y0 + 2);
    ctx.lineTo(117, y0 + 38);
    ctx.lineTo(20, y0 + 54);
    ctx.closePath();
    ctx.fill();

    // Right chevron lug
    ctx.beginPath();
    ctx.moveTo(236, y0 + 18);
    ctx.lineTo(139, y0 + 2);
    ctx.lineTo(139, y0 + 38);
    ctx.lineTo(236, y0 + 54);
    ctx.closePath();
    ctx.fill();
  }

  // Organic distress grit inside lugs
  ctx.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 420; i += 1) {
    const x = 16 + rand() * 224;
    const y = rand() * 256;
    const r = 0.8 + rand() * 2.4;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Outer rubber edge scuffs & terracotta dust specks
  ctx.globalCompositeOperation = "source-over";
  for (let i = 0; i < 260; i += 1) {
    const isLeft = rand() < 0.5;
    const x = isLeft ? 3 + rand() * 26 : 227 + rand() * 26;
    const y = rand() * 256;
    const r = 0.7 + rand() * 2.2;
    ctx.fillStyle = rand() < 0.78 ? "rgba(92, 30, 46, 0.85)" : "rgba(232, 213, 188, 0.55)";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/**
 * Builds a flat ribbon BufferGeometry following a 3D curve so textured tire
 * tracks unroll directly behind each rolling wheel via setDrawRange().
 */
function createTrackRibbonGeometry(path, width = 0.42, segments = 160) {
  const pathLength = Math.max(0.1, path.getLength());
  const planeNormal = new THREE.Vector3(0, Math.SQRT1_2, Math.SQRT1_2);
  const sideVec = new THREE.Vector3();

  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= segments; i += 1) {
    const t = i / segments;
    const pt = path.getPointAt(t);
    const tangent = path.getTangentAt(t);
    sideVec.crossVectors(tangent, planeNormal);
    if (sideVec.lengthSq() < 1e-5) {
      sideVec.set(1, 0, 0);
    } else {
      sideVec.normalize();
    }

    const halfW = width * 0.5;
    positions.push(
      pt.x - sideVec.x * halfW,
      pt.y - sideVec.y * halfW,
      pt.z - sideVec.z * halfW,
      pt.x + sideVec.x * halfW,
      pt.y + sideVec.y * halfW,
      pt.z + sideVec.z * halfW
    );

    const vCoord = (t * pathLength) / (width * 1.15);
    uvs.push(0, vCoord, 1, vCoord);

    if (i < segments) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.setDrawRange(0, 0);
  return geometry;
}

/**
 * Generates 8 full-screen-scale 3D CurvePaths spelling "IRSSPL" across the
 * entire hero viewport (~10.4 units wide Ã— ~3.2 units tall).
 */
export function createWheelLogoPaths() {
  const paths = [];
  const sin45 = Math.SQRT1_2;
  const add = (x, draw) => {
    const path = new THREE.Path();
    draw(path);
    const pts = path
      .getSpacedPoints(72)
      .map(
        (pt) =>
          new THREE.Vector3(
            x + pt.x,
            0.45 + pt.y * sin45,
            0.25 - pt.y * sin45
          )
      );

    const clean = [];
    for (const p of pts) {
      if (clean.length === 0 || p.distanceTo(clean[clean.length - 1]) > 0.0005) {
        clean.push(p);
      }
    }

    if (clean.length >= 3) {
      paths.push(new THREE.CatmullRomCurve3(clean, false, "centripetal", 0.2));
    } else if (clean.length === 2) {
      paths.push(new THREE.LineCurve3(clean[0], clean[1]));
    }
  };

  // Left 4 wheels: I, R (stem+bowl), R (leg), S1
  // 0: I
  add(-4.75, (p) => {
    p.moveTo(0, 1.38);
    p.lineTo(0, -1.38);
  });

  // 1: R stem + bowl (filleted top-left corner for smooth wheel turn)
  add(-3.35, (p) => {
    p.moveTo(-0.56, -1.38);
    p.lineTo(-0.56, 1.14);
    p.quadraticCurveTo(-0.56, 1.38, -0.32, 1.38);
    p.lineTo(0.12, 1.38);
    p.bezierCurveTo(1.08, 1.38, 1.08, 0.06, 0.12, 0.06);
    p.lineTo(-0.56, 0.06);
  });

  // 2: R leg
  add(-3.35, (p) => {
    p.moveTo(-0.02, 0.06);
    p.lineTo(0.82, -1.38);
  });

  // 3: First S
  add(-1.38, (p) => {
    p.moveTo(0.68, 1.02);
    p.bezierCurveTo(0.04, 1.68, -0.84, 1.24, -0.66, 0.5);
    p.bezierCurveTo(-0.48, -0.08, 0.74, 0.2, 0.72, -0.66);
    p.bezierCurveTo(0.68, -1.46, -0.3, -1.62, -0.72, -0.96);
  });

  // Right 4 wheels: S2, P (stem), P (bowl), L
  // 4: Second S
  add(0.65, (p) => {
    p.moveTo(0.68, 1.02);
    p.bezierCurveTo(0.04, 1.68, -0.84, 1.24, -0.66, 0.5);
    p.bezierCurveTo(-0.48, -0.08, 0.74, 0.2, 0.72, -0.66);
    p.bezierCurveTo(0.68, -1.46, -0.3, -1.62, -0.72, -0.96);
  });

  // 5: P stem
  add(2.68, (p) => {
    p.moveTo(-0.56, -1.38);
    p.lineTo(-0.56, 1.38);
  });

  // 6: P bowl (filleted top-left corner)
  add(2.68, (p) => {
    p.moveTo(-0.56, 1.14);
    p.quadraticCurveTo(-0.56, 1.38, -0.32, 1.38);
    p.lineTo(0.14, 1.38);
    p.bezierCurveTo(1.1, 1.38, 1.1, 0.02, 0.14, 0.02);
    p.lineTo(-0.56, 0.02);
  });

  // 7: L (filleted bottom-left corner)
  add(4.56, (p) => {
    p.moveTo(-0.56, 1.38);
    p.lineTo(-0.56, -1.14);
    p.quadraticCurveTo(-0.56, -1.38, -0.32, -1.38);
    p.lineTo(0.72, -1.38);
  });

  return paths;
}

/**
 * Creates approach traces (from behind-screen foreground into the logo) plus
 * the giant full-screen "IRSSPL" chevron tire-track ribbons.
 */
export function createWheelTrails(paths, approachPaths, group) {
  const trackTexture = createTireTrackTexture();

  const logoMaterial = new THREE.MeshBasicMaterial({
    map: trackTexture,
    transparent: true,
    opacity: 0.94,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });

  const approachMaterial = new THREE.MeshBasicMaterial({
    map: trackTexture,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const segments = 160;
  const approachSegments = 72;

  const logoRibbons = paths.map((path, idx) => {
    const geometry = createTrackRibbonGeometry(path, 0.42, segments);
    const mesh = new THREE.Mesh(geometry, logoMaterial);
    mesh.position.z = idx * 0.001;
    group.add(mesh);
    return { mesh, segments };
  });

  const approachRibbons = approachPaths.map((path) => {
    const geometry = createTrackRibbonGeometry(path, 0.36, approachSegments);
    const mesh = new THREE.Mesh(geometry, approachMaterial);
    mesh.position.z = -0.02;
    group.add(mesh);
    return { mesh, segments: approachSegments };
  });

  return {
    update(progress, logoFade, approachFade) {
      logoMaterial.opacity = 0.94 * logoFade;
      approachMaterial.opacity = 0.52 * approachFade;

      for (let i = 0; i < approachRibbons.length; i += 1) {
        const amount = THREE.MathUtils.smoothstep(
          progress,
          0.004 + (i % 4) * 0.01,
          0.16 + (i % 4) * 0.01
        );
        const { mesh, segments: segs } = approachRibbons[i];
        mesh.visible = approachFade > 0.005 && amount > 0;
        mesh.geometry.setDrawRange(0, Math.floor(amount * segs) * 6);
      }

      for (let i = 0; i < logoRibbons.length; i += 1) {
        const stagger = (i % 4) * 0.01;
        const amount = THREE.MathUtils.smoothstep(
          progress,
          0.16 + stagger,
          0.46 + stagger
        );
        const { mesh, segments: segs } = logoRibbons[i];
        mesh.visible = logoFade > 0.005 && amount > 0;
        mesh.geometry.setDrawRange(0, Math.floor(amount * segs) * 6);
      }
    },
    dispose() {
      for (const { mesh } of [...logoRibbons, ...approachRibbons]) {
        mesh.geometry.dispose();
        group.remove(mesh);
      }
      logoMaterial.dispose();
      approachMaterial.dispose();
      trackTexture.dispose();
    },
  };
}

