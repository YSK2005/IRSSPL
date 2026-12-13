import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { SSAOPass } from "three/addons/postprocessing/SSAOPass.js";
import { createSkateMaterials } from "./skateMaterials";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { createDetailedQuadSkate } from "./skateModel";
import { createSkateChoreography } from "./skateChoreography";

function hasWebGLSupport() {
  if (typeof document === "undefined") return true;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

export default function HeroSkate3D({ scrollProgressRef, fallbackLabel }) {
  const containerRef = useRef(null);
  const [webglFailed] = useState(() => !hasWebGLSupport());
  const [isHolding, setIsHolding] = useState(false);
  const holdRef = useRef(false);

  useEffect(() => {
    holdRef.current = isHolding;
  }, [isHolding]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    if (webglFailed) return undefined;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 420;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 120);
    const updateCameraDistance = (progress = 0) => {
      const framing = THREE.MathUtils.smoothstep(progress, 0.65, 0.98);
      const span = THREE.MathUtils.lerp(11.2, 5.5, framing);
      const distance = Math.max(
        THREE.MathUtils.lerp(9.8, 7.2, framing),
        span / (2 * Math.tan(THREE.MathUtils.degToRad(19)) * camera.aspect)
      );
      camera.position.set(0, THREE.MathUtils.lerp(1.15, 2.55, framing), distance);
      camera.lookAt(0, THREE.MathUtils.lerp(0.45, 0.25, framing), 0);
    };
    updateCameraDistance();

    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const environment = pmrem.fromScene(room, 0.04);
    scene.environment = environment.texture;
    scene.environmentIntensity = 0.65;
    room.dispose();
    pmrem.dispose();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8c9199, 0.5));
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.5);
    keyLight.position.set(-3.5, 5.5, 5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -4;
    keyLight.shadow.camera.right = 4;
    keyLight.shadow.camera.top = 4;
    keyLight.shadow.camera.bottom = -4;
    keyLight.shadow.normalBias = 0.008;
    keyLight.shadow.bias = -0.0002;
    keyLight.shadow.radius = 7;
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0xe1eaff, 1.6);
    fillLight.position.set(4, 3, -4);
    scene.add(fillLight);

    const materialSet = createSkateMaterials(Math.min(renderer.capabilities.getMaxAnisotropy(), 8));
    const { mats } = materialSet;

    const disposables = [];
    const pairGroup = new THREE.Group();
    pairGroup.position.y = 0;
    scene.add(pairGroup);

    const leftSkate = createDetailedQuadSkate(-1, mats, disposables);
    leftSkate.root.position.set(-1.18, 0, 0.4);
    leftSkate.root.rotation.set(0, 3.95, 0);

    const rightSkate = createDetailedQuadSkate(1, mats, disposables);
    rightSkate.root.position.set(1.13, 0, -0.45);
    rightSkate.root.rotation.set(0, 2.9, 0);

    pairGroup.add(leftSkate.root, rightSkate.root);

    const initialProgress = prefersReducedMotion ? 1 : (scrollProgressRef?.current ?? 0);
    const choreography = createSkateChoreography([leftSkate, rightSkate], pairGroup);
    choreography.update(initialProgress);
    updateCameraDistance(initialProgress);

    const groundGeometry = new THREE.PlaneGeometry(200, 200);
    const groundMaterial = new THREE.ShadowMaterial({ opacity: 0.13 });
    const ground = new THREE.Mesh(groundGeometry, groundMaterial);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.975;
    groundMaterial.opacity = prefersReducedMotion ? 0.13 : 0;
    ground.receiveShadow = true;
    scene.add(ground);

    const occlusion = new SSAOPass(scene, camera, width, height, 16);
    occlusion.renderToScreen = true;
    occlusion.kernelRadius = 0.09;
    occlusion.minDistance = 0.0005;
    occlusion.maxDistance = 0.012;
    const renderScene = (progress) => {
      renderer.render(scene, camera);
      if (progress > 0.75) occlusion.render(renderer, null, null);
    };

    const pointer = { x: 0, y: 0 };
    const onPointerMove = (e) => {
      const rect = container.getBoundingClientRect();
      pointer.x = THREE.MathUtils.clamp(((e.clientX - rect.left) / rect.width - 0.5) * 2, -1, 1);
      pointer.y = THREE.MathUtils.clamp(((e.clientY - rect.top) / rect.height - 0.5) * 2, -1, 1);
    };
    container.addEventListener("pointermove", onPointerMove, { passive: true });

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 420;
      camera.aspect = w / h;
      updateCameraDistance(prefersReducedMotion ? 1 : (scrollProgressRef?.current ?? 0));
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      occlusion.setSize(w, h);
      if (prefersReducedMotion) renderScene(1);
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    let isVisible = true;
    const observer = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    observer.observe(container);

    let rafId = 0;
    let orbitAngle = 0;
    let wheelTime = 0;
    let previousTime = performance.now();
    let assemblyProgress = initialProgress;
    let assemblyVelocity = 0;

    const stiffness = 115;
    const damping = 16.5;

    const renderFrame = () => {
      rafId = requestAnimationFrame(renderFrame);
      if (!isVisible) return;

      const now = performance.now();
      const dt = Math.min((now - previousTime) / 1000, 0.05);
      previousTime = now;

      // 2nd-order spring-damper physics on scroll progress for momentum & settle
      const scrollP = THREE.MathUtils.clamp(scrollProgressRef?.current ?? 0, 0, 1);
      const force = (scrollP - assemblyProgress) * stiffness;
      assemblyVelocity += (force - assemblyVelocity * damping) * dt;
      assemblyProgress = THREE.MathUtils.clamp(assemblyProgress + assemblyVelocity * dt, 0, 1);
      if (Math.abs(scrollP - assemblyProgress) < 0.0001 && Math.abs(assemblyVelocity) < 0.0005) {
        assemblyProgress = scrollP;
        assemblyVelocity = 0;
      }

      updateCameraDistance(assemblyProgress);
      const inspect = THREE.MathUtils.smoothstep(assemblyProgress, 0.98, 1);
      if (inspect === 0) {
        orbitAngle = 0;
      } else {
        const baseSpeed = holdRef.current ? 0.85 * inspect : 0;
        orbitAngle = (orbitAngle + dt * baseSpeed) % (Math.PI * 2);
      }
      wheelTime += dt * (holdRef.current ? 2.5 : 1) + Math.abs(assemblyVelocity) * dt * 2.2;
      const targetRotation = (orbitAngle + pointer.x * 0.12) * inspect;
      pairGroup.rotation.y += (targetRotation - pairGroup.rotation.y) * (1 - Math.exp(-dt * 6));
      choreography.update(assemblyProgress, wheelTime, assemblyVelocity);
      groundMaterial.opacity = 0.13 * THREE.MathUtils.smoothstep(assemblyProgress, 0.76, 0.99);

      renderScene(assemblyProgress);
    };

    if (prefersReducedMotion) {
      renderScene(1);
    } else {
      renderFrame();
    }

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
      container.removeEventListener("pointermove", onPointerMove);
      resizeObserver.disconnect();
      renderer.dispose();
      disposables.forEach((g) => g.dispose());
      materialSet.dispose();
      occlusion.dispose();
      choreography.dispose();
      environment.dispose();
      groundGeometry.dispose();
      groundMaterial.dispose();
      keyLight.shadow.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [scrollProgressRef, webglFailed]);

  if (webglFailed) {
    return (
      <div className="hero-canvas-wrap" role="img" aria-label={fallbackLabel}>
        <svg viewBox="0 0 460 320" width="100%" height="100%">
          <ellipse cx="230" cy="274" rx="165" ry="22" fill="rgba(20,20,20,0.16)" />
          {/* Left skate fallback */}
          <g transform="translate(55,34) scale(0.78)">
            <path d="M 80 44 L 136 44 L 152 126 L 238 140 C 258 144 264 168 246 176 L 76 176 Z" fill="#FFFFFF" stroke="#C40018" strokeWidth="3" />
            <rect x="86" y="176" width="154" height="14" rx="4" fill="#C40018" />
            <circle cx="106" cy="214" r="24" fill="#C40018" stroke="#121212" strokeWidth="3" />
            <circle cx="106" cy="214" r="12" fill="#FFFFFF" />
            <circle cx="216" cy="214" r="24" fill="#C40018" stroke="#121212" strokeWidth="3" />
            <circle cx="216" cy="214" r="12" fill="#FFFFFF" />
          </g>
          {/* Right skate fallback */}
          <g transform="translate(225,22) rotate(-12) scale(0.78)">
            <path d="M 80 44 L 136 44 L 152 126 L 238 140 C 258 144 264 168 246 176 L 76 176 Z" fill="#FFFFFF" stroke="#C40018" strokeWidth="3" />
            <rect x="86" y="176" width="154" height="14" rx="4" fill="#C40018" />
            <circle cx="106" cy="214" r="24" fill="#C40018" stroke="#121212" strokeWidth="3" />
            <circle cx="106" cy="214" r="12" fill="#FFFFFF" />
            <circle cx="216" cy="214" r="24" fill="#C40018" stroke="#121212" strokeWidth="3" />
            <circle cx="216" cy="214" r="12" fill="#FFFFFF" />
          </g>
        </svg>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="hero-canvas-wrap"
      role="img"
      aria-label={fallbackLabel}
      tabIndex={0}
      onPointerDown={() => setIsHolding(true)}
      onPointerUp={() => setIsHolding(false)}
      onPointerLeave={() => setIsHolding(false)}
      onPointerCancel={() => setIsHolding(false)}
      onBlur={() => setIsHolding(false)}
      onKeyDown={(e) => {
        if (e.key === " " || e.key === "Enter") {
          e.preventDefault();
          setIsHolding(true);
        }
      }}
      onKeyUp={() => setIsHolding(false)}
    />
  );
}

