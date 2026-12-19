import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

export function lightStudio(renderer,scene,compact) {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.14;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const env = pmrem.fromScene(room, 0.065);
  scene.environment = env.texture;
  scene.environmentIntensity = 0.39;
  room.dispose();
  pmrem.dispose();
  scene.add(new THREE.HemisphereLight(0xfff5ed, 0x986e55, 0.29));
  function softbox(intensity, x, y, z) {
    const light = new THREE.DirectionalLight(0xfff2e9,intensity);
    light.position.set(x,y,z);
    scene.add(light);
    return light;
  }
  const key = softbox(2.85,-3.8,5.6,4.7);
  key.castShadow = true;
  const size = compact ? 1024 : 2048;
  key.shadow.mapSize.set(size,size);
  Object.assign(key.shadow.camera,{left:-3.8,right:3.8,top:3.8,bottom:-3.8,near:0.25,far:16});
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.normalBias = 0.004;
  key.shadow.bias = -0.00014;
  key.shadow.radius = compact ? 3 : 6;
  softbox(0.49,5,2,3);
  softbox(1.8,3.5,3,-4.5);
  return () => { env.dispose(); key.shadow.dispose(); };
}

// Soft contact lobes follow each skate through the inspection rotation.
// The actual directional shadow remains on a transparent receiver.
export function contactShadows(pair,skates) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d");
  const gradient = ctx.createRadialGradient(64,64,0,64,64,64);
  for (const [r,a] of [[0,0.94],[0.21,0.72],[0.44,0.34],[0.72,0.085],[1,0]]) {
    gradient.addColorStop(r,"rgba(255,255,255," + a + ")");
  }
  ctx.fillStyle = gradient;
  ctx.fillRect(0,0,128,128);
  const map = new THREE.CanvasTexture(canvas);
  const mat = new THREE.MeshBasicMaterial({color:0x290c03,map,transparent:true,depthWrite:false,toneMapped:false});
  const blur = mat.clone();
  const plane = new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2);
  const group = new THREE.Group();
  for (const skate of skates) {
    const local = new THREE.Group();
    local.position.copy(skate.root.position);
    local.rotation.copy(skate.root.rotation);
    group.add(local);
    const floor = new THREE.Mesh(plane,blur);
    floor.position.set(0,-0.973,0);
    floor.scale.set(3.6,1,2.1);
    local.add(floor);
    for (const wheel of skate.wheels) {
      const patch = new THREE.Mesh(plane,mat);
      patch.position.copy(wheel.userData.assembledPosition);
      patch.position.y = -0.971;
      patch.scale.set(0.79,1,0.71);
      local.add(patch);
      const footprint = patch.clone();
      footprint.scale.set(0.44,1,0.48);
      local.add(footprint);
    }
  }
  pair.add(group);
  return {
    update(p) {
      const a = THREE.MathUtils.smoothstep(p,0.78,0.91);
      group.visible = a>0;
      mat.opacity = a*0.94;
      blur.opacity = a*0.48;
    },
    dispose() { plane.dispose(); map.dispose(); mat.dispose(); blur.dispose(); },
  };
}
