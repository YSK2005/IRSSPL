import * as THREE from "three";

function textureFromPixels(size, pixel, color = false, repeat = 1) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const image = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      image.data.set([...pixel(x, y), 255], (y * size + x) * 4);
    }
  }
  ctx.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  if (color) texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat, repeat);
  return texture;
}

export function createSkateMaterials(anisotropy = 8) {
  const size = 512;
  const heights = new Float32Array(size * size);
  const hash = (x, y) => {
    const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return n - Math.floor(n);
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const gx = x / 9, gy = y / 9;
      const ix = Math.floor(gx), iy = Math.floor(gy);
      let first = 8, second = 8;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const cx = ix + dx, cy = iy + dy;
          const distance = Math.hypot(gx - cx - hash(cx, cy), gy - cy - hash(cx + 93, cy + 18));
          if (distance < first) { second = first; first = distance; }
          else if (distance < second) second = distance;
        }
      }
      heights[y * size + x] = 0.36 + Math.min(second - first, 0.3) * 0.9 + hash(x + 45, y) * 0.1;
    }
  }
  const heightAt = (x, y) => heights[((y + size) % size) * size + (x + size) % size];
  const leatherColor = textureFromPixels(size, (x, y) => {
    const grain = (heightAt(x, y) - 0.5) * 16;
    const mottling = Math.sin(x * 0.031) * Math.cos(y * 0.047) * 1.4;
    const delta = grain + mottling;
    return [
      Math.min(255, Math.max(215, 243 + delta)),
      Math.min(255, Math.max(212, 240 + delta)),
      Math.min(255, Math.max(204, 232 + delta)),
    ];
  }, true, 3);
  const leatherNormal = textureFromPixels(size, (x, y) => {
    const dx = (heightAt(x + 1, y) - heightAt(x - 1, y)) * 1.6;
    const dy = (heightAt(x, y + 1) - heightAt(x, y - 1)) * 1.6;
    const length = Math.hypot(dx, dy, 1);
    return [128 - dx / length * 127, 128 - dy / length * 127, 128 + 127 / length];
  }, false, 3);
  const leatherRoughness = textureFromPixels(size, (x, y) => {
    const value = 180 + heightAt(x, y) * 52;
    return [value, value, value];
  }, false, 3);
  const weave = textureFromPixels(256, (x, y) => {
    const value = 125 + 45 * Math.sin((x + y) * Math.PI / 4) * Math.cos((x - y) * Math.PI / 5);
    return [value, value, value];
  }, false, 10);
  const wheelBump = textureFromPixels(256, (x, y) => {
    const value = 145 + hash(x, y) * 22 + Math.sin(y * 1.8) * 3;
    return [value, value, value];
  }, false, 2);
  const metalBrush = textureFromPixels(256, (x, y) => {
    const value = 150 + hash(x, 1) * 40 + hash(x, y) * 6;
    return [value, value, value];
  }, false, 2);
  const heelGrain = textureFromPixels(256, (x, y) => {
    const line = Math.sin(y * 1.4 + Math.sin(x * 0.05) * 0.6) * 8 + hash(x, y) * 8;
    return [Math.max(120, Math.min(220, 175 + line)), Math.max(0, 12 + line * 0.4), Math.max(12, 28 + line * 0.4)];
  }, true, 3);
  const labelCanvas = document.createElement("canvas");
  labelCanvas.width = labelCanvas.height = 512;
  const ctx = labelCanvas.getContext("2d");
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "600 28px Arial";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const arcText = (text, center, spread) => {
    [...text].forEach((letter, i) => {
      const angle = center + (i / (text.length - 1) - 0.5) * spread;
      ctx.save();
      ctx.translate(256 + Math.cos(angle) * 198, 256 + Math.sin(angle) * 198);
      ctx.rotate(angle + Math.PI / 2);
      ctx.fillText(letter, 0, 0);
      ctx.restore();
    });
  };
  arcText("IRSSPL", -Math.PI / 2, 1.1);
  ctx.font = "500 20px Arial";
  arcText("78A · 62MM", Math.PI / 2, 1.6);
  const wheelLabel = new THREE.CanvasTexture(labelCanvas);
  wheelLabel.colorSpace = THREE.SRGBColorSpace;
  const textures = [leatherColor, leatherNormal, leatherRoughness, weave, wheelBump, metalBrush, heelGrain, wheelLabel];
  textures.forEach(texture => { texture.anisotropy = anisotropy; });
  const leather = {
    map: leatherColor, normalMap: leatherNormal, normalScale: new THREE.Vector2(0.72, 0.72),
    roughnessMap: leatherRoughness, roughness: 0.78, side: THREE.DoubleSide,
    sheen: 0.16, sheenColor: new THREE.Color(0xf3f0e8), sheenRoughness: 0.75,
  };
  const mats = {
    leather: new THREE.MeshPhysicalMaterial({ ...leather }),
    panel: new THREE.MeshPhysicalMaterial({ ...leather, color: 0x303b3b, roughness: 0.78 }),
    tongue: new THREE.MeshPhysicalMaterial({ ...leather, color: 0xf3f0e8, roughness: 0.88 }),
    lining: new THREE.MeshStandardMaterial({ color: 0x303b3b, roughness: 0.95, bumpMap: weave, bumpScale: 0.008, side: THREE.DoubleSide }),
    trim: new THREE.MeshStandardMaterial({ color: 0x303b3b, roughness: 0.55, normalMap: leatherNormal, normalScale: new THREE.Vector2(0.35, 0.35) }),
    welt: new THREE.MeshStandardMaterial({ map: heelGrain, color: 0x202929, roughness: 0.72, bumpMap: metalBrush, bumpScale: 0.003 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x202929, roughness: 0.86, bumpMap: wheelBump, bumpScale: 0.006 }),
    lace: new THREE.MeshStandardMaterial({ color: 0xf4510b, roughness: 0.82, bumpMap: weave, bumpScale: 0.012 }),
    seam: new THREE.MeshStandardMaterial({ color: 0xff763d, roughness: 0.8 }),
    thread: new THREE.MeshStandardMaterial({ color: 0xf4510b, roughness: 0.9 }),
    metal: new THREE.MeshStandardMaterial({ color: 0xc0c0c0, roughness: 0.2, metalness: 0.96, bumpMap: metalBrush, bumpScale: 0.0015 }),
    polishedMetal: new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.14, metalness: 1 }),
    urethane: new THREE.MeshPhysicalMaterial({ color: 0xf4510b, roughness: 0.24, bumpMap: wheelBump, bumpScale: 0.003, clearcoat: 0.45, clearcoatRoughness: 0.2, ior: 1.52 }),
    hub: new THREE.MeshStandardMaterial({ color: 0xc0c0c0, roughness: 0.25, metalness: 0.9 }),
    wheelLine: new THREE.MeshStandardMaterial({ color: 0xc83d00, roughness: 0.45 }),
    wheelLabel: new THREE.MeshBasicMaterial({ map: wheelLabel, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, side: THREE.DoubleSide, toneMapped: false }),
  };
  return { mats, dispose: () => { textures.forEach(texture => texture.dispose()); Object.values(mats).forEach(material => material.dispose()); } };
}
