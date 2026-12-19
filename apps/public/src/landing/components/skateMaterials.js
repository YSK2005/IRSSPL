import * as THREE from "three";

export const CHALK = 0xfcf8f5, CHESTNUT = 0x5f1d00, ORANGE = 0xe66b35;
const tau = 2 * Math.PI;

// Textile and tooling marks are periodic in both directions. Their UVs are
// measured along the swept cross section and along the length of the strand.
function relief(size, sample) {
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = 4 * (y * size + x);
      const u = x / size, v = y / size, step = 1 / size;
      const a = sample(u - step, v) - sample(u + step, v);
      const b = sample(u, v - step) - sample(u, v + step);
      const k = 127 / Math.hypot(a, b, 1);
      pixels[i] = 128 + a * k;
      pixels[i + 1] = 128 + b * k;
      pixels[i + 2] = 128 + k;
      pixels[i + 3] = 255;
    }
  }
  const map = new THREE.DataTexture(pixels, size, size);
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

export function createSkateMaterials(anisotropy = 8, compact = false) {
  const manager = new THREE.LoadingManager();
  const loader = new THREE.TextureLoader(manager);
  const albedo = loader.load(new URL("../assets/leather/albedo.webp", import.meta.url).href);
  albedo.colorSpace = THREE.SRGBColorSpace;
  const grain = loader.load((compact
    ? new URL("../assets/leather/normal-small.webp", import.meta.url)
    : new URL("../assets/leather/normal.webp", import.meta.url)).href);
  const packed = loader.load(new URL("../assets/leather/ao-roughness-height.webp", import.meta.url).href);
  const weave = relief(256, (u, v) => {
    const bias = Math.sin(tau * u * 2) > 0 ? 1 : -1;
    const strand = tau * (13 * u + bias * 4 * v);
    return 0.39 * Math.cos(strand) + 0.06 * Math.cos(strand * 3)
      + 0.13 * Math.cos(tau * 34 * u) + 0.055 * Math.sin(tau * (46 * u - 12 * v));
  });
  const twist = relief(64, (u, v) => 0.36 * Math.sin(tau * (3 * u + 5 * v))
    + 0.075 * Math.sin(tau * (12 * u + 20 * v)));
  const brush = relief(128, (u, v) => Math.sin(tau * (42 * v + Math.sin(4 * tau * u) * 0.16))
    + 0.6 * Math.sin(tau * 23 * v) + 0.15 * Math.cos(tau * (38 * u + 47 * v)));
  const textures = [albedo, grain, packed, weave, twist, brush];
  for (const t of textures) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = anisotropy;
  }
  const standard = (color, roughness, options = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, ...options });
  const leather = (color, roughness, amount, coat) => new THREE.MeshPhysicalMaterial({
    color, roughness, vertexColors: true, map: albedo, normalMap: grain, normalScale: new THREE.Vector2(amount, amount),
    roughnessMap: packed, aoMap: packed, aoMapIntensity: 0.9,
    clearcoat: coat, clearcoatRoughness: 0.45, side: THREE.DoubleSide,
  });
  const fine = (normalMap, amount) => ({ normalMap, normalScale: new THREE.Vector2(amount, amount) });
  const mats = {
    leather: leather(CHALK, 0.61, 0.78, 0.04),
    panel: leather(CHESTNUT, 0.435, 0.93, 0.095),
    tongue: leather(CHALK, 0.65, 0.55, 0.03),
    lining: standard(0x36160f, 0.93, { ...fine(weave, 0.55), side: THREE.DoubleSide }),
    welt: standard(CHESTNUT, 0.49, fine(brush, 0.075)),
    rubber: standard(CHESTNUT, 0.76, fine(grain, 0.26)),
    edge: standard(0x361305, 0.51, { side: THREE.DoubleSide }),
    recess: standard(0x160904, 0.88, { side: THREE.DoubleSide }),
    lace: standard(ORANGE, 0.85, { ...fine(weave, 1.38), vertexColors: true }),
    thread: standard(ORANGE, 0.71, fine(twist, 0.82)),
    metal: standard(0xc7c6c4, 0.34, { metalness: 1, ...fine(brush, 0.055) }),
    polishedMetal: standard(0xeae8e6, 0.215, { metalness: 1 }),
    steel: standard(0x757472, 0.32, { metalness: 1 }),
    urethane: new THREE.MeshPhysicalMaterial({
      color: CHALK, vertexColors: true, roughness: 0.395, ...fine(brush, 0.035), clearcoat: 0.10,
      clearcoatRoughness: 0.37, ior: 1.47, sheen: 0.18, sheenColor: CHALK, sheenRoughness: 0.65,
    }),
    hub: standard(CHESTNUT, 0.43, {vertexColors:true}),
    wheelLine: standard(ORANGE, 0.42),
  };
  return {
    mats, manager,
    dispose() {
      manager.onLoad = undefined;
      textures.forEach(t => t.dispose());
      Object.values(mats).forEach(m => m.dispose());
    },
  };
}
