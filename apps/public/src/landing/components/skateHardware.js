import * as THREE from "three";
import { add, TAU, consolidate } from "./skateConstruction.js";

function turned(parent, mat, section, segments = 48) {
  const g = new THREE.LatheGeometry(section.map(p => new THREE.Vector2(...p)),segments);
  return add(parent,g,mat);
}

function spacer(parent, mat, x, y, z, radius, depth, sides=32, bevel=0.003) {
  const h = depth/2, b = Math.min(h*0.6,bevel);
  const obj = turned(parent,mat,[[0,-h],[radius-b,-h],[radius,-h+b],
    [radius,h-b],[radius-b,h],[0,h]],sides);
  obj.position.set(x,y,z);
  if (sides === 6) {
    const faceted = obj.geometry.toNonIndexed();
    faceted.computeVertexNormals();
    obj.geometry.dispose();
    obj.geometry = faceted;
  }
  return obj;
}

function wheelTooling(mats,disposables) {
  const wheel = new THREE.Group();
  wheel.name = "wheel";
  const sidewall = [[0.184,-0.12],[0.185,-0.139],[0.191,-0.145],[0.2,-0.148],
    [0.24,-0.149],[0.278,-0.145],[0.3,-0.138],[0.315,-0.126],[0.326,-0.11],[0.329,-0.098]];
  const profile = [...sidewall];
  for (let i=0;i<=12;i++) {
    const y = -0.09 + 0.015*i;
    profile.push([0.33,y-0.004],[0.33,y-0.0018],[0.3286,y],[0.33,y+0.0018],[0.33,y+0.004]);
  }
  profile.push(...sidewall.toReversed().map(([r,y]) => [r,-y]),sidewall[0]);
  const tread = turned(wheel,mats.urethane,profile,80);
  const tint = [];
  for (let i=0; i<tread.geometry.attributes.position.count; i++) {
    const [r,y] = profile[i % profile.length];
    const groove = Math.abs(y) < 0.095 && r < 0.329 ? 0.66 : 1;
    const occlusion = groove * (0.69 + 0.31 * THREE.MathUtils.smoothstep(r,0.182,0.218));
    tint.push(occlusion,occlusion,occlusion);
  }
  tread.geometry.setAttribute("color",new THREE.Float32BufferAttribute(tint,3));

  // The drilled faces have a recessed central web behind their eight ports.
  const web = new THREE.Shape();
  web.absarc(0,0,0.181,0,TAU,false);
  for (let i=0; i<8; i++) {
    const a = i*TAU/8;
    const port = new THREE.Path();
    port.absarc(Math.cos(a)*0.14,Math.sin(a)*0.14,0.027,0,TAU,true);
    web.holes.push(port);
  }
  const bore = new THREE.Path();
  bore.absarc(0,0,0.1,0,TAU,true);
  web.holes.push(bore);
  const core = new THREE.ExtrudeGeometry(web, {depth:0.249,curveSegments:9,
    bevelEnabled:true,bevelSize:0.003,bevelThickness:0.004,bevelSegments:2});
  core.translate(0,0,-0.1245).rotateX(-Math.PI/2);
  const wallStart = core.groups[1].start;
  const webAO = new Float32Array(core.attributes.position.count*3);
  for (let i=0;i<core.attributes.position.count;i++) {
    const depth = Math.abs(core.attributes.position.getY(i));
    const ao = i < wallStart ? 1 : 0.11 + 0.75*THREE.MathUtils.smoothstep(depth,0.117,0.13);
    webAO.fill(ao, i*3, i*3+3);
  }
  core.setAttribute("color",new THREE.Float32BufferAttribute(webAO,3));
  add(wheel,core,mats.hub);
  const ring = (mat,r,y,b,face) => {
    const obj = add(wheel,new THREE.TorusGeometry(r,b,8,56),mat);
    obj.rotation.x = Math.PI/2;
    obj.position.y = y*face;
  };
  const sleeve = (mat,inner,outer,y,h,b=0.003,n=56) => {
    const cross = [[inner,-h],[outer-b,-h],[outer,-h+b],[outer,h-b],
      [outer-b,h],[inner+b,h],[inner,h-b],[inner,-h]];
    turned(wheel,mat,cross,n).position.y = y;
  };
  sleeve(mats.recess,0.099,0.174,0,0.073);
  sleeve(mats.hub,0.172,0.187,0,0.138);
  sleeve(mats.steel,0.031,0.102,0,0.13);
  for (const face of [-1,1]) {
    ring(mats.wheelLine,0.182,0.14,0.008,face);
    ring(mats.edge,0.172,0.134,0.004,face);
    ring(mats.urethane,0.208,0.148,0.0018,face);
    sleeve(mats.polishedMetal,0.087,0.102,face*0.137,0.012);
    sleeve(mats.recess,0.055,0.088,face*0.135,0.009);
    sleeve(mats.metal,0.034,0.057,face*0.144,0.008);
    ring(mats.steel,0.069,0.144,0.0025,face);
    ring(mats.polishedMetal,0.053,0.153,0.0025,face);
    sleeve(mats.polishedMetal,0.031,0.049,face*0.161,0.012,0.003,6);
    sleeve(mats.steel,0.025,0.032,face*0.154,0.014,0.002);
  }
  consolidate(wheel,disposables);
  return wheel;
}

export function buildRunningGear(root, parts, m, disposables) {
  const {plate, trucks, toeStop} = parts;
  const base = new THREE.Shape();
  base.moveTo(-0.91,-0.15);
  base.lineTo(0.91,-0.15);
  base.quadraticCurveTo(1.095,0,0.91,0.15);
  base.lineTo(-0.91,0.15);
  base.quadraticCurveTo(-1.04,0,-0.91,-0.15);
  const deck = new THREE.ExtrudeGeometry(base,{depth:0.054,bevelSize:0.024,bevelThickness:0.018,bevelSegments:4});
  deck.rotateX(-Math.PI/2);
  add(plate,deck,m.metal).position.y=-0.37;
  const blank = wheelTooling(m,disposables);
  const wheels = [];
  for (const x of [-0.66,0.72]) {
    const dir = Math.sign(x);
    if (x>0) {
      spacer(plate,m.metal,x,-0.232,0,0.143,0.145,36,0.012);
      spacer(plate,m.polishedMetal,x,-0.173,0,0.162,0.026);
    }
    for (const sign of [-1,1]) {
      spacer(plate,m.steel,x,-0.39,sign*0.117,0.034,0.012);
      spacer(plate,m.polishedMetal,x,-0.405,sign*0.117,0.027,0.021,6);
    }
    const pinX = x-dir*0.102;
    const pin = spacer(trucks,m.steel,pinX,-0.512,0,0.034,0.31);
    pin.rotation.z=-dir*0.23;
    for (const y of [-0.431,-0.543]) {
      const cx = pinX + (y+0.512)*0.23*dir;
      spacer(trucks,m.rubber,cx,y,0,0.087,0.07,28,0.008);
      spacer(trucks,m.polishedMetal,cx,y-0.039,0,0.099,0.016);
    }
    spacer(trucks,m.polishedMetal,pinX-dir*0.03,-0.618,0,0.058,0.058,6);
    const pivot = spacer(trucks,m.metal,x+dir*0.072,-0.503,0,0.052,0.303,28,0.01);
    pivot.rotation.z=-dir*0.54;
    spacer(trucks,m.steel,x,-0.64,0,0.029,1.405).rotation.x=Math.PI/2;
    const hanger = turned(trucks,m.metal,[[0,-0.389],[0.062,-0.389],[0.068,-0.375],
      [0.068,-0.31],[0.057,-0.29],[0.075,-0.12],[0.098,-0.07],[0.098,0.07],
      [0.075,0.12],[0.057,0.29],[0.068,0.31],[0.068,0.375],[0.062,0.389],[0,0.389]],32);
    hanger.rotation.x=Math.PI/2;
    hanger.position.set(x,-0.64,0);
    for (const sign of [-1,1]) {
      spacer(trucks,m.polishedMetal,x,-0.64,sign*0.351,0.07,0.016).rotation.x=Math.PI/2;
      const wheel = blank.clone();
      wheel.position.set(x,-0.64,sign*0.53);
      wheel.rotation.x=Math.PI/2;
      wheel.userData.assembledPosition=wheel.position.clone();
      root.add(wheel);
      wheels.push(wheel);
    }
  }
  const stop = new THREE.Group();
  stop.position.set(1.09,-0.31,0);
  stop.rotation.z=0.38;
  spacer(stop,m.metal,0,-0.043,0,0.05,0.32);
  spacer(stop,m.polishedMetal,0,-0.012,0,0.078,0.047,6);
  spacer(stop,m.steel,0,-0.045,0,0.083,0.012);
  for (let i=0;i<6;i++) spacer(stop,m.polishedMetal,0,-0.066-i*0.009,0,0.052,0.005);
  turned(stop,m.rubber,[[0,-0.315],[0.175,-0.315],[0.191,-0.309],[0.2,-0.294],
    [0.2,-0.271],[0.174,-0.195],[0.161,-0.161],[0.146,-0.147],[0.1,-0.138],[0,-0.138]]);
  spacer(stop,m.edge,0,-0.291,0,0.201,0.008);
  stop.updateMatrix();
  for (const obj of [...stop.children]) {
    obj.applyMatrix4(stop.matrix);
    toeStop.add(obj);
  }
  return wheels;
}
