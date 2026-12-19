import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

function hasWebGLSupport() {
  if (typeof document === "undefined") return true;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

const DEFAULT_VIDEO = { src: "/videos/build-03.mp4", repeatY: 0.56 };

/**
 * Clones the base RoundedBoxGeometry and remaps its 6 face UVs so cube (ix, iy, iz)
 * displays its exact 1/16th (4x4) tile of one continuous video across each side
 * of the assembled Big Cube.
 */
function createTiledCubeGeometry(baseGeo, ix, iy, iz, gridN) {
  const geo = baseGeo.clone();
  const uvAttr = geo.attributes.uv;
  const vertsPerFace = uvAttr.count / 6;
  const maxIdx = gridN - 1;

  for (let side = 0; side < 6; side += 1) {
    let col = 0;
    let row = 0;
    switch (side) {
      case 0: // +X right
        col = maxIdx - iz;
        row = iy;
        break;
      case 1: // -X left
        col = iz;
        row = iy;
        break;
      case 2: // +Y top
        col = ix;
        row = maxIdx - iz;
        break;
      case 3: // -Y bottom
        col = ix;
        row = iz;
        break;
      case 4: // +Z front
        col = ix;
        row = iy;
        break;
      case 5: // -Z back
      default:
        col = maxIdx - ix;
        row = iy;
        break;
    }

    const start = side * vertsPerFace;
    const end = start + vertsPerFace;
    for (let v = start; v < end; v += 1) {
      const u = uvAttr.getX(v);
      const vCoord = uvAttr.getY(v);
      uvAttr.setXY(v, (col + u) / gridN, (row + vCoord) / gridN);
    }
  }

  uvAttr.needsUpdate = true;
  return geo;
}

/**
 * Double-scale 3D Modular Cube Assembly: 64 small rounded cubes (4x4x4)
 * that act as 1/16th video tiles and assemble on scroll into ONE seamless
 * Big Cube playing a single unified skating video.
 */
export default function CraftCube3D({
  progressRef,
  fallbackLabel,
  video: videoConfig = DEFAULT_VIDEO,
}) {
  const containerRef = useRef(null);
  const [webglFailed] = useState(() => !hasWebGLSupport());

  useEffect(() => {
    const container = containerRef.current;
    if (!container || webglFailed) return undefined;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    const width = container.clientWidth || 560;
    const height = container.clientHeight || 520;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 80);
    const updateCamera = (w) => {
      camera.position.set(0, 2.55, w < 500 ? 13.4 : 10.8);
      camera.lookAt(0, 0.25, 0);
    };
    updateCamera(width);

    scene.add(new THREE.AmbientLight(0xffe1cf, 1.85));
    const keyLight = new THREE.DirectionalLight(0xfff4ea, 1.25);
    keyLight.position.set(-5, 8, 7);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xff9e66, 0.95);
    rimLight.position.set(6, -2, -5);
    scene.add(rimLight);

    const bounceLight = new THREE.DirectionalLight(0xd95d24, 0.5);
    bounceLight.position.set(-4, -6, 3);
    scene.add(bounceLight);

    const gridN = 4;
    const spacing = 1.02;
    const cubeSize = 0.94;

    const baseSolidGeo = new RoundedBoxGeometry(cubeSize, cubeSize, cubeSize, 3, 0.1);
    const outlineGeo = new RoundedBoxGeometry(
      cubeSize * 1.06,
      cubeSize * 1.06,
      cubeSize * 1.06,
      2,
      0.11
    );
    const creaseGeo = new THREE.EdgesGeometry(
      new THREE.BoxGeometry(cubeSize * 0.99, cubeSize * 0.99, cubeSize * 0.99),
      20
    );

    const matOutline = new THREE.MeshBasicMaterial({
      color: 0x2e1509,
      side: THREE.BackSide,
    });
    const matCrease = new THREE.LineBasicMaterial({
      color: 0xf7efe6,
      transparent: true,
      opacity: 0.42,
    });

    // Single shared looping video texture tiled across all 64 small cubes
    const videoEl = document.createElement("video");
    videoEl.src = videoConfig.src;
    videoEl.muted = true;
    videoEl.loop = true;
    videoEl.playsInline = true;
    videoEl.preload = "auto";
    videoEl.crossOrigin = "anonymous";

    const videoTexture = new THREE.VideoTexture(videoEl);
    videoTexture.colorSpace = THREE.SRGBColorSpace;
    videoTexture.minFilter = THREE.LinearFilter;
    videoTexture.magFilter = THREE.LinearFilter;
    videoTexture.center.set(0.5, 0.5);
    videoTexture.repeat.set(1, videoConfig.repeatY ?? 0.56);

    const videoMat = new THREE.MeshStandardMaterial({
      color: 0xf4510b,
      roughness: 0.48,
      metalness: 0.04,
    });
    // Convert only the mapped video texture to crisp high-contrast B&W on GPU
    // so warm orange rim/bounce lights and espresso outlines stay intact
    videoMat.customProgramCacheKey = () => "irsspl-cube-bw-v1";
    videoMat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        #ifdef USE_MAP
          float _luma = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
          float _bw = clamp((_luma - 0.5) * 1.16 + 0.5, 0.0, 1.0);
          diffuseColor.rgb = vec3(_bw);
        #endif`
      );
    };

    const onReady = () => {
      if (videoEl.readyState >= 2 && !videoMat.map) {
        videoMat.map = videoTexture;
        videoMat.color.setHex(0xffffff);
        videoMat.needsUpdate = true;
      }
    };
    videoEl.addEventListener("loadeddata", onReady);
    videoEl.addEventListener("canplay", onReady);

    const assemblyGroup = new THREE.Group();
    assemblyGroup.rotation.set(0.2, -0.62, 0);
    scene.add(assemblyGroup);

    let seed = 91823;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const cubes = [];
    const tileGeos = [];
    const offset = (gridN - 1) * 0.5;
    let idx = 0;

    for (let iy = 0; iy < gridN; iy += 1) {
      for (let ix = 0; ix < gridN; ix += 1) {
        for (let iz = 0; iz < gridN; iz += 1) {
          const unit = new THREE.Group();
          const tileGeo = createTiledCubeGeometry(baseSolidGeo, ix, iy, iz, gridN);
          tileGeos.push(tileGeo);

          const solid = new THREE.Mesh(tileGeo, videoMat);
          const outline = new THREE.Mesh(outlineGeo, matOutline);
          const crease = new THREE.LineSegments(creaseGeo, matCrease);
          unit.add(solid, outline, crease);
          assemblyGroup.add(unit);

          const targetPos = new THREE.Vector3(
            (ix - offset) * spacing,
            (iy - offset) * spacing + 0.25,
            (iz - offset) * spacing
          );

          const spreadAngle = (idx / 64) * Math.PI * 6 + rand() * 0.5;
          const radius = 0.5 + rand() * 3.1;
          const pileY = -1.65 + (idx % 3) * 0.4 + rand() * 0.35;
          const startPos = new THREE.Vector3(
            Math.cos(spreadAngle) * radius * 1.25,
            pileY,
            Math.sin(spreadAngle) * radius * 0.95
          );

          const startQuat = new THREE.Quaternion().setFromEuler(
            new THREE.Euler(
              (rand() - 0.5) * 2.4,
              (rand() - 0.5) * 3.1,
              (rand() - 0.5) * 2.4
            )
          );

          const inLayer = (ix * gridN + iz) / (gridN * gridN);
          const start = iy * 0.21 + inLayer * 0.08;
          const end = Math.min(0.95, start + 0.22);

          cubes.push({
            node: unit,
            startPos,
            targetPos,
            startQuat,
            targetQuat: new THREE.Quaternion(),
            start,
            end,
            arc: 0.65 + rand() * 0.7,
          });
          idx += 1;
        }
      }
    }

    const pointer = { x: 0, y: 0 };
    const onPointerMove = (e) => {
      const rect = container.getBoundingClientRect();
      pointer.x = THREE.MathUtils.clamp(((e.clientX - rect.left) / rect.width - 0.5) * 2, -1, 1);
      pointer.y = THREE.MathUtils.clamp(((e.clientY - rect.top) / rect.height - 0.5) * 2, -1, 1);
    };
    container.addEventListener("pointermove", onPointerMove, { passive: true });

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 560;
      const h = container.clientHeight || 520;
      camera.aspect = w / h;
      updateCamera(w);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (prefersReduced) renderer.render(scene, camera);
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    let isVisible = true;
    const syncVideo = (visible) => {
      if (visible && !prefersReduced) {
        videoEl.play().catch(() => {});
      } else {
        videoEl.pause();
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
        syncVideo(isVisible);
      },
      { threshold: 0.05 }
    );
    observer.observe(container);

    let rafId = 0;
    let smoothedP = prefersReduced ? 1 : 0;
    let spinAngle = 0;
    let prevTime = performance.now();

    const applyProgress = (p, spin) => {
      for (const cube of cubes) {
        const t = THREE.MathUtils.smoothstep(p, cube.start, cube.end);
        cube.node.position.lerpVectors(cube.startPos, cube.targetPos, t);
        cube.node.position.y += Math.sin(t * Math.PI) * cube.arc;
        cube.node.quaternion.slerpQuaternions(cube.startQuat, cube.targetQuat, t);
        const s = THREE.MathUtils.lerp(0.84, 1, t);
        cube.node.scale.setScalar(s);
      }

      const assembledMix = THREE.MathUtils.smoothstep(p, 0.72, 1);
      assemblyGroup.rotation.y = -0.62 + spin * assembledMix + pointer.x * 0.22;
      assemblyGroup.rotation.x = 0.2 + pointer.y * 0.12;
    };

    const renderFrame = () => {
      rafId = requestAnimationFrame(renderFrame);
      if (!isVisible) return;

      const now = performance.now();
      const dt = Math.min((now - prevTime) / 1000, 0.05);
      prevTime = now;

      const targetP = THREE.MathUtils.clamp(progressRef?.current ?? 0, 0, 1);
      smoothedP += (targetP - smoothedP) * (1 - Math.exp(-dt * 12));
      if (Math.abs(targetP - smoothedP) < 0.0005) smoothedP = targetP;

      if (smoothedP > 0.72) {
        spinAngle += dt * 0.42;
      } else if (smoothedP < 0.5) {
        spinAngle *= Math.exp(-dt * 4);
      }

      applyProgress(smoothedP, spinAngle);
      renderer.render(scene, camera);
    };

    if (prefersReduced) {
      applyProgress(1, 0);
      renderer.render(scene, camera);
    } else {
      renderFrame();
    }

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
      resizeObserver.disconnect();
      container.removeEventListener("pointermove", onPointerMove);
      renderer.dispose();
      baseSolidGeo.dispose();
      tileGeos.forEach((g) => g.dispose());
      outlineGeo.dispose();
      creaseGeo.dispose();
      matOutline.dispose();
      matCrease.dispose();
      videoEl.removeEventListener("loadeddata", onReady);
      videoEl.removeEventListener("canplay", onReady);
      videoEl.pause();
      videoEl.removeAttribute("src");
      videoEl.load();
      videoTexture.dispose();
      videoMat.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [progressRef, videoConfig, webglFailed]);

  if (webglFailed) {
    return (
      <div className="craft-cube-wrap" role="img" aria-label={fallbackLabel}>
        <svg viewBox="0 0 260 240" width="100%" height="100%">
          <g transform="translate(130,120)">
            <polygon points="0,-88 78,-45 0,-2 -78,-45" fill="#F3F0E8" stroke="#303B3B" strokeWidth="3" />
            <polygon points="-78,-45 0,-2 0,88 -78,45" fill="#F4510B" stroke="#303B3B" strokeWidth="3" />
            <polygon points="78,-45 0,-2 0,88 78,45" fill="#F3F0E8" stroke="#303B3B" strokeWidth="3" />
          </g>
        </svg>
      </div>
    );
  }

  return <div ref={containerRef} className="craft-cube-wrap" role="img" aria-label={fallbackLabel} />;
}

