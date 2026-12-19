import * as THREE from "three";
import { V, TAU, add, skin, piping, sample, ribbon, seamBuilder, consolidate } from "./skateConstruction.js";
import { buildRunningGear } from "./skateHardware.js";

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


const clamp = THREE.MathUtils.clamp;
const smooth = THREE.MathUtils.smoothstep;
const gaussian = x => Math.exp(-x*x);

function last(a, v) {
  const p = profile.getPoint(clamp(v, 0, 1));
  const c = Math.cos(a), s = Math.sin(a);
  const width = p.z * (1 - 0.1 * Math.max(0, -c));
  const ankle = v - 0.46 - 0.052 * Math.cos(3*a) - 0.012 * Math.sin(9*a);
  const crease = (0.005 * Math.sin(ankle * 67) + 0.0035 * Math.sin(ankle * 121))
    * gaussian(ankle / 0.135) * (0.35 + 0.65 * s*s)
    + 0.0035 * Math.sin(v * 91 + 3 * c) * gaussian((v - 0.24) / 0.076) * Math.max(c, 0);
  return V(
    (p.x + p.y) / 2 + ((p.x - p.y) / 2 + crease) * c,
    v * 1.58 + 0.035 * Math.max(c, 0) * (1 - v) ** 8 - v ** 8 * 0.065 * Math.max(-c, 0),
    (width + crease) * s,
  );
}

function outside(a, v) {
  const h = 0.001;
  return last(a, v+h).sub(last(a, v-h)).cross(last(a+h, v).sub(last(a-h, v))).normalize();
}
function boot(a, v, height = 0) {
  const p = last(a,v);
  return height ? p.addScaledVector(outside(a, v), height) : p;
}

// Use a local side projection for the quarters and a transverse projection
// across the toe and tongue, so small cut pieces retain the same grain scale.
const sideUV = (u, v, p) => [(p.x - Math.abs(p.z) * 0.18) * 0.62, p.y * 0.62];
const frontUV = (u, v, p) => [p.z * 0.62, (p.y - p.x * 0.66) * 0.62];

// Static contact occlusion in the local pattern coordinates of each cut.
// It stays attached to the boot when a part is moving through the scene.
function shade(mesh, cols, factor) {
  const geometry = mesh.geometry;
  const values = [];
  const rows = geometry.attributes.position.count / (cols+1) - 1;
  for (let j=0; j<=rows; j++) for (let i=0; i<=cols; i++) {
    const value = factor(i/cols,j/rows);
    values.push(value,value,value);
  }
  geometry.setAttribute("color",new THREE.Float32BufferAttribute(values,3));
}

const quarterStart = 0.87;
const quarterSpan = Math.PI - quarterStart - 0.105;
const panelBottom = u => 0.016 + 0.197 * Math.sin(Math.PI*u) ** 1.14 * (1 - 0.12*u);
const panelTop = u => 0.017 + 0.525 * (1 - (1-u) ** 2.8) + 0.225 * u ** 4.2;

function buildUpper(parent, mats, disposables) {
  const { stitch, finish } = seamBuilder(parent, mats, disposables);
  const edge = (fn, r, mat = mats.edge, closed = false) => piping(parent, sample(fn, 94), r, mat, closed);
  const layer = (point, m, cols, rows, uv) => add(parent, skin(point, cols, rows, uv), m);
  const around = t => TAU * t;
  const a0 = 0.54;
  const quarter = t => a0 + (TAU - 2*a0) * t;

  // Continuous body with a deep return into the boot. Leave the throat open.
  const body = layer((u,v) => last(around(u), v), mats.leather, 144, 112,
    (u,v,p) => [u*3, 0.61*(p.y - p.x*0.39)]);
  shade(body,144,(u,v) => {
    const a = TAU*Math.min(u,1-u);
    const s = clamp((a-quarterStart)/quarterSpan,0,1);
    const edges = gaussian((v-panelBottom(s))/0.019) + gaussian((v-panelTop(s))/0.019);
    const facing = gaussian((a - 0.631 - 0.052*(1-v))/0.051);
    return Math.max(0.32,1 - 0.37*gaussian((v-0.02)/0.046) - 0.26*gaussian((v-0.886)/0.025)
      - 0.21*edges*smooth(s,0,0.04) - 0.3*facing);
  });
  layer((u,v) => boot(around(u), 1 - v*0.59, -0.076), mats.lining, 96, 28,
    (u,v) => [u*16, v*6]);
  layer((u,v) => {
    const p = boot(around(u), 0.42, -0.073);
    return p.lerp(V(-0.24, 0.32, 0),v);
  }, mats.recess, 88, 6);

  // Turn the padded collar over the last into the lining.
  const cuff = (t, v) => boot(quarter(t), 0.881 + v*0.116,
    0.011 + 0.021 * Math.sin(Math.PI * v) ** 0.68);
  layer(cuff, mats.panel, 112, 20, (u,v) => [u*1.62, v*0.112]);
  edge(t => cuff(t, 0), 0.009);
  edge(t => cuff(t, 1), 0.011, mats.panel);
  layer((u,v) => {
    const p = boot(around(u), 0.992, -0.033 + Math.cos(Math.PI*v)*0.05);
    p.y += 0.033 * Math.sin(Math.PI*v);
    return p;
  }, mats.panel, 100, 16, (u,v) => [u*1.8, v*0.085]);
  edge(t => boot(around(t), 0.977, -0.062), 0.036, mats.lining, true);
  for (const v of [0.14,0.86]) {
    stitch(t => cuff(t,v), t => outside(quarter(t),0.881+v*0.116), 0.038);
  }

  // Two independently cut quarters. The lower edge arcs around the chalk
  // heel counter while the upper edge rises sharply at the rear stay.
  for (const sign of [-1,1]) {
    const cut = (u, v) => {
      const a = sign * (quarterStart + u * quarterSpan);
      const inset = panelBottom(u), sweep = panelTop(u);
      return [a, THREE.MathUtils.lerp(inset, sweep, v)];
    };
    const quarterPoint = (u,v) => {
      const [a,b] = cut(u,v);
      return boot(a,b,0.014 + 0.006 * Math.sin(Math.PI*v) * Math.sin(Math.PI*u));
    };
    shade(layer(quarterPoint, mats.panel, 112, 50, sideUV),112,
      (u,v) => 0.98 - 0.23*gaussian(Math.min(v,1-v)/0.066) - 0.21*gaussian((1-u)/0.05));
    for (const bottom of [false,true]) {
      const border = bottom ? 0 : 1;
      const outline = t => quarterPoint(t,border);
      layer((u,v) => boot(...cut(u,border), 0.001 + 0.013*v), mats.edge, 112, 2, sideUV);
      edge(outline, 0.0036, mats.panel);
      edge(t => boot(...cut(t,border), 0.002), 0.006);
      // Inset by a physical distance rather than a percentage of panel height.
      const seam = t => {
        const u = 0.042 + t*0.948;
        const h = quarterPoint(u,1).distanceTo(quarterPoint(u,0));
        return [u, border + (bottom ? 1 : -1) * Math.min(0.36,0.023 / h)];
      };
      stitch(t => quarterPoint(...seam(t)), t => outside(...cut(...seam(t))));
    }
  }

  const stay = (u,v) => boot(Math.PI + (u-0.5)*0.29, 0.021 + v*0.861, 0.024);
  layer(stay, mats.panel, 12, 72, (u,v,p) => [p.z*0.62,p.y*0.62]);
  for (const u of [0,1]) {
    edge(t => stay(u,t), 0.006);
    stitch(t => stay(0.17+u*0.66,t), t => outside(Math.PI+(u-0.5)*0.19,0.021+t*0.861),0.038);
  }
  const loop = new THREE.CatmullRomCurve3([
    V(-0.985,1.25,0), V(-1.018,1.467,0), V(-1.035,1.665,0),
    V(-1.098,1.735,0), V(-1.168,1.695,0), V(-1.146,1.58,0), V(-1.029,1.35,0),
  ]);
  const strapNormal = t => loop.getTangentAt(t).cross(V(0,0,1)).normalize();
  ribbon(parent, loop, strapNormal, 0.115, 0.042, mats.panel, 1.6);
  for (const sign of [-1,1]) {
    stitch(t => loop.getPointAt(t).addScaledVector(strapNormal(t), -0.021).add(V(0,0,sign*0.035)),
      t => strapNormal(t).negate(), 0.034, 0.0032);
  }
  buildThroat(parent, mats, layer, edge, stitch);
  finish();
}

function buildThroat(parent, mats, layer, edge, stitch) {
  // A padded tongue under two turned facings. The forward projection is
  // shared with the laces to follow the changing slope over the instep.
  const tongue = (u,v) => {
    const a = (u-0.5)*0.74;
    const h = 0.218 + v*(0.807 - 0.017*(2*u-1)**4);
    return boot(a, h, 0.021 + Math.sin(u*Math.PI)*0.018 + Math.sin(66*h)*0.003);
  };
  const levels = [0.255,0.32,0.385,0.456,0.538,0.632,0.735,0.837,0.932];
  shade(layer(tongue, mats.tongue, 34, 128, frontUV),34,(u,v) => {
    const h = 0.218 + v*(0.807 - 0.017*(2*u-1)**4);
    let amount = gaussian((h-levels[0])/0.017);
    for (let i=1;i<levels.length;i++) {
      for (const t of [u,1-u]) {
        const line = THREE.MathUtils.lerp(levels[i-1],levels[i],0.1+t*0.8);
        amount = Math.max(amount,gaussian((h-line+0.006)/0.021));
      }
    }
    return 1 - 0.36*amount - 0.26*gaussian(Math.min(u,1-u)/0.19);
  });
  edge(t => tongue(t,1), 0.013, mats.tongue);
  for (const sign of [-1,1]) {
    const facing = (u,t) => {
      const a = sign*(0.268 + 0.363*u + 0.052*(1-t));
      const v = 0.018 + t * (0.979 - 0.016*u**4);
      return [a,v];
    };
    const flap = (u,v) => boot(...facing(u,v), 0.016 + 0.022*smooth(v,0.15,0.28));
    shade(layer(flap, mats.leather, 26, 96, frontUV),26,(u,v) => {
      const nearest = Math.min(...levels.map(h => Math.abs(h-(0.018+v*0.979))));
      return 1-0.41*gaussian(nearest/0.028)*gaussian((u-0.45)/0.39);
    });
    for (const u of [0,1]) {
      layer((s,t) => boot(...facing(u,t), s*(0.016+0.022*smooth(t,0.15,0.28))), u ? mats.edge : mats.leather, 4, 88, frontUV);
      edge(t => flap(u,t), u ? 0.009 : 0.006, u ? mats.edge : mats.leather);
    }
    edge(t => flap(t,1),0.010,mats.leather);
    stitch(t => flap(0.928,t), t => outside(...facing(0.928,t)), 0.035, 0.0028);
  }

  const holes = [];
  const up = V(0,0,1);

  for (const v of levels) {
    const pair = [-1,1].map(sign => {
      const a = sign*(0.431 + 0.052*(1-v));
      const normal = outside(a,v);
      const center = boot(a,v,0.04);
      function seat(g,mat,h) {
        const obj = add(parent,g,mat);
        obj.position.copy(center).addScaledVector(normal,h);
        obj.quaternion.setFromUnitVectors(up,normal);
      }
      seat(new THREE.TorusGeometry(0.042,0.006,8,32),mats.tongue,0);
      seat(new THREE.CircleGeometry(0.036,32),mats.recess,0.004);
      seat(new THREE.TorusGeometry(0.034,0.0075,10,36),mats.polishedMetal,0.009);
      seat(new THREE.TorusGeometry(0.027,0.0026,6,32),mats.steel,0.007);
      return { center, normal, v, a };
    });
    holes.push(pair);
  }
  const through = (eye,h) => eye.center.clone().addScaledVector(eye.normal,h);
  function cross(from, to, over) {
    const middle = t => {
      const a = THREE.MathUtils.lerp(from.a,to.a,t);
      const h = THREE.MathUtils.lerp(from.v,to.v,t);
      return boot(a,h,0.063 + (over ? 0.022 : 0) * Math.sin(Math.PI*t));
    };
    const spline = new THREE.CatmullRomCurve3([
      through(from,-0.008), through(from,0.018), middle(0.14), middle(0.32), middle(0.5),
      middle(0.68), middle(0.86), through(to,0.018), through(to,-0.008),
    ]);
    ribbon(parent, spline, t => from.normal.clone().lerp(to.normal,t).normalize(),
      t => 0.031 + 0.022*Math.sin(t*Math.PI)**0.4,
      t => 0.017 - 0.003*gaussian((t-0.5)/0.13), mats.lace);
    shade(parent.children.at(-1),16, (u,t) => 0.78 - 0.37*gaussian(Math.min(t,1-t)/0.1)
      - (over ? 0 : 0.36*gaussian((t-0.5)/0.11)));
  }
  cross(holes[0][0],holes[0][1],false);
  for (let i=1; i<holes.length; i++) {
    cross(holes[i-1][0],holes[i][1],false);
    cross(holes[i-1][1],holes[i][0],true);
  }
  const knot = boot(0, 0.93, 0.121);
  const relative = (x,y,z) => knot.clone().add(V(x,y,z));
  const tie = (points,w=0.047) => {
    ribbon(parent, new THREE.CatmullRomCurve3(points),
      t => V(1,0.15*Math.cos(TAU*t),0.14),w,0.021,mats.lace);
    shade(parent.children.at(-1),16, (u,t) => 0.68 - 0.32*gaussian(t/0.13)
      - 0.18*Math.cos(TAU*u)**6);
  };
  for (const [i,sign] of [-1,1].entries()) {
    const eye = holes.at(-1)[i];
    tie([through(eye,0), through(eye,0.033), relative(-0.017,0,sign*0.072), knot]);
    tie([knot, relative(0,0.076,sign*0.129), relative(-0.004,0.092,sign*0.245),
      relative(0.012,0.013,sign*0.287), relative(0.027,-0.037,sign*0.209),
      relative(0.025,-0.012,sign*0.085), relative(0.023,0,0)],0.052);
    const tail = [knot,relative(0.06,-0.058,sign*0.06),
      relative(0.077,-0.147,sign*0.145),relative(0.105,-0.27-sign*0.046,sign*0.202)];
    tie(tail, t => 0.045 - 0.019*smooth(t,0.82,1));
    const dir = tail.at(-1).clone().sub(tail.at(-2)).normalize();
    const tip = add(parent,new THREE.CylinderGeometry(0.016,0.014,0.094,16),mats.polishedMetal);
    tip.position.copy(tail.at(-1)).addScaledVector(dir,0.043);
    tip.quaternion.setFromUnitVectors(V(0,1,0),dir);
  }
  for (const z of [-0.015,0.013]) {
    const wrap = new THREE.CatmullRomCurve3(sample(t =>
      relative(0.042*Math.cos(TAU*t)+0.012,0.057*Math.sin(TAU*t),z),24));
    ribbon(parent,wrap,t => V(Math.cos(TAU*t),Math.sin(TAU*t),0),0.031,0.018,mats.lace);
  }
}

function buildSole(parent, mats, disposables) {
  const { stitch, finish } = seamBuilder(parent, mats, disposables);
  const rim = (t,y,d=0) => {
    const p = last(TAU*t,0);
    const tangent = last(TAU*t+0.001,0).sub(last(TAU*t-0.001,0));
    p.y = y;
    return p.addScaledVector(V(tangent.z,0,-tangent.x).normalize(),d);
  };
  const stack = (outline, y, thickness, bevel, mat) => {
    const shape = new THREE.Shape(outline.map(p => new THREE.Vector2(p.x,-p.z)));
    const g = new THREE.ExtrudeGeometry(shape, { depth:thickness-2*bevel, bevelSize:bevel,
      bevelThickness:bevel, bevelSegments:4, steps:1 });
    g.rotateX(-Math.PI/2);
    add(parent,g,mat).position.y = y+bevel;
  };
  const deck = (y,h,b,d,m) => stack(sample(t => rim(t,0,d),112).slice(0,-1),y,h,b,m);
  deck(-0.04,0.066,0.012,0.038,mats.welt);
  deck(-0.055,0.017,0.004,0.039,mats.edge);
  deck(-0.142,0.088,0.015,0.034,mats.rubber);
  deck(-0.163,0.026,0.008,0.029,mats.edge);
  for (const y of [-0.024,-0.062,-0.133]) {
    piping(parent, sample(t => rim(t,y,0.048),100),0.0035,mats.edge,true);
  }
  // Turned piping closes the gap between the toe spring and the flat welt.
  piping(parent,sample(t => rim(t,0.033,0),100),0.015,mats.edge,true);
  stitch(t => rim(t,0.027,0.027), () => V(0,1,0),0.04,0.0048);
  stitch(t => rim(t,0.003,0.05), t => rim(t,0,1).sub(rim(t,0)),0.044,0.0042);
  const heel = sample(t => rim(0.321 + t*0.358,0,0.017),64);
  heel.push(V(-0.36,0,-0.32), V(-0.35,0,0), V(-0.36,0,0.32));
  for (let i=0;i<3;i++) stack(heel,-0.217-i*0.055,0.055,0.006,mats.welt);
  stack(heel,-0.365,0.04,0.009,mats.rubber);
  finish();
}

export function createDetailedQuadSkate(side, mats, disposables) {
  const root = new THREE.Group();
  root.name = side < 0 ? "Left skate" : "Right skate";
  const parts = Object.fromEntries(["boot","sole","plate","trucks","toeStop"].map(name => {
    const group = new THREE.Group();
    group.name = name;
    root.add(group);
    return [name, group];
  }));
  buildUpper(parts.boot,mats,disposables);
  buildSole(parts.sole,mats,disposables);
  const wheels = buildRunningGear(root,parts,mats,disposables);
  for (const part of Object.values(parts)) consolidate(part,disposables);
  return {root, wheels, parts};
}

// Reuse all fitted surfaces, texture sets and wheel tooling for the second
// skate. Instanced stitches have their own instance buffers after cloning.
export function companionSkate(first, disposables) {
  const root = first.root.clone();
  root.name = "Right skate";
  root.traverse(o => { if (o.isInstancedMesh) disposables.push(o); });
  const parts = Object.fromEntries(Object.keys(first.parts).map(k => [k,root.getObjectByName(k)]));
  const wheels = root.children.filter(c => c.name === "wheel");
  for (const w of wheels) w.userData.assembledPosition = w.position.clone();
  return {root, parts, wheels};
}
