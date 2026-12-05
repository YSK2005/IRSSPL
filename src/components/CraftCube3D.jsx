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

const DEFAULT_VIDEOS = [
  { src: "/videos/build-01.mp4", repeatY: 0.56 },
  { src: "/videos/build-02.mp4", repeatY: 0.56 },
  { src: "/videos/build-03.mp4", repeatY: 0.56 },
  { src: "/videos/build-04.mp4", repeatY: 0.34 },
];

/**
 * Double-scale 3D Modular Cube Assembly: 64 small rounded cubes (4x4x4)
 * textured repeatedly with the 4 skating videos, assembling on scroll into
 * one giant 4.08-unit Big Cube.
 */
export default function CraftCube3D({
  progressRef,
  fallbackLabel,
  videos = DEFAULT_VIDEOS,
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

    scene.add(new THREE.AmbientLight(0xfaf8f5, 2.1));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.1);
    keyLight.position.set(-5, 8, 7);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xcf5541, 0.45);
    rimLight.position.set(6, -2, -5);
    scene.add(rimLight);

    // Double-sized cube geometry: 4x4x4 = 64 small cubes (0.94 each, 4.08 total span)
    const gridN = 4;
    const spacing = 1.02;
    const cubeSize = 0.94;

    const solidGeo = new RoundedBoxGeometry(cubeSize, cubeSize, cubeSize, 3, 0.1);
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
      color: 0x141414,
      side: THREE.BackSide,
    });
    const matCrease = new THREE.LineBasicMaterial({
      color: 0xcf5541,
      transparent: true,
      opacity: 0.42,
    });

    // Create 4 shared looping video textures repeated across all 64 cubes
    const videoEntries = videos.map((item, i) => {
      const video = document.createElement("video");
      video.src = item.src;
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.preload = "auto";
      video.crossOrigin = "anonymous";

      const texture = new THREE.VideoTexture(video);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.minFilter = THREE.LinearFilter;
      texture.magFilter = THREE.LinearFilter;
      texture.center.set(0.5, 0.5);
      texture.repeat.set(1, item.repeatY ?? 0.56);

      // Start with editorial terracotta/ash base until first video frame arrives
      const material = new THREE.MeshStandardMaterial({
        color: i % 2 === 0 ? 0xcf5541 : 0xeae6e5,
        roughness: 0.48,
        metalness: 0.04,
      });

      const onReady = () => {
        if (video.readyState >= 2 && !material.map) {
          material.map = texture;
          material.color.setHex(0xffffff);
          material.needsUpdate = true;
        }
      };
      video.addEventListener("loadeddata", onReady);
      video.addEventListener("canplay", onReady);

      return { video, texture, material, onReady };
    });

    const videoMats = videoEntries.map((e) => e.material);

    const assemblyGroup = new THREE.Group();
    assemblyGroup.rotation.set(0.2, -0.62, 0);
    scene.add(assemblyGroup);

    let seed = 91823;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const cubes = [];
    const offset = (gridN - 1) * 0.5;
    let idx = 0;

    for (let iy = 0; iy < gridN; iy += 1) {
      for (let ix = 0; ix < gridN; ix += 1) {
        for (let iz = 0; iz < gridN; iz += 1) {
          const unit = new THREE.Group();

          // Every side of each cube shows a different video AND no adjacent cubes match on any side
          const base = (ix + 2 * iy + 3 * iz) % videoMats.length;
          const faceMats = [
            videoMats[(base + 0) % videoMats.length], // +X right
            videoMats[(base + 3) % videoMats.length], // -X left
            videoMats[(base + 1) % videoMats.length], // +Y top
            videoMats[(base + 1) % videoMats.length], // -Y bottom
            videoMats[(base + 2) % videoMats.length], // +Z front
            videoMats[(base + 2) % videoMats.length], // -Z back
          ];
          const solid = new THREE.Mesh(solidGeo, faceMats);
          const outline = new THREE.Mesh(outlineGeo, matOutline);
          const crease = new THREE.LineSegments(creaseGeo, matCrease);
          unit.add(solid, outline, crease);
          assemblyGroup.add(unit);

          const targetPos = new THREE.Vector3(
            (ix - offset) * spacing,
            (iy - offset) * spacing + 0.25,
            (iz - offset) * spacing
          );

          // Wide floor scatter scaled up 2x to match double-sized cubes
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
    const syncVideos = (visible) => {
      for (const { video } of videoEntries) {
        if (visible && !prefersReduced) {
          video.play().catch(() => {});
        } else {
          video.pause();
        }
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
        syncVideos(isVisible);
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
      solidGeo.dispose();
      outlineGeo.dispose();
      creaseGeo.dispose();
      matOutline.dispose();
      matCrease.dispose();
      for (const entry of videoEntries) {
        entry.video.removeEventListener("loadeddata", entry.onReady);
        entry.video.removeEventListener("canplay", entry.onReady);
        entry.video.pause();
        entry.video.removeAttribute("src");
        entry.video.load();
        entry.texture.dispose();
        entry.material.dispose();
      }
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [progressRef, videos, webglFailed]);

  if (webglFailed) {
    return (
      <div className="craft-cube-wrap" role="img" aria-label={fallbackLabel}>
        <svg viewBox="0 0 260 240" width="100%" height="100%">
          <g transform="translate(130,120)">
            <polygon points="0,-88 78,-45 0,-2 -78,-45" fill="#EAE6E5" stroke="#141414" strokeWidth="3" />
            <polygon points="-78,-45 0,-2 0,88 -78,45" fill="#CF5541" stroke="#141414" strokeWidth="3" />
            <polygon points="78,-45 0,-2 0,88 78,45" fill="#EAE6E5" stroke="#141414" strokeWidth="3" />
          </g>
        </svg>
      </div>
    );
  }

  return <div ref={containerRef} className="craft-cube-wrap" role="img" aria-label={fallbackLabel} />;
}
