import * as THREE from "three";
import { createWheelLogoPaths, createWheelTrails } from "./wheelLogoPaths.js";

const smooth = THREE.MathUtils.smoothstep;
const faceForward = new THREE.Quaternion().setFromEuler(
  new THREE.Euler(Math.PI / 2 + 0.2, 0, 0)
);

const _planeNormal = new THREE.Vector3(0, Math.SQRT1_2, Math.SQRT1_2);
const _tanPrev = new THREE.Vector3();
const _tanNext = new THREE.Vector3();
const _side = new THREE.Vector3();
const _axle = new THREE.Vector3();
const _up = new THREE.Vector3();
const _basis = new THREE.Matrix4();

/**
 * Aligns a wheel so its rolling tread faces forward along the trace tangent,
 * leaning physically into curves proportional to curvature and scroll velocity.
 */
function orientWheelAlongCurve(curve, t, velocity, outQuat) {
  const clampedT = THREE.MathUtils.clamp(t, 0.001, 0.999);
  const tangent = curve.getTangentAt(clampedT);

  // Estimate signed turn curvature for physical banking lean
  curve.getTangentAt(Math.max(0, clampedT - 0.025), _tanPrev);
  curve.getTangentAt(Math.min(1, clampedT + 0.025), _tanNext);
  const turnX = _tanNext.x - _tanPrev.x;
  const turnY = _tanNext.y - _tanPrev.y;
  const bankAmount = THREE.MathUtils.clamp(
    (tangent.x * turnY - tangent.y * turnX) * (1.4 + Math.abs(velocity) * 0.9),
    -0.42,
    0.42
  );

  _side.crossVectors(tangent, _planeNormal);
  if (_side.lengthSq() < 1e-5) {
    _side.set(1, 0, 0);
  } else {
    _side.normalize();
  }

  // Tilt axle slightly toward viewer (0.38) + dynamic curve banking so tread & hub read clearly
  _axle.copy(_side).addScaledVector(_planeNormal, 0.38 + bankAmount).normalize();
  _up.crossVectors(tangent, _axle).normalize();
  _axle.crossVectors(_up, tangent).normalize();

  _basis.makeBasis(tangent, _axle, _up);
  outQuat.setFromRotationMatrix(_basis);
}

/**
 * Orchestrates the continuous scroll-linked physics flow:
 * 1) 0.00–0.17: 8 large wheels burst forward from behind left & right screen edges
 *    aligned along their approach traces.
 * 2) 0.16–0.50: Wheels roll tread-first along the giant "IRSSPL" logo with
 *    curve banking and rolling kinematics.
 * 3) 0.50–0.64: Wheels drop into a curved parking row with a damped landing bounce.
 * 4) 0.64–0.80: Wheels arc onto their 8 skate axles while the logo fades.
 * 5) 0.68–0.985: Trucks, plates, toe stops, soles, and boots assemble around them.
 */
export function createSkateChoreography(skates, group) {
  group.updateWorldMatrix(true, true);
  const wheels = [];
  const parts = [];
  const paths = createWheelLogoPaths();
  const approachPaths = [];

  const phases = {
    trucks: [0.68, 0.82],
    plate: [0.72, 0.85],
    toeStop: [0.74, 0.87],
    sole: [0.79, 0.90],
    boot: [0.85, 0.97],
  };

  let seed = 29471;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const capture = (node) => {
    group.attach(node);
    return {
      node,
      position: node.position.clone(),
      quaternion: node.quaternion.clone(),
      scale: node.scale.clone(),
    };
  };

  for (const skate of skates) {
    for (const wheel of skate.wheels) {
      const item = capture(wheel);
      const index = wheels.length;
      const isRightSide = index >= 4;
      const laneIdx = index % 4;

      item.path = paths[index];
      item.pathLength = item.path.getLength();
      item.pathStart = item.path.getPointAt(0);
      item.pathEnd = item.path.getPointAt(1);

      const sideSign = isRightSide ? 1 : -1;
      const entryStart = new THREE.Vector3(
        sideSign * (3.15 + laneIdx * 0.45),
        1.15 - laneIdx * 0.52,
        6.15 - laneIdx * 0.25
      );
      const midCtrl = new THREE.Vector3(
        THREE.MathUtils.lerp(entryStart.x, item.pathStart.x, 0.52),
        THREE.MathUtils.lerp(entryStart.y, item.pathStart.y, 0.5) + (laneIdx % 2 ? 0.55 : -0.45),
        2.6
      );
      const approachCurve = new THREE.CatmullRomCurve3([entryStart, midCtrl, item.pathStart]);
      approachPaths.push(approachCurve);

      item.approachCurve = approachCurve;
      item.approachLength = approachCurve.getLength();

      item.parking = new THREE.Vector3(
        (index - 3.5) * 1.15,
        -1.58 + Math.abs(index - 3.5) * 0.04,
        0.55
      );
      item.spinSpeed = (1.3 + index * 0.16) * (isRightSide ? -1 : 1);
      item.stagger = laneIdx * 0.01;
      item.arrivalStart = 0.004 + item.stagger;
      item.arrivalEnd = 0.16 + item.stagger;
      item.drawStart = 0.16 + item.stagger;
      item.drawEnd = 0.46 + item.stagger;
      wheels.push(item);
    }

    const skateIdx = skates.indexOf(skate);
    for (const [name, node] of Object.entries(skate.parts)) {
      const item = capture(node);
      const index = parts.length;
      const angle = index * 2.39996;
      item.scattered = item.position.clone().add(
        new THREE.Vector3(
          Math.cos(angle) * (3.6 + random() * 2.0),
          Math.sin(angle) * (2.6 + random() * 1.6),
          -2.0 - random() * 3.5
        )
      );
      item.startRotation = new THREE.Quaternion()
        .setFromEuler(
          new THREE.Euler(
            (random() - 0.5) * 2.4,
            (random() - 0.5) * 2.8,
            (random() - 0.5) * 2.4
          )
        )
        .multiply(item.quaternion);
      const stagger = skateIdx * 0.015;
      item.start = phases[name][0] + stagger;
      item.end = phases[name][1] + stagger;
      item.arc = (random() - 0.5) * 1.3;
      parts.push(item);
    }
  }

  const trails = createWheelTrails(paths, approachPaths, group);
  const spin = new THREE.Quaternion();
  const spinAxis = new THREE.Vector3(0, 1, 0);
  const traceQuat = new THREE.Quaternion();
  const endTraceQuat = new THREE.Quaternion();

  const update = (progress, elapsed = 0, velocity = 0) => {
    const p = THREE.MathUtils.clamp(progress, 0, 1);
    const speedMag = Math.min(Math.abs(velocity), 3.0);

    for (let index = 0; index < wheels.length; index += 1) {
      const item = wheels[index];
      const arrival = smooth(p, item.arrivalStart, item.arrivalEnd);
      const drawing = smooth(p, item.drawStart, item.drawEnd);
      const parking = smooth(p, 0.5, 0.58);
      const docking = smooth(p, 0.63 + index * 0.005, 0.78 + index * 0.005);

      if (p < item.arrivalEnd) {
        item.approachCurve.getPointAt(arrival, item.node.position);
        orientWheelAlongCurve(item.approachCurve, arrival, velocity, traceQuat);
        item.node.quaternion.copy(traceQuat);
      } else if (p < 0.5) {
        item.path.getPointAt(drawing, item.node.position);
        // Lift wheel cleanly along the 45-degree plane normal so tire sits on top of trace
        item.node.position.addScaledVector(_planeNormal, 0.16);
        orientWheelAlongCurve(item.path, drawing, velocity, traceQuat);
        item.node.quaternion.copy(traceQuat);
      } else if (p < 0.63 + index * 0.005) {
        item.node.position.lerpVectors(item.pathEnd, item.parking, parking);
        // Damped physical arc + settle bounce when landing into parking row
        const bounce = Math.sin(parking * Math.PI) * 0.24 + Math.sin(parking * Math.PI * 2.5) * 0.05 * (1 - parking);
        item.node.position.y += bounce;
        item.node.position.addScaledVector(_planeNormal, (1 - parking) * 0.16);
        orientWheelAlongCurve(item.path, 1, velocity, endTraceQuat);
        item.node.quaternion.slerpQuaternions(endTraceQuat, faceForward, parking);
      } else {
        item.node.position.lerpVectors(item.parking, item.position, docking);
        item.node.position.y += Math.sin(docking * Math.PI) * (0.58 + speedMag * 0.08);
        item.node.quaternion.slerpQuaternions(faceForward, item.quaternion, docking);
      }

      // True rolling distance / wheelRadius (0.33) + momentum spin
      const rollDist = arrival * item.approachLength + drawing * item.pathLength;
      const rolling = -rollDist / 0.33;
      const idleSpin = p >= 0.96 ? elapsed * item.spinSpeed : elapsed * 0.45;
      spin.setFromAxisAngle(spinAxis, rolling + idleSpin + docking * Math.PI * 2);
      item.node.quaternion.multiply(spin);

      const baseScale = THREE.MathUtils.lerp(1.5, 1.05, arrival);
      const finalScale = THREE.MathUtils.lerp(baseScale, 1, docking);
      item.node.scale.copy(item.scale).multiplyScalar(finalScale);
    }

    for (const item of parts) {
      const arrival = smooth(p, item.start, item.end);
      item.node.visible = p > item.start;
      item.node.position.lerpVectors(item.scattered, item.position, arrival);
      item.node.position.y += Math.sin(arrival * Math.PI) * item.arc;
      item.node.quaternion.slerpQuaternions(item.startRotation, item.quaternion, arrival);
      item.node.scale.copy(item.scale).multiplyScalar(smooth(arrival, 0, 0.24));
    }

    const logoFade = 1 - smooth(p, 0.64, 0.74);
    const approachFade = 1 - smooth(p, 0.36, 0.5);
    trails.update(p, logoFade, approachFade);
  };

  return { update, wheels, parts, dispose: () => trails.dispose() };
}
